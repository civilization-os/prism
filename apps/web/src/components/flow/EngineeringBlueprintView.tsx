import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "../ui/resizable";
import { Tabs, TabsList, TabsTrigger } from "../ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Code2,
  Copy,
  Database,
  Filter,
  GitBranch,
  Globe,
  HelpCircle,
  Layers,
  MonitorSmartphone,
  PanelRightClose,
  PanelRightOpen,
  Radio,
  RefreshCw,
  Server,
  Shield,
  ShieldAlert,
  Sparkles,
  Workflow,
} from "lucide-react";
import {
  auditSpecCompleteness,
  deriveEngineeringBlueprint,
  deriveVerificationsFromBlueprint,
  type AuditEditorSection,
  type BlueprintActor,
  type BlueprintActorKind,
  type BlueprintInteraction,
  type BlueprintInteractionKind,
  type BlueprintOwnership,
  type BlueprintScenario,
  type BlueprintScenarioCategory,
  type Feature,
} from "@prism/core";
import { SpecAuditSheet } from "./SpecAuditSheet";

interface EngineeringBlueprintViewProps {
  feature: Feature;
  focusedNodeId?: string | null;
  onEditSpecSection?: (section?: AuditEditorSection) => void;
  onSyncVerifications?: () => Promise<void>;
}

const OWNERSHIP_META: Record<
  BlueprintOwnership,
  { label: string; color: string; bg: string; dashed?: boolean }
> = {
  in_scope: {
    label: "本需求改造",
    color: "var(--accent-cobalt)",
    bg: "color-mix(in srgb, var(--accent-cobalt) 12%, transparent)",
  },
  upstream: {
    label: "上游发起方",
    color: "var(--accent-teal)",
    bg: "color-mix(in srgb, var(--accent-teal) 12%, transparent)",
  },
  external_dep: {
    label: "外部依赖",
    color: "var(--ink-secondary)",
    bg: "var(--bg-subtle)",
    dashed: true,
  },
  shared_infra: {
    label: "共享基础设施",
    color: "var(--accent-amber)",
    bg: "color-mix(in srgb, var(--accent-amber) 12%, transparent)",
  },
};

const INTERACTION_KIND_META: Record<
  BlueprintInteractionKind,
  {
    label: string;
    color: string;
    strokeDasharray?: string;
  }
> = {
  sync_call: { label: "同步调用", color: "var(--accent-cobalt)" },
  sync_response: {
    label: "同步返回",
    color: "var(--accent-emerald)",
    strokeDasharray: "6 4",
  },
  async_event: {
    label: "异步事件",
    color: "var(--accent-teal)",
    strokeDasharray: "3 3",
  },
  storage_read: { label: "缓存/库读", color: "var(--accent-amber)" },
  storage_write: { label: "原子写/落库", color: "var(--accent-amber)" },
  compensation: {
    label: "拦截 / 补偿",
    color: "var(--accent-crimson)",
    strokeDasharray: "5 3",
  },
  ui_feedback: { label: "前端反馈", color: "var(--accent-emerald)" },
};

const SCENARIO_CATEGORY_META: Record<
  BlueprintScenarioCategory,
  { label: string; color: string }
> = {
  happy: { label: "主流程", color: "var(--accent-emerald)" },
  edge_case: { label: "边界 / 幂等", color: "var(--accent-cobalt)" },
  rate_or_lock: { label: "限流 / 并发", color: "var(--accent-amber)" },
  failure_recovery: { label: "故障补偿", color: "var(--accent-crimson)" },
};

const STATE_TONE_COLOR: Record<string, string> = {
  neutral: "var(--ink-secondary)",
  info: "var(--accent-cobalt)",
  success: "var(--accent-emerald)",
  warning: "var(--accent-amber)",
  danger: "var(--accent-crimson)",
};

function renderActorIcon(kind: BlueprintActorKind) {
  switch (kind) {
    case "client_ui":
      return <MonitorSmartphone className="w-3.5 h-3.5" />;
    case "gateway":
      return <Shield className="w-3.5 h-3.5" />;
    case "core_service":
      return <Server className="w-3.5 h-3.5" />;
    case "external_system":
      return <Globe className="w-3.5 h-3.5" />;
    case "datastore":
      return <Database className="w-3.5 h-3.5" />;
    case "mq":
      return <Radio className="w-3.5 h-3.5" />;
  }
}

function buildExportableEngineeringMarkdown(feature: Feature): string {
  const bp = deriveEngineeringBlueprint(feature.spec);
  const audit = auditSpecCompleteness(feature.spec);
  const verifications = deriveVerificationsFromBlueprint(feature.spec);
  const questions = feature.spec.openQuestions ?? [];
  const actorName = new Map(bp.actors.map((a) => [a.id, a.name]));
  const lines: string[] = [
    `# ${feature.reqCode ? `${feature.reqCode} ` : ""}${feature.title} — 工程需求蓝图`,
    "",
    `> ${feature.spec.summary}`,
    `> 工程就绪度：**${audit.score}/100（${audit.gradeLabel}）** · 已达标 ${audit.passedCount}/${audit.totalCount} 维`,
    "",
    "## 1. 系统边界与参与方泳道",
    ...bp.actors.map(
      (a) =>
        `- **${a.name}** [${OWNERSHIP_META[a.ownership].label}${a.techStack ? ` · ${a.techStack}` : ""}]：${a.summary}`,
    ),
    "",
    "## 2. 业务场景矩阵（Scenarios）",
    ...bp.scenarios.flatMap((sc) => [
      `### ${sc.code} · ${sc.name} (${sc.expectedHttpStatus ?? sc.expectedErrorCode ?? "OK"})`,
      `- **前置条件**：${sc.preconditions.join("；") || "无"}`,
      `- **触发输入**：\`${sc.triggerInput}\``,
      `- **端到端结果**：${sc.expectedOutcome}`,
      `- **前端 UI 反馈**：${sc.uiReaction}`,
      ...(sc.dataFinalState.length > 0
        ? [`- **最终数据态**：${sc.dataFinalState.join(" | ")}`]
        : []),
      "",
    ]),
    "## 3. 跨泳道交互与数据血缘",
    ...bp.interactions.map((ix) => {
      const from = actorName.get(ix.fromActorId) ?? ix.fromActorId;
      const to = actorName.get(ix.toActorId) ?? ix.toActorId;
      const inStr = ix.dataIn.map((d) => `${d.field}(${d.sourceOrTransform})`).join(", ");
      const outStr = ix.dataOut.map((d) => `${d.field}(${d.sourceOrTransform})`).join(", ");
      return `- **[${ix.seq}] ${from} → ${to}** \`${ix.protocol ?? ix.kind}\` ${ix.endpoint ?? ""}：${ix.label}${inStr ? `\n  - 入参血缘：${inStr}` : ""}${outStr ? `\n  - 输出/变更：${outStr}` : ""}${ix.failureHandling ? `\n  - 异常兜底：${ix.failureHandling}` : ""}`;
    }),
    "",
    "## 4. 接口与存储契约",
    ...bp.apiContracts.flatMap((api) => [
      `### ${api.method} ${api.path}（${api.name}）`,
      `- 鉴权：${api.auth}`,
      ...api.errorContracts.map(
        (e) =>
          `- HTTP ${e.httpStatus} \`${e.errorCode}\`：${e.condition} → 前端动作：${e.uiAction}`,
      ),
      "",
    ]),
    ...bp.storageContracts.flatMap((st) => [
      `### [${st.kind.toUpperCase()}] ${st.keyOrTable}`,
      `- 写入方式：${st.writeMode}`,
      ...(st.indexesOrTtl ? [`- 索引 / TTL：${st.indexesOrTtl}`] : []),
      `- 一致性保障：${st.consistencyNote}`,
      "",
    ]),
    "## 5. 实体状态机与不变量",
    ...bp.stateMachines.flatMap((sm) => [
      `### ${sm.entity}`,
      ...sm.transitions.map(
        (t) => `- \`${t.from}\` → \`${t.to}\`（触发：${t.trigger}${t.guard ? `；条件：${t.guard}` : ""}；副作用：${t.sideEffect}）`,
      ),
      "",
    ]),
    ...feature.spec.invariants.map(
      (inv) => `- [${inv.severity.toUpperCase()}] ${inv.statement}`,
    ),
    ...(feature.spec.outOfScope.length > 0
      ? ["", "### 本期明确不做（Out of Scope）", ...feature.spec.outOfScope.map((o) => `- ${o}`)]
      : []),
    ...(questions.length > 0
      ? [
          "",
          "## 6. 待拍板问题与决策记录（Open Questions & ADR）",
          ...questions.map(
            (q) =>
              `- [${q.status === "resolved" ? "已拍板" : "待拍板"}] **${q.question}**${q.owner ? `（责任方：${q.owner}）` : ""}${q.resolution ? `\n  - 结论：${q.resolution}` : ""}`,
          ),
        ]
      : []),
    "",
    "## 7. Given / When / Then 可执行验收清单",
    ...verifications.map((v) => `- **${v.title}**：${v.expectation}`),
  ];
  return lines.join("\n");
}

