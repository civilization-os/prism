import type { PlayerRef } from "@remotion/player";
import type { Feature, StoryboardScene } from "@prism/core";
import type { ExplainerActMeta } from "./compiler";
import { EXPLAINER_FPS } from "./tokens";

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeSlug(feature: Feature): string {
  const base = (feature.reqCode || feature.id || "prism-explainer")
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-");
  return base || "prism-explainer";
}

function fmtSec(frames: number): string {
  const s = Math.max(0, frames / EXPLAINER_FPS);
  const m = Math.floor(s / 60);
  const rem = (s % 60).toFixed(1).padStart(4, "0");
  return `${String(m).padStart(2, "0")}:${rem}`;
}

export function downloadNarrationScript(
  feature: Feature,
  scenes: StoryboardScene[],
  acts: ExplainerActMeta[],
) {
  const lines = [
    `# ${feature.reqCode ? `${feature.reqCode} ` : ""}${feature.title} — 教学视频分镜讲解稿`,
    "",
    `> 需求摘要：${feature.spec.summary}`,
    `> 总幕数：${acts.length} 幕 · 帧率：${EXPLAINER_FPS}fps`,
    "",
    "---",
    "",
    ...acts.flatMap((act, idx) => {
      const sc = scenes[idx];
      const startStr = fmtSec(act.startFrame);
      const endStr = fmtSec(act.startFrame + act.durationInFrames);
      return [
        `## ACT ${act.code} · ${act.title} (\`${startStr} - ${endStr}\`)`,
        `- **场景原语**：\`${sc?.sceneType ?? "custom"}\``,
        `- **讲解旁白**：${act.caption}`,
        "",
      ];
    }),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
  triggerBlobDownload(blob, `${safeSlug(feature)}-storyboard.md`);
}

export function downloadStoryboardJson(feature: Feature, scenes: StoryboardScene[]) {
  const payload = {
    featureId: feature.id,
    reqCode: feature.reqCode,
    title: feature.title,
    fps: EXPLAINER_FPS,
    width: 1920,
    height: 1080,
    storyboard: scenes,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  triggerBlobDownload(blob, `${safeSlug(feature)}-storyboard.json`);
}

interface RecordStageOptions {
  stageEl: HTMLElement;
  player: PlayerRef;
  totalFrames: number;
  feature: Feature;
  onStatus?: (msg: string) => void;
}

/**
 * Records the live 16:9 Remotion stage directly in the browser via
 * MediaDevices.getDisplayMedia (with Chromium Region Capture CropTarget when supported)
 * + MediaRecorder, automatically playing from frame 0 to the final frame and downloading `.webm`.
 */
export async function recordStageToWebm({
  stageEl,
  player,
  totalFrames,
  feature,
  onStatus,
}: RecordStageOptions): Promise<void> {
  if (!navigator.mediaDevices?.getDisplayMedia || typeof MediaRecorder === "undefined") {
    throw new Error("当前浏览器不支持屏幕/区域录制，请导出分镜 JSON 后用 Remotion CLI 渲染");
  }

  onStatus?.("请在弹出框中选择当前标签页以开始自动录制…");

  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: EXPLAINER_FPS },
    audio: false,
    // Hint Chromium to pre-select the current tab for 1-click capture
    ...({ preferCurrentTab: true } as MediaStreamConstraints),
  });

  const videoTrack = stream.getVideoTracks()[0];
  if (!videoTrack) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error("未获取到视频轨道");
  }

  // Chromium Region Capture: crop tightly to the 16:9 stage element if supported
  const cropTargetApi = (
    window as unknown as {
      CropTarget?: { fromElement: (el: Element) => Promise<unknown> };
    }
  ).CropTarget;
  const croppableTrack = videoTrack as MediaStreamTrack & {
    cropTo?: (target: unknown) => Promise<void>;
  };
  if (cropTargetApi?.fromElement && typeof croppableTrack.cropTo === "function") {
    try {
      const target = await cropTargetApi.fromElement(stageEl);
      await croppableTrack.cropTo(target);
    } catch {
      // Fall back cleanly to full-tab capture if browser blocks cropTo
    }
  }

  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
      ? "video/webm;codecs=vp8"
      : "video/webm";

  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 6_000_000,
  });

  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  return new Promise<void>((resolve, reject) => {
    let finished = false;
    const durationMs = Math.ceil((totalFrames / EXPLAINER_FPS) * 1000) + 350;

    const finishRecording = () => {
      if (finished) return;
      finished = true;
      player.pause();
      if (recorder.state !== "inactive") {
        recorder.stop();
      }
      stream.getTracks().forEach((t) => t.stop());
    };

    const stopTimer = window.setTimeout(finishRecording, durationMs);

    const onFrame = (e: { detail: { frame: number } }) => {
      if (e.detail.frame >= totalFrames - 2) {
        window.clearTimeout(stopTimer);
        player.removeEventListener("frameupdate", onFrame);
        finishRecording();
      }
    };

    videoTrack.addEventListener("ended", () => {
      window.clearTimeout(stopTimer);
      player.removeEventListener("frameupdate", onFrame);
      finishRecording();
    });

    recorder.onstop = () => {
      player.removeEventListener("frameupdate", onFrame);
      window.clearTimeout(stopTimer);
      const blob = new Blob(chunks, { type: mimeType });
      if (blob.size > 0) {
        triggerBlobDownload(blob, `${safeSlug(feature)}-explainer.webm`);
        resolve();
      } else {
        reject(new Error("录制内容为空"));
      }
    };

    recorder.onerror = () => {
      player.removeEventListener("frameupdate", onFrame);
      window.clearTimeout(stopTimer);
      stream.getTracks().forEach((t) => t.stop());
      reject(new Error("录制过程中发生异常"));
    };

    onStatus?.("正在自动从第 1 幕播放录制至结束…");
    player.pause();
    player.seekTo(0);
    recorder.start(250);
    player.addEventListener("frameupdate", onFrame);
    window.setTimeout(() => player.play(), 120);
  });
}
