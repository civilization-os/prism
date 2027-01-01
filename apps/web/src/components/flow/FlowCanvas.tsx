import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Background,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type EdgeTypes,
  type NodeTypes,
} from "@xyflow/react";
import {
  AlertTriangle,
  Edit3,
  GitFork,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Sparkles,
} from "lucide-react";
import {
  buildDefaultPlaybackSteps,
  type Feature,
  type NodeProgressStatus,
  type PayloadDiffEntry,
  type SpecConstraint,
  type SpecEdge,
  type SpecNode,
} from "@prism/core";
import { computeAutoFlowLayout, type NodePosition } from "../../engine/flowLayout";
import { FlowNodeCard, type PrismFlowNode } from "./FlowNodeCard";
import { AnimatedCapsuleEdge, type PrismFlowEdge } from "./AnimatedCapsuleEdge";
import { SpecInspectorPanel } from "./SpecInspectorPanel";

const nodeTypes: NodeTypes = {
  prismNode: FlowNodeCard,
};

const edgeTypes: EdgeTypes = {
  prismEdge: AnimatedCapsuleEdge,
};

interface FlowCanvasInnerProps {
  feature: Feature;
  focusedNodeId: string | null;
  nodeProgress?: Record<string, NodeProgressStatus>;
  onEditSpec: () => void;
  onDeriveTasks: (contractFirst: boolean) => Promise<void>;
}

