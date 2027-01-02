import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertOctagon,
  ArrowRight,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Code2,
  Cpu,
  Database,
  Edit3,
  GitBranch,
  Layers,
  MoreHorizontal,
  Network,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  ShieldAlert,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Upload,
  Workflow,
  Zap,
} from "lucide-react";
import {
  auditSpecCompleteness,
  type AuditEditorSection,
  type Feature,
  type FeatureDemo,
  type NodeProgressStatus,
  type PlaybackStep,
  type SpecConstraint,
  type SpecNode,
  type StoryboardScene,
} from "@prism/core";
import { FlowCanvas } from "./FlowCanvas";
import { RemotionDemoPlayer } from "./RemotionDemoPlayer";
import { EngineeringBlueprintView } from "./EngineeringBlueprintView";
import { SpecAuditSheet } from "./SpecAuditSheet";
import { InlineDeleteButton } from "../common/InlineDeleteButton";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";

interface RemotionSpecStudioProps {
  feature: Feature;
  focusedNodeId?: string | null;
  nodeProgress?: Record<string, NodeProgressStatus>;
  onEditSpec: (section?: AuditEditorSection) => void;
  onDeleteFeature: () => Promise<void>;
  onAttachDemo: (demo: FeatureDemo | null) => Promise<void>;
  onUploadVideo: (file: File) => Promise<{ sourceUrl: string; fileName: string }>;
  onDeriveTasks: (contractFirst: boolean) => Promise<void>;
  onSaveStoryboard?: (storyboard: StoryboardScene[]) => Promise<void>;
  onSyncBlueprintVerifications?: () => Promise<void>;
  onNavigateToVerify?: () => void;
}

interface TimelineSegment {
  step: PlaybackStep;
  index: number;
  startMs: number;
  endMs: number;
  durationMs: number;
}

const NODE_TYPE_META: Record<
  SpecNode["nodeType"],
  { label: string; color: string }
> = {
  trigger: { label: "上游入口", color: "var(--accent-cobalt)" },
  gate: { label: "约束校验", color: "var(--accent-amber)" },
  service: { label: "业务处理", color: "var(--accent-teal)" },
  transform: { label: "数据转换", color: "var(--accent-emerald)" },
  downstream: { label: "下游落点", color: "var(--accent-emerald)" },
  fallback: { label: "异常兜底", color: "var(--accent-crimson)" },
};

const DOWNSTREAM_KIND_LABEL: Record<string, string> = {
  db_table: "数据库表",
  mq_topic: "消息队列",
  webhook: "Webhook",
  downstream_service: "下游服务",
  ui_view: "前端界面",
};

const CONSTRAINT_KIND_LABEL: Record<string, string> = {
  validation: "校验",
  auth: "权限",
  idempotency: "幂等",
  lock: "并发锁",
  rate_limit: "限流",
  sla: "性能 SLA",
};

function formatTimecode(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSec = clamped / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const tenths = Math.floor((clamped % 1000) / 100);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}

function buildStepsForBranch(
  feature: Feature,
  mode: "happy" | "fallback",
  fallbackConstraintId: string | null,
): PlaybackStep[] {
  const { spec } = feature;
  if (mode === "happy") {
    const existing = spec.playbackSteps.filter((s) => s.branch === "happy");
    if (existing.length > 0) return existing;
    const happyNodes = spec.nodes.filter((n) => n.nodeType !== "fallback");
    return happyNodes.map((n, idx) => {
      const incoming = spec.edges.find((e) => e.target === n.id && e.branch === "happy");
      return {
        id: `auto_h_${idx}`,
        title: `${idx + 1}. ${n.label}`,
        branch: "happy",
        activeNodeIds: [n.id],
        activeEdgeIds: incoming ? [incoming.id] : [],
        narration: n.summary,
        durationMs: 2200,
      };
    });
  }

  const constraint =
    spec.constraints.find((c) => c.id === fallbackConstraintId) ??
    spec.constraints.find((c) => Boolean(c.fallbackEdgeId));

  if (constraint?.fallbackEdgeId) {
    const matching = spec.playbackSteps.filter(
      (s) => s.branch === "fallback" && s.activeEdgeIds.includes(constraint.fallbackEdgeId!),
    );
    const fbEdge = spec.edges.find((e) => e.id === constraint.fallbackEdgeId);
    const happySteps = buildStepsForBranch(feature, "happy", null);
    const interceptIdx = fbEdge
      ? happySteps.findIndex((s) => s.activeNodeIds.includes(fbEdge.source))
      : -1;
    const prefix = interceptIdx >= 0 ? happySteps.slice(0, interceptIdx + 1) : happySteps.slice(0, 1);

    if (matching.length > 0) {
      return [...prefix, ...matching];
    }
    if (fbEdge) {
      const targetNode = spec.nodes.find((n) => n.id === fbEdge.target);
      return [
        ...prefix,
        {
          id: `auto_fb_${constraint.id}`,
          title: `异常拦截：${constraint.label}`,
          branch: "fallback",
          activeNodeIds: [fbEdge.source, fbEdge.target],
          activeEdgeIds: [fbEdge.id],
          narration: `${constraint.rule} → ${constraint.fallbackBehavior ?? targetNode?.summary ?? "执行兜底响应"}`,
          durationMs: 3200,
        },
      ];
    }
  }

  const fallbackSteps = spec.playbackSteps.filter((s) => s.branch === "fallback");
  return fallbackSteps.length > 0 ? fallbackSteps : buildStepsForBranch(feature, "happy", null);
}

function renderNodeIcon(nodeType: SpecNode["nodeType"]) {
  switch (nodeType) {
    case "trigger":
      return <Zap className="w-3.5 h-3.5" />;
    case "gate":
      return <ShieldAlert className="w-3.5 h-3.5" />;
    case "service":
      return <Cpu className="w-3.5 h-3.5" />;
    case "transform":
    case "downstream":
      return <Database className="w-3.5 h-3.5" />;
    case "fallback":
      return <AlertOctagon className="w-3.5 h-3.5" />;
  }
}

