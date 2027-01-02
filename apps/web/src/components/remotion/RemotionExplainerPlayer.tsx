import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Player, type PlayerRef } from "@remotion/player";
import { toast } from "sonner";
import {
  CheckCircle2,
  Code2,
  Download,
  FileCode2,
  FileText,
  Layers,
  Maximize2,
  Moon,
  Pause,
  Play,
  Repeat1,
  RotateCcw,
  ShieldCheck,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sun,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  deriveEngineeringBlueprint,
  type Feature,
  type StoryboardScene,
} from "@prism/core";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import {
  EXPLAINER_FPS,
  EXPLAINER_HEIGHT,
  EXPLAINER_WIDTH,
  FeatureExplainerVideo,
  buildExplainerActs,
  getExplainerTotalFrames,
  resolveExplainerStoryboard,
  type StageTheme,
} from "./ExplainerComposition";
import { prismSoundEngine } from "./soundEngine";
import { StoryboardInspectorSheet } from "./StoryboardInspectorSheet";
import {
  downloadNarrationScript,
  downloadStoryboardJson,
  recordStageToWebm,
} from "./exportUtils";

interface RemotionExplainerPlayerProps {
  feature: Feature;
  onJumpToBlueprintNode?: (nodeId: string) => void;
  onSaveStoryboard?: (storyboard: StoryboardScene[]) => Promise<void>;
  onOpenAudit?: () => void;
  onOpenBlueprint?: () => void;
  onOpenVerify?: () => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.5, 2] as const;
const LS_SFX_ENABLED = "prism.remotion.sfx.v1";

function readSfxPref(): boolean {
  try {
    const raw = localStorage.getItem(LS_SFX_ENABLED);
    return raw === null ? true : raw === "1";
  } catch {
    return true;
  }
}