export function EngineeringBlueprintView({
  feature,
  focusedNodeId,
  onEditSpecSection,
  onSyncVerifications,
}: EngineeringBlueprintViewProps) {
  const blueprint = useMemo(
    () => deriveEngineeringBlueprint(feature.spec),
    [feature.spec],
  );
  const auditReport = useMemo(
    () => auditSpecCompleteness(feature.spec),
    [feature.spec],
  );
  const [auditOpen, setAuditOpen] = useState(false);
  const [syncingVers, setSyncingVers] = useState(false);

  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    blueprint.scenarios[0]?.id ?? "",
  );
  const [showAllInteractions, setShowAllInteractions] = useState(false);
  const [selectedActorId, setSelectedActorId] = useState<string | null>(null);
  const [selectedInteractionId, setSelectedInteractionId] = useState<string>(
    blueprint.interactions[0]?.id ?? "",
  );
  const [inspectorTab, setInspectorTab] = useState<"detail" | "contracts" | "states">("detail");
  const [inspectorOpen, setInspectorOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1180 : true,
  );
  const [copiedSpec, setCopiedSpec] = useState(false);

  // Reset selections when switching feature
  useEffect(() => {
    const firstSc = blueprint.scenarios[0];
    setSelectedScenarioId(firstSc?.id ?? "");
    setSelectedActorId(null);
    setSelectedInteractionId(
      firstSc?.interactionIds[0] ?? blueprint.interactions[0]?.id ?? "",
    );
  }, [feature.id, blueprint]);

  // Jump to interaction matching focusedNodeId from Tasks/Gantt
  useEffect(() => {
    if (!focusedNodeId) return;
    const match = blueprint.interactions.find((ix) => ix.relatedNodeId === focusedNodeId);
    if (match) {
      setSelectedInteractionId(match.id);
      setInspectorTab("detail");
      setInspectorOpen(true);
    }
  }, [focusedNodeId, blueprint.interactions]);

  const activeScenario: BlueprintScenario | undefined = useMemo(
    () =>
      blueprint.scenarios.find((s) => s.id === selectedScenarioId) ??
      blueprint.scenarios[0],
    [blueprint.scenarios, selectedScenarioId],
  );

  const actorIndexMap = useMemo(() => {
    const m = new Map<string, number>();
    blueprint.actors.forEach((a, idx) => m.set(a.id, idx));
    return m;
  }, [blueprint.actors]);

  const actorMap = useMemo(
    () => new Map(blueprint.actors.map((a) => [a.id, a])),
    [blueprint.actors],
  );

  const interactionMap = useMemo(
    () => new Map(blueprint.interactions.map((ix) => [ix.id, ix])),
    [blueprint.interactions],
  );

  const scenarioInteractionIdSet = useMemo(
    () => new Set(activeScenario?.interactionIds ?? []),
    [activeScenario],
  );

  // Rows displayed in the swimlane sequence board
  const visibleInteractions = useMemo(() => {
    let list: BlueprintInteraction[];
    if (showAllInteractions) {
      list = blueprint.interactions;
    } else if (activeScenario && activeScenario.interactionIds.length > 0) {
      list = activeScenario.interactionIds
        .map((id) => interactionMap.get(id))
        .filter((x): x is BlueprintInteraction => Boolean(x));
    } else {
      list = blueprint.interactions;
    }

    if (selectedActorId) {
      list = list.filter(
        (ix) => ix.fromActorId === selectedActorId || ix.toActorId === selectedActorId,
      );
    }
    return list;
  }, [
    showAllInteractions,
    blueprint.interactions,
    activeScenario,
    interactionMap,
    selectedActorId,
  ]);

  const activeInteraction = useMemo(() => {
    return (
      visibleInteractions.find((ix) => ix.id === selectedInteractionId) ??
      visibleInteractions[0] ??
      blueprint.interactions[0] ??
      null
    );
  }, [visibleInteractions, selectedInteractionId, blueprint.interactions]);

  const activeInteractionIdx = useMemo(() => {
    if (!activeInteraction) return 0;
    const idx = visibleInteractions.findIndex((ix) => ix.id === activeInteraction.id);
    return idx >= 0 ? idx : 0;
  }, [visibleInteractions, activeInteraction]);

  // Keyboard navigation: ArrowLeft / ArrowRight step through active scenario interactions
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          Boolean(target.closest('[role="tablist"]')))
      ) {
        return;
      }
      if (visibleInteractions.length === 0) return;
      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        const next = visibleInteractions[Math.min(visibleInteractions.length - 1, activeInteractionIdx + 1)];
        if (next) setSelectedInteractionId(next.id);
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        const prev = visibleInteractions[Math.max(0, activeInteractionIdx - 1)];
        if (prev) setSelectedInteractionId(prev.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visibleInteractions, activeInteractionIdx]);

  const handleSelectScenario = (sc: BlueprintScenario) => {
    setSelectedScenarioId(sc.id);
    setSelectedActorId(null);
    if (sc.interactionIds[0]) {
      setSelectedInteractionId(sc.interactionIds[0]);
    }
  };

  const handleCopyEngineeringSpec = async () => {
    try {
      await navigator.clipboard.writeText(buildExportableEngineeringMarkdown(feature));
      setCopiedSpec(true);
      toast.success("已复制完整工程蓝图 Markdown");
      setTimeout(() => setCopiedSpec(false), 1800);
    } catch {
      toast.error("剪贴板写入失败");
    }
  };

  const colCount = Math.max(1, blueprint.actors.length);

  return (
    <div className="flex-1 flex flex-col overflow-hidden min-h-0">
      {/* Row 1: Scenario Explorer Bar (Single-row horizontal scroll, zero wrapping) */}
      <div
        className="shrink-0 border-b px-4 py-2 flex items-center justify-between gap-3"
        style={{ background: "var(--bg-surface)", borderColor: "var(--border)" }}
      >
        <div
          role="tablist"
          aria-label="业务场景切换"
          className="flex items-center gap-1.5 overflow-x-auto min-w-0 py-0.5"
        >
          <span className="text-[11px] font-semibold text-ink-muted shrink-0 mr-1 whitespace-nowrap">
            业务场景
          </span>
          {blueprint.scenarios.map((sc) => {
            const selected = activeScenario?.id === sc.id;
            const cat = SCENARIO_CATEGORY_META[sc.category] ?? SCENARIO_CATEGORY_META.happy;
            return (
              <button
                key={sc.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => handleSelectScenario(sc)}
                className="relative shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer whitespace-nowrap"
                style={{
                  background: selected
                    ? `color-mix(in srgb, ${cat.color} 14%, var(--bg-surface))`
                    : "var(--bg-canvas)",
                  borderColor: selected ? cat.color : "var(--border)",
                  color: selected ? "var(--ink-primary)" : "var(--ink-secondary)",
                  fontWeight: selected ? 600 : 500,
                }}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: cat.color }}
                />
                <span className="font-mono text-[10px] opacity-80">{sc.code}</span>
                <span>{sc.name}</span>
                {(sc.expectedHttpStatus || sc.expectedErrorCode) && (
                  <span
                    className="font-mono text-[10px] px-1 py-0.2 rounded"
                    style={{
                      background: `color-mix(in srgb, ${cat.color} 16%, transparent)`,
                      color: cat.color,
                    }}
                  >
                    {sc.expectedHttpStatus ?? sc.expectedErrorCode}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Right quick controls: Stepper + Export Prompt + Inspector Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div
            className="inline-flex items-center rounded-lg border text-xs overflow-hidden"
            style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
            title="使用键盘方向键或按钮逐条巡检当前场景的交互链路"
          >
            <button
              type="button"
              aria-label="上一步交互"
              disabled={activeInteractionIdx <= 0}
              onClick={() => {
                const prev = visibleInteractions[activeInteractionIdx - 1];
                if (prev) setSelectedInteractionId(prev.id);
              }}
              className="px-1.5 py-1 hover:bg-[var(--bg-subtle)] disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-mono text-[11px] tabular-nums text-ink-secondary whitespace-nowrap">
              {visibleInteractions.length > 0 ? activeInteractionIdx + 1 : 0} /{" "}
              {visibleInteractions.length}
            </span>
            <button
              type="button"
              aria-label="下一步交互"
              disabled={activeInteractionIdx >= visibleInteractions.length - 1}
              onClick={() => {
                const next = visibleInteractions[activeInteractionIdx + 1];
                if (next) setSelectedInteractionId(next.id);
              }}
              className="px-1.5 py-1 hover:bg-[var(--bg-subtle)] disabled:opacity-35 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowAllInteractions((v) => !v)}
            aria-pressed={showAllInteractions}
            title="切换仅看当前场景链路或显示全部跨泳道交互"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border cursor-pointer whitespace-nowrap"
            style={{
              background: showAllInteractions
                ? "color-mix(in srgb, var(--accent-cobalt) 12%, var(--bg-canvas))"
                : "var(--bg-canvas)",
              borderColor: showAllInteractions ? "var(--accent-cobalt)" : "var(--border)",
              color: showAllInteractions ? "var(--accent-cobalt)" : "var(--ink-secondary)",
            }}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{showAllInteractions ? "全部交互" : "仅当前场景"}</span>
          </button>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setAuditOpen(true)}
                aria-label={`需求工程就绪度 ${auditReport.score}%`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap"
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
                  borderColor: "transparent",
                }}
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span className="font-mono font-semibold tabular-nums">
                  就绪度 {auditReport.score}%
                </span>
                {auditReport.openQuestionCount > 0 && (
                  <span className="text-[10.5px]">· {auditReport.openQuestionCount} 待决</span>
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent>点击打开 8 维需求就绪度体检清单与缺失项一键补全</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => void handleCopyEngineeringSpec()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border cursor-pointer whitespace-nowrap hover:bg-[var(--bg-subtle)]"
                style={{ borderColor: "var(--border)", color: "var(--ink-primary)" }}
              >
                {copiedSpec ? (
                  <Check className="w-3.5 h-3.5" style={{ color: "var(--accent-emerald)" }} />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span className="hidden xl:inline">{copiedSpec ? "已复制蓝图" : "复制工程 Spec"}</span>
              </button>
            </TooltipTrigger>
            <TooltipContent>复制完整工程蓝图 Markdown（含泳道、契约、场景与状态机）</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setInspectorOpen((v) => !v)}
                aria-label={inspectorOpen ? "收起契约与详情面板" : "展开契约与详情面板"}
                className="p-1.5 rounded-lg border hover:bg-[var(--bg-subtle)] text-ink-secondary hover:text-ink cursor-pointer"
                style={{ borderColor: "var(--border)" }}
              >
                {inspectorOpen ? (
                  <PanelRightClose className="w-4 h-4" />
                ) : (
                  <PanelRightOpen className="w-4 h-4" />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent>{inspectorOpen ? "收起右侧契约面板" : "展开右侧契约面板"}</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Row 2: Active Scenario Engineering Summary Strip */}
      {activeScenario && (
        <div
          className="shrink-0 border-b px-4 py-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs"
          style={{
            background: "color-mix(in srgb, var(--bg-subtle) 55%, var(--bg-canvas))",
            borderColor: "var(--border)",
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted shrink-0">
              前置条件
            </span>
            <span className="text-ink truncate">
              {activeScenario.preconditions.join(" · ") || "无特殊前置"}
            </span>
          </div>
          <span className="text-border-strong hidden sm:inline">|</span>
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <span
              className="text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0"
              style={{
                background: "color-mix(in srgb, var(--accent-cobalt) 14%, transparent)",
                color: "var(--accent-cobalt)",
              }}
            >
              前端 UI 表现
            </span>
            <span className="text-ink-secondary truncate" title={activeScenario.uiReaction}>
              {activeScenario.uiReaction}
            </span>
          </div>
          {selectedActorId && (
            <button
              type="button"
              onClick={() => setSelectedActorId(null)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium cursor-pointer"
              style={{
                background: "color-mix(in srgb, var(--accent-cobalt) 16%, transparent)",
                color: "var(--accent-cobalt)",
              }}
            >
              <Filter className="w-3 h-3" />
              <span>仅看泳道：{actorMap.get(selectedActorId)?.name} ×</span>
            </button>
          )}
        </div>
      )}

      {/* Main Split Workspace: Resizable Swimlane Board + Collapsible Engineering Inspector */}
      <div className="relative flex-1 flex overflow-hidden min-h-0">
        {(() => {
          const swimlanePane = (
            <div className="h-full w-full overflow-auto min-w-0 p-4">
          <div
            className="rounded-xl border"
            style={{
              background: "var(--bg-surface)",
              borderColor: "var(--border)",
              minWidth: `${Math.max(760, colCount * 158)}px`,
            }}
          >
            {/* Sticky Swimlane Column Headers */}
            <div
              className="grid border-b sticky top-0 z-10 rounded-t-xl"
              style={{
                gridTemplateColumns: `repeat(${colCount}, minmax(150px, 1fr))`,
                background: "var(--bg-surface)",
                borderColor: "var(--border)",
              }}
            >
              {blueprint.actors.map((actor: BlueprintActor) => {
                const own = OWNERSHIP_META[actor.ownership] ?? OWNERSHIP_META.in_scope;
                const isFiltered = selectedActorId === actor.id;
                const isInvolvedInActive =
                  activeInteraction?.fromActorId === actor.id ||
                  activeInteraction?.toActorId === actor.id;
                return (
                  <button
                    key={actor.id}
                    type="button"
                    onClick={() =>
                      setSelectedActorId((prev) => (prev === actor.id ? null : actor.id))
                    }
                    title={`${actor.summary}\n点击可筛选仅看涉及「${actor.name}」的交互`}
                    className="p-2.5 text-left border-r last:border-r-0 transition-colors cursor-pointer relative group"
                    style={{
                      borderColor: "var(--border)",
                      background: isFiltered
                        ? "color-mix(in srgb, var(--accent-cobalt) 10%, var(--bg-surface))"
                        : isInvolvedInActive
                          ? "color-mix(in srgb, var(--bg-subtle) 65%, var(--bg-surface))"
                          : "var(--bg-surface)",
                    }}
                  >
                    {/* Top ownership indicator bar */}
                    <span
                      className="absolute inset-x-0 top-0 h-[3px]"
                      style={{
                        background: own.dashed
                          ? `repeating-linear-gradient(90deg, ${own.color} 0 6px, transparent 6px 10px)`
                          : own.color,
                      }}
                    />
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span
                        className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded"
                        style={{ background: own.bg, color: own.color }}
                      >
                        {renderActorIcon(actor.kind)}
                        <span>{own.label}</span>
                      </span>
                      {actor.ownerRole && (
                        <span className="font-mono text-[9px] uppercase text-ink-muted">
                          {actor.ownerRole}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-ink truncate">{actor.name}</div>
                    {actor.techStack && (
                      <div className="text-[10px] font-mono text-ink-muted truncate mt-0.5">
                        {actor.techStack}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Swimlane Rows with Vertical Lifelines & Vector Arrows */}
            <div className="relative">
              {/* Background vertical lifelines */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 grid"
                style={{ gridTemplateColumns: `repeat(${colCount}, minmax(150px, 1fr))` }}
              >
                {blueprint.actors.map((actor) => (
                  <div
                    key={actor.id}
                    className="relative border-r last:border-r-0"
                    style={{ borderColor: "color-mix(in srgb, var(--border) 45%, transparent)" }}
                  >
                    <div
                      className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px"
                      style={{
                        background:
                          "repeating-linear-gradient(to bottom, var(--border-strong) 0 4px, transparent 4px 9px)",
                        opacity: 0.55,
                      }}
                    />
                  </div>
                ))}
              </div>

              {/* Interaction Sequence Rows */}
              <div className="relative divide-y" style={{ borderColor: "color-mix(in srgb, var(--border) 50%, transparent)" }}>
                {visibleInteractions.map((ix) => {
                  const fromIdx = actorIndexMap.get(ix.fromActorId) ?? 0;
                  const toIdx = actorIndexMap.get(ix.toActorId) ?? fromIdx;
                  const leftIdx = Math.min(fromIdx, toIdx);
                  const rightIdx = Math.max(fromIdx, toIdx);
                  const isLeftToRight = toIdx >= fromIdx;
                  const isSelf = fromIdx === toIdx;
                  const kindMeta =
                    INTERACTION_KIND_META[ix.kind] ?? INTERACTION_KIND_META.sync_call;
                  const isSelected = activeInteraction?.id === ix.id;
                  const inActiveScenario = scenarioInteractionIdSet.has(ix.id);
                  const dimmed = showAllInteractions && !inActiveScenario;

                  // Geometry in percentages across the N columns
                  const startCenterPct = ((fromIdx + 0.5) / colCount) * 100;
                  const endCenterPct = ((toIdx + 0.5) / colCount) * 100;
                  const spanLeftPct = Math.min(startCenterPct, endCenterPct);
                  const spanWidthPct = isSelf
                    ? (0.7 / colCount) * 100
                    : Math.max(8, Math.abs(endCenterPct - startCenterPct));

                  // Position card cleanly centered over the span (clamped inside board)
                  const midPct = (spanLeftPct + spanWidthPct / 2);
                  const cardWidthPct = Math.min(
                    Math.max(spanWidthPct, 28),
                    72,
                  );
                  const cardLeftPct = Math.max(
                    1,
                    Math.min(100 - cardWidthPct - 1, midPct - cardWidthPct / 2),
                  );

                  const keyDataPills = [
                    ...ix.dataIn.slice(0, 2).map((d) => ({ tag: `入:${d.field}`, dir: "in" })),
                    ...ix.dataOut.slice(0, 2).map((d) => ({ tag: `出:${d.field}`, dir: "out" })),
                  ];

                  return (
                    <div
                      key={ix.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setSelectedInteractionId(ix.id);
                        setInspectorTab("detail");
                        setInspectorOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedInteractionId(ix.id);
                          setInspectorTab("detail");
                          setInspectorOpen(true);
                        }
                      }}
                      className="relative py-3 px-1 transition-colors cursor-pointer group"
                      style={{
                        opacity: dimmed ? 0.38 : 1,
                        background: isSelected
                          ? `color-mix(in srgb, ${kindMeta.color} 9%, transparent)`
                          : "transparent",
                      }}
                    >
                      {/* Vector Line connecting fromActor center -> toActor center */}
                      <div className="relative h-6 flex items-center">
                        {/* Origin Dot */}
                        <span
                          className="absolute w-2.5 h-2.5 rounded-full -translate-x-1/2 z-10 border-2"
                          style={{
                            left: `${startCenterPct}%`,
                            background: kindMeta.color,
                            borderColor: "var(--bg-surface)",
                          }}
                        />

                        {/* Connecting Horizontal Arrow Track */}
                        {!isSelf ? (
                          <div
                            className="absolute flex items-center"
                            style={{
                              left: `${spanLeftPct}%`,
                              width: `${spanWidthPct}%`,
                              height: "2px",
                            }}
                          >
                            <div
                              className="w-full h-[2px]"
                              style={{
                                background: kindMeta.strokeDasharray
                                  ? `repeating-linear-gradient(90deg, ${kindMeta.color} 0 6px, transparent 6px 10px)`
                                  : kindMeta.color,
                              }}
                            />
                            {/* Directional Arrowhead */}
                            {isLeftToRight ? (
                              <ArrowRight
                                className="w-4 h-4 shrink-0 -ml-2.5"
                                style={{ color: kindMeta.color }}
                              />
                            ) : (
                              <ArrowLeft
                                className="w-4 h-4 shrink-0 -mr-2.5 order-first"
                                style={{ color: kindMeta.color }}
                              />
                            )}
                          </div>
                        ) : (
                          <div
                            className="absolute flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded"
                            style={{
                              left: `${startCenterPct}%`,
                              background: `color-mix(in srgb, ${kindMeta.color} 15%, var(--bg-surface))`,
                              color: kindMeta.color,
                            }}
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>内部处理</span>
                          </div>
                        )}

                        {/* Sequence & Protocol Pill pinned near origin */}
                        <div
                          className="absolute -translate-x-1/2 z-10 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold shadow-xs border"
                          style={{
                            left: `${(startCenterPct + endCenterPct) / 2}%`,
                            background: "var(--bg-surface)",
                            borderColor: kindMeta.color,
                            color: kindMeta.color,
                          }}
                        >
                          <span>{ix.seq}</span>
                          <span className="opacity-70">·</span>
                          <span className="font-sans font-semibold">{kindMeta.label}</span>
                          {ix.protocol && (
                            <>
                              <span className="opacity-50">|</span>
                              <span>{ix.protocol}</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Interaction Detail Card aligned to the arrow span */}
                      <div
                        className="relative mt-1.5"
                        style={{
                          marginLeft: `${cardLeftPct}%`,
                          width: `${cardWidthPct}%`,
                        }}
                      >
                        <div
                          className="rounded-lg border px-3 py-2 shadow-xs transition-all"
                          style={{
                            background: isSelected
                              ? "var(--bg-surface)"
                              : "color-mix(in srgb, var(--bg-canvas) 82%, var(--bg-surface))",
                            borderColor: isSelected ? kindMeta.color : "var(--border)",
                            boxShadow: isSelected
                              ? `0 0 0 1px ${kindMeta.color}`
                              : undefined,
                          }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-ink leading-snug">
                                {ix.label}
                              </div>
                              {ix.endpoint && (
                                <div className="text-[11px] font-mono text-ink-muted truncate mt-0.5">
                                  {ix.endpoint}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {ix.slaMs && (
                                <span
                                  className="inline-flex items-center gap-0.5 font-mono text-[10px] px-1.5 py-0.5 rounded whitespace-nowrap"
                                  style={{
                                    background: "color-mix(in srgb, var(--accent-amber) 14%, transparent)",
                                    color: "var(--accent-amber)",
                                  }}
                                >
                                  <Clock className="w-2.5 h-2.5" />
                                  &lt;{ix.slaMs}ms
                                </span>
                              )}
                              {ix.failureHandling && (
                                <span
                                  title={ix.failureHandling}
                                  className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded whitespace-nowrap"
                                  style={{
                                    background: "color-mix(in srgb, var(--accent-crimson) 12%, transparent)",
                                    color: "var(--accent-crimson)",
                                  }}
                                >
                                  <ShieldAlert className="w-2.5 h-2.5" />
                                  兜底
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Data Lineage Chips */}
                          {keyDataPills.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 mt-1.5">
                              {keyDataPills.map((p, i) => (
                                <span
                                  key={`${ix.id}-dp-${i}`}
                                  className="font-mono text-[10px] px-1.5 py-0.5 rounded border"
                                  style={{
                                    background:
                                      p.dir === "in"
                                        ? "var(--bg-subtle)"
                                        : "color-mix(in srgb, var(--accent-emerald) 10%, transparent)",
                                    borderColor:
                                      p.dir === "in"
                                        ? "var(--border)"
                                        : "color-mix(in srgb, var(--accent-emerald) 30%, transparent)",
                                    color:
                                      p.dir === "in"
                                        ? "var(--ink-secondary)"
                                        : "var(--accent-emerald)",
                                  }}
                                >
                                  {p.tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Subtle lane indicator caption on hover */}
                      <div className="sr-only">
                        从 {actorMap.get(ix.fromActorId)?.name} 到 {actorMap.get(ix.toActorId)?.name}，
                        跨越第 {leftIdx + 1} 列到第 {rightIdx + 1} 列
                      </div>
                    </div>
                  );
                })}

                {visibleInteractions.length === 0 && (
                  <div className="py-12 text-center text-xs text-ink-muted">
                    当前筛选条件下没有交互步骤，请点击上方按钮清除泳道筛选。
                  </div>
                )}
              </div>
            </div>

            {/* Legend Footer */}
            <div
              className="border-t px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted"
              style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-[2px] inline-block" style={{ background: "var(--accent-cobalt)" }} />
                  同步调用
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-4 h-[2px] inline-block"
                    style={{
                      background:
                        "repeating-linear-gradient(90deg, var(--accent-emerald) 0 4px, transparent 4px 7px)",
                    }}
                  />
                  同步返回
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-4 h-[2px] inline-block"
                    style={{
                      background:
                        "repeating-linear-gradient(90deg, var(--accent-teal) 0 2px, transparent 2px 5px)",
                    }}
                  />
                  异步事件 (MQ)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-[2px] inline-block" style={{ background: "var(--accent-amber)" }} />
                  缓存 / DB 读写
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-4 h-[2px] inline-block"
                    style={{
                      background:
                        "repeating-linear-gradient(90deg, var(--accent-crimson) 0 4px, transparent 4px 6px)",
                    }}
                  />
                  拦截 / 失败补偿
                </span>
              </div>
              <span className="text-[10px] font-mono">
                点击任意泳道列头可按系统筛选 · 点击任意交互行查看完整数据血缘与契约 · ↑/↓ 逐条巡检
              </span>
            </div>
          </div>
        </div>
          );

          const inspectorPane = (
            <aside
              aria-label="工程详情与接口存储契约"
              className="h-full w-full flex flex-col overflow-hidden"
              style={{ background: "var(--bg-surface)" }}
            >
              {/* Inspector Radix Tabs (WAI-ARIA Arrow-Key Navigation) */}
              <Tabs
                value={inspectorTab}
                onValueChange={(v) => setInspectorTab(v as "detail" | "contracts" | "states")}
                className="shrink-0"
              >
                <TabsList aria-label="工程蓝图详情分类" className="w-full">
                  <TabsTrigger value="detail">
                    <Workflow className="w-3.5 h-3.5" />
                    <span>交互与数据血缘</span>
                  </TabsTrigger>
                  <TabsTrigger value="contracts">
                    <Code2 className="w-3.5 h-3.5" />
                    <span>
                      契约 ({blueprint.apiContracts.length + blueprint.storageContracts.length})
                    </span>
                  </TabsTrigger>
                  <TabsTrigger value="states">
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>状态机与边界</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>

            {/* Inspector Tab Content */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
              {/* TAB 1: Active Interaction Lineage & Scenario Outcome */}
              {inspectorTab === "detail" && activeInteraction && (
                <>
                  <div
                    className="rounded-xl border p-3 space-y-2"
                    style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded"
                        style={{
                          background: `color-mix(in srgb, ${(INTERACTION_KIND_META[activeInteraction.kind] ?? INTERACTION_KIND_META.sync_call).color} 16%, transparent)`,
                          color: (INTERACTION_KIND_META[activeInteraction.kind] ?? INTERACTION_KIND_META.sync_call).color,
                        }}
                      >
                        [{activeInteraction.seq}]{" "}
                        {(INTERACTION_KIND_META[activeInteraction.kind] ?? INTERACTION_KIND_META.sync_call).label}
                      </span>
                      {activeInteraction.protocol && (
                        <span className="font-mono text-[10px] text-ink-muted">
                          {activeInteraction.protocol}
                        </span>
                      )}
                    </div>

                    <div className="text-sm font-bold text-ink leading-snug">
                      {activeInteraction.label}
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
                      <span className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-ink">
                        {actorMap.get(activeInteraction.fromActorId)?.name ??
                          activeInteraction.fromActorId}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0 text-ink-muted" />
                      <span className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-ink">
                        {actorMap.get(activeInteraction.toActorId)?.name ??
                          activeInteraction.toActorId}
                      </span>
                    </div>

                    {activeInteraction.endpoint && (
                      <code
                        className="block text-[11px] font-mono px-2 py-1 rounded border break-all"
                        style={{
                          background: "var(--bg-surface)",
                          borderColor: "var(--border)",
                          color: "var(--accent-cobalt)",
                        }}
                      >
                        {activeInteraction.endpoint}
                      </code>
                    )}

                    {activeInteraction.summary && (
                      <p className="text-ink-secondary leading-relaxed m-0">
                        {activeInteraction.summary}
                      </p>
                    )}

                    {/* SLA / Timeout / Retry Pills */}
                    {(activeInteraction.slaMs ||
                      activeInteraction.timeoutMs ||
                      activeInteraction.idempotencyNote ||
                      activeInteraction.retryPolicy) && (
                      <div className="pt-1.5 border-t space-y-1 text-[11px]" style={{ borderColor: "var(--border)" }}>
                        <div className="flex flex-wrap gap-2">
                          {activeInteraction.slaMs && (
                            <span className="font-mono text-ink-secondary">
                              SLA: <strong className="text-ink">&lt;{activeInteraction.slaMs}ms</strong>
                            </span>
                          )}
                          {activeInteraction.timeoutMs && (
                            <span className="font-mono text-ink-secondary">
                              超时: <strong className="text-ink">{activeInteraction.timeoutMs}ms</strong>
                            </span>
                          )}
                        </div>
                        {activeInteraction.idempotencyNote && (
                          <div className="text-ink-secondary">
                            <span className="font-semibold text-ink">幂等：</span>
                            {activeInteraction.idempotencyNote}
                          </div>
                        )}
                        {activeInteraction.retryPolicy && (
                          <div className="text-ink-secondary">
                            <span className="font-semibold text-ink">重试：</span>
                            {activeInteraction.retryPolicy}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Input Data Lineage Table */}
                  {activeInteraction.dataIn.length > 0 && (
                    <section>
                      <h4 className="text-[11px] font-semibold text-ink mb-1.5 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
                        <span>入参字段与数据血缘（从哪来 / 怎么校验）</span>
                      </h4>
                      <div
                        tabIndex={0}
                        role="region"
                        aria-label="入参数据血缘表"
                        className="rounded-lg border overflow-x-auto"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead>
                            <tr
                              className="border-b"
                              style={{ background: "var(--bg-subtle)", borderColor: "var(--border)" }}
                            >
                              <th className="py-1.5 px-2 font-semibold text-ink">字段 / 类型</th>
                              <th className="py-1.5 px-2 font-semibold text-ink">来源与规则</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y" style={{ borderColor: "var(--border)" }}>
                            {activeInteraction.dataIn.map((f, idx) => (
                              <tr key={`${f.field}-${idx}`}>
                                <td className="py-1.5 px-2 align-top font-mono">
                                  <div className="font-semibold text-ink">{f.field}</div>
                                  <div className="text-[10px] text-ink-muted">{f.type}</div>
                                </td>
                                <td className="py-1.5 px-2 align-top text-ink-secondary">
                                  <div>{f.sourceOrTransform}</div>
                                  {f.rule && (
                                    <div className="text-[10px] text-ink-muted mt-0.5">
                                      规则：{f.rule}
                                    </div>
                                  )}
                                  {f.example && (
                                    <code className="inline-block mt-0.5 text-[10px] px-1 rounded bg-[var(--bg-subtle)] text-ink">
                                      {f.example}
                                    </code>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}

                  {/* Output / Transformation Data Table */}
                  {activeInteraction.dataOut.length > 0 && (
                    <section>
                      <h4 className="text-[11px] font-semibold text-ink mb-1.5 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" style={{ color: "var(--accent-emerald)" }} />
                        <span>产出字段与数据变换</span>
                      </h4>
                      <div
                        tabIndex={0}
                        role="region"
                        aria-label="产出数据变换表"
                        className="rounded-lg border overflow-x-auto"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead>
                            <tr
                              className="border-b"
                              style={{ background: "var(--bg-subtle)", borderColor: "var(--border)" }}
                            >
                              <th className="py-1.5 px-2 font-semibold text-ink">字段 / 类型</th>
                              <th className="py-1.5 px-2 font-semibold text-ink">变换说明 / 示例</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y" style={{ borderColor: "var(--border)" }}>
                            {activeInteraction.dataOut.map((f, idx) => (
                              <tr key={`${f.field}-${idx}`}>
                                <td className="py-1.5 px-2 align-top font-mono">
                                  <div className="font-semibold text-ink">{f.field}</div>
                                  <div className="text-[10px] text-ink-muted">{f.type}</div>
                                </td>
                                <td className="py-1.5 px-2 align-top text-ink-secondary">
                                  <div>{f.sourceOrTransform}</div>
                                  {f.example && (
                                    <code className="inline-block mt-0.5 text-[10px] px-1 rounded bg-[var(--bg-subtle)] text-ink">
                                      {f.example}
                                    </code>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}

                  {/* Failure & Compensation Callout */}
                  {activeInteraction.failureHandling && (
                    <div
                      className="rounded-lg border p-2.5 space-y-1"
                      style={{
                        background: "color-mix(in srgb, var(--accent-crimson) 8%, var(--bg-canvas))",
                        borderColor: "color-mix(in srgb, var(--accent-crimson) 35%, transparent)",
                      }}
                    >
                      <div
                        className="flex items-center gap-1.5 text-[11px] font-semibold"
                        style={{ color: "var(--accent-crimson)" }}
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>失败 / 超时兜底与补偿策略</span>
                      </div>
                      <p className="text-[11px] text-ink leading-relaxed m-0">
                        {activeInteraction.failureHandling}
                      </p>
                    </div>
                  )}

                  {/* Active Scenario Final Data State */}
                  {activeScenario && (
                    <div
                      className="rounded-lg border p-2.5 space-y-1.5"
                      style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
                    >
                      <div className="text-[11px] font-semibold text-ink">
                        场景 {activeScenario.code} 最终数据态 & 验收预期
                      </div>
                      <p className="text-[11px] text-ink-secondary m-0 leading-relaxed">
                        {activeScenario.expectedOutcome}
                      </p>
                      {activeScenario.dataFinalState.length > 0 && (
                        <ul className="m-0 pl-4 space-y-1 text-[11px] text-ink-secondary">
                          {activeScenario.dataFinalState.map((item, i) => (
                            <li key={i} className="font-mono text-[10.5px]">
                              {item}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* TAB 2: Full API, Error Mapping, Redis/MySQL/Kafka Storage Contracts */}
              {inspectorTab === "contracts" && (
                <>
                  {blueprint.apiContracts.map((api) => (
                    <div
                      key={api.id}
                      className="rounded-xl border p-3 space-y-2.5"
                      style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded"
                          style={{
                            background: "color-mix(in srgb, var(--accent-cobalt) 16%, transparent)",
                            color: "var(--accent-cobalt)",
                          }}
                        >
                          {api.method}
                        </span>
                        <code className="font-mono text-xs font-semibold text-ink break-all">
                          {api.path}
                        </code>
                      </div>
                      <div className="text-[11px] text-ink-secondary">
                        <strong>{api.name}</strong> · 鉴权：{api.auth}
                      </div>

                      {api.headers.length > 0 && (
                        <div>
                          <div className="text-[10px] font-semibold uppercase text-ink-muted mb-1">
                            请求头（Headers）
                          </div>
                          <div className="space-y-1">
                            {api.headers.map((h) => (
                              <div
                                key={h.name}
                                className="flex items-start justify-between gap-2 text-[11px] px-2 py-1 rounded bg-[var(--bg-surface)] border"
                                style={{ borderColor: "var(--border)" }}
                              >
                                <span className="font-mono font-semibold text-ink shrink-0">
                                  {h.name}
                                  {h.required && (
                                    <span style={{ color: "var(--accent-crimson)" }}>*</span>
                                  )}
                                </span>
                                <span className="text-ink-secondary text-right">{h.description}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {api.errorContracts.length > 0 && (
                        <div>
                          <div className="text-[10px] font-semibold uppercase text-ink-muted mb-1">
                            错误码与前端 UI 动作映射（联调必看）
                          </div>
                            <div className="space-y-1.5">
                              {api.errorContracts.map((err, idx) => (
                                <div
                                  key={`${err.errorCode}-${idx}`}
                                  className="rounded-lg border p-2 bg-[var(--bg-surface)] space-y-1 text-[11px]"
                                  style={{ borderColor: "var(--border)" }}
                                >
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="inline-flex items-center gap-1.5 font-mono">
                                      <span
                                        className="font-bold px-1.5 py-0.5 rounded"
                                        style={{
                                          background: "color-mix(in srgb, var(--accent-crimson) 14%, transparent)",
                                          color: "var(--accent-crimson)",
                                        }}
                                      >
                                        {err.httpStatus}
                                      </span>
                                      <code className="font-semibold text-ink text-[10.5px]">
                                        {err.errorCode}
                                      </code>
                                    </div>
                                    <span className="text-[10px] text-ink-muted whitespace-nowrap">
                                      {err.retryable ? "可退避重试" : "禁止自动重试"}
                                    </span>
                                  </div>
                                  <div className="text-ink-secondary">{err.condition}</div>
                                  <div className="text-ink font-medium">UI：{err.uiAction}</div>
                                </div>
                              ))}
                            </div>
                        </div>
                      )}

                      {api.successExample && (
                        <details className="text-[11px]">
                          <summary className="cursor-pointer text-ink-secondary hover:text-ink font-medium">
                            查看 200 成功响应示例 JSON
                          </summary>
                          <pre
                            className="mt-1.5 p-2 rounded border text-[10.5px] font-mono overflow-x-auto"
                            style={{ background: "var(--bg-surface)", borderColor: "var(--border)" }}
                          >
                            {api.successExample}
                          </pre>
                        </details>
                      )}
                    </div>
                  ))}

                  {/* Storage & MQ Contracts */}
                  {blueprint.storageContracts.map((st) => (
                    <div
                      key={st.id}
                      className="rounded-xl border p-3 space-y-2"
                      style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-mono text-[10px] font-bold uppercase px-1.5 py-0.5 rounded"
                          style={{
                            background: "color-mix(in srgb, var(--accent-amber) 15%, transparent)",
                            color: "var(--accent-amber)",
                          }}
                        >
                          {st.kind}
                        </span>
                        <span className="font-mono text-[10px] text-ink-muted truncate">
                          {st.target}
                        </span>
                      </div>
                      <div className="font-mono text-xs font-semibold text-ink break-all">
                        {st.keyOrTable}
                      </div>
                      <div className="text-[11px] text-ink-secondary space-y-0.5">
                        <div>
                          <strong className="text-ink">写入方式：</strong>
                          {st.writeMode}
                        </div>
                        {st.indexesOrTtl && (
                          <div>
                            <strong className="text-ink">索引 / TTL：</strong>
                            <span className="font-mono text-[10.5px]">{st.indexesOrTtl}</span>
                          </div>
                        )}
                      </div>
                      {st.fields.length > 0 && (
                        <div className="rounded-lg border overflow-x-auto" style={{ borderColor: "var(--border)" }}>
                          <table className="w-full text-left border-collapse text-[10.5px]">
                            <thead>
                              <tr
                                className="border-b"
                                style={{ background: "var(--bg-subtle)", borderColor: "var(--border)" }}
                              >
                                <th className="py-1 px-2 font-semibold text-ink">字段 / Key</th>
                                <th className="py-1 px-2 font-semibold text-ink">类型 / 约束</th>
                                <th className="py-1 px-2 font-semibold text-ink">说明</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y" style={{ borderColor: "var(--border)" }}>
                              {st.fields.map((f) => (
                                <tr key={f.name}>
                                  <td className="py-1 px-2 font-mono text-ink font-medium">{f.name}</td>
                                  <td className="py-1 px-2 font-mono text-ink-muted">
                                    {f.type}
                                    {f.constraint ? ` · ${f.constraint}` : ""}
                                  </td>
                                  <td className="py-1 px-2 text-ink-secondary">{f.note}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                      {st.consistencyNote && (
                        <div className="text-[11px] text-ink-secondary pt-1 border-t" style={{ borderColor: "var(--border)" }}>
                          <strong className="text-ink">一致性保障：</strong>
                          {st.consistencyNote}
                        </div>
                      )}
                    </div>
                  ))}
                </>
              )}

              {/* TAB 3: Entity State Machines, Invariants & Out of Scope */}
              {inspectorTab === "states" && (
                <>
                  {blueprint.stateMachines.map((sm) => (
                    <div
                      key={sm.entity}
                      className="rounded-xl border p-3 space-y-2.5"
                      style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
                    >
                      <div>
                        <div className="text-xs font-bold text-ink">{sm.entity}</div>
                        {sm.description && (
                          <div className="text-[11px] text-ink-secondary mt-0.5">
                            {sm.description}
                          </div>
                        )}
                      </div>

                      {/* Visual State Pills */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {sm.states.map((st, i) => {
                          const color = STATE_TONE_COLOR[st.tone] ?? "var(--ink-secondary)";
                          return (
                            <div key={st.id} className="inline-flex items-center gap-1">
                              <span
                                className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold border"
                                style={{
                                  borderColor: color,
                                  color,
                                  background: `color-mix(in srgb, ${color} 10%, transparent)`,
                                }}
                              >
                                {st.label}
                              </span>
                              {i < sm.states.length - 1 && (
                                <ArrowRight className="w-3 h-3 text-ink-muted" />
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Transitions list */}
                      <div className="space-y-1.5">
                        {sm.transitions.map((tr, idx) => (
                          <div
                            key={`${tr.from}-${tr.to}-${idx}`}
                            className="rounded-lg border p-2 bg-[var(--bg-surface)] space-y-0.5 text-[11px]"
                            style={{ borderColor: "var(--border)" }}
                          >
                            <div className="flex items-center gap-1.5 font-mono text-[10.5px] font-semibold text-ink">
                              <span>{tr.from}</span>
                              <ArrowRight className="w-3 h-3 text-ink-muted" />
                              <span style={{ color: "var(--accent-cobalt)" }}>{tr.to}</span>
                            </div>
                            <div className="text-ink-secondary">
                              触发：<strong className="text-ink">{tr.trigger}</strong>
                            </div>
                            {tr.guard && (
                              <div className="text-[10.5px] text-ink-muted">条件：{tr.guard}</div>
                            )}
                            {tr.sideEffect && (
                              <div className="text-[10.5px] text-ink-secondary">
                                副作用：{tr.sideEffect}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}

                  {/* Invariants */}
                  {feature.spec.invariants.length > 0 && (
                    <div
                      className="rounded-xl border p-3 space-y-2"
                      style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
                    >
                      <div className="text-xs font-bold text-ink flex items-center gap-1.5">
                        <ShieldAlert className="w-3.5 h-3.5" style={{ color: "var(--accent-crimson)" }} />
                        <span>不可违背的业务不变量（Invariants）</span>
                      </div>
                      <ul className="m-0 pl-0 list-none space-y-1.5">
                        {feature.spec.invariants.map((inv) => (
                          <li key={inv.id} className="flex items-start gap-2 text-[11px]">
                            <span
                              className="font-mono text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 mt-0.5"
                              style={{
                                background:
                                  inv.severity === "must"
                                    ? "color-mix(in srgb, var(--accent-crimson) 15%, transparent)"
                                    : "var(--bg-subtle)",
                                color:
                                  inv.severity === "must"
                                    ? "var(--accent-crimson)"
                                    : "var(--ink-secondary)",
                              }}
                            >
                              {inv.severity}
                            </span>
                            <span className="text-ink leading-relaxed">{inv.statement}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Out of Scope */}
                  {feature.spec.outOfScope.length > 0 && (
                    <div
                      className="rounded-xl border p-3 space-y-1.5"
                      style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
                    >
                      <div className="text-xs font-bold text-ink flex items-center gap-1.5">
                        <Ban className="w-3.5 h-3.5 text-ink-muted" />
                        <span>本期明确不做（Out of Scope）</span>
                      </div>
                      <ul className="m-0 pl-4 space-y-1 text-[11px] text-ink-secondary">
                        {feature.spec.outOfScope.map((o, idx) => (
                          <li key={idx}>{o}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Open Questions & Decisions (ADR) */}
                  {(feature.spec.openQuestions ?? []).length > 0 && (
                    <div
                      className="rounded-xl border p-3 space-y-2"
                      style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
                    >
                      <div className="text-xs font-bold text-ink flex items-center gap-1.5">
                        <HelpCircle className="w-3.5 h-3.5" style={{ color: "var(--accent-amber)" }} />
                        <span>待拍板问题与决策记录 ({(feature.spec.openQuestions ?? []).length})</span>
                      </div>
                      <div className="space-y-2">
                        {(feature.spec.openQuestions ?? []).map((q) => (
                          <div
                            key={q.id}
                            className="rounded-lg p-2 border space-y-1"
                            style={{ background: "var(--bg-surface)", borderColor: "var(--border)" }}
                          >
                            <div className="flex items-center justify-between gap-2 text-[10.5px]">
                              <span
                                className="font-semibold px-1.5 py-0.5 rounded"
                                style={{
                                  background:
                                    q.status === "resolved"
                                      ? "var(--success-container)"
                                      : "var(--warning-container)",
                                  color:
                                    q.status === "resolved"
                                      ? "var(--on-success-container)"
                                      : "var(--on-warning-container)",
                                }}
                              >
                                {q.status === "resolved" ? "已拍板" : "待拍板"}
                              </span>
                              {q.owner && <span className="text-ink-muted font-mono">{q.owner}</span>}
                            </div>
                            <div className="text-[11.5px] font-medium text-ink">{q.question}</div>
                            {q.resolution && (
                              <div className="text-[11px] text-ink-secondary leading-relaxed">
                                结论：{q.resolution}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
            </aside>
          );

          if (!inspectorOpen) {
            return swimlanePane;
          }

          return (
            <ResizablePanelGroup orientation="horizontal">
              <ResizablePanel id="bp-swimlane" minSize="40%">
                {swimlanePane}
              </ResizablePanel>
              <ResizableHandle withHandle />
              <ResizablePanel id="bp-inspector" defaultSize={410} minSize={280} maxSize={640}>
                {inspectorPane}
              </ResizablePanel>
            </ResizablePanelGroup>
          );
        })()}
      </div>

      <SpecAuditSheet
        open={auditOpen}
        onOpenChange={setAuditOpen}
        feature={feature}
        onJumpToFix={(section) => onEditSpecSection?.(section)}
        onSyncVerifications={
          onSyncVerifications
            ? async () => {
                setSyncingVers(true);
                try {
                  await onSyncVerifications();
                } finally {
                  setSyncingVers(false);
                }
              }
            : undefined
        }
        syncingVerifications={syncingVers}
      />
    </div>
  );
}
