import { useEffect, useRef, useState } from "react";
import { X, Plus, Trash2, Code2, ListChecks, Sparkles, Wand2 } from "lucide-react";
import {
  FeatureSpecSchema,
  type Entity,
  type Feature,
  type FeatureSpec,
  type GeneratedSpecResult,
  type Release,
} from "@prism/core";

interface SpecEditorModalProps {
  open: boolean;
  existingFeature: Feature | null;
  entities: Entity[];
  releases: Release[];
  onClose: () => void;
  onGenerateFromNL: (prompt: string, titleHint?: string) => Promise<GeneratedSpecResult>;
  onSave: (payload: {
    id?: string;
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
  }, [open, existingFeature]);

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
      setError("请填写功能点名称（或在自然语言模式下点击一键生成）");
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
            {existingFeature ? "编辑 6 维 Feature Spec" : "新建功能点（自然语言生成 / 零画图排版）"}
          </h1>
          <p className="text-xs text-ink-muted m-0 mt-0.5">
            支持自然语言一键生成 6 维 Spec、结构化表单微调，或直接粘贴 MCP/AI 产出的 JSON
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

        {/* Title + Release + Tag row */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <label className="sm:col-span-6 block">
            <span className="text-xs font-medium text-ink-secondary block mb-1">功能点标题 *</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：高并发下单支付与库存锁"
              className="w-full px-3 py-2 text-xs rounded-lg border bg-[var(--bg-canvas)] text-ink outline-none focus:border-[var(--accent-cobalt)]"
              style={{ borderColor: "var(--border-strong)" }}
            />
          </label>
          <label className="sm:col-span-3 block">
            <span className="text-xs font-medium text-ink-secondary block mb-1">所属版本门禁</span>
            <select
              value={releaseId}
              onChange={(e) => setReleaseId(e.target.value)}
              className="w-full px-2.5 py-2 text-xs rounded-lg border bg-[var(--bg-canvas)] text-ink"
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
          <label className="sm:col-span-3 block">
            <span className="text-xs font-medium text-ink-secondary block mb-1">关键帧标签</span>
            <input
              type="text"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="Day0 初始基线"
              className="w-full px-2.5 py-2 text-xs rounded-lg border bg-[var(--bg-canvas)] text-ink"
              style={{ borderColor: "var(--border-strong)" }}
            />
          </label>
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
                用一段自然语言描述需求，自动提取 6 维契约与异常安检门
              </div>
              <textarea
                value={nlPrompt}
                onChange={(e) => setNlPrompt(e.target.value)}
                rows={4}
                autoFocus
                placeholder="描述触发入口（API/定时/回调）、鉴权/限流/幂等/并发锁约束、核心状态变化、下游落库或 MQ 通知..."
                className="w-full p-3 rounded-lg border bg-[var(--bg-surface)] text-ink text-xs leading-relaxed outline-none focus:border-[var(--accent-cobalt)]"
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
              <p className="text-[11px] text-ink-muted m-0">
                配置环境变量 <code className="font-mono">PRISM_LLM_API_KEY</code> 时自动调用大模型，未配置时零延迟使用内置结构化合成引擎。
              </p>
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
                <span className="font-medium text-ink-secondary block mb-1">1. 上游入口 (API/Event)</span>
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

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink">
                  流图节点 ({spec.nodes.length}) · 约束卡点 ({spec.constraints.length})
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
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md surface-subtle text-ink hover:opacity-80 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> 添加节点
                </button>
              </div>
              <div className="space-y-2">
                {spec.nodes.map((node, idx) => (
                  <div
                    key={node.id}
                    className="grid grid-cols-12 gap-2 items-center p-2 rounded-lg border"
                    style={{ borderColor: "var(--border)" }}
                  >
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
                      className="col-span-2 px-1.5 py-1 rounded border bg-[var(--bg-canvas)] text-ink"
                      style={{ borderColor: "var(--border-strong)" }}
                    >
                      <option value="trigger">触发</option>
                      <option value="gate">安检门</option>
                      <option value="service">服务</option>
                      <option value="downstream">落点</option>
                      <option value="fallback">兜底</option>
                    </select>
                    <input
                      type="text"
                      value={node.label}
                      onChange={(e) => {
                        const next = [...spec.nodes];
                        next[idx] = { ...node, label: e.target.value };
                        setSpec({ ...spec, nodes: next });
                      }}
                      className="col-span-3 px-2 py-1 rounded border bg-[var(--bg-canvas)] text-ink"
                      style={{ borderColor: "var(--border-strong)" }}
                    />
                    <input
                      type="text"
                      list="prism-entity-refs"
                      value={node.serviceRef ?? ""}
                      placeholder="关联实体服务/表"
                      onChange={(e) => {
                        const next = [...spec.nodes];
                        next[idx] = { ...node, serviceRef: e.target.value || undefined };
                        setSpec({ ...spec, nodes: next });
                      }}
                      className="col-span-3 px-2 py-1 rounded border bg-[var(--bg-canvas)] text-ink font-mono"
                      style={{ borderColor: "var(--border-strong)" }}
                    />
                    <input
                      type="text"
                      value={node.summary}
                      placeholder="行为说明"
                      onChange={(e) => {
                        const next = [...spec.nodes];
                        next[idx] = { ...node, summary: e.target.value };
                        setSpec({ ...spec, nodes: next });
                      }}
                      className="col-span-3 px-2 py-1 rounded border bg-[var(--bg-canvas)] text-ink"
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
            className="w-full p-3 font-mono text-xs rounded-xl border bg-[var(--bg-canvas)] text-ink outline-none focus:border-[var(--accent-cobalt)]"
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
          {saving ? "保存中..." : "保存并自动排版"}
        </button>
      </div>
    </dialog>
  );
}
