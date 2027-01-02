import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Clapperboard,
  Copy,
  Edit3,
  ExternalLink,
  Film,
  Maximize2,
  Pause,
  Play,
  Plus,
  Repeat1,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Workflow,
} from "lucide-react";
import type { DemoChapter, DemoChapterKind, Feature, FeatureDemo, StoryboardScene } from "@prism/core";
import { InlineDeleteButton } from "../common/InlineDeleteButton";
import { PrismSelect } from "../common/PrismSelect";
import { InteractiveScenarioStage } from "./InteractiveScenarioStage";

const RemotionExplainerPlayer = lazy(() =>
  import("../remotion/RemotionExplainerPlayer").then((m) => ({
    default: m.RemotionExplainerPlayer,
  })),
);

interface RemotionDemoPlayerProps {
  feature: Feature;
  preferredStage?: "remotion" | "interactive" | "external";
  openEditorNonce?: number;
  onAttachDemo: (demo: FeatureDemo | null) => Promise<void>;
  onUploadVideo: (file: File) => Promise<{ sourceUrl: string; fileName: string }>;
  onJumpToFlowNode: (nodeId: string) => void;
  onSaveStoryboard?: (storyboard: StoryboardScene[]) => Promise<void>;
  onOpenAudit?: () => void;
  onOpenBlueprint?: () => void;
  onOpenVerify?: () => void;
}

const CHAPTER_KIND_META: Record<
  DemoChapterKind,
  { label: string; color: string; barBg: string }
> = {
  overview: { label: "业务概览", color: "#818cf8", barBg: "rgba(129,140,248,0.28)" },
  trigger: { label: "上游入口", color: "#3b82f6", barBg: "rgba(59,130,246,0.28)" },
  flow: { label: "核心流程", color: "#14b8a6", barBg: "rgba(20,184,166,0.28)" },
  constraint: { label: "约束拦截", color: "#f59e0b", barBg: "rgba(245,158,11,0.32)" },
  fallback: { label: "异常兜底", color: "#ef4444", barBg: "rgba(239,68,68,0.32)" },
  downstream: { label: "下游落点", color: "#10b981", barBg: "rgba(16,185,129,0.28)" },
};

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2] as const;

function formatSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function resolveMediaUrl(sourceUrl: string): string {
  if (
    sourceUrl.startsWith("http://") ||
    sourceUrl.startsWith("https://") ||
    sourceUrl.startsWith("/api/media") ||
    sourceUrl.startsWith("blob:") ||
    sourceUrl.startsWith("data:") ||
    sourceUrl.startsWith("prism://")
  ) {
    return sourceUrl;
  }
  return `/api/media?path=${encodeURIComponent(sourceUrl)}`;
}

function buildRemotionAgentPrompt(feature: Feature): string {
  const { spec } = feature;
  const nodesText = spec.nodes
    .map((n, i) => `  ${i + 1}. [${n.id}] (${n.nodeType}) ${n.label}：${n.summary}`)
    .join("\n");
  const constraintsText = spec.constraints
    .map(
      (c) =>
        `  - [${c.id}] ${c.label}（${c.rule}）→ 兜底：${c.fallbackBehavior ?? c.errorCode ?? "返回错误"}`,
    )
    .join("\n");
  const downstreamText = spec.downstream
    .map((d) => `  - ${d.target} (${d.kind})：${d.operation}`)
    .join("\n");

  return [
    `请为 Prism 需求「${feature.reqCode ? `${feature.reqCode} ` : ""}${feature.title}」制作一段高信息密度的 Remotion 业务流程动画视频（1920x1080, 30fps, 建议 30~45 秒），重点讲清业务目标、上游触发、核心数据流转、约束拦截兜底与下游落点。`,
    "",
    `### 业务上下文`,
    `- featureId: ${feature.id}`,
    `- 业务目标：${spec.summary}`,
    `- 上游触发：${spec.trigger.actor} -> ${spec.trigger.entryPoint}`,
    `- 核心流程节点：\n${nodesText}`,
    `- 业务约束与异常兜底：\n${constraintsText || "  - 无"}`,
    `- 下游落点：\n${downstreamText || "  - 无"}`,
    "",
    `### 交付与回传要求（MCP）`,
    `渲染完 MP4 后，请直接调用 Prism MCP 工具 \`attach_feature_demo\` 回传视频路径及精确的分段章节标记（chapters）：`,
    "```json",
    JSON.stringify(
      {
        featureId: feature.id,
        demo: {
          kind: "video",
          title: `${feature.title} · Remotion 业务动画`,
          sourceUrl: "<渲染产出的本地 MP4 绝对路径或可访问 URL>",
          durationSec: 36,
          chapters: [
            {
              title: "业务目标与上游入口",
              startSec: 0,
              endSec: 8,
              summary: "一句话概括本段核心内容",
              kind: "trigger",
              nodeId: spec.nodes[0]?.id,
            },
          ],
        },
      },
      null,
      2,
    ),
    "```",
  ].join("\n");
}

function buildDefaultChaptersFromSpec(feature: Feature, totalSec = 36): DemoChapter[] {
  const nodes = feature.spec.nodes;
  if (nodes.length === 0) return [];
  const slice = Math.max(4, Math.floor(totalSec / nodes.length));
  return nodes.map((n, idx) => {
    const startSec = idx * slice;
    const endSec = idx === nodes.length - 1 ? Math.max(startSec + 4, totalSec) : (idx + 1) * slice;
    const kind: DemoChapterKind =
      n.nodeType === "trigger"
        ? "trigger"
        : n.nodeType === "gate"
          ? "constraint"
          : n.nodeType === "fallback"
            ? "fallback"
            : n.nodeType === "downstream"
              ? "downstream"
              : "flow";
    const matchedConstraint = feature.spec.constraints.find(
      (c) => c.targetType === "node" && c.targetId === n.id,
    );
    return {
      id: `ch_${idx + 1}`,
      title: n.label,
      startSec,
      endSec,
      summary: n.summary,
      kind,
      nodeId: n.id,
      constraintId: matchedConstraint?.id,
    };
  });
}

/**
 * Deterministic 60fps Canvas stage used ONLY for built-in offline tutorial demos (sourceUrl = prism://demo-*)
 * so users can immediately test interactive segmented scrubbing, hover preview, and single-chapter looping
 * without shipping multi-MB binary video files in the repo.
 */
