import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2, Code2, ListChecks, Sparkles, Wand2 } from "lucide-react";
import { PrismSelect } from "../common/PrismSelect";
import { Badge } from "../ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Button } from "../ui/button";
import { Tabs, TabsList, TabsTrigger } from "../ui/tabs";
import {
  FeatureSpecSchema,
  auditSpecCompleteness,
  type AuditEditorSection,
  type ConstraintKind,
  type DownstreamTarget,
  type Entity,
  type Feature,
  type FeatureSpec,
  type GeneratedSpecResult,
  type OpenQuestion,
  type Priority,
  type Project,
  type Release,
  type RequirementLevel,
} from "@prism/core";

export interface SpecEditorInitialContext {
  projectId?: string | null;
  parentId?: string | null;
  level?: RequirementLevel;
  priority?: Priority;
}

interface SpecEditorModalProps {
  open: boolean;
  existingFeature: Feature | null;
  initialContext?: SpecEditorInitialContext | null;
  initialFormSection?: AuditEditorSection | null;
  projects: Project[];
  parentRequirements: Feature[];
  entities: Entity[];
  releases: Release[];
  onClose: () => void;
  onGenerateFromNL: (prompt: string, titleHint?: string) => Promise<GeneratedSpecResult>;
  onSave: (payload: {
    id?: string;
    projectId?: string | null;
    parentId?: string | null;
    level?: RequirementLevel;
    priority?: Priority;
    reqCode?: string;
    releaseId?: string | null;
    title: string;
    spec: FeatureSpec;
    tag?: string;
  }) => Promise<void>;
}

const NL_EXAMPLES = [
  "用户下单支付时先鉴权并做幂等防重，使用 Redis 分布式锁原子扣减库存防超卖，成功后写订单表并发送 Kafka MQ 通知物流发货",
  "每分钟定时扫描超时未支付订单，加锁校验订单状态仍为待支付后自动关闭订单、回滚库存，并通过 Webhook 推送给商户系统",
];

const STARTER_SPEC: FeatureSpec = {
  version: "1.0",
  summary: "新功能 6 维流图描述",
  trigger: {
    actor: "Web / API 客户端",
    kind: "api",
    entryPoint: "POST /api/v1/resource",
    initialPayload: { requestId: "req_001" },
    description: "客户端提交业务请求",
  },
  dataEntities: [],
  nodes: [
    {
      id: "n_entry",
      label: "API 入口校验",
      nodeType: "trigger",
      roleHint: "frontend",
      summary: "鉴权并校验必填字段",
      payloadSnapshot: { requestId: "req_001" },
      payloadDiff: [{ field: "traceId", op: "add", after: "tr_1001" }],
      estimatedHours: 4,
    },
    {
      id: "n_gate",
      label: "幂等与并发安检门",
      nodeType: "gate",
      roleHint: "backend",
      summary: "防止重复提交与并发冲突",
      payloadSnapshot: { idempotent: true },
      payloadDiff: [{ field: "lockAcquired", op: "add", after: true }],
      estimatedHours: 4,
    },
    {
      id: "n_store",
      label: "业务落库与事件通知",
      nodeType: "downstream",
      roleHint: "backend",
      summary: "写入核心表并发送下游事件",
      payloadSnapshot: { status: "COMMITTED" },
      payloadDiff: [{ field: "status", op: "modify", before: "PENDING", after: "COMMITTED" }],
      stateTransition: { entity: "Resource", from: "PENDING", to: "COMMITTED" },
      estimatedHours: 5,
    },
    {
      id: "n_fallback",
      label: "409 冲突兜底返回",
      nodeType: "fallback",
      roleHint: "frontend",
      summary: "拦截重复请求并返回友好提示",
      payloadSnapshot: { httpStatus: 409, errorCode: "DUPLICATE_REQUEST" },
      payloadDiff: [{ field: "httpStatus", op: "add", after: 409 }],
    },
  ],
  edges: [
    {
      id: "e_1",
      source: "n_entry",
      target: "n_gate",
      branch: "happy",
      label: "进入安检门",
      capsuleLabel: "+traceId",
      payloadDiff: [{ field: "traceId", op: "add", after: "tr_1001" }],
    },
    {
      id: "e_2",
      source: "n_gate",
      target: "n_store",
      branch: "happy",
      label: "校验通过落库",
      capsuleLabel: "LOCK OK",
      payloadDiff: [{ field: "lockAcquired", op: "add", after: true }],
    },
    {
      id: "e_fb",
      source: "n_gate",
      target: "n_fallback",
      branch: "fallback",
      label: "触发幂等拦截",
      capsuleLabel: "409 DUP",
      condition: "duplicate_key == true",
      payloadDiff: [{ field: "httpStatus", op: "add", after: 409 }],
    },
  ],
  constraints: [
    {
      id: "c_idem",
      targetType: "node",
      targetId: "n_gate",
      kind: "idempotency",
      label: "幂等防重提交",
      rule: "相同 requestId 30s 内仅执行一次",
      errorCode: "DUPLICATE_REQUEST (409)",
      fallbackBehavior: "拒绝重复写入并返回 409",
      fallbackEdgeId: "e_fb",
      slaMs: 20,
    },
  ],
  downstream: [
    {
      id: "d_1",
      kind: "db_table",
      target: "core_resource_records",
      operation: "写入核心业务记录",
      nodeId: "n_store",
    },
  ],
  invariants: [{ id: "inv_1", statement: "严禁同一 requestId 产生脏双写", severity: "must" }],
  outOfScope: ["本期不做后台批量导入"],
  playbackSteps: [],
};