function FlowCanvasInner({
  feature,
  focusedNodeId,
  nodeProgress,
  onEditSpec,
  onDeriveTasks,
}: FlowCanvasInnerProps) {
  const { fitView } = useReactFlow();
  const spec = feature.spec;

  const [positions, setPositions] = useState<Record<string, NodePosition>>({});
  const [branchMode, setBranchMode] = useState<"happy" | "fallback">("happy");
  const [isPlaying, setIsPlaying] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [inspectedCapsule, setInspectedCapsule] = useState<{
    edge: SpecEdge;
    diffs: PayloadDiffEntry[];
  } | null>(null);
  const [contractFirst, setContractFirst] = useState(true);
  const [deriving, setDeriving] = useState(false);
  const [specPanelOpen, setSpecPanelOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1280 : true,
  );

  const allSteps = useMemo(() => buildDefaultPlaybackSteps(spec), [spec]);
  const branchSteps = useMemo(() => {
    const filtered = allSteps.filter((s) => s.branch === branchMode);
    return filtered.length > 0 ? filtered : allSteps;
  }, [allSteps, branchMode]);

  const currentStep = branchSteps[Math.min(stepIndex, Math.max(0, branchSteps.length - 1))];

  // Auto-layout whenever spec topology changes
  useEffect(() => {
    let cancelled = false;
    void computeAutoFlowLayout(spec).then((pos) => {
      if (!cancelled) {
        setPositions(pos);
        setTimeout(() => {
          void fitView({ padding: 0.22, duration: 420 });
        }, 60);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [spec, fitView]);

  // Reset step index if branch changes
  useEffect(() => {
    setStepIndex(0);
  }, [branchMode, feature.id]);

  // Jump camera when external task focus requests a node
  useEffect(() => {
    if (!focusedNodeId) return;
    setSelectedNodeId(focusedNodeId);
    void fitView({
      nodes: [{ id: focusedNodeId }],
      padding: 0.65,
      duration: 500,
    });
  }, [focusedNodeId, fitView]);

  // Remotion-like auto-play controller with camera fitView focus tracking
  useEffect(() => {
    if (!isPlaying || branchSteps.length === 0) return;
    const duration = Math.max(500, (currentStep?.durationMs ?? 1800) / speed);
    const timer = window.setTimeout(() => {
      setStepIndex((prev) => {
        if (prev + 1 >= branchSteps.length) {
          setIsPlaying(false);
          return 0;
        }
        return prev + 1;
      });
    }, duration);
    return () => window.clearTimeout(timer);
  }, [isPlaying, stepIndex, branchSteps.length, currentStep?.durationMs, speed]);

  // Camera smooth zoom onto active step nodes during playback or step change
  useEffect(() => {
    if (!currentStep || currentStep.activeNodeIds.length === 0) return;
    if (Object.keys(positions).length === 0) return;
    void fitView({
      nodes: currentStep.activeNodeIds.map((id) => ({ id })),
      padding: 0.55,
      duration: 480,
      maxZoom: 1.15,
    });
  }, [currentStep?.id, positions, fitView]);

  // Keyboard shortcuts: Space play/pause, ArrowLeft / ArrowRight step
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
        setIsPlaying((p) => !p);
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        setIsPlaying(false);
        setStepIndex((i) => Math.min(branchSteps.length - 1, i + 1));
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        setIsPlaying(false);
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [branchSteps.length]);

  const handleGateTriggerFallback = useCallback(
    (constraint: SpecConstraint) => {
      setBranchMode("fallback");
      const fallbackSteps = allSteps.filter((s) => s.branch === "fallback");
      const matchIdx = fallbackSteps.findIndex(
        (s) =>
          s.triggeredByConstraintId === constraint.id ||
          (constraint.fallbackEdgeId && s.activeEdgeIds.includes(constraint.fallbackEdgeId)),
      );
      setStepIndex(matchIdx >= 0 ? matchIdx : 0);
      setIsPlaying(true);
    },
    [allSteps],
  );

  const flowNodes: PrismFlowNode[] = useMemo(() => {
    const activeSet = new Set(currentStep?.activeNodeIds ?? []);
    return spec.nodes.map((node) => {
      const pos = positions[node.id] ?? { x: 0, y: 0, width: 250, height: 116 };
      const nodeConstraints = spec.constraints.filter(
        (c) => c.targetType === "node" && c.targetId === node.id,
      );
      return {
        id: node.id,
        type: "prismNode",
        position: { x: pos.x, y: pos.y },
        data: {
          specNode: node,
          constraints: nodeConstraints,
          isActiveStep: activeSet.has(node.id),
          isFallbackActive: branchMode === "fallback",
          isSelected: selectedNodeId === node.id,
          progressStatus: nodeProgress?.[node.id],
          onGateTriggerFallback: handleGateTriggerFallback,
        },
      };
    });
  }, [
    spec.nodes,
    spec.constraints,
    positions,
    currentStep,
    branchMode,
    selectedNodeId,
    nodeProgress,
    handleGateTriggerFallback,
  ]);

  const flowEdges: PrismFlowEdge[] = useMemo(() => {
    const activeEdgeSet = new Set(currentStep?.activeEdgeIds ?? []);
    return spec.edges.map((edge) => {
      const isDimmed =
        (branchMode === "happy" && edge.branch === "fallback") ||
        (branchMode === "fallback" && edge.branch === "happy" && !activeEdgeSet.has(edge.id));
      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: "prismEdge",
        data: {
          specEdge: edge,
          isActiveStep: activeEdgeSet.has(edge.id),
          isDimmed,
          playbackSpeed: speed,
          onInspectCapsule: (e, diffs) => setInspectedCapsule({ edge: e, diffs }),
        },
      };
    });
  }, [spec.edges, currentStep, branchMode, speed]);

  const selectedNode: SpecNode | null = useMemo(
    () => spec.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [spec.nodes, selectedNodeId],
  );

  const hasFallbackBranch = useMemo(
    () => spec.edges.some((e) => e.branch === "fallback"),
    [spec.edges],
  );

  return (
    <div className="relative flex flex-1 min-h-0 overflow-hidden">
      {/* Main Interactive Canvas + Remotion Scrubber */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {/* Canvas Top Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border)",
          }}
        >
          <div className="flex items-center gap-2">
            {/* Branch toggle */}
            <div
              className="inline-flex p-0.5 rounded-lg border"
              style={{ borderColor: "var(--border)", background: "var(--bg-canvas)" }}
            >
              <button
                type="button"
                onClick={() => setBranchMode("happy")}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer"
                style={{
                  background:
                    branchMode === "happy" ? "var(--accent-emerald)" : "transparent",
                  color: branchMode === "happy" ? "#ffffff" : "var(--ink-secondary)",
                }}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                正常主路径
              </button>
              <button
                type="button"
                disabled={!hasFallbackBranch}
                onClick={() => setBranchMode("fallback")}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-40"
                style={{
                  background:
                    branchMode === "fallback" ? "var(--accent-crimson)" : "transparent",
                  color: branchMode === "fallback" ? "#ffffff" : "var(--ink-secondary)",
                }}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                异常兜底流
              </button>
            </div>

            <button
              type="button"
              onClick={onEditSpec}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border hover:bg-[var(--bg-subtle)] text-ink cursor-pointer"
              style={{ borderColor: "var(--border-strong)" }}
            >
              <Edit3 className="w-3.5 h-3.5" />
              编辑 6 维 Spec
            </button>
          </div>

          {/* Graph-to-Tasks Derivation controls */}
          <div className="flex items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5 text-xs text-ink-secondary cursor-pointer select-none">
              <input
                type="checkbox"
                checked={contractFirst}
                onChange={(e) => setContractFirst(e.target.checked)}
                className="rounded"
              />
              契约先行（前后端并行）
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: "var(--accent-cobalt)" }}
            >
              <GitFork className="w-3.5 h-3.5" />
              {deriving ? "派生中..." : "生成研发任务"}
            </button>
            <button
              type="button"
              onClick={() => setSpecPanelOpen((v) => !v)}
              aria-label={specPanelOpen ? "收起 Spec 面板" : "展开 Spec 面板"}
              title={specPanelOpen ? "收起 Spec 面板" : "展开 Spec 面板"}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border hover:bg-[var(--bg-subtle)] text-ink-secondary hover:text-ink cursor-pointer whitespace-nowrap"
              style={{ borderColor: "var(--border-strong)" }}
            >
              {specPanelOpen ? (
                <PanelRightClose className="w-3.5 h-3.5" />
              ) : (
                <PanelRightOpen className="w-3.5 h-3.5" />
              )}
              <span>Spec 全览</span>
            </button>
          </div>
        </div>

        {/* React Flow Interactive Stage */}
        <div className="flex-1 min-h-0 relative surface-canvas">
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodeClick={(_, node) => setSelectedNodeId(node.id)}
            fitView
            minZoom={0.35}
            maxZoom={1.6}
            proOptions={{ hideAttribution: true }}
          >
            <Background gap={24} size={1} color="var(--border)" />
            <Controls showInteractive={false} />
          </ReactFlow>

          {/* Current Step Storyboard Caption Pill */}
          {currentStep && (
            <div
              className="absolute top-3 left-3 right-3 max-w-xl rounded-xl px-3.5 py-2.5 shadow-md pointer-events-none"
              style={{
                background: "color-mix(in srgb, var(--bg-surface) 92%, transparent)",
                backdropFilter: "blur(8px)",
                border: "1px solid var(--border-strong)",
              }}
            >
              <div className="flex items-center gap-2">
                <Sparkles
                  className="w-3.5 h-3.5 shrink-0"
                  style={{
                    color:
                      branchMode === "fallback"
                        ? "var(--accent-crimson)"
                        : "var(--accent-cobalt)",
                  }}
                />
                <span className="text-xs font-semibold text-ink">{currentStep.title}</span>
                <span className="ml-auto font-mono text-[10.5px] text-ink-muted tabular-nums">
                  STEP {stepIndex + 1} / {branchSteps.length}
                </span>
              </div>
              {currentStep.narration && (
                <p className="text-[11.5px] text-ink-secondary m-0 mt-1 leading-relaxed">
                  {currentStep.narration}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Remotion-Style Playback Scrubber */}
        <div
          className="px-4 py-2.5 border-t flex flex-wrap items-center gap-3"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border)",
          }}
        >
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setStepIndex((i) => Math.max(0, i - 1));
              }}
              aria-label="上一步"
              className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-ink-secondary cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? "暂停" : "播放分镜动画"}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{
                backgroundColor:
                  branchMode === "fallback" ? "var(--accent-crimson)" : "var(--accent-cobalt)",
              }}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? "暂停" : "播放动画"}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setStepIndex((i) => Math.min(branchSteps.length - 1, i + 1));
              }}
              aria-label="下一步"
              className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-ink-secondary cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setStepIndex(0);
                void fitView({ padding: 0.22, duration: 400 });
              }}
              aria-label="重置全景"
              title="重置到全景视图"
              className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-ink-secondary cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Interactive step progress timeline */}
          <div className="flex-1 min-w-[180px] flex items-center gap-1.5">
            {branchSteps.map((st, idx) => {
              const active = idx === stepIndex;
              const passed = idx < stepIndex;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setStepIndex(idx);
                  }}
                  title={st.title}
                  className="flex-1 h-2 rounded-full transition-all cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? branchMode === "fallback"
                        ? "var(--accent-crimson)"
                        : "var(--accent-cobalt)"
                      : passed
                        ? "color-mix(in srgb, var(--accent-cobalt) 45%, var(--border))"
                        : "var(--bg-subtle)",
                  }}
                />
              );
            })}
          </div>

          {/* Speed selector + shortcut hint */}
          <div className="flex items-center gap-2 text-[11px] text-ink-muted">
            <div className="inline-flex rounded-md border overflow-hidden" style={{ borderColor: "var(--border)" }}>
              {([0.5, 1, 2] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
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
            <span className="hidden lg:inline font-mono">Space 暂停 · ←/→ 单步</span>
          </div>
        </div>
      </div>

      {/* Right 6-Dimension Spec & Capsule Diff Inspector (M3 Supporting Pane with Spring Slide) */}
      <AnimatePresence initial={false}>
        {specPanelOpen && (
          <motion.div
            initial={{ x: 32, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 24, opacity: 0 }}
            transition={{ type: "spring", stiffness: 460, damping: 38 }}
            className="absolute xl:static inset-y-0 right-0 z-20 flex shadow-2xl xl:shadow-none"
          >
            <SpecInspectorPanel
              spec={spec}
              selectedNode={selectedNode}
              inspectedCapsule={inspectedCapsule}
              onClearCapsule={() => setInspectedCapsule(null)}
              onTriggerConstraint={handleGateTriggerFallback}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function FlowCanvas(props: FlowCanvasInnerProps) {
  return (
    <ReactFlowProvider>
      <FlowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
