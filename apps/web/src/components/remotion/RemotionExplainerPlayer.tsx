import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Player, type PlayerRef } from "@remotion/player";
import {
  Layers,
  Maximize2,
  Pause,
  Play,
  Repeat1,
  RotateCcw,
  SkipBack,
  SkipForward,
} from "lucide-react";
import type { Feature } from "@prism/core";
import {
  EXPLAINER_FPS,
  EXPLAINER_HEIGHT,
  EXPLAINER_WIDTH,
  FeatureExplainerVideo,
  buildExplainerActs,
  getExplainerTotalFrames,
} from "./ExplainerComposition";

interface RemotionExplainerPlayerProps {
  feature: Feature;
  onJumpToBlueprintNode?: (nodeId: string) => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.5, 2] as const;

function formatTime(frames: number, fps: number): string {
  const totalSec = Math.max(0, frames / fps);
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function RemotionExplainerPlayer({
  feature,
  onJumpToBlueprintNode,
}: RemotionExplainerPlayerProps) {
  const playerRef = useRef<PlayerRef>(null);
  const scrubberRef = useRef<HTMLDivElement>(null);

  const acts = useMemo(() => buildExplainerActs(feature), [feature]);
  const totalFrames = useMemo(() => getExplainerTotalFrames(feature), [feature]);

  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState<(typeof SPEED_OPTIONS)[number]>(1);
  const [loopAct, setLoopAct] = useState(false);

  const activeActIndex = useMemo(() => {
    const idx = acts.findIndex(
      (a) => currentFrame >= a.startFrame && currentFrame < a.startFrame + a.durationInFrames,
    );
    return idx >= 0 ? idx : Math.max(0, acts.length - 1);
  }, [acts, currentFrame]);

  const activeAct = acts[activeActIndex] ?? acts[0];

  useEffect(() => {
    setCurrentFrame(0);
    setLoopAct(false);
    playerRef.current?.seekTo(0);
    playerRef.current?.play();
  }, [feature.id]);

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
    const player = playerRef.current;
    if (!player) return;
    if (isPlaying) player.pause();
    else player.play();
  }, [isPlaying]);

  const jumpAct = useCallback(
    (delta: -1 | 1) => {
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
  }, [togglePlay, seekToFrame, currentFrame, jumpAct]);

  const handleScrub = (clientX: number) => {
    const el = scrubberRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    seekToFrame(ratio * (totalFrames - 1));
  };

  return (
    <div className="flex-1 flex flex-col overflow-y-auto px-6 pb-8 pt-1 min-h-0">
      <div className="max-w-[1080px] w-full mx-auto flex flex-col gap-3">
        {/* Clean Framed 16:9 Cinema Stage — zero top pill clutter */}
        <div
          className="rounded-2xl overflow-hidden border transition-shadow"
          style={{
            background: "#060913",
            borderColor: "var(--border-strong)",
            boxShadow: "0 20px 50px -24px rgb(0 0 0 / 0.28)",
          }}
        >
          <div className="relative w-full aspect-video bg-[#060913]">
            <Player
              ref={playerRef}
              component={FeatureExplainerVideo}
              inputProps={{ feature }}
              durationInFrames={totalFrames}
              fps={EXPLAINER_FPS}
              compositionWidth={EXPLAINER_WIDTH}
              compositionHeight={EXPLAINER_HEIGHT}
              playbackRate={speed}
              autoPlay
              loop
              clickToPlay
              style={{ width: "100%", height: "100%" }}
            />
          </div>
        </div>

        {/* Calm Theme-Adaptive Single-Row Control Surface (Apple / Google breathing room) */}
        <div className="px-1 space-y-2.5">
          {/* Interactive 5-Act Segmented Progress Track */}
          <div
            ref={scrubberRef}
            onClick={(e) => handleScrub(e.clientX)}
            role="slider"
            tabIndex={0}
            aria-label="教学视频分幕进度条"
            aria-valuemin={0}
            aria-valuemax={totalFrames}
            aria-valuenow={currentFrame}
            className="flex items-start gap-2 cursor-pointer select-none"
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
                      isHere ? "font-semibold text-ink" : "text-ink-muted group-hover:text-ink-secondary"
                    }`}
                  >
                    {act.code}. {act.title}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Single Quiet Transport Row */}
          <div className="flex items-center justify-between gap-3 text-xs pt-0.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? "暂停" : "播放"}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium cursor-pointer transition-colors"
                style={{
                  background: "var(--surface-highest)",
                  color: "var(--ink-primary)",
                }}
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? "暂停" : "播放"}</span>
              </button>

              <button
                type="button"
                aria-label="上一幕"
                title="上一幕 ([)"
                onClick={() => jumpAct(-1)}
                className="p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                aria-label="下一幕"
                title="下一幕 (])"
                onClick={() => jumpAct(1)}
                className="p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                aria-label="重播"
                title="从头重播"
                onClick={() => {
                  seekToFrame(0);
                  playerRef.current?.play();
                }}
                className="p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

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

              <span className="ml-2 font-mono text-[11px] text-ink-muted tabular-nums">
                {formatTime(currentFrame, EXPLAINER_FPS)} / {formatTime(totalFrames, EXPLAINER_FPS)}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const nextIdx = (SPEED_OPTIONS.indexOf(speed) + 1) % SPEED_OPTIONS.length;
                  setSpeed(SPEED_OPTIONS[nextIdx]);
                }}
                title="点击切换倍速"
                className="px-2 py-1 rounded-lg font-mono text-[11px] text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer tabular-nums"
              >
                {speed}x
              </button>

              {activeAct?.nodeId && onJumpToBlueprintNode && (
                <button
                  type="button"
                  onClick={() => onJumpToBlueprintNode(activeAct.nodeId!)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
                  <span>查看本幕契约</span>
                </button>
              )}

              <button
                type="button"
                aria-label="全屏"
                title="全屏观看"
                onClick={() => playerRef.current?.requestFullscreen()}
                className="p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
