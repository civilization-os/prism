import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Clock,
  Film,
  Flame,
  GitCommitHorizontal,
  Pause,
  Play,
  RotateCcw,
  Save,
  Undo2,
  Zap,
} from "lucide-react";
import {
  computeSchedule,
  projectState,
  timestampToWorkHours,
  workHoursToTimestamp,
  type Feature,
  type NodeProgressStatus,
  type ScheduleAdjustment,
  type ScheduledTask,
  type Task,
  type TimelineEvent,
} from "@prism/core";
import { AdhocInterruptModal } from "./AdhocInterruptModal";

interface DominoGanttProps {
  feature: Feature;
  tasks: Task[];
  events: TimelineEvent[];
  onCommitSchedule: (payload: {
    adjustments: ScheduleAdjustment[];
    tag?: string;
    reason?: string;
  }) => Promise<void>;
  onInsertAdhoc: (payload: {
    title: string;
    assignee: string;
    estimateHours: number;
    startAt: number;
    reason: string;
  }) => Promise<{ delayHours: number; squeezedCount: number }>;
  onJumpToFlowNode: (nodeId: string) => void;
}

const HOUR_PX = 22;
const ROW_H = 54;
const LEFT_COL_W = 256;

const NODE_STATUS_COLORS: Record<NodeProgressStatus, string> = {
  idle: "var(--border-strong)",
  todo: "var(--ink-muted)",
  in_progress: "var(--accent-cobalt)",
  done: "var(--accent-emerald)",
  blocked: "var(--accent-amber)",
  failed: "var(--accent-crimson)",
};

