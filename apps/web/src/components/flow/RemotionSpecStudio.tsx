import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  Cpu,
  Database,
  Edit3,
  Film,
  GitFork,
  Network,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Zap,
} from "lucide-react";
import {
  buildDefaultPlaybackSteps,
  type Feature,
  type NodeProgressStatus,
  type PayloadDiffEntry,
  type PlaybackStep,
  type SpecConstraint,
  type SpecNode,
} from "@prism/core";
import { FlowCanvas } from "./FlowCanvas";

interface RemotionSpecStudioProps {
  feature: Feature;
  focusedNodeId: string | null;
  nodeProgress?: Record<string, NodeProgressStatus>;
  onEditSpec: () => void;
  onDeriveTasks: (contractFirst: boolean) => Promise<void>;
}

interface CumulativePayloadRow {
  field: string;
  value: unknown;
  prevValue?: unknown;
  op: "unchanged" | "add" | "modify" | "remove";
  note?: string;
}

function formatTimecode(ms: number): string {
  const clamped = Math.max(0, ms);
  const secs = Math.floor(clamped / 1000);
  const tenths = Math.floor((clamped % 1000) / 100);
  const mins = Math.floor(secs / 60);
  const remSecs = secs % 60;
  return `${String(mins).padStart(2, "0")}:${String(remSecs).padStart(2, "0")}.${tenths}`;
}

/**
 * Computes the live cumulative JSON Data Carrier up to the active step,
 * highlighting fields added, modified, or removed in the current frame.
 */
function computeCumulativePayload(
  feature: Feature,
  steps: PlaybackStep[],
  activeStepIdx: number,
): CumulativePayloadRow[] {
  const spec = feature.spec;
  const nodeMap = new Map(spec.nodes.map((n) => [n.id, n]));
  const edgeMap = new Map(spec.edges.map((e) => [e.id, e]));

  const state = new Map<string, unknown>();
  for (const [k, v] of Object.entries(spec.trigger.initialPayload ?? {})) {
    state.set(k, v);
  }

  // Apply diffs for prior steps silently
  const collectStepDiffs = (step: PlaybackStep): PayloadDiffEntry[] => {
    const out: PayloadDiffEntry[] = [];
    for (const eid of step.activeEdgeIds) {
      const edge = edgeMap.get(eid);
      if (edge) out.push(...edge.payloadDiff);
    }
    const targetNodeId = step.activeNodeIds[step.activeNodeIds.length - 1];
    const targetNode = targetNodeId ? nodeMap.get(targetNodeId) : undefined;
    if (targetNode) {
      for (const d of targetNode.payloadDiff) {
        if (!out.some((x) => x.field === d.field)) {
          out.push(d);
        }
      }
    }
    return out;
  };

  for (let i = 0; i < activeStepIdx; i++) {
    const step = steps[i];
    if (!step) continue;
    for (const d of collectStepDiffs(step)) {
      if (d.op === "remove") {
        state.delete(d.field);
      } else if (d.after !== undefined) {
        state.set(d.field, d.after);
      }
    }
  }

  // Current frame diffs (highlighted with motion!)
  const activeStep = steps[activeStepIdx];
  const currentDiffs = activeStep ? collectStepDiffs(activeStep) : [];
  const currentDiffMap = new Map<string, PayloadDiffEntry>();
  for (const d of currentDiffs) {
    currentDiffMap.set(d.field, d);
  }

  const rows: CumulativePayloadRow[] = [];
  const seen = new Set<string>();

  for (const [field, val] of state.entries()) {
    seen.add(field);
    const diff = currentDiffMap.get(field);
    if (diff) {
      rows.push({
        field,
        value: diff.op === "remove" ? val : (diff.after ?? val),
        prevValue: diff.op === "modify" ? (diff.before ?? val) : undefined,
        op: diff.op,
        note: diff.note,
      });
    } else {
      rows.push({ field, value: val, op: "unchanged" });
    }
  }

  for (const diff of currentDiffs) {
    if (seen.has(diff.field)) continue;
    seen.add(diff.field);
    rows.push({
      field: diff.field,
      value: diff.after ?? diff.before,
      prevValue: diff.before,
      op: diff.op,
      note: diff.note,
    });
  }

  return rows;
}

const NODE_ICON: Record<SpecNode["nodeType"], typeof Zap> = {
  trigger: Zap,
  gate: ShieldAlert,
  service: Cpu,
  transform: Cpu,
  downstream: Database,
  fallback: AlertTriangle,
};

