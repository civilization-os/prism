import {
  AlertOctagon,
  Ban,
  Database,
  FileCode2,
  GitBranch,
  Layers,
  ShieldAlert,
  Zap,
} from "lucide-react";
import type { FeatureSpec, PayloadDiffEntry, SpecConstraint, SpecEdge, SpecNode } from "@prism/core";

interface SpecInspectorPanelProps {
  spec: FeatureSpec;
  selectedNode: SpecNode | null;
  inspectedCapsule: { edge: SpecEdge; diffs: PayloadDiffEntry[] } | null;
  onClearCapsule: () => void;
  onTriggerConstraint: (constraint: SpecConstraint) => void;
}

export function SpecInspectorPanel({
  spec,
  selectedNode,
  inspectedCapsule,
  onClearCapsule,
  onTriggerConstraint,
}: SpecInspectorPanelProps) {
  return (
    <aside
      className="w-80 xl:w-96 shrink-0 border-l overflow-y-auto flex flex-col"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border)",
      }}
    >
      {/* Active Data Capsule Diff Inspector */}
      {inspectedCapsule && (
        <div
          className="p-3.5 border-b"
          style={{
            backgroundColor: "color-mix(in srgb, var(--accent-cobalt) 7%, var(--bg-surface))",
            borderColor: "var(--border)",
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold flex items-center gap-1.5 text-ink">
              <FileCode2 className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
              数据胶囊 Payload Diff
            </span>
            <button
              type="button"
              onClick={onClearCapsule}
              className="text-[11px] text-ink-muted hover:text-ink cursor-pointer"
            >
              关闭
            </button>
          </div>
          <div className="text-[11.5px] text-ink-secondary mb-2">
            连线：{inspectedCapsule.edge.label || inspectedCapsule.edge.id}
            {inspectedCapsule.edge.condition && (
              <span className="ml-1.5 font-mono text-[10.5px]" style={{ color: "var(--accent-crimson)" }}>
                ({inspectedCapsule.edge.condition})
              </span>
            )}
          </div>
          <div
            className="rounded-lg p-2.5 font-mono text-[11px] space-y-1.5"
            style={{ background: "var(--bg-canvas)", border: "1px solid var(--border)" }}
          >
            {inspectedCapsule.diffs.length === 0 ? (
              <div className="text-ink-muted">该步骤透传原始载荷，无字段变更</div>
            ) : (
              inspectedCapsule.diffs.map((d, i) => (
                <div key={i} className="leading-relaxed">
                  <span
                    className="font-bold mr-1.5"
                    style={{
                      color:
                        d.op === "add"
                          ? "var(--accent-emerald)"
                          : d.op === "remove"
                            ? "var(--accent-crimson)"
                            : "var(--accent-amber)",
                    }}
                  >
                    {d.op === "add" ? "+ ADD" : d.op === "remove" ? "- DEL" : "~ MOD"}
                  </span>
                  <span className="font-semibold text-ink">{d.field}</span>
                  <div className="pl-4 text-ink-secondary break-all">
                    {d.op === "modify"
                      ? `${JSON.stringify(d.before)} → ${JSON.stringify(d.after)}`
                      : JSON.stringify(d.after ?? d.before)}
                  </div>
                  {d.note && <div className="pl-4 text-[10px] text-ink-muted">{d.note}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Selected Node Detail */}
      {selectedNode && (
        <div className="p-3.5 border-b" style={{ borderColor: "var(--border)" }}>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
            当前聚焦节点
          </div>
          <div className="text-sm font-semibold text-ink">{selectedNode.label}</div>
          {selectedNode.summary && (
            <p className="text-xs text-ink-secondary mt-1 mb-2 leading-relaxed">
              {selectedNode.summary}
            </p>
          )}
          {selectedNode.payloadDiff.length > 0 && (
            <div className="mt-2">
              <div className="text-[10.5px] font-semibold text-ink-muted mb-1">节点字段变换</div>
              <div
                className="rounded-lg p-2 font-mono text-[11px] space-y-1"
                style={{ background: "var(--bg-canvas)", border: "1px solid var(--border)" }}
              >
                {selectedNode.payloadDiff.map((d, idx) => (
                  <div key={idx} className="break-all">
                    <span
                      className="font-bold mr-1"
                      style={{
                        color:
                          d.op === "add"
                            ? "var(--accent-emerald)"
                            : d.op === "remove"
                              ? "var(--accent-crimson)"
                              : "var(--accent-amber)",
                      }}
                    >
                      {d.op === "add" ? "+" : d.op === "remove" ? "-" : "~"}
                    </span>
                    <span>{d.field}: </span>
                    <span className="text-ink-secondary">
                      {d.op === "modify"
                        ? `${JSON.stringify(d.before)} → ${JSON.stringify(d.after)}`
                        : JSON.stringify(d.after ?? d.before)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {Object.keys(selectedNode.payloadSnapshot).length > 0 && (
            <div className="mt-2">
              <div className="text-[10.5px] font-semibold text-ink-muted mb-1">
                数据载体快照 (JSON)
              </div>
              <pre
                className="rounded-lg p-2 font-mono text-[10.5px] overflow-x-auto m-0 text-ink-secondary"
                style={{ background: "var(--bg-canvas)", border: "1px solid var(--border)" }}
              >
                {JSON.stringify(selectedNode.payloadSnapshot, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* 6 Dimensions Structured Summary */}
      <div className="p-3.5 space-y-4 text-xs">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          <Layers className="w-3.5 h-3.5" />
          6 维结构化 Spec 全览
        </div>

        {/* 1. Trigger */}
        <section className="space-y-1">
          <h3 className="text-[11.5px] font-semibold flex items-center gap-1.5 m-0 text-ink">
            <Zap className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
            1. 上游触发 (Trigger)
          </h3>
          <div
            className="rounded-lg p-2.5 space-y-1"
            style={{ background: "var(--bg-canvas)", border: "1px solid var(--border)" }}
          >
            <div className="font-mono text-[11px] font-semibold text-ink">
              {spec.trigger.entryPoint}
            </div>
            <div className="text-ink-secondary">
              发起方：{spec.trigger.actor} · 类型：{spec.trigger.kind}
            </div>
            {spec.trigger.description && (
              <div className="text-ink-muted leading-relaxed">{spec.trigger.description}</div>
            )}
          </div>
        </section>

        {/* 4. Constraints */}
        <section className="space-y-1.5">
          <h3 className="text-[11.5px] font-semibold flex items-center gap-1.5 m-0 text-ink">
            <ShieldAlert className="w-3.5 h-3.5" style={{ color: "var(--accent-amber)" }} />
            4. 约束与安检门 ({spec.constraints.length})
          </h3>
          {spec.constraints.length === 0 ? (
            <div className="text-ink-muted">暂无约束卡点</div>
          ) : (
            <div className="space-y-1.5">
              {spec.constraints.map((c) => (
                <div
                  key={c.id}
                  className="rounded-lg p-2.5 space-y-1"
                  style={{ background: "var(--bg-canvas)", border: "1px solid var(--border)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink">{c.label}</span>
                    {c.slaMs && (
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded surface-subtle text-ink-secondary">
                        SLA &lt; {c.slaMs}ms
                      </span>
                    )}
                  </div>
                  <div className="text-ink-secondary leading-relaxed">{c.rule}</div>
                  {c.fallbackEdgeId && (
                    <button
                      type="button"
                      onClick={() => onTriggerConstraint(c)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium mt-1 cursor-pointer hover:underline"
                      style={{ color: "var(--accent-crimson)" }}
                    >
                      <GitBranch className="w-3 h-3" />
                      播放此卡点异常兜底路径 →
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 5. Downstream */}
        <section className="space-y-1.5">
          <h3 className="text-[11.5px] font-semibold flex items-center gap-1.5 m-0 text-ink">
            <Database className="w-3.5 h-3.5" style={{ color: "var(--accent-emerald)" }} />
            5. 下游落点 ({spec.downstream.length})
          </h3>
          <div className="space-y-1">
            {spec.downstream.map((d) => (
              <div
                key={d.id}
                className="rounded-lg px-2.5 py-2"
                style={{ background: "var(--bg-canvas)", border: "1px solid var(--border)" }}
              >
                <div className="font-mono text-[11px] font-semibold text-ink">{d.target}</div>
                <div className="text-ink-secondary mt-0.5">{d.operation}</div>
              </div>
            ))}
          </div>
        </section>

        {/* 6. Invariants & Out of Scope */}
        <section className="space-y-1.5">
          <h3 className="text-[11.5px] font-semibold flex items-center gap-1.5 m-0 text-ink">
            <AlertOctagon className="w-3.5 h-3.5" style={{ color: "var(--accent-crimson)" }} />
            6. 不变量与本期边界
          </h3>
          {spec.invariants.map((inv) => (
            <div
              key={inv.id}
              className="flex items-start gap-2 rounded-lg px-2.5 py-1.5"
              style={{ background: "var(--bg-canvas)", border: "1px solid var(--border)" }}
            >
              <span
                className="text-[10px] font-mono font-semibold uppercase px-1 py-0.5 rounded shrink-0"
                style={{
                  background:
                    inv.severity === "must"
                      ? "color-mix(in srgb, var(--accent-crimson) 14%, transparent)"
                      : "var(--bg-subtle)",
                  color:
                    inv.severity === "must" ? "var(--accent-crimson)" : "var(--ink-secondary)",
                }}
              >
                {inv.severity}
              </span>
              <span className="text-ink-secondary leading-relaxed">{inv.statement}</span>
            </div>
          ))}
          {spec.outOfScope.length > 0 && (
            <div className="pt-1 space-y-1">
              <div className="text-[11px] font-medium text-ink-muted flex items-center gap-1">
                <Ban className="w-3 h-3" /> 本期明确不做 (Out-of-Scope)
              </div>
              {spec.outOfScope.map((item, idx) => (
                <div key={idx} className="text-ink-secondary pl-4">
                  • {item}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}
