import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import {
  AlertTriangle,
  ArrowRight,
  Cpu,
  Database,
  ShieldAlert,
  Zap,
  CheckCircle2,
  Clock,
  XCircle,
} from "lucide-react";
import type { NodeProgressStatus, SpecConstraint, SpecNode } from "@prism/core";

export interface PrismFlowNodeData extends Record<string, unknown> {
  specNode: SpecNode;
  constraints: SpecConstraint[];
  isActiveStep: boolean;
  isFallbackActive: boolean;
  isSelected: boolean;
  progressStatus?: NodeProgressStatus;
  onGateTriggerFallback?: (constraint: SpecConstraint) => void;
}

export type PrismFlowNode = Node<PrismFlowNodeData, "prismNode">;

const TYPE_META: Record<
  SpecNode["nodeType"],
  { label: string; icon: typeof Zap; colorVar: string; tintBg: string }
> = {
  trigger: {
    label: "上游触发",
    icon: Zap,
    colorVar: "var(--accent-cobalt)",
    tintBg: "color-mix(in srgb, var(--accent-cobalt) 10%, var(--bg-surface))",
  },
  gate: {
    label: "约束安检门",
    icon: ShieldAlert,
    colorVar: "var(--accent-amber)",
    tintBg: "color-mix(in srgb, var(--accent-amber) 11%, var(--bg-surface))",
  },
  service: {
    label: "业务变换",
    icon: Cpu,
    colorVar: "var(--accent-teal)",
    tintBg: "color-mix(in srgb, var(--accent-teal) 10%, var(--bg-surface))",
  },
  transform: {
    label: "数据变换",
    icon: Cpu,
    colorVar: "var(--accent-teal)",
    tintBg: "color-mix(in srgb, var(--accent-teal) 10%, var(--bg-surface))",
  },
  downstream: {
    label: "下游落点",
    icon: Database,
    colorVar: "var(--accent-emerald)",
    tintBg: "color-mix(in srgb, var(--accent-emerald) 10%, var(--bg-surface))",
  },
  fallback: {
    label: "异常兜底",
    icon: AlertTriangle,
    colorVar: "var(--accent-crimson)",
    tintBg: "color-mix(in srgb, var(--accent-crimson) 10%, var(--bg-surface))",
  },
};

export const FlowNodeCard = memo(function FlowNodeCard({ data }: NodeProps<PrismFlowNode>) {
  const {
    specNode,
    constraints,
    isActiveStep,
    isFallbackActive,
    isSelected,
    progressStatus,
    onGateTriggerFallback,
  } = data;
  const meta = TYPE_META[specNode.nodeType];
  const Icon = meta.icon;
  const primaryConstraint = constraints[0];
  const isGateWithFallback = Boolean(primaryConstraint?.fallbackEdgeId);

  return (
    <div
      className="relative rounded-xl transition-all duration-300 select-none"
      style={{
        width: specNode.nodeType === "gate" ? 260 : 250,
        backgroundColor: isActiveStep ? meta.tintBg : "var(--bg-surface)",
        border: `1.5px solid ${
          isActiveStep || isSelected
            ? isFallbackActive && specNode.nodeType === "fallback"
              ? "var(--accent-crimson)"
              : meta.colorVar
            : "var(--border-strong)"
        }`,
        boxShadow: isActiveStep
          ? `0 12px 28px -10px color-mix(in srgb, ${meta.colorVar} 35%, transparent)`
          : "0 2px 8px -2px rgb(0 0 0 / 0.08)",
        transform: isActiveStep ? "translateY(-2px) scale(1.015)" : "none",
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!w-2.5 !h-2.5 !border-2"
        style={{ background: "var(--bg-surface)", borderColor: meta.colorVar }}
      />

      {/* Top header strip */}
      <div
        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-t-[10px] border-b"
        style={{ borderColor: "var(--border)" }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: meta.colorVar }} />
          <span
            className="text-[11px] font-semibold tracking-wide uppercase truncate"
            style={{ color: meta.colorVar }}
          >
            {meta.label}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {specNode.serviceRef && (
            <span
              className="font-mono text-[10px] px-1.5 py-0.5 rounded"
              style={{
                background: "var(--bg-subtle)",
                color: "var(--ink-secondary)",
              }}
            >
              {specNode.serviceRef}
            </span>
          )}
          {progressStatus && progressStatus !== "idle" && (
            <span title={`任务/验证状态：${progressStatus}`}>
              {progressStatus === "done" && (
                <CheckCircle2 className="w-3.5 h-3.5" style={{ color: "var(--accent-emerald)" }} />
              )}
              {progressStatus === "in_progress" && (
                <Clock className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
              )}
              {progressStatus === "failed" && (
                <XCircle className="w-3.5 h-3.5" style={{ color: "var(--accent-crimson)" }} />
              )}
            </span>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="px-3 py-2.5 space-y-1.5">
        <div className="text-[13px] font-semibold leading-snug text-ink">{specNode.label}</div>
        {specNode.summary && (
          <p className="text-[11.5px] leading-relaxed text-ink-secondary line-clamp-2 m-0">
            {specNode.summary}
          </p>
        )}

        {/* State transition badge */}
        {specNode.stateTransition && (
          <div
            className="flex items-center gap-1.5 text-[10.5px] font-mono px-2 py-1 rounded-md mt-1.5"
            style={{
              background: "var(--bg-subtle)",
              color: "var(--ink-primary)",
            }}
          >
            <span className="truncate opacity-75">{specNode.stateTransition.from}</span>
            <ArrowRight className="w-3 h-3 shrink-0" style={{ color: meta.colorVar }} />
            <span className="font-semibold truncate" style={{ color: meta.colorVar }}>
              {specNode.stateTransition.to}
            </span>
          </div>
        )}

        {/* Constraint security gate trigger button */}
        {constraints.length > 0 && (
          <div className="pt-1 flex flex-wrap gap-1">
            {constraints.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (c.fallbackEdgeId && onGateTriggerFallback) {
                    onGateTriggerFallback(c);
                  }
                }}
                className="inline-flex items-center gap-1 text-[10.5px] font-medium px-2 py-0.5 rounded-md transition-colors cursor-pointer whitespace-nowrap max-w-full"
                style={{
                  background: "color-mix(in srgb, var(--accent-amber) 14%, transparent)",
                  color: "var(--accent-amber)",
                  border: "1px solid color-mix(in srgb, var(--accent-amber) 35%, transparent)",
                }}
                title={
                  c.fallbackEdgeId
                    ? "点击模拟触发该安检门拦截，切换至异常兜底流"
                    : c.rule
                }
              >
                <ShieldAlert className="w-3 h-3 shrink-0" />
                <span className="truncate max-w-[132px]">{c.errorCode ?? c.kind}</span>
                {isGateWithFallback && <span className="text-[9.5px] opacity-80 shrink-0">· 模拟拦截</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!w-2.5 !h-2.5 !border-2"
        style={{ background: "var(--bg-surface)", borderColor: meta.colorVar }}
      />
    </div>
  );
});
