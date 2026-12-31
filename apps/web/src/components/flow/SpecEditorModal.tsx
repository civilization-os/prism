import { useEffect, useRef, useState } from "react";
import { X, Plus, Trash2, Code2, ListChecks, Sparkles, Wand2 } from "lucide-react";
import {
  FeatureSpecSchema,
  type Entity,
  type Feature,
  type FeatureSpec,
  type GeneratedSpecResult,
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
  projects,
  parentRequirements,
  entities,
  releases,
  onClose,
  onGenerateFromNL,
  onSave,
}: SpecEditorModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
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

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      const initialSpec = existingFeature ? existingFeature.spec : STARTER_SPEC;
      setMode(existingFeature ? "form" : "nl");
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
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, existingFeature, initialContext, projects]);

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
    <dialog
      ref={dialogRef}
      className="prism-modal"
      style={{ maxWidth: "min(94vw, 860px)" }}
      aria-labelledby="spec-editor-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        className="flex items-center justify-between px-5 py-3.5 border-b"
        style={{ borderColor: "var(--border)" }}
      >
        <div>
          <h1 id="spec-editor-title" className="text-base font-semibold m-0 text-ink">
            {existingFeature
              ? "编辑 6 维需求 Spec"
              : level === "requirement"
                ? "新建主需求 (REQ)"
                : "拆解 P 级子需求（6 维 Remotion Spec）"}
          </h1>
          <p className="text-xs text-ink-muted m-0 mt-0.5">
            支持归属项目/父需求拆解、自然语言一键合成 6 维 Spec、无截断双行结构化表单与原生 JSON
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭弹窗"
          className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-ink-secondary cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-5 py-4 overflow-y-auto space-y-4 flex-1">
        {/* Mode switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => switchMode("nl")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer"
              style={{
                background: mode === "nl" ? "var(--accent-cobalt)" : "var(--bg-subtle)",
                color: mode === "nl" ? "#fff" : "var(--ink-secondary)",
              }}
            >
              <Wand2 className="w-3.5 h-3.5" />
              自然语言一键生成
            </button>
            <button
              type="button"
              onClick={() => switchMode("form")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer"
              style={{
                background: mode === "form" ? "var(--accent-cobalt)" : "var(--bg-subtle)",
                color: mode === "form" ? "#fff" : "var(--ink-secondary)",
              }}
            >
              <ListChecks className="w-3.5 h-3.5" />
              结构化表单
            </button>
            <button
              type="button"
              onClick={() => switchMode("json")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer"
              style={{
                background: mode === "json" ? "var(--accent-cobalt)" : "var(--bg-subtle)",
                color: mode === "json" ? "#fff" : "var(--ink-secondary)",
              }}
            >
              <Code2 className="w-3.5 h-3.5" />
              6 维 Spec JSON
            </button>
          </div>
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
          <label className="sm:col-span-3 block">
            <span className="font-medium text-ink-secondary block mb-1">需求层级</span>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as RequirementLevel)}
              className="w-full px-2.5 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink"
              style={{ borderColor: "var(--border-strong)" }}
            >
              <option value="requirement">主需求 (REQ)</option>
              <option value="sub_requirement">拆解子需求 (P级)</option>
            </select>
          </label>
          <label className="sm:col-span-2 block">
            <span className="font-medium text-ink-secondary block mb-1">优先级</span>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
              className="w-full px-2 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink font-mono font-bold"
              style={{ borderColor: "var(--border-strong)" }}
            >
              <option value="P0">P0 核心</option>
              <option value="P1">P1 重要</option>
              <option value="P2">P2 常规</option>
              <option value="P3">P3 优化</option>
            </select>
          </label>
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

          <label className="sm:col-span-4 block">
            <span className="font-medium text-ink-secondary block mb-1">归属项目</span>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink"
              style={{ borderColor: "var(--border-strong)" }}
            >
              <option value="">不归属项目</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
          </label>

          {level === "sub_requirement" && (
            <label className="sm:col-span-4 block">
              <span className="font-medium text-ink-secondary block mb-1">父级主需求</span>
              <select
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink"
                style={{ borderColor: "var(--border-strong)" }}
              >
                <option value="">独立子需求（无父需求）</option>
                {parentRequirements
                  .filter((r) => r.id !== existingFeature?.id)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.reqCode || r.priority} · {r.title}
                    </option>
                  ))}
              </select>
            </label>
          )}

          <label className={level === "sub_requirement" ? "sm:col-span-4 block" : "sm:col-span-4 block"}>
            <span className="font-medium text-ink-secondary block mb-1">版本门禁</span>
            <select
              value={releaseId}
              onChange={(e) => setReleaseId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink"
              style={{ borderColor: "var(--border-strong)" }}
            >
              <option value="">暂不绑定版本</option>
              {releases.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.version} ({r.status})
                </option>
              ))}
            </select>
          </label>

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
                用自然语言描述需求，一键提取 6 维契约、约束安检门与 Remotion 分镜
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl surface-subtle">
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

            {/* Clean two-row node editor cards (zero narrow-column clipping!) */}
            <div className="space-y-2">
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
                      <select
                        value={node.nodeType}
                        onChange={(e) => {
                          const next = [...spec.nodes];
                          next[idx] = {
                            ...node,
                            nodeType: e.target.value as FeatureSpec["nodes"][number]["nodeType"],
                          };
                          setSpec({ ...spec, nodes: next });
                        }}
                        className="col-span-3 px-2 py-1.5 rounded-md border bg-[var(--bg-surface)] text-ink"
                        style={{ borderColor: "var(--border-strong)" }}
                      >
                        <option value="trigger">上游触发</option>
                        <option value="gate">约束安检门</option>
                        <option value="service">业务服务</option>
                        <option value="downstream">下游落点</option>
                        <option value="fallback">异常兜底</option>
                      </select>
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

      <div
        className="flex items-center justify-end gap-2 px-5 py-3 border-t"
        style={{ borderColor: "var(--border)" }}
      >
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-1.5 text-xs font-medium rounded-lg surface-subtle text-ink-secondary hover:text-ink cursor-pointer"
        >
          取消
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSubmit()}
          className="px-4 py-1.5 text-xs font-semibold rounded-lg text-white cursor-pointer disabled:opacity-50"
          style={{ backgroundColor: "var(--accent-cobalt)" }}
        >
          {saving ? "保存中..." : "保存并进入演播室"}
        </button>
      </div>
    </dialog>
  );
}