export function SpecEditorModal({
  open,
  existingFeature,
  initialContext,
  initialFormSection,
  projects,
  parentRequirements,
  entities,
  releases,
  onClose,
  onGenerateFromNL,
  onSave,
}: SpecEditorModalProps) {
  const [mode, setMode] = useState<"nl" | "form" | "json">("nl");
  const [nlPrompt, setNlPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genEngineBadge, setGenEngineBadge] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState<string>("");
  const [parentId, setParentId] = useState<string>("");
  const [level, setLevel] = useState<RequirementLevel>("sub_requirement");
  const [priority, setPriority] = useState<Priority>("P0");
  const [reqCode, setReqCode] = useState<string>("");
  const [releaseId, setReleaseId] = useState<string>("");
  const [tag, setTag] = useState("");
  const [spec, setSpec] = useState<FeatureSpec>(STARTER_SPEC);
  const [jsonText, setJsonText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const sectionRefs = useRef<Partial<Record<AuditEditorSection, HTMLDivElement | null>>>({});

  const liveAudit = useMemo(() => auditSpecCompleteness(spec), [spec]);

  useEffect(() => {
    if (!open) return;
    const initialSpec = existingFeature ? existingFeature.spec : STARTER_SPEC;
    setMode(initialFormSection ? "form" : existingFeature ? "form" : "nl");
    setTitle(existingFeature?.title ?? "");
    setProjectId(existingFeature?.projectId ?? initialContext?.projectId ?? projects[0]?.id ?? "");
    setParentId(existingFeature?.parentId ?? initialContext?.parentId ?? "");
    setLevel(existingFeature?.level ?? initialContext?.level ?? "sub_requirement");
    setPriority(existingFeature?.priority ?? initialContext?.priority ?? "P0");
    setReqCode(existingFeature?.reqCode ?? "");
    setReleaseId(existingFeature?.releaseId ?? "");
    setTag("");
    setNlPrompt("");
    setGenEngineBadge(null);
    setSpec(structuredClone(initialSpec));
    setJsonText(JSON.stringify(initialSpec, null, 2));
    setError(null);
    if (initialFormSection) {
      window.setTimeout(() => {
        sectionRefs.current[initialFormSection]?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 90);
    }
  }, [open, existingFeature, initialContext, initialFormSection, projects]);

  const switchMode = (nextMode: "nl" | "form" | "json") => {
    setError(null);
    if (mode === "json" && nextMode !== "json") {
      try {
        const parsed = FeatureSpecSchema.parse(JSON.parse(jsonText));
        setSpec(parsed);
      } catch (e) {
        setError(e instanceof Error ? `JSON 格式或 Schema 校验失败：${e.message}` : "JSON 校验失败");
        return;
      }
    }
    if (nextMode === "json") {
      setJsonText(JSON.stringify(spec, null, 2));
    }
    setMode(nextMode);
  };

  const handleGenerateNL = async () => {
    if (nlPrompt.trim().length < 4) {
      setError("请输入至少 4 个字符的需求描述");
      return;
    }
    setError(null);
    setGenerating(true);
    try {
      const result = await onGenerateFromNL(nlPrompt.trim(), title.trim() || undefined);
      setTitle(result.title);
      setSpec(result.spec);
      setJsonText(JSON.stringify(result.spec, null, 2));
      setGenEngineBadge(
        result.engine === "llm" ? `LLM (${result.model ?? "configured"})` : "本地结构化合成引擎",
      );
      setMode("form");
    } catch (e) {
      setError(e instanceof Error ? e.message : "生成 6 维 Spec 失败");
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmit = async () => {
    setError(null);
    if (!title.trim()) {
      setError("请填写需求名称（或在自然语言模式下点击一键生成）");
      return;
    }
    try {
      const finalSpec =
        mode === "json"
          ? FeatureSpecSchema.parse(JSON.parse(jsonText))
          : FeatureSpecSchema.parse(spec);
      setSaving(true);
      await onSave({
        id: existingFeature?.id,
        projectId: projectId || null,
        parentId: level === "requirement" ? null : parentId || null,
        level,
        priority,
        reqCode: reqCode.trim() || undefined,
        releaseId: releaseId || null,
        title: title.trim(),
        spec: finalSpec,
        tag: tag.trim() || undefined,
      });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const serviceAndTableEntities = entities.filter((e) => e.type !== "env");

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="w-[min(94vw,860px)] max-w-[860px]">
        <DialogHeader>
          <DialogTitle className="text-base">
            {existingFeature
              ? "编辑需求"
              : level === "requirement"
                ? "新建主需求"
                : "拆解子需求"}
          </DialogTitle>
          <DialogDescription>
            支持自然语言快速生成上下游流程与约束规则，或通过表单与 JSON 精细调整
          </DialogDescription>
        </DialogHeader>

      <div className="px-5 py-4 overflow-y-auto space-y-4 flex-1">
        {/* Mode switcher (Radix Tabs pill) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs
            value={mode}
            onValueChange={(v) => switchMode(v as "nl" | "form" | "json")}
          >
            <TabsList variant="pill" aria-label="需求编辑模式">
              <TabsTrigger variant="pill" value="nl">
                <Wand2 className="w-3.5 h-3.5" />
                自然语言一键生成
              </TabsTrigger>
              <TabsTrigger variant="pill" value="form">
                <ListChecks className="w-3.5 h-3.5" />
                结构化表单
              </TabsTrigger>
              <TabsTrigger variant="pill" value="json">
                <Code2 className="w-3.5 h-3.5" />
                6 维 Spec JSON
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="flex items-center gap-2">
            <Badge
              variant={
                liveAudit.grade === "ready"
                  ? "success"
                  : liveAudit.grade === "needs_polish"
                    ? "warning"
                    : "danger"
              }
              className="font-mono"
            >
              就绪度 {liveAudit.score}% · {liveAudit.gradeLabel}
            </Badge>
            {genEngineBadge && (
              <span
                className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-full"
                style={{
                  background: "color-mix(in srgb, var(--accent-emerald) 14%, transparent)",
                  color: "var(--accent-emerald)",
                }}
              >
                <Sparkles className="w-3 h-3" /> 已由 {genEngineBadge} 生成
              </span>
            )}
          </div>
        </div>

        {/* Hierarchy & Metadata Grid (Project -> Requirement -> P-SubRequirement) */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
          <label className="sm:col-span-4 block">
            <span className="font-medium text-ink-secondary block mb-1">需求标题 *</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：高并发优惠券抢购与库存防超卖"
              className="w-full px-3 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink focus:border-[var(--accent-cobalt)]"
              style={{ borderColor: "var(--border-strong)" }}
            />
          </label>
          <div className="sm:col-span-3 block">
            <span className="font-medium text-ink-secondary block mb-1">需求层级</span>
            <PrismSelect
              value={level}
              ariaLabel="需求层级"
              onChange={(val) => setLevel(val as RequirementLevel)}
              options={[
                { value: "requirement", label: "主需求 (REQ)" },
                { value: "sub_requirement", label: "拆解子需求 (P级)" },
              ]}
            />
          </div>
          <div className="sm:col-span-2 block">
            <span className="font-medium text-ink-secondary block mb-1">优先级</span>
            <PrismSelect
              value={priority}
              ariaLabel="优先级"
              triggerClassName="font-mono font-bold"
              onChange={(val) => setPriority(val as Priority)}
              options={[
                { value: "P0", label: "P0 核心" },
                { value: "P1", label: "P1 重要" },
                { value: "P2", label: "P2 常规" },
                { value: "P3", label: "P3 优化" },
              ]}
            />
          </div>
          <label className="sm:col-span-3 block">
            <span className="font-medium text-ink-secondary block mb-1">编号 (留空自动)</span>
            <input
              type="text"
              value={reqCode}
              onChange={(e) => setReqCode(e.target.value)}
              placeholder={level === "requirement" ? "REQ-01" : `${priority}-1`}
              className="w-full px-2.5 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink font-mono"
              style={{ borderColor: "var(--border-strong)" }}
            />
          </label>

          <div className="sm:col-span-4 block">
            <span className="font-medium text-ink-secondary block mb-1">归属项目</span>
            <PrismSelect
              value={projectId}
              ariaLabel="归属项目"
              onChange={setProjectId}
              options={[
                { value: "", label: "不归属项目" },
                ...projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` })),
              ]}
            />
          </div>

          {level === "sub_requirement" && (
            <div className="sm:col-span-4 block">
              <span className="font-medium text-ink-secondary block mb-1">父级主需求</span>
              <PrismSelect
                value={parentId}
                ariaLabel="父级主需求"
                onChange={setParentId}
                options={[
                  { value: "", label: "独立子需求（无父需求）" },
                  ...parentRequirements
                    .filter((r) => r.id !== existingFeature?.id)
                    .map((r) => ({ value: r.id, label: `${r.reqCode || r.priority} · ${r.title}` })),
                ]}
              />
            </div>
          )}

          <div className="sm:col-span-4 block">
            <span className="font-medium text-ink-secondary block mb-1">版本门禁</span>
            <PrismSelect
              value={releaseId}
              ariaLabel="版本门禁"
              onChange={setReleaseId}
              options={[
                { value: "", label: "暂不绑定版本" },
                ...releases.map((r) => ({ value: r.id, label: `${r.version} (${r.status})` })),
              ]}
            />
          </div>

          {level === "requirement" && (
            <label className="sm:col-span-4 block">
              <span className="font-medium text-ink-secondary block mb-1">关键帧标签</span>
              <input
                type="text"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="Day0 基线"
                className="w-full px-2.5 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink"
                style={{ borderColor: "var(--border-strong)" }}
              />
            </label>
          )}
        </div>

        {mode === "nl" ? (
          <div className="space-y-3 text-xs">
            <div
              className="rounded-xl p-4 space-y-3 border"
              style={{
                background: "color-mix(in srgb, var(--accent-cobalt) 5%, var(--bg-canvas))",
                borderColor: "var(--border-strong)",
              }}
            >
              <div className="font-semibold text-ink flex items-center gap-1.5">
                <Wand2 className="w-4 h-4" style={{ color: "var(--accent-cobalt)" }} />
                用自然语言描述需求，自动生成上下游数据流、业务约束与边界范围
              </div>
              <textarea
                value={nlPrompt}
                onChange={(e) => setNlPrompt(e.target.value)}
                rows={4}
                autoFocus
                placeholder="描述触发入口（API/定时/回调）、鉴权/限流/幂等/并发锁约束、核心状态变化、下游落库或 MQ 通知..."
                className="w-full p-3 rounded-lg border bg-[var(--bg-surface)] text-ink text-xs leading-relaxed focus:border-[var(--accent-cobalt)]"
                style={{ borderColor: "var(--border-strong)" }}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-ink-muted">快捷示例：</span>
                  {NL_EXAMPLES.map((ex, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setNlPrompt(ex)}
                      className="text-[11px] px-2 py-1 rounded-md surface-subtle text-ink-secondary hover:text-ink cursor-pointer"
                    >
                      示例 {idx + 1}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => void handleGenerateNL()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: "var(--accent-cobalt)" }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {generating ? "正在生成 6 维 Spec..." : "一键生成 6 维 Spec"}
                </button>
              </div>
            </div>
          </div>
        ) : mode === "form" ? (
          <div className="space-y-4 text-xs">
            <datalist id="prism-entity-refs">
              {serviceAndTableEntities.map((e) => (
                <option key={e.id} value={e.name} />
              ))}
            </datalist>

            <div
              ref={(el) => {
                sectionRefs.current.trigger = el;
              }}
              className="space-y-2.5 p-3 rounded-xl surface-subtle"
            >
              <label className="block">
                <span className="font-medium text-ink-secondary block mb-1">一句话业务目标摘要</span>
                <input
                  type="text"
                  value={spec.summary}
                  placeholder="说清这个需求要解决什么核心问题、达成什么业务结果…"
                  onChange={(e) => setSpec({ ...spec, summary: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink"
                  style={{ borderColor: "var(--border-strong)" }}
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-medium text-ink-secondary block mb-1">1. 上游入口 (API/Event/Cron)</span>
                  <input
                    type="text"
                    value={spec.trigger.entryPoint}
                    onChange={(e) =>
                      setSpec({
                        ...spec,
                        trigger: { ...spec.trigger, entryPoint: e.target.value },
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink font-mono"
                    style={{ borderColor: "var(--border-strong)" }}
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-ink-secondary block mb-1">发起方 (Actor)</span>
                  <input
                    type="text"
                    value={spec.trigger.actor}
                    onChange={(e) =>
                      setSpec({
                        ...spec,
                        trigger: { ...spec.trigger, actor: e.target.value },
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink"
                    style={{ borderColor: "var(--border-strong)" }}
                  />
                </label>
              </div>
            </div>

            {/* Clean two-row node editor cards (zero narrow-column clipping!) */}
            <div
              ref={(el) => {
                sectionRefs.current.nodes = el;
              }}
              className="space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink">
                  执行链路节点 ({spec.nodes.length}) · 约束卡点 ({spec.constraints.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const nextId = `n_${spec.nodes.length + 1}`;
                    const prevHappy = [...spec.nodes]
                      .reverse()
                      .find((n) => n.nodeType !== "fallback");
                    setSpec({
                      ...spec,
                      nodes: [
                        ...spec.nodes,
                        {
                          id: nextId,
                          label: `新处理节点 ${spec.nodes.length + 1}`,
                          nodeType: "service",
                          summary: "",
                          payloadSnapshot: {},
                          payloadDiff: [],
                          estimatedHours: 4,
                        },
                      ],
                      edges: prevHappy
                        ? [
                            ...spec.edges,
                            {
                              id: `e_${spec.edges.length + 1}`,
                              source: prevHappy.id,
                              target: nextId,
                              branch: "happy",
                              label: "流转",
                              payloadDiff: [],
                            },
                          ]
                        : spec.edges,
                    });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md surface-subtle text-ink hover:opacity-80 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> 添加节点
                </button>
              </div>
              <div className="space-y-2">
                {spec.nodes.map((node, idx) => (
                  <div
                    key={node.id}
                    className="p-2.5 rounded-xl border space-y-2 bg-[var(--bg-canvas)]"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <PrismSelect
                        value={node.nodeType}
                        ariaLabel="节点类型"
                        className="col-span-3"
                        triggerClassName="h-7"
                        onChange={(val) => {
                          const next = [...spec.nodes];
                          next[idx] = {
                            ...node,
                            nodeType: val as FeatureSpec["nodes"][number]["nodeType"],
                          };
                          setSpec({ ...spec, nodes: next });
                        }}
                        options={[
                          { value: "trigger", label: "上游触发" },
                          { value: "gate", label: "约束安检门" },
                          { value: "service", label: "业务服务" },
                          { value: "downstream", label: "下游落点" },
                          { value: "fallback", label: "异常兜底" },
                        ]}
                      />
                      <input
                        type="text"
                        value={node.label}
                        placeholder="节点名称"
                        onChange={(e) => {
                          const next = [...spec.nodes];
                          next[idx] = { ...node, label: e.target.value };
                          setSpec({ ...spec, nodes: next });
                        }}
                        className="col-span-5 px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink font-medium"
                        style={{ borderColor: "var(--border-strong)" }}
                      />
                      <input
                        type="text"
                        list="prism-entity-refs"
                        value={node.serviceRef ?? ""}
                        placeholder="关联实体服务/表名"
                        onChange={(e) => {
                          const next = [...spec.nodes];
                          next[idx] = { ...node, serviceRef: e.target.value || undefined };
                          setSpec({ ...spec, nodes: next });
                        }}
                        className="col-span-3 px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink font-mono"
                        style={{ borderColor: "var(--border-strong)" }}
                      />
                      <button
                        type="button"
                        disabled={spec.nodes.length <= 1}
                        onClick={() => {
                          setSpec({
                            ...spec,
                            nodes: spec.nodes.filter((n) => n.id !== node.id),
                            edges: spec.edges.filter(
                              (ed) => ed.source !== node.id && ed.target !== node.id,
                            ),
                          });
                        }}
                        aria-label="删除节点"
                        className="col-span-1 flex justify-center text-ink-muted hover:text-[var(--accent-crimson)] disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={node.summary}
                      placeholder="节点行为与数据变换说明..."
                      onChange={(e) => {
                        const next = [...spec.nodes];
                        next[idx] = { ...node, summary: e.target.value };
                        setSpec({ ...spec, nodes: next });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink-secondary"
                      style={{ borderColor: "var(--border)" }}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* 2. Business Constraints & Error Codes */}
            <div
              ref={(el) => {
                sectionRefs.current.constraints = el;
              }}
              className="space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink">
                  2. 业务约束与错误码契约 ({spec.constraints.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSpec({
                      ...spec,
                      constraints: [
                        ...spec.constraints,
                        {
                          id: `c_${Date.now()}`,
                          targetType: "node",
                          targetId: spec.nodes[0]?.id ?? "n_1",
                          kind: "validation",
                          label: "新业务约束",
                          rule: "明确触发校验的业务规则",
                          errorCode: "400 INVALID_REQUEST",
                          fallbackBehavior: "拦截请求并返回明确错误码与提示",
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md surface-subtle text-ink hover:opacity-80 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> 添加约束
                </button>
              </div>
              {spec.constraints.length === 0 ? (
                <div className="p-3 rounded-xl border border-dashed text-ink-muted text-center" style={{ borderColor: "var(--border-strong)" }}>
                  尚未配置权限、幂等、限流、并发锁或校验约束
                </div>
              ) : (
                <div className="space-y-2">
                  {spec.constraints.map((c, idx) => (
                    <div
                      key={c.id}
                      className="p-2.5 rounded-xl border space-y-2 bg-[var(--bg-canvas)]"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <div className="grid grid-cols-12 gap-2 items-center">
                        <PrismSelect
                          value={c.kind}
                          ariaLabel="约束类型"
                          className="col-span-3"
                          triggerClassName="h-7"
                          onChange={(val) => {
                            const next = [...spec.constraints];
                            next[idx] = { ...c, kind: val as ConstraintKind };
                            setSpec({ ...spec, constraints: next });
                          }}
                          options={[
                            { value: "validation", label: "参数校验" },
                            { value: "auth", label: "权限鉴权" },
                            { value: "idempotency", label: "幂等防重" },
                            { value: "lock", label: "并发锁" },
                            { value: "rate_limit", label: "限流熔断" },
                            { value: "sla", label: "性能 SLA" },
                          ]}
                        />
                        <input
                          type="text"
                          value={c.label}
                          placeholder="约束名称"
                          onChange={(e) => {
                            const next = [...spec.constraints];
                            next[idx] = { ...c, label: e.target.value };
                            setSpec({ ...spec, constraints: next });
                          }}
                          className="col-span-5 px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink font-medium"
                          style={{ borderColor: "var(--border-strong)" }}
                        />
                        <input
                          type="text"
                          value={c.errorCode ?? ""}
                          placeholder="错误码如 409 SOLD_OUT"
                          onChange={(e) => {
                            const next = [...spec.constraints];
                            next[idx] = { ...c, errorCode: e.target.value || undefined };
                            setSpec({ ...spec, constraints: next });
                          }}
                          className="col-span-3 px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink font-mono"
                          style={{ borderColor: "var(--border-strong)" }}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setSpec({
                              ...spec,
                              constraints: spec.constraints.filter((x) => x.id !== c.id),
                            })
                          }
                          aria-label="删除约束"
                          className="col-span-1 flex justify-center text-ink-muted hover:text-[var(--accent-crimson)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={c.rule}
                          placeholder="校验规则 / 锁粒度 / 阈值..."
                          onChange={(e) => {
                            const next = [...spec.constraints];
                            next[idx] = { ...c, rule: e.target.value };
                            setSpec({ ...spec, constraints: next });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink-secondary"
                          style={{ borderColor: "var(--border)" }}
                        />
                        <input
                          type="text"
                          value={c.fallbackBehavior ?? ""}
                          placeholder="触发拦截后的回滚 / 降级 / 前端提示..."
                          onChange={(e) => {
                            const next = [...spec.constraints];
                            next[idx] = { ...c, fallbackBehavior: e.target.value || undefined };
                            setSpec({ ...spec, constraints: next });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink-secondary"
                          style={{ borderColor: "var(--border)" }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 3. Downstream Targets */}
            <div
              ref={(el) => {
                sectionRefs.current.downstream = el;
              }}
              className="space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink">
                  3. 下游数据落点与联动 ({spec.downstream.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSpec({
                      ...spec,
                      downstream: [
                        ...spec.downstream,
                        {
                          id: `d_${Date.now()}`,
                          kind: "db_table",
                          target: "mysql.business_records",
                          operation: "事务写入记录",
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md surface-subtle text-ink hover:opacity-80 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> 添加落点
                </button>
              </div>
              {spec.downstream.length > 0 && (
                <div className="space-y-2">
                  {spec.downstream.map((d, idx) => (
                    <div
                      key={d.id}
                      className="grid grid-cols-12 gap-2 items-center p-2 rounded-xl border bg-[var(--bg-canvas)]"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <PrismSelect
                        value={d.kind}
                        ariaLabel="落点类型"
                        className="col-span-3"
                        triggerClassName="h-7"
                        onChange={(val) => {
                          const next = [...spec.downstream];
                          next[idx] = { ...d, kind: val as DownstreamTarget["kind"] };
                          setSpec({ ...spec, downstream: next });
                        }}
                        options={[
                          { value: "db_table", label: "数据库表" },
                          { value: "mq_topic", label: "消息队列" },
                          { value: "service", label: "下游服务" },
                          { value: "webhook", label: "Webhook" },
                          { value: "ui_view", label: "前端界面" },
                        ]}
                      />
                      <input
                        type="text"
                        list="prism-entity-refs"
                        value={d.target}
                        placeholder="库表 / Topic / 视图名"
                        onChange={(e) => {
                          const next = [...spec.downstream];
                          next[idx] = { ...d, target: e.target.value };
                          setSpec({ ...spec, downstream: next });
                        }}
                        className="col-span-4 px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink font-mono"
                        style={{ borderColor: "var(--border-strong)" }}
                      />
                      <input
                        type="text"
                        value={d.operation}
                        placeholder="写入/通知/刷新行为"
                        onChange={(e) => {
                          const next = [...spec.downstream];
                          next[idx] = { ...d, operation: e.target.value };
                          setSpec({ ...spec, downstream: next });
                        }}
                        className="col-span-4 px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink-secondary"
                        style={{ borderColor: "var(--border-strong)" }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSpec({
                            ...spec,
                            downstream: spec.downstream.filter((x) => x.id !== d.id),
                          })
                        }
                        aria-label="删除落点"
                        className="col-span-1 flex justify-center text-ink-muted hover:text-[var(--accent-crimson)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 4. Invariants & Out of Scope */}
            <div
              ref={(el) => {
                sectionRefs.current.invariants = el;
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <div className="space-y-2 p-3 rounded-xl border bg-[var(--bg-canvas)]" style={{ borderColor: "var(--border)" }}>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ink">4. 核心不变量 ({spec.invariants.length})</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSpec({
                        ...spec,
                        invariants: [
                          ...spec.invariants,
                          { id: `inv_${Date.now()}`, statement: "", severity: "must" },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded surface-subtle text-ink cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> 添加
                  </button>
                </div>
                <div className="space-y-1.5">
                  {spec.invariants.map((inv, idx) => (
                    <div key={inv.id} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={inv.statement}
                        placeholder="绝不能违反的业务红线..."
                        onChange={(e) => {
                          const next = [...spec.invariants];
                          next[idx] = { ...inv, statement: e.target.value };
                          setSpec({ ...spec, invariants: next });
                        }}
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink"
                        style={{ borderColor: "var(--border-strong)" }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSpec({
                            ...spec,
                            invariants: spec.invariants.filter((x) => x.id !== inv.id),
                          })
                        }
                        aria-label="删除不变量"
                        className="p-1 text-ink-muted hover:text-[var(--accent-crimson)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2 p-3 rounded-xl border bg-[var(--bg-canvas)]" style={{ borderColor: "var(--border)" }}>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ink">本期明确不做 ({spec.outOfScope.length})</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSpec({ ...spec, outOfScope: [...spec.outOfScope, ""] })
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded surface-subtle text-ink cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> 添加
                  </button>
                </div>
                <div className="space-y-1.5">
                  {spec.outOfScope.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={item}
                        placeholder="本期明确不在范围内的事项..."
                        onChange={(e) => {
                          const next = [...spec.outOfScope];
                          next[idx] = e.target.value;
                          setSpec({ ...spec, outOfScope: next });
                        }}
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink"
                        style={{ borderColor: "var(--border-strong)" }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSpec({
                            ...spec,
                            outOfScope: spec.outOfScope.filter((_, i) => i !== idx),
                          })
                        }
                        aria-label="删除不做项"
                        className="p-1 text-ink-muted hover:text-[var(--accent-crimson)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 5. Open Questions & Decisions (ADR) */}
            <div
              ref={(el) => {
                sectionRefs.current.questions = el;
              }}
              className="space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink">
                  5. 待拍板问题与决策记录 ({(spec.openQuestions ?? []).length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const list = spec.openQuestions ?? [];
                    const next: OpenQuestion = {
                      id: `oq_${Date.now()}`,
                      question: "",
                      owner: "PM / 后端",
                      status: "open",
                    };
                    setSpec({ ...spec, openQuestions: [...list, next] });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md surface-subtle text-ink hover:opacity-80 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> 记录待决问题
                </button>
              </div>
              {(spec.openQuestions ?? []).length > 0 && (
                <div className="space-y-2">
                  {(spec.openQuestions ?? []).map((q, idx) => (
                    <div
                      key={q.id}
                      className="p-2.5 rounded-xl border space-y-2 bg-[var(--bg-canvas)]"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <div className="grid grid-cols-12 gap-2 items-center">
                        <PrismSelect
                          value={q.status}
                          ariaLabel="问题状态"
                          className="col-span-3"
                          triggerClassName="h-7"
                          onChange={(val) => {
                            const next = [...(spec.openQuestions ?? [])];
                            next[idx] = { ...q, status: val as "open" | "resolved" };
                            setSpec({ ...spec, openQuestions: next });
                          }}
                          options={[
                            { value: "open", label: "待拍板" },
                            { value: "resolved", label: "已拍板" },
                          ]}
                        />
                        <input
                          type="text"
                          value={q.question}
                          placeholder="存在歧义或待确认的业务/技术问题..."
                          onChange={(e) => {
                            const next = [...(spec.openQuestions ?? [])];
                            next[idx] = { ...q, question: e.target.value };
                            setSpec({ ...spec, openQuestions: next });
                          }}
                          className="col-span-6 px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink font-medium"
                          style={{ borderColor: "var(--border-strong)" }}
                        />
                        <input
                          type="text"
                          value={q.owner ?? ""}
                          placeholder="责任人"
                          onChange={(e) => {
                            const next = [...(spec.openQuestions ?? [])];
                            next[idx] = { ...q, owner: e.target.value || undefined };
                            setSpec({ ...spec, openQuestions: next });
                          }}
                          className="col-span-2 px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink-secondary"
                          style={{ borderColor: "var(--border-strong)" }}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setSpec({
                              ...spec,
                              openQuestions: (spec.openQuestions ?? []).filter((x) => x.id !== q.id),
                            })
                          }
                          aria-label="删除问题"
                          className="col-span-1 flex justify-center text-ink-muted hover:text-[var(--accent-crimson)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={q.resolution ?? ""}
                        placeholder="最终拍板结论与权衡依据（拍板后填写）..."
                        onChange={(e) => {
                          const next = [...(spec.openQuestions ?? [])];
                          next[idx] = { ...q, resolution: e.target.value || undefined };
                          setSpec({ ...spec, openQuestions: next });
                        }}
                        className="w-full px-2.5 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink-secondary"
                        style={{ borderColor: "var(--border)" }}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <textarea
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            rows={15}
            spellCheck={false}
            className="w-full p-3 font-mono text-xs rounded-xl border bg-[var(--bg-canvas)] text-ink focus:border-[var(--accent-cobalt)]"
            style={{ borderColor: "var(--border-strong)" }}
          />
        )}

        {error && (
          <div
            className="text-xs px-3 py-2 rounded-lg"
            style={{
              background: "color-mix(in srgb, var(--accent-crimson) 12%, transparent)",
              color: "var(--accent-crimson)",
            }}
          >
            {error}
          </div>
        )}
      </div>

      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          取消
        </Button>
        <Button
          type="button"
          disabled={saving}
          onClick={() => void handleSubmit()}
        >
          {saving ? "保存中..." : "保存需求"}
        </Button>
      </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