function SyntheticRemotionStage({
  feature,
  chapters,
  currentTime,
  duration,
  activeChapter,
}: {
  feature: Feature;
  chapters: DemoChapter[];
  currentTime: number;
  duration: number;
  activeChapter: DemoChapter | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const ch = activeChapter ?? chapters[0];
    const meta = ch ? CHAPTER_KIND_META[ch.kind] : CHAPTER_KIND_META.flow;
    const chStart = ch?.startSec ?? 0;
    const chEnd = Math.max(chStart + 1, ch?.endSec ?? duration);
    const localProgress = Math.max(0, Math.min(1, (currentTime - chStart) / (chEnd - chStart)));
    const easeOut = 1 - Math.pow(1 - Math.min(1, localProgress * 3.2), 3);

    // 1. Deep Studio Gradient Background
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, "#0b0f19");
    bgGrad.addColorStop(1, "#111827");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle radial spotlight tinted by chapter kind
    const rad = ctx.createRadialGradient(w * 0.25, h * 0.3, 10, w * 0.25, h * 0.3, w * 0.65);
    rad.addColorStop(0, `${meta.color}28`);
    rad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);

    // Subtle engineering dot grid
    ctx.fillStyle = "rgba(148,163,184,0.10)";
    for (let gx = 32; gx < w; gx += 40) {
      for (let gy = 32; gy < h; gy += 40) {
        ctx.fillRect(gx, gy, 1.5, 1.5);
      }
    }

    // 2. Top-left Remotion Composition Header Pill
    const frame = Math.floor(currentTime * 30);
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(42, 34, 290, 32, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = meta.color;
    ctx.beginPath();
    ctx.arc(60, 50, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillStyle = "#e2e8f0";
    ctx.fillText(`REMOTION DEMO · FRAME ${String(frame).padStart(4, "0")} / ${Math.floor(duration * 30)}`, 74, 55);

    // Top-right Chapter Kind Badge
    ctx.fillStyle = meta.barBg;
    ctx.strokeStyle = meta.color;
    ctx.beginPath();
    ctx.roundRect(w - 178, 34, 136, 32, 8);
    ctx.fill();
    ctx.stroke();
    ctx.font = '600 13px "Inter", sans-serif';
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.fillText(meta.label, w - 110, 55);
    ctx.textAlign = "left";

    // 3. Kinetic Chapter Headline (slides up smoothly on chapter entry)
    const yOffset = (1 - easeOut) * 22;
    ctx.globalAlpha = easeOut;
    ctx.font = '700 34px "Inter", sans-serif';
    ctx.fillStyle = "#f8fafc";
    ctx.fillText(ch?.title ?? feature.title, 44, 134 + yOffset);

    ctx.font = '400 17px "Inter", sans-serif';
    ctx.fillStyle = "#94a3b8";
    const summaryText = ch?.summary || feature.spec.summary;
    ctx.fillText(summaryText.slice(0, 58), 44, 170 + yOffset);
    if (summaryText.length > 58) {
      ctx.fillText(summaryText.slice(58, 116), 44, 196 + yOffset);
    }
    ctx.globalAlpha = 1;

    // 4. Synchronized Animated Flow Pipeline inside Video Frame
    const nodes = feature.spec.nodes.slice(0, 5);
    const activeNodeIdx = Math.max(
      0,
      nodes.findIndex((n) => n.id === ch?.nodeId),
    );
    const railY = 305;
    const leftX = 88;
    const rightX = w - 88;
    const stepX = nodes.length > 1 ? (rightX - leftX) / (nodes.length - 1) : 0;

    // Base rail
    ctx.strokeStyle = "rgba(148,163,184,0.22)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(leftX, railY);
    ctx.lineTo(rightX, railY);
    ctx.stroke();

    // Animated flowing beam
    const targetX = leftX + stepX * activeNodeIdx;
    const prevX = leftX + stepX * Math.max(0, activeNodeIdx - 1);
    const beamEndX = prevX + (targetX - prevX) * Math.min(1, localProgress * 2.2);
    ctx.strokeStyle = meta.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(leftX, railY);
    ctx.lineTo(Math.max(leftX, beamEndX), railY);
    ctx.stroke();

    // Glowing data pulse particle
    const pulseX = prevX + (targetX - prevX) * ((localProgress * 2) % 1);
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = meta.color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(pulseX, railY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    nodes.forEach((n, idx) => {
      const nx = leftX + stepX * idx;
      const isHere = idx === activeNodeIdx;
      const isDone = idx < activeNodeIdx;

      ctx.fillStyle = isHere ? meta.color : isDone ? "#10b981" : "#1e293b";
      ctx.strokeStyle = isHere ? "#ffffff" : isDone ? "#34d399" : "#475569";
      ctx.lineWidth = isHere ? 3 : 2;
      ctx.beginPath();
      ctx.arc(nx, railY, isHere ? 24 : 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 14px "JetBrains Mono", monospace';
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText(String(idx + 1), nx, railY + 5);

      ctx.font = isHere ? '600 14px "Inter", sans-serif' : '400 13px "Inter", sans-serif';
      ctx.fillStyle = isHere ? "#f8fafc" : "#94a3b8";
      const label = n.label.length > 10 ? `${n.label.slice(0, 9)}…` : n.label;
      ctx.fillText(label, nx, railY + 48);
      ctx.textAlign = "left";
    });

    // 5. Bottom Context Callout Strip inside Video Frame
    const linkedConstraint = ch?.constraintId
      ? feature.spec.constraints.find((c) => c.id === ch.constraintId)
      : undefined;
    const linkedNode = ch?.nodeId
      ? feature.spec.nodes.find((n) => n.id === ch.nodeId)
      : undefined;

    ctx.fillStyle = "rgba(15,23,42,0.85)";
    ctx.strokeStyle = `${meta.color}66`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(44, h - 130, w - 88, 92, 12);
    ctx.fill();
    ctx.stroke();

    ctx.font = '600 14px "Inter", sans-serif';
    ctx.fillStyle = meta.color;
    const calloutTitle = linkedConstraint
      ? `规则卡点：${linkedConstraint.label}`
      : linkedNode
        ? `当前环节：${linkedNode.label}（${linkedNode.serviceRef ?? "核心服务"}）`
        : "全链路演示要点";
    ctx.fillText(calloutTitle, 64, h - 96);

    ctx.font = '400 15px "Inter", sans-serif';
    ctx.fillStyle = "#e2e8f0";
    const detail = linkedConstraint
      ? `${linkedConstraint.rule}  →  兜底：${linkedConstraint.fallbackBehavior ?? linkedConstraint.errorCode ?? ""}`
      : linkedNode?.stateTransition
        ? `状态跃迁：${linkedNode.stateTransition.entity}  ${linkedNode.stateTransition.from} → ${linkedNode.stateTransition.to}`
        : linkedNode?.summary ?? feature.spec.summary;
    ctx.fillText(detail.slice(0, 74), 64, h - 62);

    // Chapter local progress bar inside callout
    ctx.fillStyle = "rgba(148,163,184,0.18)";
    ctx.fillRect(64, h - 46, w - 128, 3);
    ctx.fillStyle = meta.color;
    ctx.fillRect(64, h - 46, (w - 128) * localProgress, 3);
  }, [feature, chapters, currentTime, duration, activeChapter]);

  return (
    <canvas
      ref={canvasRef}
      width={960}
      height={540}
      className="w-full h-full object-contain block"
    />
  );
}

export function RemotionDemoPlayer({
  feature,
  preferredStage,
  openEditorNonce = 0,
  onAttachDemo,
  onUploadVideo,
  onJumpToFlowNode,
  onSaveStoryboard,
  onOpenAudit,
  onOpenBlueprint,
  onOpenVerify,
}: RemotionDemoPlayerProps) {
  const demo = feature.spec.demo;
  const isSynthetic = Boolean(demo?.sourceUrl.startsWith("prism://"));
  const hasExternalVideo = Boolean(demo && !isSynthetic);
  const isIframe = demo?.kind === "remotion_url";
  const [stageSource, setStageSource] = useState<"remotion" | "interactive" | "external">(
    preferredStage ?? (hasExternalVideo ? "external" : "remotion"),
  );

  useEffect(() => {
    if (preferredStage) {
      setEditing(false);
      setStageSource(preferredStage);
    }
  }, [preferredStage]);

  useEffect(() => {
    if (openEditorNonce > 0) {
      setEditing(true);
    }
  }, [openEditorNonce]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(demo?.durationSec ?? 36);
  const [speed, setSpeed] = useState<(typeof SPEED_OPTIONS)[number]>(1);
  const [muted, setMuted] = useState(false);
  const [loopChapter, setLoopChapter] = useState(false);
  const [hoverSec, setHoverSec] = useState<number | null>(null);
  const [hoverPct, setHoverPct] = useState(0);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);

  // Editor state
  const [draftKind, setDraftKind] = useState<"video" | "remotion_url">(demo?.kind ?? "video");
  const [draftTitle, setDraftTitle] = useState(demo?.title ?? `${feature.title} · 动画演示`);
  const [draftSourceUrl, setDraftSourceUrl] = useState(demo?.sourceUrl ?? "");
  const [draftDurationSec, setDraftDurationSec] = useState<number>(demo?.durationSec ?? 36);
  const [draftChapters, setDraftChapters] = useState<DemoChapter[]>(demo?.chapters ?? []);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setVideoError(null);
    setEditing(false);
    setStageSource(Boolean(demo && !demo.sourceUrl.startsWith("prism://")) ? "external" : "remotion");
    const maxEnd =
      demo?.chapters.reduce((acc, c) => Math.max(acc, c.endSec), 0) ?? 0;
    setDuration(demo?.durationSec ?? (maxEnd > 0 ? maxEnd : 36));
    setDraftKind(demo?.kind ?? "video");
    setDraftTitle(demo?.title ?? `${feature.title} · 动画演示`);
    setDraftSourceUrl(demo?.sourceUrl ?? "");
    setDraftDurationSec(demo?.durationSec ?? (maxEnd > 0 ? maxEnd : 36));
    setDraftChapters(demo?.chapters ?? []);
  }, [feature.id, demo]);

  const chapters = useMemo(
    () =>
      [...(demo?.chapters ?? [])].sort((a, b) => a.startSec - b.startSec),
    [demo?.chapters],
  );

  const effectiveDuration = useMemo(() => {
    const maxChapterEnd = chapters.reduce((m, c) => Math.max(m, c.endSec), 0);
    return Math.max(1, duration, maxChapterEnd);
  }, [duration, chapters]);

  const activeChapter = useMemo(() => {
    if (chapters.length === 0) return null;
    return (
      chapters.find((c) => currentTime >= c.startSec && currentTime < c.endSec) ??
      (currentTime >= chapters[chapters.length - 1].endSec
        ? chapters[chapters.length - 1]
        : chapters[0])
    );
  }, [chapters, currentTime]);

  const activeChapterIdx = activeChapter
    ? chapters.findIndex((c) => (c.id ?? c.title) === (activeChapter.id ?? activeChapter.title))
    : -1;

  const hoverChapter = useMemo(() => {
    if (hoverSec === null || chapters.length === 0) return null;
    return (
      chapters.find((c) => hoverSec >= c.startSec && hoverSec <= c.endSec) ??
      chapters[chapters.length - 1]
    );
  }, [hoverSec, chapters]);

  // Unified seek helper for both real <video> and synthetic canvas preview
  const seekTo = useCallback(
    (targetSec: number, autoPlay?: boolean) => {
      const clamped = Math.max(0, Math.min(effectiveDuration, targetSec));
      setCurrentTime(clamped);
      if (!isSynthetic && videoRef.current) {
        videoRef.current.currentTime = clamped;
        if (autoPlay) {
          void videoRef.current.play().catch(() => {});
        }
      } else if (autoPlay) {
        setIsPlaying(true);
      }
    },
    [effectiveDuration, isSynthetic],
  );

  const togglePlay = useCallback(() => {
    if (!demo || isIframe) return;
    if (isSynthetic) {
      if (currentTime >= effectiveDuration - 0.1) {
        setCurrentTime(0);
      }
      setIsPlaying((p) => !p);
    } else if (videoRef.current) {
      if (videoRef.current.paused) {
        if (videoRef.current.currentTime >= effectiveDuration - 0.1) {
          videoRef.current.currentTime = 0;
        }
        void videoRef.current.play().catch(() => {});
      } else {
        videoRef.current.pause();
      }
    }
  }, [demo, isIframe, isSynthetic, currentTime, effectiveDuration]);

  // Sync speed & mute to real <video>
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
      videoRef.current.muted = muted;
    }
  }, [speed, muted, demo?.sourceUrl]);

  // 60fps clock for synthetic demo stage (handles single-chapter loop seamlessly)
  useEffect(() => {
    if (!isSynthetic || !isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (nowTs: number) => {
      const dtSec = ((nowTs - lastTs) / 1000) * speed;
      lastTs = nowTs;
      setCurrentTime((prev) => {
        const next = prev + dtSec;
        if (loopChapter && activeChapter && next >= activeChapter.endSec) {
          return activeChapter.startSec;
        }
        if (next >= effectiveDuration) {
          setIsPlaying(false);
          return effectiveDuration;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isSynthetic, isPlaying, speed, loopChapter, activeChapter, effectiveDuration]);

  // Single-chapter loop enforcement for real <video>
  useEffect(() => {
    if (isSynthetic || !loopChapter || !activeChapter || !videoRef.current) return;
    if (currentTime >= activeChapter.endSec - 0.08 && !videoRef.current.paused) {
      videoRef.current.currentTime = activeChapter.startSec;
      setCurrentTime(activeChapter.startSec);
    }
  }, [isSynthetic, loopChapter, activeChapter, currentTime]);

  const jumpChapter = useCallback(
    (delta: -1 | 1) => {
      if (chapters.length === 0) return;
      const nextIdx = Math.max(0, Math.min(chapters.length - 1, activeChapterIdx + delta));
      seekTo(chapters[nextIdx].startSec, isPlaying);
    },
    [chapters, activeChapterIdx, seekTo, isPlaying],
  );

  // Keyboard shortcuts when player is visible and not editing
  useEffect(() => {
    if (!demo || editing || isIframe) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        seekTo(currentTime + 5);
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        seekTo(currentTime - 5);
      } else if (e.key === "[") {
        e.preventDefault();
        jumpChapter(-1);
      } else if (e.key === "]") {
        e.preventDefault();
        jumpChapter(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [demo, editing, isIframe, togglePlay, seekTo, currentTime, jumpChapter]);

  const scrubByClientX = (clientX: number) => {
    const el = progressBarRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    seekTo(ratio * effectiveDuration);
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(buildRemotionAgentPrompt(feature));
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    try {
      const uploaded = await onUploadVideo(file);
      setDraftKind("video");
      setDraftSourceUrl(uploaded.sourceUrl);
      if (!draftTitle.trim()) {
        setDraftTitle(uploaded.fileName.replace(/\.[^.]+$/, ""));
      }
      if (draftChapters.length === 0) {
        setDraftChapters(buildDefaultChaptersFromSpec(feature, draftDurationSec));
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSaveEditor = async () => {
    if (!draftSourceUrl.trim()) return;
    setSaving(true);
    try {
      await onAttachDemo({
        kind: draftKind,
        title: draftTitle.trim() || `${feature.title} · 动画演示`,
        sourceUrl: draftSourceUrl.trim(),
        durationSec: Math.max(1, Number(draftDurationSec) || 36),
        chapters: draftChapters
          .filter((c) => c.title.trim().length > 0)
          .map((c, idx) => ({
            ...c,
            id: c.id || `ch_${idx + 1}`,
            title: c.title.trim(),
            startSec: Math.max(0, Number(c.startSec) || 0),
            endSec: Math.max((Number(c.startSec) || 0) + 1, Number(c.endSec) || 5),
          })),
      });
      setEditing(false);
    setStageSource(Boolean(demo && !demo.sourceUrl.startsWith("prism://")) ? "external" : "remotion");
    } finally {
      setSaving(false);
    }
  };

  const linkedConstraint = activeChapter?.constraintId
    ? feature.spec.constraints.find((c) => c.id === activeChapter.constraintId)
    : undefined;
  const linkedNode = activeChapter?.nodeId
    ? feature.spec.nodes.find((n) => n.id === activeChapter.nodeId)
    : undefined;

  // Pure stage rendering — zero extra nested toolbars (secondary actions live in parent "⋯" menu)
  if (!editing && (stageSource !== "external" || !hasExternalVideo)) {
    return stageSource === "interactive" ? (
      <InteractiveScenarioStage
        feature={feature}
        onJumpToBlueprintNode={onJumpToFlowNode}
      />
    ) : (
      <Suspense
        fallback={
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="max-w-[1080px] w-full aspect-video rounded-2xl border border-[var(--border)] surface-subtle animate-pulse flex items-center justify-center text-xs text-ink-muted font-mono">
              正在加载 Remotion 渲染引擎…
            </div>
          </div>
        }
      >
        <RemotionExplainerPlayer
          feature={feature}
          onJumpToBlueprintNode={onJumpToFlowNode}
          onSaveStoryboard={onSaveStoryboard}
          onOpenAudit={onOpenAudit}
          onOpenBlueprint={onOpenBlueprint}
          onOpenVerify={onOpenVerify}
        />
      </Suspense>
    );
  }

  // Empty State OR Editor Mode
  if (!demo || editing) {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto p-5 surface-canvas">
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-ink m-0 flex items-center gap-2">
                <Clapperboard className="w-4.5 h-4.5" style={{ color: "var(--accent-cobalt)" }} />
                {hasExternalVideo ? "编辑外部动画与进度条分段标记" : "挂载外部 Remotion MP4 / URL"}
              </h2>
              <p className="text-xs text-ink-secondary m-0 mt-1">
                除内置的实时架构动画外，您也可以挂载外部 Agent 渲染的 Remotion MP4 视频或预览页 URL。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyPrompt()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border hover:bg-[var(--bg-subtle)] text-ink cursor-pointer"
                style={{ borderColor: "var(--border-strong)" }}
              >
                {copiedPrompt ? (
                  <>
                    <Check className="w-3.5 h-3.5" style={{ color: "var(--accent-emerald)" }} />
                    已复制制作指令
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
                    复制 Remotion Agent 指令
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setStageSource("remotion");
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium surface-subtle text-ink-secondary cursor-pointer"
              >
                返回 Remotion 视频
              </button>
            </div>
          </div>

          {/* Source & Upload Card */}
          <div className="surface-card rounded-xl p-4 space-y-3.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-3 block">
                <span className="font-medium text-ink-secondary block mb-1">接入类型</span>
                <PrismSelect
                  value={draftKind}
                  ariaLabel="接入类型"
                  onChange={(val) => setDraftKind(val as "video" | "remotion_url")}
                  options={[
                    { value: "video", label: "视频文件 (.mp4 / .webm)" },
                    { value: "remotion_url", label: "Remotion 预览页 URL" },
                  ]}
                />
              </div>

              <label className="sm:col-span-6 block">
                <span className="font-medium text-ink-secondary block mb-1">演示标题</span>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink"
                  style={{ borderColor: "var(--border-strong)" }}
                />
              </label>

              <label className="sm:col-span-3 block">
                <span className="font-medium text-ink-secondary block mb-1">总时长（秒）</span>
                <input
                  type="number"
                  min={1}
                  value={draftDurationSec}
                  onChange={(e) => setDraftDurationSec(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink font-mono"
                  style={{ borderColor: "var(--border-strong)" }}
                />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2">
              <label className="flex-1 block">
                <span className="font-medium text-ink-secondary block mb-1">
                  {draftKind === "video"
                    ? "本地 MP4/WebM 路径或 HTTP 视频地址"
                    : "Remotion Studio / 预览页地址 (http://...)"}
                </span>
                <input
                  type="text"
                  value={draftSourceUrl}
                  onChange={(e) => setDraftSourceUrl(e.target.value)}
                  placeholder={
                    draftKind === "video"
                      ? "例如：D:/remotion-out/coupon-flow.mp4 或 https://.../demo.mp4"
                      : "例如：http://localhost:3000"
                  }
                  className="w-full px-3 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink font-mono"
                  style={{ borderColor: "var(--border-strong)" }}
                />
              </label>

              {draftKind === "video" && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,video/ogg"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleFileUpload(file);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border hover:bg-[var(--bg-subtle)] text-ink font-medium cursor-pointer shrink-0 disabled:opacity-50"
                    style={{ borderColor: "var(--border-strong)" }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploading ? "上传中..." : "选择本地视频"}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Interactive Chapter Markers Editor */}
          <div className="surface-card rounded-xl p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-ink">
                进度条分段标记 ({draftChapters.length} 段)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setDraftChapters(buildDefaultChaptersFromSpec(feature, draftDurationSec))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md surface-subtle text-ink hover:opacity-90 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" style={{ color: "var(--accent-cobalt)" }} />
                  按业务流节点生成分段
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const lastEnd = draftChapters.reduce((m, c) => Math.max(m, c.endSec), 0);
                    setDraftChapters((prev) => [
                      ...prev,
                      {
                        id: `ch_${prev.length + 1}`,
                        title: `分段 ${prev.length + 1}`,
                        startSec: lastEnd,
                        endSec: lastEnd + 8,
                        summary: "",
                        kind: "flow",
                      },
                    ]);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border hover:bg-[var(--bg-subtle)] text-ink cursor-pointer"
                  style={{ borderColor: "var(--border-strong)" }}
                >
                  <Plus className="w-3 h-3" /> 添加分段
                </button>
              </div>
            </div>

            {draftChapters.length === 0 ? (
              <div className="py-6 text-center text-ink-muted rounded-lg border border-dashed" style={{ borderColor: "var(--border-strong)" }}>
                暂未配置进度条分段。点击右上角「按业务流节点生成分段」即可自动生成可交互章节。
              </div>
            ) : (
              <div className="space-y-2">
                {draftChapters.map((ch, idx) => (
                  <div
                    key={ch.id ?? idx}
                    className="rounded-lg p-3 border space-y-2"
                    style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
                  >
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="number"
                        min={0}
                        value={ch.startSec}
                        aria-label="起始秒"
                        onChange={(e) =>
                          setDraftChapters((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, startSec: Number(e.target.value) } : x,
                            ),
                          )
                        }
                        className="col-span-2 px-2 py-1 rounded border bg-[var(--bg-surface)] text-ink font-mono"
                        style={{ borderColor: "var(--border-strong)" }}
                      />
                      <input
                        type="number"
                        min={1}
                        value={ch.endSec}
                        aria-label="结束秒"
                        onChange={(e) =>
                          setDraftChapters((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, endSec: Number(e.target.value) } : x,
                            ),
                          )
                        }
                        className="col-span-2 px-2 py-1 rounded border bg-[var(--bg-surface)] text-ink font-mono"
                        style={{ borderColor: "var(--border-strong)" }}
                      />
                      <PrismSelect
                        value={ch.kind}
                        ariaLabel="分段类型"
                        className="col-span-3"
                        triggerClassName="h-7"
                        onChange={(val) =>
                          setDraftChapters((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, kind: val as DemoChapterKind } : x,
                            ),
                          )
                        }
                        options={(Object.keys(CHAPTER_KIND_META) as DemoChapterKind[]).map((k) => ({
                          value: k,
                          label: CHAPTER_KIND_META[k].label,
                        }))}
                      />
                      <input
                        type="text"
                        value={ch.title}
                        placeholder="这一段讲什么"
                        aria-label="分段标题"
                        onChange={(e) =>
                          setDraftChapters((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)),
                          )
                        }
                        className="col-span-4 px-2.5 py-1 rounded border bg-[var(--bg-surface)] text-ink font-medium"
                        style={{ borderColor: "var(--border-strong)" }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDraftChapters((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="删除分段"
                        className="col-span-1 flex justify-center p-1 text-ink-muted hover:text-[var(--accent-crimson)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={ch.summary ?? ""}
                        placeholder="悬停进度条时展示的一句话要点..."
                        aria-label="分段要点"
                        onChange={(e) =>
                          setDraftChapters((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, summary: e.target.value } : x)),
                          )
                        }
                        className="col-span-8 px-2.5 py-1 rounded border bg-[var(--bg-surface)] text-ink"
                        style={{ borderColor: "var(--border)" }}
                      />
                      <PrismSelect
                        value={ch.nodeId ?? ""}
                        ariaLabel="关联业务流节点"
                        className="col-span-4"
                        triggerClassName="h-7"
                        onChange={(val) =>
                          setDraftChapters((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, nodeId: val || undefined } : x,
                            ),
                          )
                        }
                        options={[
                          { value: "", label: "不关联节点" },
                          ...feature.spec.nodes.map((n) => ({
                            value: n.id,
                            label: `节点：${n.label}`,
                          })),
                        ]}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: "var(--border)" }}>
              {demo && (
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-3.5 py-1.5 rounded-lg surface-subtle text-ink-secondary cursor-pointer"
                >
                  取消
                </button>
              )}
              <button
                type="button"
                disabled={saving || !draftSourceUrl.trim()}
                onClick={() => void handleSaveEditor()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg font-semibold text-white cursor-pointer disabled:opacity-45"
                style={{ background: "var(--accent-cobalt)" }}
              >
                <Film className="w-3.5 h-3.5" />
                {saving ? "保存中..." : "保存并打开播放器"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Active Chaptered Player View (12-col: Left 8 cols Video + Custom Segmented Scrubber, Right 4 cols Chapters & Linked Business Context)
  const resolvedSrc = resolveMediaUrl(demo.sourceUrl);
  const progressPct = Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100));

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 surface-canvas">
      <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT 8 COLS: Video Stage + Custom Interactive Segmented Progress Bar */}
        <div className="lg:col-span-8 space-y-3">
          <div
            className="rounded-2xl overflow-hidden border shadow-sm"
            style={{ background: "#0b0f19", borderColor: "var(--border-strong)" }}
          >
            {/* Stage Viewport (16:9) */}
            <div className="relative aspect-video bg-[#0b0f19] flex items-center justify-center overflow-hidden">
              {isIframe ? (
                <iframe
                  src={resolvedSrc}
                  title={demo.title}
                  className="w-full h-full border-0"
                  allow="autoplay; fullscreen"
                />
              ) : isSynthetic ? (
                <div onClick={togglePlay} className="w-full h-full cursor-pointer">
                  <SyntheticRemotionStage
                    feature={feature}
                    chapters={chapters}
                    currentTime={currentTime}
                    duration={effectiveDuration}
                    activeChapter={activeChapter}
                  />
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    src={resolvedSrc}
                    poster={demo.posterUrl}
                    preload="metadata"
                    playsInline
                    onClick={togglePlay}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0) setDuration(d);
                      setVideoError(null);
                    }}
                    onTimeUpdate={(e) => {
                      setCurrentTime(e.currentTarget.currentTime);
                    }}
                    onEnded={() => setIsPlaying(false)}
                    onError={() =>
                      setVideoError(
                        `无法加载视频源（${demo.sourceUrl}）。请确认本地路径存在或重新选择视频文件。`,
                      )
                    }
                    className="w-full h-full object-contain cursor-pointer"
                  />
                  {videoError && (
                    <div className="absolute inset-0 bg-[#0b0f19]/90 flex flex-col items-center justify-center p-6 text-center text-xs text-slate-300 space-y-2">
                      <Film className="w-8 h-8 text-amber-400" />
                      <div className="font-semibold text-white">视频加载失败</div>
                      <p className="max-w-md text-slate-400 m-0">{videoError}</p>
                      <button
                        type="button"
                        onClick={() => setEditing(true)}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
                      >
                        重新配置视频源
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* Subtle Top Overlay Title when paused */}
              {!isIframe && !isPlaying && activeChapter && (
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label="播放动画演示"
                  className="absolute inset-0 flex items-center justify-center bg-black/15 hover:bg-black/25 transition-colors cursor-pointer group"
                >
                  <span className="w-14 h-14 rounded-full bg-white/95 text-slate-900 flex items-center justify-center shadow-xl group-hover:scale-105 transition-transform">
                    <Play className="w-6 h-6 ml-0.5 fill-current" />
                  </span>
                </button>
              )}
            </div>

            {/* Custom Segmented Interactive Progress Bar & Controls Deck */}
            {!isIframe && (
              <div className="px-4 pt-3 pb-3.5 bg-[#10141f] border-t border-slate-800 space-y-2.5 select-none">
                {/* Interactive Segmented Scrubber with Hover Preview Bubble */}
                <div className="relative pt-2 pb-1">
                  {/* Hover Preview Tooltip */}
                  {hoverSec !== null && (
                    <div
                      className="absolute bottom-full mb-2 -translate-x-1/2 pointer-events-none z-30 rounded-lg px-2.5 py-1.5 border border-slate-700 bg-slate-900/95 shadow-xl text-left min-w-[180px] max-w-[280px]"
                      style={{ left: `${Math.min(86, Math.max(14, hoverPct))}%` }}
                    >
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span className="font-mono font-bold text-white tabular-nums">
                          {formatSec(hoverSec)}
                        </span>
                        {hoverChapter && (
                          <span
                            className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                            style={{
                              background: CHAPTER_KIND_META[hoverChapter.kind].barBg,
                              color: CHAPTER_KIND_META[hoverChapter.kind].color,
                            }}
                          >
                            {CHAPTER_KIND_META[hoverChapter.kind].label}
                          </span>
                        )}
                      </div>
                      {hoverChapter && (
                        <>
                          <div className="text-xs font-semibold text-white mt-0.5 truncate">
                            {hoverChapter.title}
                          </div>
                          {hoverChapter.summary && (
                            <div className="text-[10.5px] text-slate-400 mt-0.5 line-clamp-2 leading-snug">
                              {hoverChapter.summary}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* Multi-Segment Chapter Bar */}
                  <div
                    ref={progressBarRef}
                    role="slider"
                    tabIndex={0}
                    aria-label="动画演示分段进度条"
                    aria-valuemin={0}
                    aria-valuemax={Math.round(effectiveDuration)}
                    aria-valuenow={Math.round(currentTime)}
                    aria-valuetext={`${formatSec(currentTime)} · ${activeChapter?.title ?? ""}`}
                    onPointerMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio = Math.max(
                        0,
                        Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)),
                      );
                      setHoverPct(ratio * 100);
                      setHoverSec(ratio * effectiveDuration);
                    }}
                    onPointerLeave={() => setHoverSec(null)}
                    onPointerDown={(e) => {
                      scrubByClientX(e.clientX);
                      const onMove = (ev: PointerEvent) => scrubByClientX(ev.clientX);
                      const onUp = () => {
                        window.removeEventListener("pointermove", onMove);
                        window.removeEventListener("pointerup", onUp);
                      };
                      window.addEventListener("pointermove", onMove);
                      window.addEventListener("pointerup", onUp);
                    }}
                    className="relative h-5 flex items-center cursor-pointer group"
                  >
                    {chapters.length > 0 ? (
                      <div className="w-full h-2 group-hover:h-2.5 transition-all flex items-stretch gap-[3px]">
                        {chapters.map((ch) => {
                          const segDur = Math.max(0.5, ch.endSec - ch.startSec);
                          const widthPct = (segDur / effectiveDuration) * 100;
                          const meta = CHAPTER_KIND_META[ch.kind];
                          const segFill =
                            currentTime <= ch.startSec
                              ? 0
                              : currentTime >= ch.endSec
                                ? 100
                                : ((currentTime - ch.startSec) / segDur) * 100;
                          const isCurrent = activeChapter && (activeChapter.id ?? activeChapter.title) === (ch.id ?? ch.title);
                          const isHovered = hoverChapter && (hoverChapter.id ?? hoverChapter.title) === (ch.id ?? ch.title);

                          return (
                            <div
                              key={ch.id ?? `${ch.startSec}-${ch.title}`}
                              style={{
                                width: `${widthPct}%`,
                                background: isHovered ? "rgba(255,255,255,0.22)" : meta.barBg,
                                boxShadow:
                                  loopChapter && isCurrent
                                    ? `0 0 0 1.5px ${meta.color}`
                                    : undefined,
                              }}
                              className="relative rounded-full overflow-hidden transition-transform"
                            >
                              <div
                                style={{
                                  width: `${segFill}%`,
                                  background: meta.color,
                                }}
                                className="h-full rounded-full"
                              />
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="w-full h-2 rounded-full bg-slate-700 overflow-hidden">
                        <div
                          style={{ width: `${progressPct}%`, background: "#3b82f6" }}
                          className="h-full"
                        />
                      </div>
                    )}

                    {/* Playhead Thumb */}
                    <div
                      style={{ left: `${progressPct}%` }}
                      className="absolute top-1/2 -translate-y-1/2 -ml-2 w-3.5 h-3.5 rounded-full bg-white border-2 border-blue-500 shadow pointer-events-none"
                    />
                  </div>

                  {/* Direct Clickable Segment Labels Below Progress Bar */}
                  {chapters.length > 0 && (
                    <div className="flex items-stretch gap-[3px] mt-1">
                      {chapters.map((ch) => {
                        const segDur = Math.max(0.5, ch.endSec - ch.startSec);
                        const widthPct = (segDur / effectiveDuration) * 100;
                        const meta = CHAPTER_KIND_META[ch.kind];
                        const isCurrent =
                          activeChapter &&
                          (activeChapter.id ?? activeChapter.title) === (ch.id ?? ch.title);

                        return (
                          <button
                            key={`lbl-${ch.id ?? ch.startSec}`}
                            type="button"
                            onClick={() => seekTo(ch.startSec, true)}
                            style={{
                              width: `${widthPct}%`,
                              color: isCurrent ? "#ffffff" : "#94a3b8",
                              borderBottom: isCurrent ? `2px solid ${meta.color}` : "2px solid transparent",
                            }}
                            className="text-[10.5px] text-left px-1 py-0.5 truncate hover:text-white cursor-pointer"
                            title={`${formatSec(ch.startSec)} - ${formatSec(ch.endSec)} · ${ch.title}`}
                          >
                            {ch.title}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Transport Controls Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => jumpChapter(-1)}
                      disabled={chapters.length === 0 || activeChapterIdx <= 0}
                      aria-label="上一章节"
                      title="上一章节 ([)"
                      className="p-1.5 rounded-md hover:bg-slate-800 text-slate-300 disabled:opacity-35 cursor-pointer"
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={togglePlay}
                      aria-label={isPlaying ? "暂停" : "播放"}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {isPlaying ? "暂停" : "播放"}
                    </button>

                    <button
                      type="button"
                      onClick={() => jumpChapter(1)}
                      disabled={chapters.length === 0 || activeChapterIdx >= chapters.length - 1}
                      aria-label="下一章节"
                      title="下一章节 (])"
                      className="p-1.5 rounded-md hover:bg-slate-800 text-slate-300 disabled:opacity-35 cursor-pointer"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setLoopChapter((v) => !v)}
                      aria-pressed={loopChapter}
                      aria-label="单段循环当前章节"
                      title="单段循环：锁定反复播放当前这一段，方便评审对齐"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer border"
                      style={{
                        background: loopChapter ? "rgba(245,158,11,0.18)" : "transparent",
                        borderColor: loopChapter ? "#f59e0b" : "rgba(148,163,184,0.25)",
                        color: loopChapter ? "#fbbf24" : "#cbd5e1",
                      }}
                    >
                      <Repeat1 className="w-3.5 h-3.5" />
                      单段循环
                    </button>

                    <span className="font-mono text-xs ml-1.5 tabular-nums text-white">
                      {formatSec(currentTime)}
                      <span className="text-slate-500"> / {formatSec(effectiveDuration)}</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {/* Speed Cycle */}
                    <div
                      role="group"
                      aria-label="播放倍速"
                      className="inline-flex rounded-md border border-slate-700 overflow-hidden text-[11px]"
                    >
                      {SPEED_OPTIONS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSpeed(s)}
                          aria-pressed={speed === s}
                          className="px-1.5 py-0.5 font-mono cursor-pointer"
                          style={{
                            background: speed === s ? "rgba(59,130,246,0.28)" : "transparent",
                            color: speed === s ? "#93c5fd" : "#94a3b8",
                          }}
                        >
                          {s}x
                        </button>
                      ))}
                    </div>

                    {!isSynthetic && (
                      <>
                        <button
                          type="button"
                          onClick={() => setMuted((m) => !m)}
                          aria-label={muted ? "取消静音" : "静音"}
                          className="p-1.5 rounded-md hover:bg-slate-800 text-slate-300 cursor-pointer"
                        >
                          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => void videoRef.current?.requestFullscreen?.()}
                          aria-label="全屏播放"
                          className="p-1.5 rounded-md hover:bg-slate-800 text-slate-300 cursor-pointer"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Active Chapter Linked Business Context Strip */}
          {(activeChapter || linkedConstraint || linkedNode) && (
            <section className="surface-card rounded-xl p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {activeChapter && (
                    <span
                      className="text-[10.5px] font-semibold px-2 py-0.5 rounded-md shrink-0"
                      style={{
                        background: CHAPTER_KIND_META[activeChapter.kind].barBg,
                        color: CHAPTER_KIND_META[activeChapter.kind].color,
                      }}
                    >
                      当前片段 · {CHAPTER_KIND_META[activeChapter.kind].label}
                    </span>
                  )}
                  <span className="font-semibold text-ink truncate">
                    {activeChapter?.title ?? demo.title}
                  </span>
                </div>
                {linkedNode && (
                  <button
                    type="button"
                    onClick={() => onJumpToFlowNode(linkedNode.id)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer shrink-0"
                    style={{ color: "var(--accent-cobalt)" }}
                  >
                    <Workflow className="w-3.5 h-3.5" />
                    在业务流中查看「{linkedNode.label}」→
                  </button>
                )}
              </div>

              {activeChapter?.summary && (
                <p className="text-ink-secondary m-0 leading-relaxed">{activeChapter.summary}</p>
              )}

              {linkedConstraint && (
                <div
                  className="rounded-lg px-3 py-2 border text-[11.5px] leading-relaxed"
                  style={{
                    background: "color-mix(in oklab, var(--accent-amber) 8%, var(--bg-canvas))",
                    borderColor: "color-mix(in oklab, var(--accent-amber) 35%, var(--border))",
                  }}
                >
                  <strong className="text-ink">关联约束（{linkedConstraint.label}）：</strong>
                  <span className="text-ink-secondary">{linkedConstraint.rule}</span>
                  {linkedConstraint.fallbackBehavior && (
                    <span className="text-ink-secondary">
                      {" "}
                      → 兜底：{linkedConstraint.fallbackBehavior}
                    </span>
                  )}
                </div>
              )}
            </section>
          )}
        </div>

        {/* RIGHT 4 COLS: Synchronized Chapter Outline & Management */}
        <aside className="lg:col-span-4 space-y-3">
          <div className="surface-card rounded-xl overflow-hidden">
            <div
              className="px-4 py-3 border-b flex items-center justify-between gap-2"
              style={{ borderColor: "var(--border)" }}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink truncate">{demo.title}</div>
                <div className="text-[11px] text-ink-muted mt-0.5">
                  共 {chapters.length} 个可交互分段 · 点击即跳播
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  aria-label="编辑动画演示与分段"
                  title="编辑分段或更换视频"
                  className="p-1.5 rounded-md hover:bg-[var(--bg-subtle)] text-ink-secondary hover:text-ink cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <InlineDeleteButton
                  compact
                  onConfirm={() => onAttachDemo(null)}
                  ariaLabel="移除当前动画演示"
                  confirmLabel="确认移除"
                />
              </div>
            </div>

            <div className="divide-y max-h-[460px] overflow-y-auto" style={{ borderColor: "var(--border)" }}>
              {chapters.length === 0 ? (
                <div className="p-5 text-center text-xs text-ink-muted space-y-2">
                  <div>暂未添加进度条分段标记</div>
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="px-3 py-1 rounded-md surface-subtle text-ink font-medium cursor-pointer"
                  >
                    添加分段标记
                  </button>
                </div>
              ) : (
                chapters.map((ch, idx) => {
                  const isCurrent =
                    activeChapter &&
                    (activeChapter.id ?? activeChapter.title) === (ch.id ?? ch.title);
                  const meta = CHAPTER_KIND_META[ch.kind];
                  return (
                    <button
                      key={ch.id ?? idx}
                      type="button"
                      onClick={() => seekTo(ch.startSec, true)}
                      aria-current={isCurrent ? "true" : undefined}
                      className="w-full text-left px-4 py-3 transition-colors cursor-pointer hover:bg-[var(--bg-subtle)]/60 flex items-start gap-2.5"
                      style={{
                        background: isCurrent
                          ? "color-mix(in oklab, var(--accent-cobalt) 8%, var(--bg-surface))"
                          : "transparent",
                        borderLeft: `3px solid ${isCurrent ? meta.color : "transparent"}`,
                      }}
                    >
                      <span
                        className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded shrink-0 mt-0.5 tabular-nums"
                        style={{
                          background: isCurrent ? meta.barBg : "var(--bg-canvas)",
                          color: isCurrent ? meta.color : "var(--ink-muted)",
                        }}
                      >
                        {formatSec(ch.startSec)}
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`text-xs truncate ${
                              isCurrent ? "font-semibold text-ink" : "font-medium text-ink-secondary"
                            }`}
                          >
                            {ch.title}
                          </span>
                          <span
                            className="text-[10px] font-medium px-1.5 py-0.5 rounded shrink-0"
                            style={{ background: meta.barBg, color: meta.color }}
                          >
                            {meta.label}
                          </span>
                        </div>
                        {ch.summary && (
                          <p className="text-[11px] text-ink-muted m-0 line-clamp-2 leading-snug">
                            {ch.summary}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div
              className="px-4 py-2.5 border-t flex items-center justify-between gap-2 text-[11px]"
              style={{ borderColor: "var(--border)", background: "var(--bg-canvas)" }}
            >
              <button
                type="button"
                onClick={() => void handleCopyPrompt()}
                className="inline-flex items-center gap-1 font-medium text-ink-secondary hover:text-ink cursor-pointer"
              >
                {copiedPrompt ? (
                  <>
                    <Check className="w-3.5 h-3.5" style={{ color: "var(--accent-emerald)" }} />
                    已复制 Agent 指令
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    复制 Remotion 指令
                  </>
                )}
              </button>

              {isIframe && (
                <a
                  href={resolvedSrc}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium hover:underline"
                  style={{ color: "var(--accent-cobalt)" }}
                >
                  新窗口打开 <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