function formatTime(frames: number, fps: number): string {
  const totalSec = Math.max(0, frames / fps);
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function RemotionExplainerPlayer({
  feature,
  onJumpToBlueprintNode,
  onSaveStoryboard,
  onOpenAudit,
  onOpenBlueprint,
  onOpenVerify,
}: RemotionExplainerPlayerProps) {
  const playerRef = useRef<PlayerRef>(null);
  const scrubberRef = useRef<HTMLDivElement>(null);
  const stageFrameRef = useRef<HTMLDivElement>(null);
  const prevActIdxRef = useRef<number>(0);

  const [draftScenes, setDraftScenes] = useState<StoryboardScene[] | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [savingStoryboard, setSavingStoryboard] = useState(false);
  const [recording, setRecording] = useState(false);

  const [sfxEnabled, setSfxEnabled] = useState<boolean>(readSfxPref);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState<(typeof SPEED_OPTIONS)[number]>(1);
  const [loopAct, setLoopAct] = useState(false);
  const [stageTheme, setStageTheme] = useState<StageTheme>("cinema");

  const resolvedScenes = useMemo(
    () => resolveExplainerStoryboard(feature, draftScenes),
    [feature, draftScenes],
  );
  const acts = useMemo(
    () => buildExplainerActs(feature, draftScenes),
    [feature, draftScenes],
  );
  const totalFrames = useMemo(
    () => getExplainerTotalFrames(feature, draftScenes),
    [feature, draftScenes],
  );
  const blueprint = useMemo(
    () => deriveEngineeringBlueprint(feature.spec),
    [feature.spec],
  );

  const activeActIndex = useMemo(() => {
    const idx = acts.findIndex(
      (a) => currentFrame >= a.startFrame && currentFrame < a.startFrame + a.durationInFrames,
    );
    return idx >= 0 ? idx : Math.max(0, acts.length - 1);
  }, [acts, currentFrame]);

  const activeAct = acts[activeActIndex] ?? acts[0];

  // Reset playback & local draft when switching feature
  useEffect(() => {
    setDraftScenes(null);
    setCurrentFrame(0);
    setLoopAct(false);
    prevActIdxRef.current = 0;
    playerRef.current?.seekTo(0);
    playerRef.current?.play();
  }, [feature.id]);

  // Subtle Web Audio micro-SFX on act boundaries
  useEffect(() => {
    const prev = prevActIdxRef.current;
    prevActIdxRef.current = activeActIndex;
    if (!sfxEnabled || !isPlaying || recording || prev === activeActIndex) return;
    const sc = resolvedScenes[activeActIndex];
    if (!sc) return;
    if (sc.sceneType === "outcome_scorecard") {
      prismSoundEngine.play("commit_chime");
    } else if (sc.sceneType === "gate_filter") {
      prismSoundEngine.play("guard_reject");
    } else {
      prismSoundEngine.play("act_transition");
    }
  }, [activeActIndex, sfxEnabled, isPlaying, recording, resolvedScenes]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;

    const onFrameUpdate = (e: { detail: { frame: number } }) => {
      const f = e.detail.frame;
      setCurrentFrame(f);
      if (loopAct && activeAct) {
        const actEnd = activeAct.startFrame + activeAct.durationInFrames - 2;
        if (f >= actEnd) {
          player.seekTo(activeAct.startFrame);
        }
      }
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);

    player.addEventListener("frameupdate", onFrameUpdate);
    player.addEventListener("play", onPlay);
    player.addEventListener("pause", onPause);
    return () => {
      player.removeEventListener("frameupdate", onFrameUpdate);
      player.removeEventListener("play", onPlay);
      player.removeEventListener("pause", onPause);
    };
  }, [loopAct, activeAct]);

  const seekToFrame = useCallback(
    (target: number) => {
      const clamped = Math.max(0, Math.min(totalFrames - 1, Math.round(target)));
      playerRef.current?.seekTo(clamped);
      setCurrentFrame(clamped);
    },
    [totalFrames],
  );

  const togglePlay = useCallback(() => {
    prismSoundEngine.unlock();
    const player = playerRef.current;
    if (!player) return;
    if (isPlaying) player.pause();
    else player.play();
  }, [isPlaying]);

  const jumpAct = useCallback(
    (delta: -1 | 1) => {
      prismSoundEngine.unlock();
      const nextIdx = Math.max(0, Math.min(acts.length - 1, activeActIndex + delta));
      const target = acts[nextIdx];
      if (target) seekToFrame(target.startFrame);
    },
    [acts, activeActIndex, seekToFrame],
  );

  useEffect(() => {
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
      if (inspectorOpen) return;
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        seekToFrame(currentFrame + EXPLAINER_FPS * 2);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        seekToFrame(currentFrame - EXPLAINER_FPS * 2);
      } else if (e.key === "[") {
        e.preventDefault();
        jumpAct(-1);
      } else if (e.key === "]") {
        e.preventDefault();
        jumpAct(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [togglePlay, seekToFrame, currentFrame, jumpAct, inspectorOpen]);

  const handleScrub = (clientX: number) => {
    prismSoundEngine.unlock();
    const el = scrubberRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    seekToFrame(ratio * (totalFrames - 1));
  };

  const toggleSfx = () => {
    const next = !sfxEnabled;
    setSfxEnabled(next);
    try {
      localStorage.setItem(LS_SFX_ENABLED, next ? "1" : "0");
    } catch {
      // ignore
    }
    if (next) {
      prismSoundEngine.unlock();
      prismSoundEngine.play("act_transition");
      toast.info("微音效已开启");
    } else {
      toast.info("微音效已静音");
    }
  };

  const handleRecordWebm = async () => {
    const player = playerRef.current;
    const stageEl = stageFrameRef.current;
    if (!player || !stageEl || recording) return;
    setRecording(true);
    try {
      await recordStageToWebm({
        stageEl,
        player,
        totalFrames,
        feature,
        onStatus: (msg) => toast.info(msg),
      });
      toast.success("演示视频 (.webm) 已录制完成并开始下载");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "录制已取消";
      if (!msg.toLowerCase().includes("abort") && !msg.toLowerCase().includes("denied")) {
        toast.error(`视频录制未完成：${msg}`);
      }
    } finally {
      setRecording(false);
    }
  };

  const handleSaveStoryboard = async () => {
    if (!draftScenes || !onSaveStoryboard) return;
    setSavingStoryboard(true);
    try {
      await onSaveStoryboard(draftScenes);
      setDraftScenes(null);
      toast.success("分镜修改已保存到当前需求");
      setInspectorOpen(false);
    } finally {
      setSavingStoryboard(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col overflow-y-auto px-6 pb-8 pt-2 min-h-0">
      <div className="max-w-[1080px] w-full mx-auto flex flex-col gap-5">
        {/* Stitch Variant 1 (M3 Light) × Variant 3 (Linear Dark) Unified Media Shell */}
        <div className="prism-media-shell rounded-[24px] p-3.5 sm:p-4 space-y-3.5">
          {/* Framed 16:9 Cinema / Paper Keynote Stage */}
          <div
            ref={stageFrameRef}
            className="relative rounded-2xl overflow-hidden border transition-all"
            style={{
              background: stageTheme === "paper" ? "#f8fafc" : "#060913",
              borderColor: recording ? "var(--accent-crimson)" : "var(--border-strong)",
            }}
          >
            {recording && (
              <div className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold text-white bg-red-600/90 shadow-md pointer-events-none">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                REC · 录制中
              </div>
            )}
            <div
              className="relative w-full aspect-video"
              style={{ background: stageTheme === "paper" ? "#f8fafc" : "#060913" }}
            >
              <Player
                ref={playerRef}
                component={FeatureExplainerVideo}
                inputProps={{
                  feature,
                  stageTheme,
                  storyboardOverride: draftScenes,
                }}
                durationInFrames={totalFrames}
                fps={EXPLAINER_FPS}
                compositionWidth={EXPLAINER_WIDTH}
                compositionHeight={EXPLAINER_HEIGHT}
                playbackRate={recording ? 1 : speed}
                autoPlay
                loop={!recording}
                clickToPlay
                style={{ width: "100%", height: "100%" }}
              />
            </div>
          </div>

          {/* Segmented Chapter Scrubber */}
          <div
            ref={scrubberRef}
            onClick={(e) => handleScrub(e.clientX)}
            role="slider"
            tabIndex={0}
            aria-label="教学视频分幕进度条"
            aria-valuemin={0}
            aria-valuemax={totalFrames}
            aria-valuenow={currentFrame}
            className="flex items-start gap-2.5 px-1 cursor-pointer select-none"
          >
            {acts.map((act, idx) => {
              const endFrame = act.startFrame + act.durationInFrames;
              const fillPct =
                currentFrame >= endFrame
                  ? 100
                  : currentFrame <= act.startFrame
                    ? 0
                    : ((currentFrame - act.startFrame) / act.durationInFrames) * 100;
              const isHere = idx === activeActIndex;
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    prismSoundEngine.unlock();
                    seekToFrame(act.startFrame);
                    playerRef.current?.play();
                  }}
                  style={{ flex: act.durationInFrames }}
                  title={`${act.code}. ${act.title} — ${act.caption}`}
                  className="text-left space-y-1.5 min-w-0 cursor-pointer group"
                >
                  <div
                    className="h-1.5 rounded-full overflow-hidden transition-all group-hover:h-2"
                    style={{ background: "var(--surface-highest)" }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${fillPct}%`, background: act.color }}
                    />
                  </div>
                  <div
                    className={`text-[11px] truncate transition-colors ${
                      isHere ? "font-semibold" : "text-ink-muted group-hover:text-ink-secondary"
                    }`}
                    style={isHere ? { color: "var(--accent-cobalt)" } : undefined}
                  >
                    {act.code}. {act.title}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Single Quiet Transport Bar with Vibrant Cobalt Play Capsule */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 text-xs px-3 py-2 rounded-2xl border"
            style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
          >
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? "暂停" : "播放"}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full font-semibold text-white cursor-pointer transition-opacity hover:opacity-92"
                style={{
                  background: "var(--accent-cobalt)",
                  boxShadow: "0 6px 18px -6px color-mix(in srgb, var(--accent-cobalt) 65%, transparent)",
                }}
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? "暂停" : "播放"}</span>
              </button>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label="上一幕"
                    onClick={() => jumpAct(-1)}
                    className="p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>上一幕 ([)</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label="下一幕"
                    onClick={() => jumpAct(1)}
                    className="p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>下一幕 (])</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label="重播"
                    onClick={() => {
                      prismSoundEngine.unlock();
                      seekToFrame(0);
                      playerRef.current?.play();
                    }}
                    className="p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>从头重播</TooltipContent>
              </Tooltip>

              <button
                type="button"
                onClick={() => setLoopAct((v) => !v)}
                aria-pressed={loopAct}
                title="仅循环当前分幕"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] cursor-pointer transition-colors"
                style={{
                  background: loopAct ? "var(--primary-container)" : "transparent",
                  color: loopAct ? "var(--on-primary-container)" : "var(--ink-secondary)",
                }}
              >
                <Repeat1 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">单幕循环</span>
              </button>

              <span className="ml-1.5 font-mono text-[11px] text-ink-muted tabular-nums">
                {formatTime(currentFrame, EXPLAINER_FPS)} / {formatTime(totalFrames, EXPLAINER_FPS)}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={sfxEnabled ? "静音微音效" : "开启微音效"}
                    onClick={toggleSfx}
                    className="p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    {sfxEnabled ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5 opacity-60" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent>{sfxEnabled ? "微音效已开启（点击静音）" : "微音效已静音（点击开启）"}</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={stageTheme === "cinema" ? "切换浅色演示稿皮肤" : "切换暗夜影院皮肤"}
                    onClick={() =>
                      setStageTheme((t) => (t === "cinema" ? "paper" : "cinema"))
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer whitespace-nowrap"
                  >
                    {stageTheme === "cinema" ? (
                      <Sun className="w-3.5 h-3.5" />
                    ) : (
                      <Moon className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden lg:inline">
                      {stageTheme === "cinema" ? "浅色幕布" : "暗夜影院"}
                    </span>
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  {stageTheme === "cinema"
                    ? "切换为亮色演示稿幕布（适合浅色模式或 PRD 截图）"
                    : "切换为暗夜影院幕布（高对比度聚焦讲解）"}
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = (SPEED_OPTIONS.indexOf(speed) + 1) % SPEED_OPTIONS.length;
                      setSpeed(SPEED_OPTIONS[nextIdx]);
                    }}
                    className="px-2 py-1 rounded-lg font-mono text-[11px] text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer tabular-nums"
                  >
                    {speed}x
                  </button>
                </TooltipTrigger>
                <TooltipContent>切换播放倍速</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label="分镜微调台"
                    onClick={() => setInspectorOpen(true)}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer whitespace-nowrap"
                    style={
                      draftScenes
                        ? {
                            background: "var(--primary-container)",
                            color: "var(--on-primary-container)",
                          }
                        : undefined
                    }
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      {draftScenes ? "分镜未保存" : "微调"}
                    </span>
                  </button>
                </TooltipTrigger>
                <TooltipContent>打开分镜微调抽屉（调整字幕、时长与顺序）</TooltipContent>
              </Tooltip>

              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label="导出视频与分镜"
                        disabled={recording}
                        className="p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer disabled:opacity-45"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent>导出视频或分镜评审稿</TooltipContent>
                </Tooltip>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>导出演示成果</DropdownMenuLabel>
                  <DropdownMenuItem
                    disabled={recording}
                    onSelect={() => void handleRecordWebm()}
                  >
                    <Video className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
                    <span>{recording ? "录制进行中…" : "录制导出视频 (.webm)"}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => {
                      downloadNarrationScript(feature, resolvedScenes, acts);
                      toast.success("已导出逐幕评审讲解稿 (.md)");
                    }}
                  >
                    <FileText className="w-3.5 h-3.5 text-ink-secondary" />
                    <span>导出逐幕评审稿 (.md)</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      downloadStoryboardJson(feature, resolvedScenes);
                      toast.success("已导出 Remotion 分镜包 (.json)");
                    }}
                  >
                    <FileCode2 className="w-3.5 h-3.5 text-ink-secondary" />
                    <span>导出 Remotion 分镜 JSON</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {activeAct?.nodeId && onJumpToBlueprintNode && (
                <button
                  type="button"
                  onClick={() => onJumpToBlueprintNode(activeAct.nodeId!)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
                  <span className="hidden md:inline">查看本幕契约</span>
                </button>
              )}

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label="全屏"
                    onClick={() => playerRef.current?.requestFullscreen()}
                    className="p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>全屏观看</TooltipContent>
              </Tooltip>
            </div>
          </div>
        </div>

        {/* Stitch 3-Column Tonal Bento Engineering Highlights Strip (Inviting Exploration Doors) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <button
            type="button"
            onClick={() => onOpenAudit?.()}
            className="prism-bento-card rounded-2xl p-4 text-left flex items-start gap-3 cursor-pointer group"
          >
            <span
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5"
              style={{
                background: "var(--primary-container)",
                color: "var(--on-primary-container)",
              }}
            >
              <ShieldCheck className="w-4 h-4" />
            </span>
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-semibold text-ink truncate group-hover:text-[var(--accent-cobalt)] transition-colors">
                核心不变量 · {feature.spec.invariants.length} 条红线
              </div>
              <p className="text-[11.5px] text-ink-secondary m-0 line-clamp-2 leading-relaxed">
                {feature.spec.invariants[0]?.statement || "点击打开体检抽屉补充核心业务不变量与边界"}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenBlueprint?.()}
            className="prism-bento-card rounded-2xl p-4 text-left flex items-start gap-3 cursor-pointer group"
          >
            <span
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5"
              style={{
                background: "var(--primary-container)",
                color: "var(--on-primary-container)",
              }}
            >
              <Code2 className="w-4 h-4" />
            </span>
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-semibold text-ink font-mono truncate group-hover:text-[var(--accent-cobalt)] transition-colors">
                {feature.spec.trigger.entryPoint}
              </div>
              <p className="text-[11.5px] text-ink-secondary m-0 line-clamp-2 leading-relaxed">
                {blueprint.apiContracts.length + blueprint.storageContracts.length > 0
                  ? `含 ${blueprint.apiContracts.length} 个接口契约、${blueprint.storageContracts.length} 项存储规范与数据血缘`
                  : `${feature.spec.constraints.length} 项约束卡点 · ${feature.spec.downstream.length} 处下游落点`}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenVerify?.()}
            className="prism-bento-card rounded-2xl p-4 text-left flex items-start gap-3 cursor-pointer group"
          >
            <span
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5"
              style={{
                background: "var(--success-container)",
                color: "var(--on-success-container)",
              }}
            >
              <CheckCircle2 className="w-4 h-4" />
            </span>
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-semibold text-ink truncate group-hover:text-[var(--accent-emerald)] transition-colors">
                可执行验收 · {blueprint.scenarios.length} 个场景就绪
              </div>
              <p className="text-[11.5px] text-ink-secondary m-0 line-clamp-2 leading-relaxed">
                覆盖主流程与异常兜底 Given/When/Then 断言，点击前往同步验证点与 Agent 证据槽
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Right-Side Storyboard Inspector Sheet */}
      <StoryboardInspectorSheet
        open={inspectorOpen}
        onOpenChange={setInspectorOpen}
        scenes={resolvedScenes}
        activeActIndex={activeActIndex}
        dirty={Boolean(draftScenes)}
        saving={savingStoryboard}
        onChangeScenes={(next) => setDraftScenes(next)}
        onJumpToAct={(idx) => {
          const act = acts[idx];
          if (act) {
            seekToFrame(act.startFrame);
            playerRef.current?.play();
          }
        }}
        onResetToAuto={() => {
          setDraftScenes(null);
          toast.info("已恢复为需求当前分镜");
        }}
        onSave={handleSaveStoryboard}
      />
    </div>
  );
}