export function RemotionSpecStudio({
  feature,
  focusedNodeId,
  nodeProgress,
  onEditSpec,
  onDeriveTasks,
}: RemotionSpecStudioProps) {
  const spec = feature.spec;
  const [viewMode, setViewMode] = useState<"cinema" | "topology">("cinema");
  const [branchMode, setBranchMode] = useState<"happy" | "fallback">("happy");
  const [activeFallbackConstraintId, setActiveFallbackConstraintId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [playheadMs, setPlayheadMs] = useState(0);
  const [contractFirst, setContractFirst] = useState(true);
  const [deriving, setDeriving] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);

  const allSteps = useMemo(() => buildDefaultPlaybackSteps(spec), [spec]);

  // Constraints that have fallback paths
  const fallbackConstraints = useMemo(
    () => spec.constraints.filter((c) => Boolean(c.fallbackEdgeId)),
    [spec.constraints],
  );

  // Build active sequence of storyboard steps for the selected branch
  const activeSteps = useMemo(() => {
    const happySteps = allSteps.filter((s) => s.branch === "happy");
    if (branchMode === "happy") {
      return happySteps.length > 0 ? happySteps : allSteps;
    }

    // Fallback branch: play happy steps up to the triggering gate, then deflect into the fallback step!
    const fallbackSteps = allSteps.filter((s) => s.branch === "fallback");
    const chosenFallback =
      (activeFallbackConstraintId
        ? fallbackSteps.find((s) => s.triggeredByConstraintId === activeFallbackConstraintId)
        : undefined) ?? fallbackSteps[0];

    if (!chosenFallback) return happySteps.length > 0 ? happySteps : allSteps;

    const gateNodeId = chosenFallback.activeNodeIds[0];
    const prefix: PlaybackStep[] = [];
    for (const hs of happySteps) {
      prefix.push(hs);
      if (gateNodeId && hs.activeNodeIds.includes(gateNodeId)) {
        break;
      }
    }
    return [...prefix, chosenFallback];
  }, [allSteps, branchMode, activeFallbackConstraintId]);

  // Compute exact timeline offsets per scene
  const timelineSegments = useMemo(() => {
    let cursor = 0;
    return activeSteps.map((step, index) => {
      const startMs = cursor;
      const durationMs = step.durationMs || 1800;
      cursor += durationMs;
      return { step, index, startMs, endMs: cursor, durationMs };
    });
  }, [activeSteps]);

  const totalDurationMs = Math.max(
    1000,
    timelineSegments[timelineSegments.length - 1]?.endMs ?? 1000,
  );

  // Reset playhead when switching feature or branch
  useEffect(() => {
    setPlayheadMs(0);
    setIsPlaying(false);
  }, [feature.id, branchMode, activeFallbackConstraintId]);

  // Jump to topology if an external task specifically requested a flow node focus
  useEffect(() => {
    if (focusedNodeId) {
      const matchSeg = timelineSegments.find((seg) =>
        seg.step.activeNodeIds.includes(focusedNodeId),
      );
      if (matchSeg) {
        setPlayheadMs(matchSeg.startMs + 50);
      }
    }
  }, [focusedNodeId, timelineSegments]);

  // Smooth 60fps requestAnimationFrame playhead advancement
  useEffect(() => {
    if (!isPlaying || viewMode !== "cinema") return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (nowTs: number) => {
      const dt = (nowTs - lastTs) * speed;
      lastTs = nowTs;
      setPlayheadMs((prev) => {
        const next = prev + dt;
        if (next >= totalDurationMs) {
          if (loop) return 0;
          setIsPlaying(false);
          return totalDurationMs;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, speed, loop, totalDurationMs, viewMode]);

  const currentSegment = useMemo(() => {
    return (
      timelineSegments.find((seg) => playheadMs >= seg.startMs && playheadMs < seg.endMs) ??
      timelineSegments[timelineSegments.length - 1]
    );
  }, [timelineSegments, playheadMs]);

  const activeStepIndex = currentSegment?.index ?? 0;
  const activeStep = currentSegment?.step ?? activeSteps[0];

  // Keyboard controls (Space play/pause, Left/Right step scene)
  useEffect(() => {
    if (viewMode !== "cinema") return;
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
        setIsPlaying((p) => !p);
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        setIsPlaying(false);
        const next = timelineSegments[Math.min(timelineSegments.length - 1, activeStepIndex + 1)];
        if (next) setPlayheadMs(next.startMs + 20);
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        setIsPlaying(false);
        const prev = timelineSegments[Math.max(0, activeStepIndex - 1)];
        if (prev) setPlayheadMs(prev.startMs + 20);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [viewMode, timelineSegments, activeStepIndex]);

  const triggerFallbackConstraint = useCallback((constraint: SpecConstraint) => {
    setBranchMode("fallback");
    setActiveFallbackConstraintId(constraint.id);
    setTimeout(() => {
      setIsPlaying(true);
    }, 30);
  }, []);

  const nodeMap = useMemo(() => new Map(spec.nodes.map((n) => [n.id, n])), [spec.nodes]);
  const primaryActiveNodeId =
    activeStep?.activeNodeIds[activeStep.activeNodeIds.length - 1] ?? spec.nodes[0]?.id;
  const activeNode = primaryActiveNodeId ? nodeMap.get(primaryActiveNodeId) ?? null : null;

  const activeNodeConstraints = useMemo(
    () =>
      activeNode
        ? spec.constraints.filter((c) => c.targetType === "node" && c.targetId === activeNode.id)
        : [],
    [spec.constraints, activeNode],
  );

  // Ordered main pipeline nodes for the stage
  const pipelineNodes = useMemo(() => {
    const orderedIds: string[] = [];
    for (const seg of timelineSegments) {
      for (const nid of seg.step.activeNodeIds) {
        if (!orderedIds.includes(nid)) orderedIds.push(nid);
      }
    }
    return orderedIds.map((id) => nodeMap.get(id)).filter((n): n is SpecNode => Boolean(n));
  }, [timelineSegments, nodeMap]);

  const activePipelineIdx = Math.max(
    0,
    pipelineNodes.findIndex((n) => n.id === activeNode?.id),
  );

  // State machine transitions extracted from nodes in the current pipeline
  const stateTransitions = useMemo(() => {
    return pipelineNodes
      .filter((n) => Boolean(n.stateTransition))
      .map((n) => ({ nodeId: n.id, transition: n.stateTransition! }));
  }, [pipelineNodes]);

  // Live cumulative JSON payload with frame diff annotations
  const payloadRows = useMemo(
    () => computeCumulativePayload(feature, activeSteps, activeStepIndex),
    [feature, activeSteps, activeStepIndex],
  );

  const mutationStats = useMemo(() => {
    let added = 0;
    let modified = 0;
    let removed = 0;
    for (const r of payloadRows) {
      if (r.op === "add") added++;
      else if (r.op === "modify") modified++;
      else if (r.op === "remove") removed++;
    }
    return { added, modified, removed };
  }, [payloadRows]);

  const scrubToClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    setPlayheadMs(ratio * totalDurationMs);
  };

  if (viewMode === "topology") {
    return (
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <div
          className="px-4 py-1.5 border-b flex items-center justify-between gap-2 text-xs"
          style={{ background: "var(--bg-surface)", borderColor: "var(--border)" }}
        >
          <span className="text-ink-secondary">全景有向拓扑图模式（ELK 自动排版）</span>
          <button
            type="button"
            onClick={() => setViewMode("cinema")}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-white cursor-pointer"
            style={{ background: "var(--accent-cobalt)" }}
          >
            <Film className="w-3.5 h-3.5" /> 返回 Remotion 演播室
          </button>
        </div>
        <FlowCanvas
          feature={feature}
          focusedNodeId={focusedNodeId}
          nodeProgress={nodeProgress}
          onEditSpec={onEditSpec}
          onDeriveTasks={onDeriveTasks}
        />
      </div>
    );
  }

  const isFallbackScene = activeStep?.branch === "fallback" || activeNode?.nodeType === "fallback";
  const playheadPct = Math.min(100, Math.max(0, (playheadMs / totalDurationMs) * 100));

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden surface-canvas">
      {/* Compact Studio Control Strip */}
      <div
        className="px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ background: "var(--bg-surface)", borderColor: "var(--border)" }}
      >
        {/* Left: Mode Switch + Branch Selectors */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex p-0.5 rounded-lg border"
            style={{ borderColor: "var(--border)", background: "var(--bg-canvas)" }}
          >
            <button
              type="button"
              onClick={() => setViewMode("cinema")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
              style={{ background: "var(--accent-cobalt)" }}
            >
              <Film className="w-3.5 h-3.5" /> Remotion 演播室
            </button>
            <button
              type="button"
              onClick={() => setViewMode("topology")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer whitespace-nowrap"
            >
              <Network className="w-3.5 h-3.5" /> 全景拓扑图
            </button>
          </div>

          <div
            className="inline-flex p-0.5 rounded-lg border"
            style={{ borderColor: "var(--border)", background: "var(--bg-canvas)" }}
          >
            <button
              type="button"
              onClick={() => {
                setBranchMode("happy");
                setActiveFallbackConstraintId(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap"
              style={{
                background: branchMode === "happy" ? "var(--accent-emerald)" : "transparent",
                color: branchMode === "happy" ? "#fff" : "var(--ink-secondary)",
              }}
            >
              <ShieldCheck className="w-3.5 h-3.5" /> 正常主路径
            </button>
            {fallbackConstraints.map((c) => {
              const active =
                branchMode === "fallback" &&
                (activeFallbackConstraintId === c.id ||
                  (!activeFallbackConstraintId && c.id === fallbackConstraints[0]?.id));
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => triggerFallbackConstraint(c)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap"
                  style={{
                    background: active ? "var(--accent-crimson)" : "transparent",
                    color: active ? "#fff" : "var(--ink-secondary)",
                  }}
                >
                  <AlertTriangle className="w-3 h-3" />
                  <span>{c.errorCode?.split(" ")[0] || c.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Edit Spec + Graph-to-Tasks */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onEditSpec}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border hover:bg-[var(--bg-subtle)] text-ink cursor-pointer whitespace-nowrap"
            style={{ borderColor: "var(--border-strong)" }}
          >
            <Edit3 className="w-3.5 h-3.5" /> 编辑 6 维 Spec
          </button>

          <label className="hidden xl:inline-flex items-center gap-1.5 text-xs text-ink-secondary cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={contractFirst}
              onChange={(e) => setContractFirst(e.target.checked)}
            />
            契约先行
          </label>
          <button
            type="button"
            disabled={deriving}
            onClick={async () => {
              setDeriving(true);
              try {
                await onDeriveTasks(contractFirst);
              } finally {
                setDeriving(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
            style={{ background: "var(--accent-cobalt)" }}
          >
            <GitFork className="w-3.5 h-3.5" />
            {deriving ? "派生中..." : "一键派生任务"}
          </button>
        </div>
      </div>

      {/* Center High-Density Remotion Cinema Viewport */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3">
        <div
          className="h-full min-h-[410px] rounded-2xl border overflow-hidden flex flex-col shadow-sm"
          style={{
            background: "#0f1116",
            borderColor: "var(--border-strong)",
            color: "#f2f3f5",
          }}
        >
          {/* Cinema Telemetry HUD */}
          <div
            className="px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0"
            style={{ borderColor: "#222631", background: "#14171f" }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="font-mono text-[11px] font-bold px-2 py-0.5 rounded tabular-nums"
                style={{
                  background: isFallbackScene
                    ? "rgba(239,68,68,0.18)"
                    : "rgba(59,130,246,0.18)",
                  color: isFallbackScene ? "#f87171" : "#60a5fa",
                }}
              >
                {formatTimecode(playheadMs)} / {formatTimecode(totalDurationMs)}
              </span>
              <span className="font-mono text-[11px] text-[#9ca3af] tabular-nums">
                SCENE {String(activeStepIndex + 1).padStart(2, "0")}/
                {String(activeSteps.length).padStart(2, "0")}
              </span>
              <span className="font-semibold text-[#f3f4f6] truncate">
                {activeStep?.title}
              </span>
            </div>

            {/* Live Entity State Machine Ribbon */}
            <div className="flex items-center gap-1.5 text-[11px] font-mono overflow-x-auto">
              <span className="text-[#6b7280] uppercase text-[10px]">STATE</span>
              {stateTransitions.length === 0 ? (
                <span className="text-[#9ca3af]">{spec.trigger.entryPoint}</span>
              ) : (
                stateTransitions.map((st, idx) => {
                  const isCurrent = st.nodeId === activeNode?.id;
                  const reached =
                    pipelineNodes.findIndex((n) => n.id === st.nodeId) <= activePipelineIdx;
                  return (
                    <div key={`${st.nodeId}-${idx}`} className="flex items-center gap-1 shrink-0">
                      <span
                        className="px-1.5 py-0.5 rounded transition-all"
                        style={{
                          background: isCurrent
                            ? isFallbackScene
                              ? "rgba(239,68,68,0.25)"
                              : "rgba(16,185,129,0.22)"
                            : "rgba(255,255,255,0.05)",
                          color: isCurrent
                            ? isFallbackScene
                              ? "#fca5a5"
                              : "#34d399"
                            : reached
                              ? "#d1d5db"
                              : "#6b7280",
                          border: isCurrent
                            ? `1px solid ${isFallbackScene ? "#ef4444" : "#10b981"}`
                            : "1px solid transparent",
                        }}
                      >
                        {st.transition.from} → {st.transition.to}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Main Split Composition Grid (7 cols Motion Stage + 5 cols Morphing JSON Console) */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#222631]">
            {/* LEFT 7 COLS: Choreographed Signal Pipeline + Spotlight + Compact 6D Matrix */}
            <div className="lg:col-span-7 p-4 flex flex-col justify-between gap-3.5 min-h-0 overflow-y-auto">
              {/* 1. Choreographed Execution Rail */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[10.5px] font-mono text-[#9ca3af]">
                  <span>EXECUTION CHOREOGRAPHY · {spec.trigger.entryPoint}</span>
                  <span>
                    {isFallbackScene ? "⚠ INTERCEPTED → FALLBACK" : "● SIGNAL STREAMING"}
                  </span>
                </div>

                <div className="relative pt-2 pb-1">
                  {/* Base rail */}
                  <div
                    className="absolute left-6 right-6 top-[26px] h-[2px]"
                    style={{ background: "#262b38" }}
                  />
                  {/* Live animated signal beam */}
                  <motion.div
                    className="absolute left-6 top-[25px] h-[4px] rounded-full"
                    style={{
                      background: isFallbackScene ? "#ef4444" : "#3b82f6",
                      boxShadow: isFallbackScene
                        ? "0 0 12px rgba(239,68,68,0.75)"
                        : "0 0 12px rgba(59,130,246,0.75)",
                    }}
                    animate={{
                      width:
                        pipelineNodes.length > 1
                          ? `calc((100% - 48px) * ${activePipelineIdx / (pipelineNodes.length - 1)})`
                          : "0%",
                    }}
                    transition={{ type: "spring", stiffness: 260, damping: 28 }}
                  />

                  <div
                    className="relative grid gap-2"
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(1, pipelineNodes.length)}, minmax(0, 1fr))`,
                    }}
                  >
                    {pipelineNodes.map((node, idx) => {
                      const Icon = NODE_ICON[node.nodeType];
                      const isCurrent = idx === activePipelineIdx;
                      const isPassed = idx < activePipelineIdx;
                      const isFb = node.nodeType === "fallback";
                      const isGate = node.nodeType === "gate";
                      const accent = isFb
                        ? "#ef4444"
                        : isGate
                          ? "#f59e0b"
                          : node.nodeType === "downstream"
                            ? "#10b981"
                            : "#3b82f6";

                      return (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => {
                            const targetSeg = timelineSegments.find((s) =>
                              s.step.activeNodeIds[s.step.activeNodeIds.length - 1] === node.id,
                            );
                            if (targetSeg) {
                              setIsPlaying(false);
                              setPlayheadMs(targetSeg.startMs + 20);
                            }
                          }}
                          className="flex flex-col items-center gap-1.5 text-center group cursor-pointer"
                        >
                          <motion.div
                            animate={{
                              scale: isCurrent ? 1.15 : 1,
                              borderColor: isCurrent || isPassed ? accent : "#303646",
                            }}
                            transition={{ type: "spring", stiffness: 360, damping: 24 }}
                            className="w-9 h-9 rounded-xl flex items-center justify-center border-2 relative z-10"
                            style={{
                              background: isCurrent
                                ? accent
                                : isPassed
                                  ? "#1a202d"
                                  : "#14171f",
                              color: isCurrent ? "#fff" : isPassed ? accent : "#6b7280",
                              boxShadow: isCurrent ? `0 0 18px ${accent}66` : "none",
                            }}
                          >
                            <Icon className="w-4 h-4" />
                          </motion.div>
                          <span
                            className="text-[11px] leading-tight line-clamp-2 px-0.5 transition-colors"
                            style={{
                              color: isCurrent ? "#ffffff" : isPassed ? "#d1d5db" : "#6b7280",
                              fontWeight: isCurrent ? 600 : 400,
                            }}
                          >
                            {node.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 2. Animated Active Scene Spotlight Card */}
              <AnimatePresence mode="wait">
                {activeNode && (
                  <motion.div
                    key={`${branchMode}-${activeNode.id}-${activeStepIndex}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="rounded-xl p-3.5 border space-y-2.5"
                    style={{
                      background: isFallbackScene
                        ? "rgba(239,68,68,0.08)"
                        : "rgba(255,255,255,0.03)",
                      borderColor: isFallbackScene ? "rgba(239,68,68,0.45)" : "#282e3d",
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="text-[10.5px] font-mono font-bold uppercase px-2 py-0.5 rounded"
                          style={{
                            background: isFallbackScene
                              ? "rgba(239,68,68,0.2)"
                              : activeNode.nodeType === "gate"
                                ? "rgba(245,158,11,0.2)"
                                : "rgba(59,130,246,0.2)",
                            color: isFallbackScene
                              ? "#fca5a5"
                              : activeNode.nodeType === "gate"
                                ? "#fbbf24"
                                : "#60a5fa",
                          }}
                        >
                          {activeNode.nodeType}
                        </span>
                        <h2 className="text-sm font-bold text-white m-0 truncate">
                          {activeNode.label}
                        </h2>
                      </div>
                      {activeNode.serviceRef && (
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#1b202c] text-[#93c5fd]">
                          {activeNode.serviceRef}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#cbd5e1] m-0 leading-relaxed">
                      {activeStep?.narration || activeNode.summary}
                    </p>

                    {/* Trigger Metadata Ribbon on Trigger Scene */}
                    {activeNode.nodeType === "trigger" && (
                      <div
                        className="rounded-lg px-3 py-2 border flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]"
                        style={{
                          background: "rgba(59,130,246,0.08)",
                          borderColor: "rgba(59,130,246,0.28)",
                        }}
                      >
                        <span className="text-[#93c5fd] font-mono">
                          ① 触发方: <strong className="text-white">{spec.trigger.actor}</strong>
                        </span>
                        <span className="text-[#93c5fd] font-mono">
                          入口: <strong className="text-white">{spec.trigger.entryPoint}</strong>
                        </span>
                        <span className="text-[#9ca3af] font-mono uppercase">
                          [{spec.trigger.kind}]
                        </span>
                      </div>
                    )}

                    {/* Active Constraint Security Gate Bar (interactive!) */}
                    {activeNodeConstraints.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {activeNodeConstraints.map((c) => (
                          <div
                            key={c.id}
                            className="rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 border"
                            style={{
                              background: "rgba(245,158,11,0.08)",
                              borderColor: "rgba(245,158,11,0.35)",
                            }}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-[#fbbf24] flex items-center gap-1.5">
                                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                                <span>{c.label}</span>
                                {c.slaMs && (
                                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#272115] text-[#fcd34d]">
                                    SLA &lt; {c.slaMs}ms
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#d1d5db] mt-0.5">{c.rule}</div>
                            </div>
                            {c.fallbackEdgeId && (
                              <button
                                type="button"
                                onClick={() => triggerFallbackConstraint(c)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-white cursor-pointer shrink-0"
                                style={{ background: "#dc2626" }}
                              >
                                模拟拦截 ({c.errorCode?.split(" ")[0] || "Fallback"})
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* 3. High-Density Synchronized 6-Dimension Telemetry Matrix */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                {/* Downstream Targets */}
                <div className="rounded-xl p-2.5 border border-[#222631] bg-[#13161e] space-y-1.5">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#9ca3af] flex items-center gap-1.5">
                    <Database className="w-3 h-3 text-[#34d399]" />
                    ⑤ 下游落点 ({spec.downstream.length})
                  </div>
                  <div className="space-y-1">
                    {spec.downstream.slice(0, 3).map((d) => {
                      const lit = d.nodeId === activeNode?.id;
                      return (
                        <div
                          key={d.id}
                          className="flex items-center justify-between gap-2 px-2 py-1 rounded transition-colors"
                          style={{
                            background: lit ? "rgba(16,185,129,0.16)" : "rgba(255,255,255,0.03)",
                            color: lit ? "#6ee7b7" : "#d1d5db",
                          }}
                        >
                          <span className="font-mono font-semibold truncate">{d.target}</span>
                          <span className="text-[10px] text-[#9ca3af] shrink-0">{d.kind}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Invariants & Out of Scope */}
                <div className="rounded-xl p-2.5 border border-[#222631] bg-[#13161e] space-y-1.5">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#9ca3af] flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <AlertOctagon className="w-3 h-3 text-[#f87171]" />
                      ⑥ 不变量 & 边界
                    </span>
                    {spec.outOfScope.length > 0 && (
                      <span className="flex items-center gap-1 text-[#9ca3af]">
                        <Ban className="w-2.5 h-2.5" /> {spec.outOfScope.length} 不做
                      </span>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {spec.invariants.slice(0, 3).map((inv) => (
                      <div key={inv.id} className="flex items-start gap-1.5 text-[#d1d5db] leading-snug">
                        <CheckCircle2
                          className="w-3 h-3 shrink-0 mt-0.5"
                          style={{ color: inv.severity === "must" ? "#f87171" : "#60a5fa" }}
                        />
                        <span className="line-clamp-2" title={inv.statement}>
                          {inv.statement}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT 5 COLS: Live Morphing JSON Data Carrier & Frame Diff Terminal */}
            <div className="lg:col-span-5 flex flex-col min-h-0 bg-[#0b0d11]">
              <div
                className="px-3.5 py-2 border-b flex items-center justify-between gap-2 text-[11px] font-mono shrink-0"
                style={{ borderColor: "#222631", background: "#11141c" }}
              >
                <span className="text-[#e5e7eb] font-semibold">LIVE DATA CARRIER · JSON DIFF</span>
                <div className="flex items-center gap-2 text-[10.5px]">
                  {mutationStats.added > 0 && (
                    <span className="text-[#34d399]">+{mutationStats.added} ADD</span>
                  )}
                  {mutationStats.modified > 0 && (
                    <span className="text-[#fbbf24]">~{mutationStats.modified} MOD</span>
                  )}
                  {mutationStats.removed > 0 && (
                    <span className="text-[#f87171]">-{mutationStats.removed} DEL</span>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 font-mono text-[12px] leading-relaxed">
                <div className="text-[#6b7280]">{"{"}</div>
                <div className="space-y-0.5 pl-2">
                  {payloadRows.map((row) => {
                    const isAdd = row.op === "add";
                    const isMod = row.op === "modify";
                    const isDel = row.op === "remove";
                    const bg = isAdd
                      ? isFallbackScene
                        ? "rgba(239,68,68,0.16)"
                        : "rgba(16,185,129,0.14)"
                      : isMod
                        ? "rgba(245,158,11,0.16)"
                        : isDel
                          ? "rgba(239,68,68,0.14)"
                          : "transparent";
                    const gutterColor = isAdd
                      ? isFallbackScene
                        ? "#f87171"
                        : "#34d399"
                      : isMod
                        ? "#fbbf24"
                        : isDel
                          ? "#f87171"
                          : "#4b5563";

                    return (
                      <motion.div
                        key={`${row.field}-${row.op}-${JSON.stringify(row.value)}`}
                        initial={row.op !== "unchanged" ? { opacity: 0, x: -6 } : false}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.22 }}
                        className="rounded px-2 py-0.5 flex items-baseline gap-2"
                        style={{
                          background: bg,
                          borderLeft: `2px solid ${row.op !== "unchanged" ? gutterColor : "transparent"}`,
                        }}
                      >
                        <span className="w-3 shrink-0 font-bold" style={{ color: gutterColor }}>
                          {isAdd ? "+" : isMod ? "~" : isDel ? "-" : " "}
                        </span>
                        <span className="text-[#93c5fd] shrink-0">"{row.field}":</span>
                        <span className="break-all text-[#f3f4f6]">
                          {isMod ? (
                            <>
                              <span className="line-through text-[#6b7280] mr-1.5">
                                {JSON.stringify(row.prevValue)}
                              </span>
                              <span className="text-[#fbbf24] font-semibold">
                                → {JSON.stringify(row.value)}
                              </span>
                            </>
                          ) : (
                            <span
                              className={isDel ? "line-through text-[#f87171]" : ""}
                              style={{
                                color: isAdd
                                  ? isFallbackScene
                                    ? "#fca5a5"
                                    : "#6ee7b7"
                                  : undefined,
                              }}
                            >
                              {JSON.stringify(row.value)}
                            </span>
                          )}
                        </span>
                        {row.note && (
                          <span className="text-[10.5px] text-[#6b7280] ml-auto pl-2 shrink-0">
                            // {row.note}
                          </span>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
                <div className="text-[#6b7280]">{"}"}</div>
              </div>

              {/* Out-of-Scope footer inside console */}
              {spec.outOfScope.length > 0 && (
                <div
                  className="px-3.5 py-2 border-t text-[11px] text-[#9ca3af] shrink-0"
                  style={{ borderColor: "#222631", background: "#11141c" }}
                >
                  <span className="font-mono text-[#6b7280] mr-1.5">OUT-OF-SCOPE:</span>
                  {spec.outOfScope.join(" · ")}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Remotion Multi-Track NLE Timeline Scrubber */}
      <div
        className="border-t shrink-0 select-none"
        style={{ background: "var(--bg-surface)", borderColor: "var(--border-strong)" }}
      >
        {/* Transport Controls Row */}
        <div
          className="px-3.5 py-1.5 border-b flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: "var(--border)" }}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                const prev = timelineSegments[Math.max(0, activeStepIndex - 1)];
                if (prev) setPlayheadMs(prev.startMs + 20);
              }}
              aria-label="上一分镜"
              className="p-1.5 rounded-md hover:bg-[var(--bg-subtle)] text-ink-secondary cursor-pointer"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (playheadMs >= totalDurationMs - 40) setPlayheadMs(0);
                setIsPlaying((p) => !p);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold text-white cursor-pointer"
              style={{
                background: isFallbackScene ? "var(--accent-crimson)" : "var(--accent-cobalt)",
              }}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? "暂停" : "播放"}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                const next =
                  timelineSegments[Math.min(timelineSegments.length - 1, activeStepIndex + 1)];
                if (next) setPlayheadMs(next.startMs + 20);
              }}
              aria-label="下一分镜"
              className="p-1.5 rounded-md hover:bg-[var(--bg-subtle)] text-ink-secondary cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setPlayheadMs(0);
              }}
              aria-label="重置到 00:00"
              className="p-1.5 rounded-md hover:bg-[var(--bg-subtle)] text-ink-secondary cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setLoop((l) => !l)}
              aria-label="循环播放"
              aria-pressed={loop}
              title="循环播放"
              className="p-1.5 rounded-md cursor-pointer"
              style={{
                background: loop
                  ? "color-mix(in srgb, var(--accent-cobalt) 14%, transparent)"
                  : "transparent",
                color: loop ? "var(--accent-cobalt)" : "var(--ink-muted)",
              }}
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>

            <span className="font-mono text-xs font-semibold text-ink ml-2 tabular-nums">
              {formatTimecode(playheadMs)}{" "}
              <span className="text-ink-muted font-normal">/ {formatTimecode(totalDurationMs)}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-ink-muted">
            <div
              role="group"
              aria-label="播放倍速"
              className="inline-flex rounded-md border overflow-hidden"
              style={{ borderColor: "var(--border)" }}
            >
              {([0.5, 1, 2] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
                  aria-pressed={speed === s}
                  className="px-2 py-0.5 font-mono cursor-pointer"
                  style={{
                    background: speed === s ? "var(--bg-subtle)" : "transparent",
                    color: speed === s ? "var(--ink-primary)" : "var(--ink-muted)",
                    fontWeight: speed === s ? 600 : 400,
                  }}
                >
                  {s}x
                </button>
              ))}
            </div>
            <span className="hidden md:inline font-mono">Space 播放/暂停 · ←/→ 步进 · 拖拽轨道任意定位</span>
          </div>
        </div>

        {/* 4 Parallel Remotion Tracks + Continuous Red Playhead Needle */}
        <div className="flex text-[10.5px]">
          {/* Left Track Labels */}
          <div
            className="w-28 shrink-0 border-r divide-y font-mono text-ink-muted"
            style={{ borderColor: "var(--border)", background: "var(--bg-canvas)" }}
          >
            <div className="h-7 px-2.5 flex items-center">SCENES</div>
            <div className="h-7 px-2.5 flex items-center">DATA DIFF</div>
            <div className="h-7 px-2.5 flex items-center">CONSTRAINTS</div>
          </div>

          {/* Right Scrubbable Track Area */}
          <div
            ref={trackRef}
            role="slider"
            tabIndex={0}
            aria-label="6 维演播室时间轴"
            aria-valuemin={0}
            aria-valuemax={Number((totalDurationMs / 1000).toFixed(1))}
            aria-valuenow={Number((playheadMs / 1000).toFixed(1))}
            aria-valuetext={`${formatTimecode(playheadMs)} · ${activeStep?.title ?? ""}`}
            onPointerDown={(e) => {
              setIsPlaying(false);
              scrubToClientX(e.clientX);
              const onMove = (ev: PointerEvent) => scrubToClientX(ev.clientX);
              const onUp = () => {
                window.removeEventListener("pointermove", onMove);
                window.removeEventListener("pointerup", onUp);
              };
              window.addEventListener("pointermove", onMove);
              window.addEventListener("pointerup", onUp);
            }}
            className="flex-1 relative cursor-ew-resize overflow-hidden divide-y"
            style={{ borderColor: "var(--border)" }}
          >
            {/* Track 1: SCENES */}
            <div className="h-7 relative flex items-center">
              {timelineSegments.map((seg) => {
                const leftPct = (seg.startMs / totalDurationMs) * 100;
                const widthPct = (seg.durationMs / totalDurationMs) * 100;
                const active = seg.index === activeStepIndex;
                const isFb = seg.step.branch === "fallback";
                return (
                  <div
                    key={seg.step.id}
                    style={{
                      left: `${leftPct}%`,
                      width: `calc(${widthPct}% - 2px)`,
                      background: isFb
                        ? active
                          ? "var(--accent-crimson)"
                          : "color-mix(in srgb, var(--accent-crimson) 24%, transparent)"
                        : active
                          ? "var(--accent-cobalt)"
                          : "color-mix(in srgb, var(--accent-cobalt) 18%, transparent)",
                      color: active ? "#ffffff" : "var(--ink-primary)",
                    }}
                    className="absolute top-1 bottom-1 rounded px-1.5 flex items-center text-[10.5px] font-medium truncate"
                    title={seg.step.title}
                  >
                    {seg.step.title}
                  </div>
                );
              })}
            </div>

            {/* Track 2: DATA DIFF MUTATIONS */}
            <div className="h-7 relative flex items-center">
              {timelineSegments.map((seg) => {
                const edgeId = seg.step.activeEdgeIds[0];
                const edge = spec.edges.find((e) => e.id === edgeId);
                const label = edge?.capsuleLabel || (seg.index === 0 ? "initialPayload" : "");
                if (!label) return null;
                const leftPct = (seg.startMs / totalDurationMs) * 100;
                const widthPct = (seg.durationMs / totalDurationMs) * 100;
                return (
                  <div
                    key={`diff-${seg.step.id}`}
                    style={{
                      left: `${leftPct}%`,
                      width: `calc(${widthPct}% - 2px)`,
                      background: "color-mix(in srgb, var(--accent-emerald) 16%, transparent)",
                      color: "var(--accent-emerald)",
                      border: "1px solid color-mix(in srgb, var(--accent-emerald) 35%, transparent)",
                    }}
                    className="absolute top-1 bottom-1 rounded px-1.5 flex items-center font-mono text-[10px] truncate"
                  >
                    {label}
                  </div>
                );
              })}
            </div>

            {/* Track 3: CONSTRAINTS (Clickable to jump directly to Fallback!) */}
            <div className="h-7 relative flex items-center">
              {timelineSegments.map((seg) => {
                const targetNodeId = seg.step.activeNodeIds[seg.step.activeNodeIds.length - 1];
                const matched = spec.constraints.find(
                  (c) => c.targetType === "node" && c.targetId === targetNodeId,
                );
                if (!matched) return null;
                const leftPct = (seg.startMs / totalDurationMs) * 100;
                const widthPct = (seg.durationMs / totalDurationMs) * 100;
                return (
                  <button
                    key={`gate-${matched.id}-${seg.index}`}
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      if (matched.fallbackEdgeId) {
                        triggerFallbackConstraint(matched);
                      }
                    }}
                    style={{
                      left: `${leftPct}%`,
                      width: `calc(${widthPct}% - 2px)`,
                      background: "color-mix(in srgb, var(--accent-amber) 18%, transparent)",
                      color: "var(--accent-amber)",
                      border: "1px solid color-mix(in srgb, var(--accent-amber) 40%, transparent)",
                    }}
                    className="absolute top-1 bottom-1 rounded px-1.5 flex items-center font-mono text-[10px] truncate cursor-pointer hover:brightness-110"
                    title="点击模拟触发该约束拦截，立即切入异常兜底流"
                  >
                    🛡 {matched.errorCode?.split(" ")[0] || matched.label}
                  </button>
                );
              })}
            </div>

            {/* Continuous 60fps Red Playhead Needle */}
            <div
              className="absolute top-0 bottom-0 w-[2px] pointer-events-none z-20"
              style={{
                left: `${playheadPct}%`,
                background: "#ef4444",
                boxShadow: "0 0 8px rgba(239,68,68,0.8)",
              }}
            >
              <div
                className="w-2.5 h-2.5 -ml-[4px] -mt-[1px] rounded-b-sm"
                style={{ background: "#ef4444" }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