export function DominoGantt({
  feature,
  tasks,
  events,
  onCommitSchedule,
  onInsertAdhoc,
  onJumpToFlowNode,
}: DominoGanttProps) {
  // What-If Sandbox draft overrides (pure local 60fps computeSchedule preview)
  const [draftOverrides, setDraftOverrides] = useState<
    Record<string, Partial<Pick<Task, "startAt" | "estimateHours" | "assignee" | "status">>>
  >({});
  const [adhocOpen, setAdhocOpen] = useState(false);
  const [committing, setCommitting] = useState(false);

  // Drag state
  const dragStateRef = useRef<{
    taskId: string;
    initialX: number;
    initialStartHours: number;
  } | null>(null);

  // Time-lapse Evolution Replay state (Event Sourcing)
  const [replayActive, setReplayActive] = useState(false);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replayFrame, setReplayFrame] = useState(Math.max(1, events.length));

  useEffect(() => {
    setDraftOverrides({});
    setReplayFrame(Math.max(1, events.length));
  }, [feature.id, events.length]);

  // 15-second auto-playback across all keyframes
  useEffect(() => {
    if (!replayActive || !replayPlaying || events.length <= 1) return;
    const perFrameMs = Math.max(900, Math.round(15000 / events.length));
    const timer = window.setTimeout(() => {
      setReplayFrame((prev) => {
        if (prev >= events.length) {
          setReplayPlaying(false);
          return events.length;
        }
        return prev + 1;
      });
    }, perFrameMs);
    return () => window.clearTimeout(timer);
  }, [replayActive, replayPlaying, replayFrame, events.length]);

  // Baseline live schedule (without draft overrides)
  const liveSchedule = useMemo(() => computeSchedule(tasks), [tasks]);

  // Draft tasks merged with What-If overrides
  const draftTasks = useMemo(() => {
    if (Object.keys(draftOverrides).length === 0) return tasks;
    return tasks.map((t) => {
      const ov = draftOverrides[t.id];
      return ov ? { ...t, ...ov } : t;
    });
  }, [tasks, draftOverrides]);

  const draftSchedule = useMemo(
    () =>
      computeSchedule(draftTasks, {
        baselineStartAt: liveSchedule.baselineStartAt,
      }),
    [draftTasks, liveSchedule.baselineStartAt],
  );

  // Projected replay state when Evolution Replay is active
  const replayProjection = useMemo(() => {
    if (!replayActive) return null;
    const sliced = events.slice(0, Math.max(1, Math.min(events.length, replayFrame)));
    return projectState(sliced, {
      initialSpec: feature.spec,
      baselineStartAt: liveSchedule.baselineStartAt,
    });
  }, [replayActive, events, replayFrame, feature.spec, liveSchedule.baselineStartAt]);

  const activeSchedule = replayProjection ? replayProjection.schedule : draftSchedule;
  const activeTasks = activeSchedule.scheduledTasks;
  const hasDraftChanges = Object.keys(draftOverrides).length > 0 && !replayActive;
  const deltaHours = Number(
    (draftSchedule.totalDurationHours - liveSchedule.totalDurationHours).toFixed(1),
  );

  // Current node progress map for synchronized Flow Strip
  const nodeProgress: Record<string, NodeProgressStatus> = useMemo(() => {
    if (replayProjection) return replayProjection.nodeProgress;
    return projectState(events, { initialSpec: feature.spec }).nodeProgress;
  }, [replayProjection, events, feature.spec]);

  const totalHoursSpan = Math.max(
    24,
    Math.ceil((activeSchedule.totalDurationHours + activeSchedule.integrationBufferHours + 4) / 8) * 8,
  );
  const totalDays = Math.ceil(totalHoursSpan / 8);
  const timelineWidth = totalHoursSpan * HOUR_PX;

  const assignees = useMemo(
    () =>
      Array.from(
        new Set(tasks.map((t) => t.assignee).filter((a): a is string => Boolean(a))),
      ).sort(),
    [tasks],
  );

  // Pointer drag handlers for 60fps What-If horizontal shift
  const handleStartDrag = (task: ScheduledTask, clientX: number) => {
    if (replayActive || task.kind === "adhoc_interrupt") return;
    dragStateRef.current = {
      taskId: task.id,
      initialX: clientX,
      initialStartHours: task.earliestStartHours,
    };

    const onPointerMove = (e: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds) return;
      const dx = e.clientX - ds.initialX;
      const deltaH = Math.round(dx / HOUR_PX);
      const nextStartH = Math.max(0, ds.initialStartHours + deltaH);
      const nextStartAt = workHoursToTimestamp(liveSchedule.baselineStartAt, nextStartH, 8);
      setDraftOverrides((prev) => ({
        ...prev,
        [ds.taskId]: { ...prev[ds.taskId], startAt: nextStartAt },
      }));
    };

    const onPointerUp = () => {
      dragStateRef.current = null;
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  const handleCommitDraft = async () => {
    const adjustments: ScheduleAdjustment[] = Object.entries(draftOverrides).map(
      ([taskId, ov]) => ({
        taskId,
        ...ov,
      }),
    );
    if (adjustments.length === 0) return;
    setCommitting(true);
    try {
      await onCommitSchedule({
        adjustments,
        tag:
          deltaHours > 0
            ? `沙盒排期调整（顺延 +${deltaHours}h）`
            : deltaHours < 0
              ? `沙盒排期提速（${deltaHours}h）`
              : "排期微调关键帧",
        reason: "What-If 沙盒试排确认应用",
      });
      setDraftOverrides({});
    } finally {
      setCommitting(false);
    }
  };

  const taskRowIndex = useMemo(() => {
    const map = new Map<string, number>();
    activeTasks.forEach((t, i) => map.set(t.id, i));
    return map;
  }, [activeTasks]);

  const happyNodes = useMemo(
    () => feature.spec.nodes.filter((n) => n.nodeType !== "fallback"),
    [feature.spec.nodes],
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden surface-canvas">
      {/* Top Action & Metric Bar */}
      <div
        className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
        style={{ background: "var(--bg-surface)", borderColor: "var(--border)" }}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Evolution Replay Toggle */}
          <button
            type="button"
            disabled={events.length === 0}
            onClick={() => {
              const next = !replayActive;
              setReplayActive(next);
              setReplayPlaying(false);
              if (next) {
                setDraftOverrides({});
                setReplayFrame(1);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
            style={{
              background: replayActive ? "var(--accent-cobalt)" : "var(--bg-subtle)",
              color: replayActive ? "#ffffff" : "var(--ink-primary)",
            }}
          >
            <Film className="w-3.5 h-3.5" />
            {replayActive ? "退出回放" : `变更回放 (${events.length} 步)`}
          </button>

          {!replayActive && (
            <button
              type="button"
              onClick={() => setAdhocOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: "var(--warning-container)",
                color: "var(--on-warning-container)",
                borderColor: "color-mix(in srgb, var(--accent-amber) 45%, transparent)",
              }}
            >
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />+ 插入临时任务
            </button>
          )}

          {/* KPI pills */}
          <div className="flex items-center gap-2 text-xs text-ink-secondary tabular-nums">
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md surface-subtle">
              <Clock className="w-3.5 h-3.5 text-ink-muted" />
              总工期 <strong className="text-ink font-mono">{activeSchedule.totalDurationHours}h</strong>
            </span>
            <span
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md"
              style={{
                background: "color-mix(in oklab, var(--accent-crimson) 10%, transparent)",
                color: "var(--accent-crimson)",
              }}
            >
              <Flame className="w-3.5 h-3.5" />
              关键路径 {activeSchedule.criticalPathIds.length} 项
            </span>
            <span className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-md surface-subtle">
              联调缓冲 +{activeSchedule.integrationBufferHours}h
            </span>
          </div>
        </div>

        {/* Draft Schedule Commit Banner */}
        {hasDraftChanges && (
          <div
            className="flex items-center gap-2 px-3 py-1 rounded-lg border"
            style={{
              background: "color-mix(in oklab, var(--accent-cobalt) 10%, var(--bg-surface))",
              borderColor: "var(--accent-cobalt)",
            }}
          >
            <span className="text-xs font-medium text-ink tabular-nums">
              试排预览：
              <strong
                style={{
                  color:
                    deltaHours > 0
                      ? "var(--accent-crimson)"
                      : deltaHours < 0
                        ? "var(--accent-emerald)"
                        : "var(--ink-primary)",
                }}
              >
                {deltaHours > 0
                  ? `发版顺延 +${deltaHours}h`
                  : deltaHours < 0
                    ? `发版提前 ${deltaHours}h`
                    : "无发版延期影响"}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setDraftOverrides({})}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] surface-subtle text-ink-secondary hover:text-ink cursor-pointer"
            >
              <Undo2 className="w-3 h-3" /> 放弃
            </button>
            <button
              type="button"
              disabled={committing}
              onClick={() => void handleCommitDraft()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold text-white cursor-pointer"
              style={{ background: "var(--accent-cobalt)" }}
            >
              <Save className="w-3 h-3" />
              {committing ? "提交中..." : "应用并记入关键帧"}
            </button>
          </div>
        )}
      </div>

      {/* Synchronized Mini Flow Progress Strip (lights up during Time-lapse Replay!) */}
      <div
        className="px-4 py-2 border-b flex items-center gap-2 overflow-x-auto"
        style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
      >
        <span className="text-[11px] font-semibold text-ink-muted shrink-0 uppercase tracking-wider">
          功能流图同步状态
        </span>
        <div className="flex items-center gap-1.5">
          {happyNodes.map((node, idx) => {
            const st = nodeProgress[node.id] ?? "idle";
            const color = NODE_STATUS_COLORS[st];
            return (
              <div key={node.id} className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onJumpToFlowNode(node.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-all cursor-pointer hover:opacity-85"
                  style={{
                    backgroundColor:
                      st === "done" || st === "in_progress" || st === "failed"
                        ? `color-mix(in srgb, ${color} 14%, var(--bg-surface))`
                        : "var(--bg-surface)",
                    borderColor: color,
                    color: st === "idle" ? "var(--ink-secondary)" : color,
                  }}
                  title={`点击跳转至流图节点：${node.label}（状态：${st}）`}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span>{node.label}</span>
                </button>
                {idx < happyNodes.length - 1 && (
                  <ArrowRight className="w-3 h-3 text-ink-muted shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Gantt Matrix */}
      <div className="flex-1 overflow-auto min-h-0">
        {activeTasks.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center">
            <Clock className="w-8 h-8 text-ink-muted mb-2" />
            <div className="text-sm font-semibold text-ink">当前尚无排期任务</div>
            <p className="text-xs text-ink-secondary mt-1 max-w-md">
              前往「业务流」页点击「生成研发任务」，系统会自动继承上下游依赖并计算关键路径。
            </p>
          </div>
        ) : (
          <div style={{ minWidth: LEFT_COL_W + timelineWidth + 40 }}>
            {/* Timeline Day Header */}
            <div
              className="flex sticky top-0 z-20 border-b"
              style={{ background: "var(--bg-surface)", borderColor: "var(--border)" }}
            >
              <div
                className="shrink-0 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted border-r flex items-center justify-between"
                style={{ width: LEFT_COL_W, borderColor: "var(--border)" }}
              >
                <span>任务 / 负责人 / 估时</span>
                <span className="font-normal normal-case">可横向拖拽试排</span>
              </div>
              <div className="flex relative" style={{ width: timelineWidth }}>
                {Array.from({ length: totalDays }).map((_, dayIdx) => (
                  <div
                    key={dayIdx}
                    className="border-r px-2.5 py-2 text-[11px] font-mono text-ink-secondary flex items-center justify-between"
                    style={{ width: 8 * HOUR_PX, borderColor: "var(--border)" }}
                  >
                    <span className="font-semibold text-ink">Day {dayIdx + 1}</span>
                    <span className="text-[10px] text-ink-muted">
                      {dayIdx * 8}h – {(dayIdx + 1) * 8}h
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Task Rows + SVG Dependency Arrows */}
            <div className="relative">
              {/* SVG DAG Dependency Overlay */}
              <svg
                className="absolute top-0 pointer-events-none z-10"
                style={{
                  left: LEFT_COL_W,
                  width: timelineWidth,
                  height: activeTasks.length * ROW_H,
                }}
              >
                {activeTasks.map((task) => {
                  const dstRow = taskRowIndex.get(task.id);
                  if (dstRow === undefined) return null;
                  return task.deps.map((depId) => {
                    const srcTask = activeTasks.find((t) => t.id === depId);
                    const srcRow = taskRowIndex.get(depId);
                    if (!srcTask || srcRow === undefined) return null;
                    const x1 = srcTask.earliestFinishHours * HOUR_PX;
                    const y1 = srcRow * ROW_H + ROW_H / 2;
                    const x2 = task.earliestStartHours * HOUR_PX;
                    const y2 = dstRow * ROW_H + ROW_H / 2;
                    const midX = x1 + Math.max(14, (x2 - x1) / 2);
                    const isCritEdge = srcTask.isCritical && task.isCritical;
                    return (
                      <path
                        key={`${depId}->${task.id}`}
                        d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                        fill="none"
                        stroke={isCritEdge ? "var(--accent-crimson)" : "var(--border-strong)"}
                        strokeWidth={isCritEdge ? 1.8 : 1.2}
                        strokeDasharray={isCritEdge ? undefined : "3 3"}
                        opacity={isCritEdge ? 0.75 : 0.65}
                      />
                    );
                  });
                })}

                {/* Integration Buffer Zone */}
                <rect
                  x={activeSchedule.totalDurationHours * HOUR_PX}
                  y={0}
                  width={activeSchedule.integrationBufferHours * HOUR_PX}
                  height={activeTasks.length * ROW_H}
                  fill="color-mix(in srgb, var(--accent-teal) 8%, transparent)"
                />
              </svg>

              {activeTasks.map((task) => {
                const isInterrupt = task.kind === "adhoc_interrupt";
                const isContract = task.kind === "contract";
                const isBugfix = task.kind === "bugfix";
                const barColor = isInterrupt
                  ? "var(--accent-amber)"
                  : isContract
                    ? "var(--accent-teal)"
                    : isBugfix
                      ? "var(--accent-crimson)"
                      : task.isCritical
                        ? "var(--accent-crimson)"
                        : "var(--accent-cobalt)";

                return (
                  <div
                    key={task.id}
                    className="flex border-b hover:bg-[var(--bg-subtle)]/40 transition-colors"
                    style={{ height: ROW_H, borderColor: "var(--border)" }}
                  >
                    {/* Left Task Meta Column */}
                    <div
                      className="shrink-0 px-3.5 py-1.5 border-r flex flex-col justify-center gap-0.5 min-w-0"
                      style={{ width: LEFT_COL_W, borderColor: "var(--border)" }}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isInterrupt && (
                          <Zap className="w-3 h-3 shrink-0" style={{ color: "var(--accent-amber)" }} />
                        )}
                        {task.status === "done" && (
                          <Check className="w-3 h-3 shrink-0" style={{ color: "var(--accent-emerald)" }} />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (task.sourceNodeId) onJumpToFlowNode(task.sourceNodeId);
                          }}
                          className="text-xs font-medium text-ink truncate text-left hover:underline cursor-pointer"
                          title={
                            task.sourceNodeId
                              ? `${task.title}（点击定位到流图节点）`
                              : task.title
                          }
                        >
                          {task.title}
                        </button>
                      </div>
                      <div className="flex items-center gap-2 text-[10.5px] text-ink-muted tabular-nums">
                        <span className="font-medium text-ink-secondary">
                          {task.assignee ?? "未指派"}
                        </span>
                        <span className="font-mono">{task.estimateHours}h</span>
                        {task.isCritical && (
                          <span
                            className="px-1 rounded text-[9.5px] font-semibold"
                            style={{
                              background:
                                "color-mix(in srgb, var(--accent-crimson) 14%, transparent)",
                              color: "var(--accent-crimson)",
                            }}
                          >
                            关键路径
                          </span>
                        )}
                        {task.wasSqueezedByInterrupt && (
                          <span
                            className="px-1 rounded text-[9.5px] font-semibold"
                            style={{
                              background:
                                "color-mix(in srgb, var(--accent-amber) 16%, transparent)",
                              color: "var(--accent-amber)",
                            }}
                          >
                            被插单挤压
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right Timeline Track */}
                    <div className="relative flex-1" style={{ width: timelineWidth }}>
                      {/* Day gridlines */}
                      {Array.from({ length: totalDays }).map((_, dayIdx) => (
                        <div
                          key={dayIdx}
                          className="absolute top-0 bottom-0 border-r pointer-events-none"
                          style={{
                            left: (dayIdx + 1) * 8 * HOUR_PX,
                            borderColor: "var(--border)",
                            opacity: 0.5,
                          }}
                        />
                      ))}

                      {/* Animated Task Segments (handles physical interrupt splitting seamlessly!) */}
                      {task.segments.map((seg, segIdx) => {
                        const segStartH = timestampToWorkHours(
                          activeSchedule.baselineStartAt,
                          seg.startAt,
                          8,
                        );
                        const segWidth = Math.max(22, seg.hours * HOUR_PX);
                        const segLeft = segStartH * HOUR_PX;

                        return (
                          <motion.div
                            key={`${task.id}-seg-${segIdx}`}
                            layout
                            transition={{ type: "spring", stiffness: 320, damping: 32 }}
                            onPointerDown={(e) => handleStartDrag(task, e.clientX)}
                            style={{
                              position: "absolute",
                              top: 10,
                              height: ROW_H - 20,
                              left: segLeft,
                              width: segWidth,
                              backgroundColor:
                                task.status === "done"
                                  ? "color-mix(in srgb, var(--accent-emerald) 85%, transparent)"
                                  : barColor,
                              cursor:
                                replayActive || isInterrupt ? "default" : "grab",
                              border: task.isCritical
                                ? "1.5px solid var(--ink-primary)"
                                : "1px solid transparent",
                            }}
                            className="rounded-lg px-2 flex items-center justify-between text-white text-[11px] font-medium shadow-sm select-none overflow-hidden z-20"
                            title={`${task.title} | ${seg.hours}h | 松弛时间 Slack=${task.slackHours}h`}
                          >
                            <span className="truncate">
                              {segIdx === 0 ? task.title : "↳ 续"}
                            </span>
                            <span className="font-mono text-[10px] opacity-90 ml-1 shrink-0 tabular-nums">
                              {seg.hours}h
                            </span>
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Assignee Daily Load Heatmap Footer */}
              {assignees.length > 0 && (
                <div
                  className="border-t mt-2"
                  style={{ borderColor: "var(--border-strong)", background: "var(--bg-surface)" }}
                >
                  <div
                    className="px-4 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted border-b"
                    style={{ borderColor: "var(--border)" }}
                  >
                    人员日负载热力条（标准产能 8h/天）
                  </div>
                  {assignees.map((assignee) => {
                    const buckets = activeSchedule.assigneeDailyLoad.filter(
                      (b) => b.assignee === assignee,
                    );
                    return (
                      <div
                        key={assignee}
                        className="flex border-b items-center"
                        style={{ height: 34, borderColor: "var(--border)" }}
                      >
                        <div
                          className="shrink-0 px-4 text-xs font-medium text-ink-secondary border-r h-full flex items-center"
                          style={{ width: LEFT_COL_W, borderColor: "var(--border)" }}
                        >
                          {assignee}
                        </div>
                        <div className="flex" style={{ width: timelineWidth }}>
                          {Array.from({ length: totalDays }).map((_, dayIdx) => {
                            const b = buckets.find((x) => x.dayIndex === dayIdx);
                            const util = b?.utilization ?? 0;
                            const pct = Math.round(util * 100);
                            const bg =
                              util === 0
                                ? "transparent"
                                : b?.hasInterrupt
                                  ? "color-mix(in srgb, var(--accent-amber) 24%, transparent)"
                                  : util >= 0.95
                                    ? "color-mix(in srgb, var(--accent-crimson) 18%, transparent)"
                                    : "color-mix(in srgb, var(--accent-emerald) 16%, transparent)";
                            return (
                              <div
                                key={dayIdx}
                                className="border-r px-2 h-full flex items-center justify-between text-[11px] font-mono tabular-nums"
                                style={{
                                  width: 8 * HOUR_PX,
                                  borderColor: "var(--border)",
                                  backgroundColor: bg,
                                }}
                              >
                                <span className="text-ink-secondary">
                                  {b?.allocatedHours ?? 0}h / 8h
                                </span>
                                <span
                                  className="font-semibold flex items-center gap-1"
                                  style={{
                                    color: b?.hasInterrupt
                                      ? "var(--accent-amber)"
                                      : util >= 0.95
                                        ? "var(--accent-crimson)"
                                        : "var(--ink-muted)",
                                  }}
                                >
                                  {b?.hasInterrupt && <AlertTriangle className="w-3 h-3" />}
                                  {pct}%
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom 15-Second Evolution Time-lapse Scrubber */}
      {replayActive && events.length > 0 && (
        <div
          className="px-4 py-3 border-t space-y-2"
          style={{
            background: "var(--bg-surface)",
            borderColor: "var(--border-strong)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (replayFrame >= events.length) setReplayFrame(1);
                  setReplayPlaying((p) => !p);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--accent-cobalt)" }}
              >
                {replayPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {replayPlaying ? "暂停回放" : "15 秒延时播放"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setReplayPlaying(false);
                  setReplayFrame(1);
                }}
                aria-label="回到 Day 0"
                className="p-1.5 rounded-lg surface-subtle text-ink-secondary cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <div className="flex items-center gap-1.5 text-xs">
                <GitCommitHorizontal className="w-4 h-4" style={{ color: "var(--accent-cobalt)" }} />
                <span className="font-semibold text-ink">
                  {replayProjection?.activeEvent?.tag ||
                    replayProjection?.activeEvent?.eventType ||
                    "初始状态"}
                </span>
                <span className="text-ink-muted font-mono text-[11px]">
                  ({replayProjection?.activeEvent?.actorType === "agent" ? "🤖 Agent" : "👤 Human"}:{" "}
                  {replayProjection?.activeEvent?.actorName})
                </span>
              </div>
            </div>
            <div className="text-xs font-mono text-ink-muted tabular-nums">
              KEYFRAME {replayFrame} / {events.length}
            </div>
          </div>

          {/* Keyframe slider pills */}
          <div className="flex items-center gap-1.5">
            {events.map((evt, idx) => {
              const frame = idx + 1;
              const isCurrent = frame === replayFrame;
              const isInterruptEvt = evt.eventType === "ADHOC_INSERTED";
              const isAgentEvt = evt.actorType === "agent";
              return (
                <button
                  key={evt.id}
                  type="button"
                  onClick={() => {
                    setReplayPlaying(false);
                    setReplayFrame(frame);
                  }}
                  title={`#${evt.seq} ${evt.tag ?? evt.eventType}`}
                  className="flex-1 h-2.5 rounded-full transition-all cursor-pointer"
                  style={{
                    backgroundColor: isCurrent
                      ? isInterruptEvt
                        ? "var(--accent-amber)"
                        : isAgentEvt
                          ? "var(--accent-emerald)"
                          : "var(--accent-cobalt)"
                      : frame < replayFrame
                        ? "color-mix(in srgb, var(--accent-cobalt) 40%, var(--border))"
                        : "var(--bg-subtle)",
                  }}
                />
              );
            })}
          </div>
        </div>
      )}

      <AdhocInterruptModal
        open={adhocOpen}
        assignees={assignees.length > 0 ? assignees : ["Liam", "Mia", "Alex"]}
        baselineStartAt={liveSchedule.baselineStartAt}
        onClose={() => setAdhocOpen(false)}
        onSubmit={async (payload) => {
          await onInsertAdhoc(payload);
        }}
      />
    </div>
  );
}
