import { useState } from "react";
import {
  ArrowRight,
  Layers,
  Plus,
  ShieldAlert,
  Sparkles,
  Target,
  Wand2,
  Workflow,
} from "lucide-react";
import type { Feature, Priority, Project } from "@prism/core";
import { InlineDeleteButton } from "../common/InlineDeleteButton";

interface RequirementBreakdownViewProps {
  project: Project | null;
  requirement: Feature;
  subRequirements: Feature[];
  onSelectSubRequirement: (id: string) => void;
  onQuickGenerateSub: (payload: {
    parentId: string;
    projectId: string | null;
    priority: Priority;
    prompt: string;
  }) => Promise<void>;
  onOpenManualSubModal: () => void;
  onOpenRequirementStudio: () => void;
  onDeleteFeature: (featureId: string) => Promise<void>;
}

const PRIORITY_COLOR: Record<Priority, string> = {
  P0: "var(--accent-crimson)",
  P1: "var(--accent-amber)",
  P2: "var(--accent-cobalt)",
  P3: "var(--ink-muted)",
};

export function RequirementBreakdownView({
  project,
  requirement,
  subRequirements,
  onSelectSubRequirement,
  onQuickGenerateSub,
  onOpenManualSubModal,
  onOpenRequirementStudio,
  onDeleteFeature,
}: RequirementBreakdownViewProps) {
  const [priority, setPriority] = useState<Priority>("P0");
  const [prompt, setPrompt] = useState("");
  const [generating, setGenerating] = useState(false);

  const p0Count = subRequirements.filter((s) => s.priority === "P0").length;
  const p1Count = subRequirements.filter((s) => s.priority === "P1").length;

  const handleQuickAdd = async () => {
    if (prompt.trim().length < 4) return;
    setGenerating(true);
    try {
      await onQuickGenerateSub({
        parentId: requirement.id,
        projectId: requirement.projectId,
        priority,
        prompt: prompt.trim(),
      });
      setPrompt("");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 surface-canvas">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Requirement Header Card */}
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 text-xs text-ink-muted font-mono">
                {project && <span>{project.code} · {project.name}</span>}
                <span>/</span>
                <span
                  className="px-1.5 py-0.5 rounded font-bold"
                  style={{
                    background: `color-mix(in oklab, ${PRIORITY_COLOR[requirement.priority]} 14%, transparent)`,
                    color: PRIORITY_COLOR[requirement.priority],
                  }}
                >
                  {requirement.priority}
                </span>
                <span className="font-semibold text-ink">{requirement.reqCode || "REQ"}</span>
              </div>
              <h1 className="text-xl font-bold m-0 text-ink flex items-center gap-2">
                <Target className="w-5 h-5 shrink-0" style={{ color: "var(--accent-cobalt)" }} />
                <span>{requirement.title}</span>
              </h1>
              <p className="text-xs text-ink-secondary m-0 leading-relaxed max-w-3xl">
                {requirement.spec.summary ||
                  "用于统筹管理该主需求下的 P 级拆解子需求，每个子需求包含独立的上下游数据流、业务约束、研发排期与验证记录。"}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={onOpenRequirementStudio}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border hover:bg-[var(--bg-subtle)] text-ink cursor-pointer"
                style={{ borderColor: "var(--border-strong)" }}
              >
                <Workflow className="w-3.5 h-3.5" /> 查看业务流
              </button>
              <button
                type="button"
                onClick={onOpenManualSubModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                style={{ background: "var(--accent-cobalt)" }}
              >
                <Plus className="w-3.5 h-3.5" /> 新建子需求
              </button>
              <InlineDeleteButton
                onConfirm={() => onDeleteFeature(requirement.id)}
                ariaLabel={`删除主需求「${requirement.title}」`}
                label="删除"
                confirmLabel={
                  subRequirements.length > 0
                    ? `连同 ${subRequirements.length} 个子需求删除`
                    : "确认删除"
                }
              />
            </div>
          </div>

          <div
            className="grid grid-cols-3 gap-3 pt-2 border-t text-xs"
            style={{ borderColor: "var(--border)" }}
          >
            <div>
              <span className="text-ink-muted">已拆解子需求</span>
              <div className="text-lg font-bold font-mono text-ink mt-0.5 tabular-nums">
                {subRequirements.length}
              </div>
            </div>
            <div>
              <span className="text-ink-muted">优先级分布 (P0 / P1)</span>
              <div className="text-lg font-bold font-mono mt-0.5 tabular-nums">
                <span style={{ color: "var(--accent-crimson)" }}>{p0Count} P0</span>
                <span className="text-ink-muted mx-1.5">/</span>
                <span style={{ color: "var(--accent-amber)" }}>{p1Count} P1</span>
              </div>
            </div>
            <div>
              <span className="text-ink-muted">业务约束规则</span>
              <div className="text-lg font-bold font-mono text-ink mt-0.5 tabular-nums">
                {subRequirements.reduce((acc, s) => acc + s.spec.constraints.length, 0)}
              </div>
            </div>
          </div>
        </div>

        {/* Fast NL Sub-Requirement Decomposition Bar */}
        <div
          className="rounded-2xl p-4 border space-y-2.5"
          style={{
            background: "color-mix(in oklab, var(--accent-cobalt) 6%, var(--bg-surface))",
            borderColor: "color-mix(in oklab, var(--accent-cobalt) 30%, var(--border))",
          }}
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Wand2 className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
            快速拆解 P 级子需求（输入一句话，自动生成上下游数据流与业务约束）
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
              aria-label="子需求优先级"
              className="px-2.5 py-2 rounded-lg border bg-[var(--bg-surface)] text-xs font-mono font-bold text-ink shrink-0"
              style={{ borderColor: "var(--border-strong)" }}
            >
              <option value="P0">P0 核心</option>
              <option value="P1">P1 重要</option>
              <option value="P2">P2 常规</option>
              <option value="P3">P3 优化</option>
            </select>
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleQuickAdd();
              }}
              placeholder="描述子需求，如：用户取消订单时加锁校验优惠券状态，自动回滚库存并发送 MQ 通知..."
              aria-label="子需求自然语言描述"
              className="flex-1 min-w-0 px-3 py-2 rounded-lg border bg-[var(--bg-surface)] text-xs text-ink focus:border-[var(--accent-cobalt)]"
              style={{ borderColor: "var(--border-strong)" }}
            />
            <button
              type="button"
              disabled={generating || prompt.trim().length < 4}
              onClick={() => void handleQuickAdd()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-45 shrink-0"
              style={{ background: "var(--accent-cobalt)" }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {generating ? "拆解中..." : "一键拆解"}
            </button>
          </div>
        </div>

        {/* Sub-Requirements Matrix */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-ink-secondary flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" />
            拆解子需求列表 ({subRequirements.length})
          </div>

          {subRequirements.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center text-xs text-ink-muted">
              当前主需求下还没有拆解子需求，使用上方输入框快速拆解第一个子需求吧。
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {subRequirements.map((sub) => {
                const pColor = PRIORITY_COLOR[sub.priority];
                return (
                  <div
                    key={sub.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectSubRequirement(sub.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectSubRequirement(sub.id);
                      }
                    }}
                    className="group text-left surface-card rounded-xl p-4 space-y-2.5 transition-all hover:border-[var(--accent-cobalt)] cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="font-mono text-[11px] font-bold px-2 py-0.5 rounded shrink-0"
                          style={{
                            background: `color-mix(in oklab, ${pColor} 14%, transparent)`,
                            color: pColor,
                          }}
                        >
                          {sub.reqCode || sub.priority}
                        </span>
                        <span className="text-sm font-semibold text-ink truncate">
                          {sub.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <InlineDeleteButton
                          compact
                          revealOnHover
                          onConfirm={() => onDeleteFeature(sub.id)}
                          ariaLabel={`删除子需求「${sub.title}」`}
                        />
                        <ArrowRight
                          className="w-4 h-4 shrink-0 text-ink-muted group-hover:translate-x-0.5 transition-transform"
                          style={{ color: "var(--accent-cobalt)" }}
                        />
                      </div>
                    </div>

                    <p className="text-xs text-ink-secondary m-0 line-clamp-2 leading-relaxed">
                      {sub.spec.summary}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono text-ink-muted">
                      <span
                        className="px-1.5 py-0.5 rounded surface-subtle text-ink-secondary max-w-full break-all"
                        title={sub.spec.trigger.entryPoint}
                      >
                        {sub.spec.trigger.entryPoint}
                      </span>
                      <span className="shrink-0">{sub.spec.nodes.length} 步流程</span>
                      <span
                        className="inline-flex items-center gap-1 shrink-0"
                        style={{ color: "var(--accent-amber)" }}
                      >
                        <ShieldAlert className="w-3 h-3" /> {sub.spec.constraints.length} 条约束
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