export function RemotionSpecStudio({
  feature,
  focusedNodeId,
  nodeProgress,
  onEditSpec,
  onDeleteFeature,
  onAttachDemo,
  onUploadVideo,
  onDeriveTasks,
  onSaveStoryboard,
  onSyncBlueprintVerifications,
  onNavigateToVerify,
}: RemotionSpecStudioProps) {
  const { spec } = feature;
  const auditReport = useMemo(() => auditSpecCompleteness(spec), [spec]);
  const [headerAuditOpen, setHeaderAuditOpen] = useState(false);
  const [syncingHeaderVers, setSyncingHeaderVers] = useState(false);
  const [viewMode, setViewMode] = useState<"blueprint" | "flow" | "topology" | "demo">("demo");
  const [demoStageMode, setDemoStageMode] = useState<"remotion" | "interactive">("remotion");
  const [demoEditorNonce, setDemoEditorNonce] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [blueprintJumpNodeId, setBlueprintJumpNodeId] = useState<string | null>(null);
  const [branchMode, setBranchMode] = useState<"happy" | "fallback">("happy");
  const [activeFallbackConstraintId, setActiveFallbackConstraintId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadMs, setPlayheadMs] = useState(0);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [loop, setLoop] = useState(true);
  const [contractFirst, setContractFirst] = useState(true);
  const [deriving, setDeriving] = useState(false);
  const [showRawJson, setShowRawJson] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);

  const fallbackConstraints = useMemo(
    () => spec.constraints.filter((c) => Boolean(c.fallbackEdgeId)),
    [spec.constraints],
  );

  const activeSteps = useMemo(
    () => buildStepsForBranch(feature, branchMode, activeFallbackConstraintId),
    [feature, branchMode, activeFallbackConstraintId],
  );

  const timelineSegments = useMemo<TimelineSegment[]>(() => {
    let cursor = 0;
    return activeSteps.map((step, index) => {
      const durationMs = Math.max(1400, step.durationMs || 2200);
      const seg: TimelineSegment = {
        step,
        index,
        startMs: cursor,
        endMs: cursor + durationMs,
        durationMs,
      };
      cursor += durationMs;
      return seg;
    });
  }, [activeSteps]);

  const totalDurationMs = useMemo(
    () => Math.max(1000, timelineSegments.reduce((sum, s) => sum + s.durationMs, 0)),
    [timelineSegments],
  );

  useEffect(() => {
    setPlayheadMs(0);
    setIsPlaying(false);
    setShowRawJson(false);
  }, [feature.id, branchMode, activeFallbackConstraintId]);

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

  useEffect(() => {
    if (!isPlaying || viewMode !== "flow") return;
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

  useEffect(() => {
    if (viewMode !== "flow") return;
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

  const triggerFallbackConstraint = useCallback(
    (constraint: SpecConstraint) => {
      if (branchMode === "fallback" && activeFallbackConstraintId === constraint.id) {
        setBranchMode("happy");
        setActiveFallbackConstraintId(null);
        return;
      }
      setBranchMode("fallback");
      setActiveFallbackConstraintId(constraint.id);
      setTimeout(() => {
        setIsPlaying(true);
      }, 30);
    },
    [branchMode, activeFallbackConstraintId],
  );

  const nodeMap = useMemo(() => new Map(spec.nodes.map((n) => [n.id, n])), [spec.nodes]);
  const primaryActiveNodeId =
    activeStep?.activeNodeIds[activeStep.activeNodeIds.length - 1] ?? spec.nodes[0]?.id;
  const activeNode = primaryActiveNodeId ? nodeMap.get(primaryActiveNodeId) ?? null : null;

  // Ordered pipeline nodes for the active branch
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

  const stateTransitions = useMemo(() => {
    return pipelineNodes
      .filter((n) => Boolean(n.stateTransition))
      .map((n) => ({ nodeId: n.id, transition: n.stateTransition! }));
  }, [pipelineNodes]);

  const initialPayloadEntries = useMemo(
    () => Object.entries(spec.trigger.initialPayload ?? {}),
    [spec.trigger.initialPayload],
  );

  const scrubToClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    setPlayheadMs(ratio * totalDurationMs);
  };

  const isPrimaryDemo = viewMode === "demo";
  const isPrimaryBlueprint = viewMode === "blueprint";

  /* Single Clean Apple/Notion Document Header — replaces 3 stacked toolbars! */
  const cleanDocumentHeader = (
    <div className="px-6 pt-5 pb-3 flex items-center justify-between gap-4 shrink-0">
      <div className="min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-base sm:text-lg font-semibold tracking-tight text-ink m-0 truncate">
            {feature.title}
          </h1>
          {viewMode === "topology" && (
            <span className="text-[11px] px-2 py-0.5 rounded-full surface-subtle text-ink-secondary shrink-0">
              全景流图
            </span>
          )}
          {viewMode === "flow" && (
            <span className="text-[11px] px-2 py-0.5 rounded-full surface-subtle text-ink-secondary shrink-0">
              分步演示
            </span>
          )}
          {viewMode === "demo" && demoStageMode === "interactive" && (
            <span className="text-[11px] px-2 py-0.5 rounded-full surface-subtle text-ink-secondary shrink-0">
              交互沙盘
            </span>
          )}
        </div>
        <div className="text-xs text-ink-muted mt-0.5 flex items-center gap-2 truncate">
          {feature.reqCode && <span className="font-mono shrink-0">{feature.reqCode}</span>}
          {feature.reqCode && <span aria-hidden="true">·</span>}
          <span className="truncate">{spec.summary || spec.trigger.entryPoint}</span>
        </div>
      </div>

      {/* Right: Stitch Capsule Switch + Readiness Pill + Overflow "⋯" Menu */}
      <div className="flex items-center gap-2 shrink-0">
        <div
          className="inline-flex rounded-full p-1 text-xs border"
          style={{ background: "var(--surface-high)", borderColor: "var(--border)" }}
        >
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setDemoStageMode("remotion");
              setViewMode("demo");
            }}
            aria-pressed={isPrimaryDemo}
            className="relative inline-flex items-center gap-1.5 px-3 py-1 rounded-full cursor-pointer whitespace-nowrap transition-colors"
            style={{
              color: isPrimaryDemo ? "var(--ink-primary)" : "var(--ink-secondary)",
              fontWeight: isPrimaryDemo ? 600 : 500,
            }}
          >
            {isPrimaryDemo && (
              <motion.span
                layoutId="studio-view-mode-pill"
                aria-hidden="true"
                transition={{ type: "spring", stiffness: 520, damping: 36 }}
                className="absolute inset-0 rounded-full shadow-xs"
                style={{ background: "var(--bg-surface)" }}
              />
            )}
            <Clapperboard className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
            <span className="relative z-10">演示</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setViewMode("blueprint");
            }}
            aria-pressed={isPrimaryBlueprint}
            className="relative inline-flex items-center gap-1.5 px-3 py-1 rounded-full cursor-pointer whitespace-nowrap transition-colors"
            style={{
              color: isPrimaryBlueprint ? "var(--ink-primary)" : "var(--ink-secondary)",
              fontWeight: isPrimaryBlueprint ? 600 : 500,
            }}
          >
            {isPrimaryBlueprint && (
              <motion.span
                layoutId="studio-view-mode-pill"
                aria-hidden="true"
                transition={{ type: "spring", stiffness: 520, damping: 36 }}
                className="absolute inset-0 rounded-full shadow-xs"
                style={{ background: "var(--bg-surface)" }}
              />
            )}
            <Layers className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
            <span className="relative z-10">蓝图</span>
          </button>
        </div>

        {/* Stitch Readiness Capsule Pill directly visible in document header */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => setHeaderAuditOpen(true)}
              aria-label={`需求就绪度 ${auditReport.score}%`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-opacity hover:opacity-90"
              style={{
                background:
                  auditReport.grade === "ready"
                    ? "var(--success-container)"
                    : auditReport.grade === "needs_polish"
                      ? "var(--warning-container)"
                      : "var(--danger-container)",
                color:
                  auditReport.grade === "ready"
                    ? "var(--on-success-container)"
                    : auditReport.grade === "needs_polish"
                      ? "var(--on-warning-container)"
                      : "var(--on-danger-container)",
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{
                  background:
                    auditReport.grade === "ready"
                      ? "var(--accent-emerald)"
                      : auditReport.grade === "needs_polish"
                        ? "var(--accent-amber)"
                        : "var(--accent-crimson)",
                }}
              />
              <span className="font-mono tabular-nums">就绪度 {auditReport.score}%</span>
              {auditReport.openQuestionCount > 0 && (
                <span className="text-[10.5px]">· {auditReport.openQuestionCount} 待决</span>
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent>点击展开 8 维需求工程就绪度体检抽屉</TooltipContent>
        </Tooltip>

        {/* Clean Overflow "⋯" Menu backed by Radix DropdownMenu Portal */}
        <DropdownMenu onOpenChange={(next) => !next && setConfirmDelete(false)}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="更多视图与操作"
              title="更多视图与操作"
              className="p-2 rounded-lg text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer transition-colors"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>需求操作</DropdownMenuLabel>
            <DropdownMenuItem
              disabled={deriving}
              onSelect={() => {
                setDeriving(true);
                void onDeriveTasks(contractFirst).finally(() => setDeriving(false));
              }}
            >
              <GitBranch className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
              <span>{deriving ? "拆解任务中…" : "一键生成研发任务"}</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onEditSpec()}>
              <Edit3 className="w-3.5 h-3.5 text-ink-secondary" />
              <span>编辑需求与 Spec</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                setViewMode("demo");
                setDemoEditorNonce((n) => n + 1);
              }}
            >
              <Upload className="w-3.5 h-3.5 text-ink-secondary" />
              <span>挂载外部 MP4 / Agent 指令</span>
            </DropdownMenuItem>

            <DropdownMenuSeparator />
            <DropdownMenuLabel>扩展视角</DropdownMenuLabel>
            <DropdownMenuItem
              onSelect={() => {
                setDemoStageMode("interactive");
                setViewMode("demo");
              }}
            >
              <Sparkles className="w-3.5 h-3.5 text-ink-secondary" />
              <span>交互实景沙盘</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                setIsPlaying(false);
                setViewMode("topology");
              }}
            >
              <Network className="w-3.5 h-3.5 text-ink-secondary" />
              <span>全景流图</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setViewMode("flow")}>
              <Workflow className="w-3.5 h-3.5 text-ink-secondary" />
              <span>分步演示</span>
            </DropdownMenuItem>

            <DropdownMenuSeparator />
            {!confirmDelete ? (
              <DropdownMenuItem
                variant="destructive"
                onSelect={(e) => {
                  e.preventDefault();
                  setConfirmDelete(true);
                }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>删除当前需求</span>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                variant="destructive"
                className="justify-center font-semibold bg-[var(--danger-container)] text-[var(--on-danger-container)]"
                onSelect={() => {
                  void onDeleteFeature();
                }}
              >
                确认永久删除？
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );

  const sharedAuditSheet = (
    <SpecAuditSheet
      open={headerAuditOpen}
      onOpenChange={setHeaderAuditOpen}
      feature={feature}
      onJumpToFix={(section) => onEditSpec(section)}
      onSyncVerifications={
        onSyncBlueprintVerifications
          ? async () => {
              setSyncingHeaderVers(true);
              try {
                await onSyncBlueprintVerifications();
              } finally {
                setSyncingHeaderVers(false);
              }
            }
          : undefined
      }
      syncingVerifications={syncingHeaderVers}
    />
  );

  if (viewMode === "blueprint") {
    return (
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden surface-canvas">
        {cleanDocumentHeader}
        <EngineeringBlueprintView
          feature={feature}
          focusedNodeId={blueprintJumpNodeId ?? focusedNodeId}
          onEditSpecSection={(section) => onEditSpec(section)}
          onSyncVerifications={onSyncBlueprintVerifications}
        />
        {sharedAuditSheet}
      </div>
    );
  }

  if (viewMode === "demo") {
    return (
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden surface-canvas">
        {cleanDocumentHeader}
        <RemotionDemoPlayer
          feature={feature}
          preferredStage={demoStageMode}
          openEditorNonce={demoEditorNonce}
          onAttachDemo={onAttachDemo}
          onUploadVideo={onUploadVideo}
          onSaveStoryboard={onSaveStoryboard}
          onOpenAudit={() => setHeaderAuditOpen(true)}
          onOpenBlueprint={() => setViewMode("blueprint")}
          onOpenVerify={onNavigateToVerify}
          onJumpToFlowNode={(nodeId) => {
            setViewMode("blueprint");
            setBlueprintJumpNodeId(nodeId);
            setTimeout(() => setBlueprintJumpNodeId(null), 1500);
          }}
        />
        {sharedAuditSheet}
      </div>
    );
  }

  if (viewMode === "topology") {
    return (
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden surface-canvas">
        {cleanDocumentHeader}
        <FlowCanvas
          feature={feature}
          focusedNodeId={focusedNodeId ?? null}
          nodeProgress={nodeProgress}
          onEditSpec={onEditSpec}
          onDeriveTasks={onDeriveTasks}
        />
      </div>
    );
  }

  const viewModeSwitcher = null;

  const playheadPct = Math.min(100, Math.max(0, (playheadMs / totalDurationMs) * 100));
  const isFallbackScene = activeStep?.branch === "fallback" || activeNode?.nodeType === "fallback";
  const activeNodeTypeMeta = activeNode
    ? NODE_TYPE_META[activeNode.nodeType]
    : NODE_TYPE_META.service;

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden surface-canvas">
      {/* Clean Action Toolbar */}
      <div
        className="px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ background: "var(--bg-surface)", borderColor: "var(--border)" }}
      >
        <div className="flex items-center gap-2 flex-wrap">
          {viewModeSwitcher}

          <span className="text-ink-muted hidden sm:inline">|</span>

          {/* Path / Fallback Switcher using human-readable business constraint names */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setBranchMode("happy");
                setActiveFallbackConstraintId(null);
              }}
              aria-pressed={branchMode === "happy"}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer border"
              style={{
                background:
                  branchMode === "happy"
                    ? "color-mix(in oklab, var(--accent-emerald) 14%, transparent)"
                    : "transparent",
                borderColor:
                  branchMode === "happy" ? "var(--accent-emerald)" : "var(--border-strong)",
                color: branchMode === "happy" ? "var(--accent-emerald)" : "var(--ink-secondary)",
              }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              正常流程
            </button>

            {fallbackConstraints.map((c) => {
              const selected = branchMode === "fallback" && activeFallbackConstraintId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => triggerFallbackConstraint(c)}
                  aria-pressed={selected}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer border"
                  style={{
                    background: selected
                      ? "color-mix(in oklab, var(--accent-crimson) 14%, transparent)"
                      : "transparent",
                    borderColor: selected ? "var(--accent-crimson)" : "var(--border-strong)",
                    color: selected ? "var(--accent-crimson)" : "var(--ink-secondary)",
                  }}
                  title={`模拟触发「${c.label}」拦截并查看兜底路径`}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>{c.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Actions: Edit, Inline-Confirm Delete, Derive Tasks */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onEditSpec()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border hover:bg-[var(--bg-subtle)] text-ink cursor-pointer"
            style={{ borderColor: "var(--border-strong)" }}
          >
            <Edit3 className="w-3.5 h-3.5" /> 编辑需求
          </button>

          <InlineDeleteButton
            onConfirm={onDeleteFeature}
            ariaLabel={`删除需求「${feature.title}」`}
            label="删除"
          />

          <label className="hidden md:inline-flex items-center gap-1.5 text-xs text-ink-secondary cursor-pointer select-none pl-1">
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
            style={{ background: "var(--accent-cobalt)" }}
          >
            <GitBranch className="w-3.5 h-3.5" />
            {deriving ? "拆解中..." : "生成研发任务"}
          </button>
        </div>
      </div>

      {/* Main Business-First Content Area */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4">
        <div className="max-w-[1400px] mx-auto space-y-3.5">
          {/* 1. Business Purpose + Core Entity State Machine Ribbon */}
          <section className="surface-card rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2 text-xs text-ink-muted">
                <span className="font-semibold text-ink">业务目标</span>
                {spec.dataEntities.length > 0 && (
                  <>
                    <span>·</span>
                    <span>
                      核心实体：
                      <strong className="text-ink-secondary font-medium">
                        {spec.dataEntities.map((e) => e.name).join("、")}
                      </strong>
                    </span>
                  </>
                )}
              </div>
              <p className="text-xs text-ink-secondary m-0 leading-relaxed">{spec.summary}</p>
            </div>

            {stateTransitions.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                <span className="text-[11px] font-medium text-ink-muted mr-0.5">状态流转</span>
                {stateTransitions.map((st, idx) => {
                  const isReached =
                    pipelineNodes.findIndex((n) => n.id === st.nodeId) <= activePipelineIdx;
                  const isHere = st.nodeId === activeNode?.id;
                  return (
                    <span
                      key={`${st.nodeId}-${idx}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[11px] transition-colors"
                      style={{
                        borderColor: isHere
                          ? isFallbackScene
                            ? "var(--accent-crimson)"
                            : "var(--accent-cobalt)"
                          : isReached
                            ? "var(--accent-emerald)"
                            : "var(--border)",
                        background: isHere
                          ? isFallbackScene
                            ? "color-mix(in oklab, var(--accent-crimson) 12%, transparent)"
                            : "color-mix(in oklab, var(--accent-cobalt) 12%, transparent)"
                          : isReached
                            ? "color-mix(in oklab, var(--accent-emerald) 10%, transparent)"
                            : "var(--bg-canvas)",
                        color: isHere
                          ? isFallbackScene
                            ? "var(--accent-crimson)"
                            : "var(--accent-cobalt)"
                          : isReached
                            ? "var(--accent-emerald)"
                            : "var(--ink-muted)",
                      }}
                    >
                      <span>{st.transition.from}</span>
                      <ArrowRight className="w-3 h-3" />
                      <span className="font-semibold">{st.transition.to}</span>
                    </span>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. Two-Column Core Architecture: Left 7 Cols (Upstream -> Data Flow -> Downstream), Right 5 Cols (Constraints & Scope) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
            {/* LEFT 7 COLS: End-to-End Business & Data Flow */}
            <div className="lg:col-span-7 space-y-3.5">
              {/* Upstream Trigger Card */}
              <section className="surface-card rounded-xl p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                    <span
                      className="w-5 h-5 rounded-md flex items-center justify-center"
                      style={{
                        background: "color-mix(in oklab, var(--accent-cobalt) 14%, transparent)",
                        color: "var(--accent-cobalt)",
                      }}
                    >
                      <Zap className="w-3.5 h-3.5" />
                    </span>
                    <span>上游触发</span>
                    <span className="font-normal text-ink-secondary">· {spec.trigger.actor}</span>
                  </div>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded-md surface-subtle text-ink">
                    {spec.trigger.entryPoint}
                  </span>
                </div>

                {spec.trigger.description && (
                  <p className="text-xs text-ink-secondary m-0 leading-relaxed">
                    {spec.trigger.description}
                  </p>
                )}

                {initialPayloadEntries.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[11px] text-ink-muted">带入关键数据：</span>
                    {initialPayloadEntries.map(([k, v]) => (
                      <span
                        key={k}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] border"
                        style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
                      >
                        <span className="font-mono font-medium text-ink">{k}</span>
                        <span className="text-ink-muted">=</span>
                        <span className="font-mono text-ink-secondary">{String(v)}</span>
                      </span>
                    ))}
                  </div>
                )}
              </section>

              {/* Animated Data Flow Pipeline + Active Step Business & Data Card */}
              <section
                className="surface-card rounded-xl overflow-hidden border"
                style={{
                  borderColor: isFallbackScene ? "var(--accent-crimson)" : "var(--border-strong)",
                }}
              >
                {/* Pipeline Header */}
                <div
                  className="px-4 py-2.5 border-b flex items-center justify-between gap-2 text-xs"
                  style={{
                    borderColor: "var(--border)",
                    background: isFallbackScene
                      ? "color-mix(in oklab, var(--accent-crimson) 8%, var(--bg-canvas))"
                      : "var(--bg-canvas)",
                  }}
                >
                  <div className="flex items-center gap-2 font-semibold text-ink">
                    <Layers
                      className="w-3.5 h-3.5"
                      style={{
                        color: isFallbackScene ? "var(--accent-crimson)" : "var(--accent-cobalt)",
                      }}
                    />
                    <span>数据流转路径</span>
                    <span className="font-mono text-[11px] font-normal text-ink-muted">
                      第 {activeStepIndex + 1} / {timelineSegments.length} 步
                    </span>
                  </div>
                  <span
                    className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                    style={{
                      background: isFallbackScene
                        ? "color-mix(in oklab, var(--accent-crimson) 14%, transparent)"
                        : "color-mix(in oklab, var(--accent-emerald) 14%, transparent)",
                      color: isFallbackScene ? "var(--accent-crimson)" : "var(--accent-emerald)",
                    }}
                  >
                    {isFallbackScene ? "异常拦截演示中" : "正常主流程"}
                  </span>
                </div>

                {/* Horizontal Animated Node Pipeline */}
                <div className="px-4 py-4 border-b" style={{ borderColor: "var(--border)" }}>
                  <div className="relative flex items-start justify-between gap-1.5">
                    {/* Background Rail */}
                    <div
                      className="absolute top-[19px] left-6 right-6 h-[2px] rounded-full"
                      style={{ background: "var(--border)" }}
                    />
                    {/* Animated Signal Beam */}
                    {pipelineNodes.length > 1 && (
                      <motion.div
                        className="absolute top-[19px] left-6 h-[2px] rounded-full"
                        style={{
                          background: isFallbackScene
                            ? "var(--accent-crimson)"
                            : "var(--accent-cobalt)",
                        }}
                        animate={{
                          width: `calc(${(activePipelineIdx / Math.max(1, pipelineNodes.length - 1)) * 100}% - 48px * ${
                            activePipelineIdx / Math.max(1, pipelineNodes.length - 1)
                          })`,
                        }}
                        transition={{ duration: 0.3, ease: "easeOut" }}
                      />
                    )}

                    {pipelineNodes.map((node, idx) => {
                      const isActive = node.id === activeNode?.id;
                      const isPast = idx < activePipelineIdx;
                      const isFbNode = node.nodeType === "fallback";
                      const meta = NODE_TYPE_META[node.nodeType];

                      // Find data capsule label entering this node
                      const incomingEdge = spec.edges.find(
                        (e) => e.target === node.id && e.branch === (isFbNode ? "fallback" : "happy"),
                      );

                      return (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => {
                            setIsPlaying(false);
                            const match = timelineSegments.find((s) =>
                              s.step.activeNodeIds.includes(node.id),
                            );
                            if (match) setPlayheadMs(match.startMs + 20);
                          }}
                          className="relative z-10 flex-1 min-w-0 flex flex-col items-center gap-1.5 cursor-pointer group px-1"
                        >
                          <motion.div
                            animate={{ scale: isActive ? 1.12 : 1 }}
                            transition={{ duration: 0.2 }}
                            className="w-9 h-9 rounded-xl flex items-center justify-center border-2 transition-colors"
                            style={{
                              background: isActive
                                ? isFbNode
                                  ? "var(--accent-crimson)"
                                  : "var(--accent-cobalt)"
                                : isPast
                                  ? "color-mix(in oklab, var(--accent-emerald) 14%, var(--bg-surface))"
                                  : "var(--bg-surface)",
                              borderColor: isActive
                                ? isFbNode
                                  ? "var(--accent-crimson)"
                                  : "var(--accent-cobalt)"
                                : isPast
                                  ? "var(--accent-emerald)"
                                  : "var(--border-strong)",
                              color: isActive
                                ? "#ffffff"
                                : isPast
                                  ? "var(--accent-emerald)"
                                  : meta.color,
                              boxShadow: isActive
                                ? `0 6px 18px -4px color-mix(in oklab, ${
                                    isFbNode ? "var(--accent-crimson)" : "var(--accent-cobalt)"
                                  } 55%, transparent)`
                                : "none",
                            }}
                          >
                            {renderNodeIcon(node.nodeType)}
                          </motion.div>

                          <div
                            className="text-[11px] text-center leading-tight line-clamp-2 font-medium"
                            style={{ color: isActive ? "var(--ink-primary)" : "var(--ink-secondary)" }}
                          >
                            {node.label}
                          </div>

                          {incomingEdge?.capsuleLabel && (
                            <span
                              className="text-[10px] font-mono px-1.5 py-0.5 rounded surface-subtle text-ink-muted truncate max-w-full"
                              title={`流经数据：${incomingEdge.capsuleLabel}`}
                            >
                              {incomingEdge.capsuleLabel}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Active Step Detail: Business Action + Human-Readable Data Flow Changes */}
                <AnimatePresence mode="wait">
                  {activeNode && (
                    <motion.div
                      key={`${activeNode.id}-${activeStepIndex}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.18 }}
                      className="p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="text-[11px] font-semibold px-2 py-0.5 rounded-md shrink-0"
                            style={{
                              background: `color-mix(in oklab, ${activeNodeTypeMeta.color} 14%, transparent)`,
                              color: activeNodeTypeMeta.color,
                            }}
                          >
                            {activeNodeTypeMeta.label}
                          </span>
                          <h2 className="text-sm font-bold text-ink m-0 truncate">
                            {activeNode.label}
                          </h2>
                        </div>
                        {activeNode.serviceRef && (
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded surface-subtle text-ink-secondary">
                            服务：{activeNode.serviceRef}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-ink-secondary m-0 leading-relaxed">
                        {activeStep?.narration || activeNode.summary}
                      </p>

                      {/* Human-Readable Data Flow Mutations (replaces noisy raw JSON wall) */}
                      <div
                        className="rounded-lg p-3 border space-y-2"
                        style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-ink">
                            本步数据变化与输出
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowRawJson((v) => !v)}
                            className="inline-flex items-center gap-1 text-[11px] text-ink-secondary hover:text-ink cursor-pointer"
                          >
                            <Code2 className="w-3 h-3" />
                            <span>{showRawJson ? "收起原始字段" : "查看原始 JSON"}</span>
                            {showRawJson ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                        </div>

                        {activeNode.payloadDiff && activeNode.payloadDiff.length > 0 ? (
                          <ul className="m-0 p-0 list-none space-y-1.5">
                            {activeNode.payloadDiff.map((diff, idx) => {
                              const badge =
                                diff.op === "add"
                                  ? { text: "新增", color: "var(--accent-emerald)" }
                                  : diff.op === "modify"
                                    ? { text: "变更", color: "var(--accent-amber)" }
                                    : { text: "移除", color: "var(--accent-crimson)" };
                              return (
                                <li
                                  key={`${diff.field}-${idx}`}
                                  className="flex flex-wrap items-baseline gap-2 text-xs leading-relaxed"
                                >
                                  <span
                                    className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded shrink-0"
                                    style={{
                                      background: `color-mix(in oklab, ${badge.color} 14%, transparent)`,
                                      color: badge.color,
                                    }}
                                  >
                                    {badge.text}
                                  </span>
                                  <span className="font-mono font-semibold text-ink">
                                    {diff.field}
                                  </span>
                                  <span className="font-mono text-[11.5px] text-ink-secondary">
                                    {diff.op === "modify" ? (
                                      <>
                                        <span className="line-through text-ink-muted mr-1">
                                          {JSON.stringify(diff.before)}
                                        </span>
                                        → <strong className="text-ink">{JSON.stringify(diff.after)}</strong>
                                      </>
                                    ) : diff.op === "add" ? (
                                      <>＝ <strong className="text-ink">{JSON.stringify(diff.after)}</strong></>
                                    ) : (
                                      <span className="line-through text-ink-muted">
                                        {JSON.stringify(diff.before)}
                                      </span>
                                    )}
                                  </span>
                                  {diff.note && (
                                    <span className="text-[11.5px] text-ink-muted">
                                      （{diff.note}）
                                    </span>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        ) : activeNode.payloadSnapshot &&
                          Object.keys(activeNode.payloadSnapshot).length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {Object.entries(activeNode.payloadSnapshot).map(([k, v]) => (
                              <span
                                key={k}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border surface-card"
                              >
                                <span className="font-mono font-medium text-ink">{k}</span>
                                <span className="text-ink-muted">=</span>
                                <span className="font-mono text-ink-secondary">
                                  {JSON.stringify(v)}
                                </span>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <div className="text-xs text-ink-muted">
                            本步透传上游业务数据，无新增字段变更。
                          </div>
                        )}

                        {activeNode.stateTransition && (
                          <div
                            className="pt-1.5 border-t flex items-center gap-2 text-xs"
                            style={{ borderColor: "var(--border)" }}
                          >
                            <span className="text-ink-muted">状态变化：</span>
                            <span className="font-medium text-ink">
                              {activeNode.stateTransition.entity}
                            </span>
                            <span className="font-mono text-ink-secondary">
                              {activeNode.stateTransition.from} →{" "}
                              <strong style={{ color: activeNodeTypeMeta.color }}>
                                {activeNode.stateTransition.to}
                              </strong>
                            </span>
                          </div>
                        )}

                        {/* Optional On-Demand Raw JSON Snapshot for Developers */}
                        {showRawJson && (
                          <pre
                            className="mt-2 p-2.5 rounded-lg border font-mono text-[11px] overflow-x-auto m-0 text-ink-secondary"
                            style={{
                              background: "var(--bg-surface)",
                              borderColor: "var(--border)",
                            }}
                          >
                            {JSON.stringify(
                              activeNode.payloadSnapshot ?? spec.trigger.initialPayload ?? {},
                              null,
                              2,
                            )}
                          </pre>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>

              {/* Downstream Impact Cards */}
              <section className="surface-card rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                    <span
                      className="w-5 h-5 rounded-md flex items-center justify-center"
                      style={{
                        background: "color-mix(in oklab, var(--accent-emerald) 14%, transparent)",
                        color: "var(--accent-emerald)",
                      }}
                    >
                      <Database className="w-3.5 h-3.5" />
                    </span>
                    <span>下游影响与落点 ({spec.downstream.length})</span>
                  </div>
                  <span className="text-[11px] text-ink-muted">
                    流转到对应步骤时自动高亮
                  </span>
                </div>

                {spec.downstream.length === 0 ? (
                  <div className="text-xs text-ink-muted">暂无下游落点定义</div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {spec.downstream.map((d) => {
                      const lit = d.nodeId === activeNode?.id;
                      return (
                        <div
                          key={d.id}
                          className="rounded-lg px-3 py-2 border transition-colors space-y-0.5"
                          style={{
                            borderColor: lit ? "var(--accent-emerald)" : "var(--border)",
                            background: lit
                              ? "color-mix(in oklab, var(--accent-emerald) 10%, var(--bg-surface))"
                              : "var(--bg-canvas)",
                          }}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono font-semibold text-ink truncate">
                              {d.target}
                            </span>
                            <span className="text-[10.5px] px-1.5 py-0.5 rounded surface-subtle text-ink-secondary shrink-0">
                              {DOWNSTREAM_KIND_LABEL[d.kind] ?? d.kind}
                            </span>
                          </div>
                          <div className="text-[11.5px] text-ink-secondary leading-snug">
                            {d.operation}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* RIGHT 5 COLS: Business Constraints, Fallback Rules, Invariants & Scope */}
            <div className="lg:col-span-5 space-y-3.5">
              {/* Constraints & Exception Rules */}
              <section className="surface-card rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                    <span
                      className="w-5 h-5 rounded-md flex items-center justify-center"
                      style={{
                        background: "color-mix(in oklab, var(--accent-amber) 16%, transparent)",
                        color: "var(--accent-amber)",
                      }}
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                    </span>
                    <span>业务约束与异常处理 ({spec.constraints.length})</span>
                  </div>
                  <span className="text-[11px] text-ink-muted">点击可演示拦截路径</span>
                </div>

                {spec.constraints.length === 0 ? (
                  <div className="text-xs text-ink-muted py-2">暂未配置约束规则</div>
                ) : (
                  <div className="space-y-2">
                    {spec.constraints.map((c) => {
                      const isThisFallback =
                        branchMode === "fallback" && activeFallbackConstraintId === c.id;
                      const isOnActiveNode =
                        c.targetType === "node" && c.targetId === activeNode?.id;
                      const targetNode =
                        c.targetType === "node" ? nodeMap.get(c.targetId) : undefined;

                      return (
                        <div
                          key={c.id}
                          className="rounded-lg p-3 border space-y-1.5 transition-colors"
                          style={{
                            borderColor: isThisFallback
                              ? "var(--accent-crimson)"
                              : isOnActiveNode
                                ? "var(--accent-amber)"
                                : "var(--border)",
                            background: isThisFallback
                              ? "color-mix(in oklab, var(--accent-crimson) 8%, var(--bg-canvas))"
                              : isOnActiveNode
                                ? "color-mix(in oklab, var(--accent-amber) 8%, var(--bg-canvas))"
                                : "var(--bg-canvas)",
                          }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                              <span
                                className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded shrink-0"
                                style={{
                                  background:
                                    "color-mix(in oklab, var(--accent-amber) 14%, transparent)",
                                  color: "var(--accent-amber)",
                                }}
                              >
                                {CONSTRAINT_KIND_LABEL[c.kind] ?? c.kind}
                              </span>
                              <span className="text-xs font-semibold text-ink">{c.label}</span>
                              {c.slaMs && (
                                <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded surface-subtle text-ink-secondary">
                                  耗时 &lt; {c.slaMs}ms
                                </span>
                              )}
                            </div>

                            {c.fallbackEdgeId && (
                              <button
                                type="button"
                                onClick={() => triggerFallbackConstraint(c)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer shrink-0"
                                style={{
                                  background: isThisFallback
                                    ? "var(--accent-crimson)"
                                    : "var(--bg-surface)",
                                  color: isThisFallback ? "#ffffff" : "var(--accent-crimson)",
                                  border: "1px solid var(--accent-crimson)",
                                }}
                              >
                                {isThisFallback ? "返回正常流" : "演示拦截"}
                              </button>
                            )}
                          </div>

                          <div className="text-xs text-ink-secondary leading-relaxed">
                            <strong className="text-ink font-medium">规则：</strong>
                            {c.rule}
                          </div>

                          {(c.fallbackBehavior || c.errorCode) && (
                            <div className="text-[11.5px] text-ink-secondary leading-relaxed">
                              <strong className="text-ink font-medium">兜底：</strong>
                              {c.fallbackBehavior ?? "拒绝请求并返回错误码"}
                              {c.errorCode && (
                                <span className="font-mono text-[10.5px] ml-1.5 px-1.5 py-0.5 rounded surface-subtle text-ink-muted">
                                  {c.errorCode}
                                </span>
                              )}
                            </div>
                          )}

                          {targetNode && (
                            <div className="text-[11px] text-ink-muted">
                              卡点节点：{targetNode.label}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Business Invariants */}
              <section className="surface-card rounded-xl p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                  <span
                    className="w-5 h-5 rounded-md flex items-center justify-center"
                    style={{
                      background: "color-mix(in oklab, var(--accent-crimson) 14%, transparent)",
                      color: "var(--accent-crimson)",
                    }}
                  >
                    <AlertOctagon className="w-3.5 h-3.5" />
                  </span>
                  <span>核心底线与不变量 ({spec.invariants.length})</span>
                </div>
                {spec.invariants.length === 0 ? (
                  <div className="text-xs text-ink-muted">暂无不变量约束</div>
                ) : (
                  <ul className="m-0 p-0 list-none space-y-2">
                    {spec.invariants.map((inv) => (
                      <li
                        key={inv.id}
                        className="flex items-start gap-2 text-xs text-ink-secondary leading-relaxed"
                      >
                        <CheckCircle2
                          className="w-3.5 h-3.5 shrink-0 mt-0.5"
                          style={{
                            color:
                              inv.severity === "must"
                                ? "var(--accent-crimson)"
                                : "var(--accent-cobalt)",
                          }}
                        />
                        <span>{inv.statement}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Out-of-Scope Boundaries */}
              <section className="surface-card rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                  <span
                    className="w-5 h-5 rounded-md flex items-center justify-center surface-subtle text-ink-secondary"
                  >
                    <Ban className="w-3.5 h-3.5" />
                  </span>
                  <span>本期不做（需求边界）</span>
                </div>
                {spec.outOfScope.length === 0 ? (
                  <div className="text-xs text-ink-muted">暂未声明排除范围</div>
                ) : (
                  <ul className="m-0 pl-4 space-y-1 text-xs text-ink-secondary leading-relaxed">
                    {spec.outOfScope.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Interactive Step Playback Bar */}
      <div
        className="border-t shrink-0 select-none"
        style={{ background: "var(--bg-surface)", borderColor: "var(--border-strong)" }}
      >
        <div
          className="px-4 py-1.5 border-b flex flex-wrap items-center justify-between gap-2"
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
              aria-label="上一步"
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
              {isPlaying ? "暂停" : "播放演示"}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                const next =
                  timelineSegments[Math.min(timelineSegments.length - 1, activeStepIndex + 1)];
                if (next) setPlayheadMs(next.startMs + 20);
              }}
              aria-label="下一步"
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
              aria-label="重置进度"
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
                  ? "color-mix(in oklab, var(--accent-cobalt) 14%, transparent)"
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
            <span className="hidden md:inline">Space 播放/暂停 · ←/→ 切换步骤 · 拖拽进度条定位</span>
          </div>
        </div>

        {/* Clean 2-Track Business Step Scrubber */}
        <div className="flex text-[11px]">
          <div
            className="w-24 shrink-0 border-r divide-y text-ink-muted font-medium"
            style={{ borderColor: "var(--border)", background: "var(--bg-canvas)" }}
          >
            <div className="h-7 px-2.5 flex items-center">流转步骤</div>
            <div className="h-7 px-2.5 flex items-center">规则卡点</div>
          </div>

          <div
            ref={trackRef}
            role="slider"
            tabIndex={0}
            aria-label="业务流转演示进度条"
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
            {/* Track 1: Business Steps */}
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
                          : "color-mix(in oklab, var(--accent-crimson) 20%, transparent)"
                        : active
                          ? "var(--accent-cobalt)"
                          : "color-mix(in oklab, var(--accent-cobalt) 14%, transparent)",
                      color: active ? "#ffffff" : "var(--ink-primary)",
                    }}
                    className="absolute top-1 bottom-1 rounded px-2 flex items-center text-[11px] font-medium truncate"
                    title={seg.step.title}
                  >
                    {seg.step.title}
                  </div>
                );
              })}
            </div>

            {/* Track 2: Clickable Constraint Gates */}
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
                      background: "color-mix(in oklab, var(--accent-amber) 16%, transparent)",
                      color: "var(--accent-amber)",
                      border: "1px solid color-mix(in oklab, var(--accent-amber) 38%, transparent)",
                    }}
                    className="absolute top-1 bottom-1 rounded px-2 flex items-center gap-1 text-[10.5px] font-medium truncate cursor-pointer hover:brightness-110"
                    title={`点击演示「${matched.label}」拦截路径`}
                  >
                    <ShieldAlert className="w-3 h-3 shrink-0" />
                    <span className="truncate">{matched.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Continuous Playhead Needle */}
            <div
              className="absolute top-0 bottom-0 w-0.5 pointer-events-none z-20"
              style={{ left: `${playheadPct}%`, background: "var(--accent-crimson)" }}
            >
              <div
                className="w-2.5 h-2.5 rounded-full -ml-[4px] -mt-[3px]"
                style={{ background: "var(--accent-crimson)" }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
