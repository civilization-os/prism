import { useState } from "react";
import {
  Bot,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileJson,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Sparkles,
  Terminal,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import type {
  Entity,
  Feature,
  ReportVerificationResultInput,
  Task,
  UpsertVerificationInput,
  Verification,
} from "@prism/core";

import { InlineDeleteButton } from "../common/InlineDeleteButton";
import { PrismSelect } from "../common/PrismSelect";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "../ui/resizable";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";

interface VerificationPanelProps {
  feature: Feature;
  tasks: Task[];
  verifications: Verification[];
  entities: Entity[];
  onCreateVerification: (input: Omit<UpsertVerificationInput, "featureId">) => Promise<void>;
  onReportVerification: (
    verificationId: string,
    input: Omit<ReportVerificationResultInput, "verificationId">,
  ) => Promise<void>;
  onUpdateTaskStatus: (task: Task, status: Task["status"]) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onJumpToFlowNode: (nodeId: string) => void;
  onSyncFromBlueprint?: () => Promise<void>;
}

const STATUS_BADGE: Record<
  Verification["status"],
  { label: string; color: string; icon: typeof CheckCircle2 }
> = {
  pending: { label: "待验证", color: "var(--ink-muted)", icon: Clock },
  running: { label: "Agent 执行中", color: "var(--accent-cobalt)", icon: Loader2 },
  passed: { label: "验证通过", color: "var(--accent-emerald)", icon: CheckCircle2 },
  failed: { label: "验证失败", color: "var(--accent-crimson)", icon: XCircle },
};

export function VerificationPanel({
  feature,
  tasks,
  verifications,
  entities,
  onCreateVerification,
  onReportVerification,
  onUpdateTaskStatus,
  onDeleteTask,
  onJumpToFlowNode,
  onSyncFromBlueprint,
}: VerificationPanelProps) {
  const [selectedId, setSelectedId] = useState<string | null>(verifications[0]?.id ?? null);
  const [drawerOpen, setDrawerOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1200 : true,
  );
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newExpectation, setNewExpectation] = useState("");
  const [newTaskId, setNewTaskId] = useState<string>("");
  const [newEnv, setNewEnv] = useState("staging");
  const [reporting, setReporting] = useState(false);
  const [syncingBlueprint, setSyncingBlueprint] = useState(false);

  const selected =
    verifications.find((v) => v.id === selectedId) ?? verifications[0] ?? null;

  const passedCount = verifications.filter((v) => v.status === "passed").length;
  const passRate =
    verifications.length > 0 ? Math.round((passedCount / verifications.length) * 100) : 0;

  const handleAddVerification = async () => {
    if (!newTitle.trim() || !newExpectation.trim()) return;
    await onCreateVerification({
      title: newTitle.trim(),
      expectation: newExpectation.trim(),
      taskId: newTaskId || null,
      targetEnv: newEnv.trim() || null,
      status: "pending",
    });
    setNewTitle("");
    setNewExpectation("");
    setShowAddForm(false);
  };

  return (
    <div className="relative flex-1 flex min-h-0 overflow-hidden surface-canvas">
      {(() => {
        const leftPane = (
          <div className="h-full w-full overflow-y-auto p-5 space-y-6 min-w-0">
        {/* Summary KPI header */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="surface-card rounded-xl p-3.5 min-w-0">
            <div className="text-[11px] font-medium text-ink-muted">拆解任务进度</div>
            <div className="text-xl font-bold font-mono text-ink mt-1 tabular-nums whitespace-nowrap">
              {tasks.filter((t) => t.status === "done").length} / {tasks.length}
            </div>
          </div>
          <div className="surface-card rounded-xl p-3.5 min-w-0">
            <div className="text-[11px] font-medium text-ink-muted">验证点通过率</div>
            <div
              className="text-xl font-bold font-mono mt-1 tabular-nums whitespace-nowrap"
              style={{
                color:
                  passRate === 100 && verifications.length > 0
                    ? "var(--accent-emerald)"
                    : "var(--ink-primary)",
              }}
            >
              {passRate}%{" "}
              <span className="text-xs font-normal text-ink-muted">
                ({passedCount}/{verifications.length})
              </span>
            </div>
          </div>
          <div className="surface-card rounded-xl p-3.5 min-w-0">
            <div className="text-[11px] font-medium text-ink-muted">MCP 外部 Agent 协议</div>
            <div
              className="text-xs font-mono text-ink-secondary mt-2 truncate"
              title="report_verification_result"
            >
              report_verification_result
            </div>
          </div>
        </div>

        {/* Verification Points Section */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold m-0 text-ink">
              业务验证点与 Agent 证据槽 ({verifications.length})
            </h2>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {onSyncFromBlueprint && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={syncingBlueprint}
                      onClick={async () => {
                        setSyncingBlueprint(true);
                        try {
                          await onSyncFromBlueprint();
                        } finally {
                          setSyncingBlueprint(false);
                        }
                      }}
                    >
                      <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
                      <span>{syncingBlueprint ? "同步中…" : "从蓝图场景同步"}</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>把工程蓝图中的所有场景（Given/When/Then）一键转为验证点</TooltipContent>
                </Tooltip>
              )}
              <Button
                type="button"
                onClick={() => setShowAddForm((s) => !s)}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" /> 新增验证点
              </Button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDrawerOpen((v) => !v)}
                    aria-label={drawerOpen ? "收起 Agent 证据抽屉" : "展开 Agent 证据抽屉"}
                  >
                    {drawerOpen ? (
                      <PanelRightClose className="w-3.5 h-3.5" />
                    ) : (
                      <PanelRightOpen className="w-3.5 h-3.5" />
                    )}
                    <span>证据抽屉</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{drawerOpen ? "收起右侧 Agent 证据抽屉" : "展开右侧 Agent 证据抽屉"}</TooltipContent>
              </Tooltip>
            </div>
          </div>

          {showAddForm && (
            <div className="surface-card rounded-xl p-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <Input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="验证点标题，如：100并发防超卖验证"
                  className="sm:col-span-2"
                />
                <Input
                  type="text"
                  list="prism-env-entities"
                  value={newEnv}
                  onChange={(e) => setNewEnv(e.target.value)}
                  placeholder="目标环境 (staging)"
                  className="font-mono"
                />
                <datalist id="prism-env-entities">
                  {entities
                    .filter((e) => e.type === "env")
                    .map((e) => (
                      <option key={e.id} value={e.name} />
                    ))}
                </datalist>
              </div>
              <textarea
                value={newExpectation}
                onChange={(e) => setNewExpectation(e.target.value)}
                rows={2}
                placeholder="前置条件与预期业务结果（供外部 browser-use / k6 / ssh-mcp Agent 断言）"
                className="w-full px-3 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink"
                style={{ borderColor: "var(--border-strong)" }}
              />
              <div className="flex items-center justify-between gap-2">
                <PrismSelect
                  value={newTaskId}
                  onChange={setNewTaskId}
                  ariaLabel="关联任务"
                  className="min-w-[180px]"
                  options={[
                    { value: "", label: "关联任务（可选）" },
                    ...tasks.map((t) => ({ value: t.id, label: t.title })),
                  ]}
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="px-3 py-1.5 rounded-lg surface-subtle text-ink-secondary cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAddVerification()}
                    className="px-3 py-1.5 rounded-lg text-white font-semibold cursor-pointer"
                    style={{ background: "var(--accent-cobalt)" }}
                  >
                    创建
                  </button>
                </div>
              </div>
            </div>
          )}

          {verifications.length === 0 ? (
            <div className="surface-card rounded-xl p-6 text-center text-xs text-ink-muted">
              暂无验证点。点击右上角新增验证点，或由外部 Agent 通过 MCP `upsert_verification` 写入。
            </div>
          ) : (
            <div className="space-y-2">
              {verifications.map((ver) => {
                const badge = STATUS_BADGE[ver.status];
                const Icon = badge.icon;
                const isSelected = selected?.id === ver.id;
                const linkedTask = tasks.find((t) => t.id === ver.taskId);
                return (
                  <button
                    key={ver.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(ver.id);
                      setDrawerOpen(true);
                    }}
                    className="w-full text-left surface-card rounded-xl p-3.5 transition-all cursor-pointer"
                    style={{
                      borderColor: isSelected ? "var(--accent-cobalt)" : "var(--border)",
                      boxShadow: isSelected
                        ? "0 0 0 1px var(--accent-cobalt)"
                        : "none",
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-ink">{ver.title}</div>
                        <p className="text-[11.5px] text-ink-secondary mt-1 mb-0 leading-relaxed">
                          {ver.expectation}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-2 text-[10.5px] text-ink-muted">
                          {ver.targetEnv && (
                            <span className="font-mono px-1.5 py-0.5 rounded surface-subtle">
                              env:{ver.targetEnv}
                            </span>
                          )}
                          {linkedTask && <span>任务：{linkedTask.title}</span>}
                          {ver.evidence?.agentName && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Bot className="w-3 h-3" /> {ver.evidence.agentName}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold shrink-0"
                        style={{
                          background: `color-mix(in srgb, ${badge.color} 14%, transparent)`,
                          color: badge.color,
                        }}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {badge.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Compact Task List with Flow Node Jump */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold m-0 text-ink">
            派生任务列表 · 点击定位流图上下文 ({tasks.length})
          </h2>
          <div className="surface-card rounded-xl divide-y" style={{ borderColor: "var(--border)" }}>
            {tasks.length === 0 ? (
              <div className="p-5 text-center text-xs text-ink-muted">暂无拆解任务</div>
            ) : (
              tasks.map((task) => {
                const node = feature.spec.nodes.find((n) => n.id === task.sourceNodeId);
                return (
                  <div
                    key={task.id}
                    className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-ink">{task.title}</div>
                      <div className="text-[11px] text-ink-muted flex items-center gap-2 mt-0.5">
                        <span>{task.assignee ?? "未指派"}</span>
                        <span className="font-mono">{task.estimateHours}h</span>
                        <span className="font-mono uppercase text-[10px] px-1.5 py-0.5 rounded surface-subtle">
                          {task.kind}
                        </span>
                        {node && (
                          <button
                            type="button"
                            onClick={() => onJumpToFlowNode(node.id)}
                            className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                            style={{ color: "var(--accent-cobalt)" }}
                          >
                            <ExternalLink className="w-3 h-3" />
                            定位流图：{node.label}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <PrismSelect
                        value={task.status}
                        ariaLabel={`修改任务「${task.title}」状态`}
                        onChange={(val) =>
                          void onUpdateTaskStatus(task, val as Task["status"])
                        }
                        className="w-28"
                        triggerClassName="h-7"
                        align="right"
                        options={[
                          { value: "todo", label: "待开始" },
                          { value: "in_progress", label: "进行中" },
                          { value: "done", label: "已完成" },
                          { value: "blocked", label: "已阻塞" },
                        ]}
                      />
                      <InlineDeleteButton
                        compact
                        onConfirm={() => onDeleteTask(task.id)}
                        ariaLabel={`删除任务「${task.title}」`}
                        confirmLabel="确认"
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
        );

        const rightDrawer = (
          <aside
            aria-label="Agent 执行证据抽屉"
            className="h-full w-full overflow-y-auto p-4 space-y-4"
            style={{ background: "var(--bg-surface)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11.5px] font-semibold tracking-wide text-ink-muted">
                Agent 执行证据抽屉（1 秒抽查）
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label="关闭证据抽屉"
                    className="p-1 rounded-md hover:bg-[var(--bg-subtle)] text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <PanelRightClose className="w-4 h-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>收起证据抽屉</TooltipContent>
              </Tooltip>
            </div>

        {!selected ? (
          <div className="text-xs text-ink-muted py-12 text-center">
            选择左侧任意验证点以查看外部 Agent 回传的截图、响应 JSON 与终端日志
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div>
              <div className="text-sm font-semibold text-ink">{selected.title}</div>
              <p className="text-ink-secondary mt-1 mb-0 leading-relaxed">{selected.expectation}</p>
            </div>

            {/* Simulate / Trigger External Agent Report */}
            <div
              className="rounded-xl p-3 space-y-2 border"
              style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
            >
              <div className="font-semibold text-ink flex items-center gap-1.5">
                <Bot className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
                模拟外部 Agent 通过 MCP 回传结果
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={reporting}
                  onClick={async () => {
                    setReporting(true);
                    try {
                      await onReportVerification(selected.id, {
                        status: "passed",
                        evidence: {
                          summary: "断言全部通过，延迟与幂等状态均符合 6 维 Spec 约束",
                          responseJson: { ok: true, assertionsPassed: 4, p99Ms: 11.2 },
                          logs: "[mcp-agent] executing verification...\n[PASS] all invariants satisfied",
                          durationMs: 820,
                          agentName: "browser-use-agent",
                        },
                      });
                    } finally {
                      setReporting(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-white cursor-pointer"
                  style={{ background: "var(--accent-emerald)" }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> 回传全绿 PASS
                </button>

                <button
                  type="button"
                  disabled={reporting}
                  onClick={async () => {
                    setReporting(true);
                    try {
                      await onReportVerification(selected.id, {
                        status: "failed",
                        autoReflowOnFail: "bugfix",
                        reflowEstimateHours: 3,
                        evidence: {
                          summary: "边界场景触发异常，已自动派生修复任务并更新多米诺排期",
                          responseJson: { ok: false, errorCode: "SLA_EXCEEDED", observedMs: 42.1 },
                          logs: "[mcp-agent] FAIL: latency 42.1ms > SLA 15ms\n[prism] auto-reflow bugfix task created",
                          durationMs: 1340,
                          agentName: "k6-stress-agent",
                        },
                      });
                    } finally {
                      setReporting(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-white cursor-pointer"
                  style={{ background: "var(--accent-crimson)" }}
                >
                  <AlertTriangle className="w-3.5 h-3.5" /> 回传失败并自动回流排期
                </button>
              </div>
            </div>

            {!selected.evidence ? (
              <div className="rounded-xl p-6 text-center text-ink-muted border border-dashed" style={{ borderColor: "var(--border-strong)" }}>
                尚未收到外部 Agent 回传证据（状态：{selected.status}）
              </div>
            ) : (
              <div className="space-y-3">
                {selected.evidence.summary && (
                  <div className="rounded-lg p-3 surface-subtle text-ink leading-relaxed">
                    {selected.evidence.summary}
                    {selected.evidence.durationMs !== undefined && (
                      <div className="text-[10.5px] font-mono text-ink-muted mt-1">
                        耗时 {selected.evidence.durationMs}ms · Agent: {selected.evidence.agentName ?? "unknown"}
                      </div>
                    )}
                  </div>
                )}

                {(selected.evidence.screenshotDataUrl || selected.evidence.screenshotUrl) && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-ink-muted">执行截图 / 可视化报告</div>
                    <img
                      src={selected.evidence.screenshotDataUrl ?? selected.evidence.screenshotUrl}
                      alt="Agent 执行证据截图"
                      className="w-full rounded-xl border"
                      style={{ borderColor: "var(--border)" }}
                    />
                  </div>
                )}

                {selected.evidence.responseJson !== undefined && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-ink-muted flex items-center gap-1">
                      <FileJson className="w-3.5 h-3.5" /> 响应 JSON
                    </div>
                    <pre
                      className="rounded-xl p-3 font-mono text-[11px] overflow-x-auto m-0 text-ink-secondary"
                      style={{ background: "var(--bg-canvas)", border: "1px solid var(--border)" }}
                    >
                      {JSON.stringify(selected.evidence.responseJson, null, 2)}
                    </pre>
                  </div>
                )}

                {selected.evidence.logs && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-ink-muted flex items-center gap-1">
                      <Terminal className="w-3.5 h-3.5" /> 终端日志片段
                    </div>
                    <pre
                      className="rounded-xl p-3 font-mono text-[11px] overflow-x-auto m-0 leading-relaxed"
                      style={{
                        background: "#111317",
                        color: "#d1d5db",
                        border: "1px solid var(--border)",
                      }}
                    >
                      {selected.evidence.logs}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
          </aside>
        );

        if (!drawerOpen) {
          return leftPane;
        }

        return (
          <ResizablePanelGroup orientation="horizontal">
            <ResizablePanel id="verify-list" minSize="40%">
              {leftPane}
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel id="verify-drawer" defaultSize={410} minSize={280} maxSize={640}>
              {rightDrawer}
            </ResizablePanel>
          </ResizablePanelGroup>
        );
      })()}
    </div>
  );
}
