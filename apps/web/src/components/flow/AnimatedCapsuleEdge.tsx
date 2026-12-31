import { memo, useState } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from "@xyflow/react";
import { Package } from "lucide-react";
import type { PayloadDiffEntry, SpecEdge } from "@prism/core";

export interface PrismFlowEdgeData extends Record<string, unknown> {
  specEdge: SpecEdge;
  isActiveStep: boolean;
  isDimmed: boolean;
  playbackSpeed: number;
  onInspectCapsule?: (edge: SpecEdge, diffs: PayloadDiffEntry[]) => void;
}

export type PrismFlowEdge = Edge<PrismFlowEdgeData, "prismEdge">;

export const AnimatedCapsuleEdge = memo(function AnimatedCapsuleEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<PrismFlowEdge>) {
  const [hovered, setHovered] = useState(false);

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const specEdge = data?.specEdge;
  const isFallback = specEdge?.branch === "fallback";
  const isActive = Boolean(data?.isActiveStep);
  const isDimmed = Boolean(data?.isDimmed);
  const speed = data?.playbackSpeed ?? 1;
  const strokeColor = isFallback
    ? "var(--accent-crimson)"
    : isActive
      ? "var(--accent-cobalt)"
      : "var(--border-strong)";

  const capsuleText = specEdge?.capsuleLabel || specEdge?.label || "payload";
  const diffs = specEdge?.payloadDiff ?? [];

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: strokeColor,
          strokeWidth: isActive ? 2.6 : 1.6,
          strokeDasharray: isFallback ? "6 4" : undefined,
          opacity: isDimmed ? 0.28 : 1,
          transition: "stroke 250ms ease, stroke-width 250ms ease, opacity 250ms ease",
        }}
      />

      {/* Living Data Particle traveling along the Bezier curve when active */}
      {isActive && (
        <g>
          <circle r={5.5} fill={isFallback ? "var(--accent-crimson)" : "var(--accent-cobalt)"}>
            <animateMotion
              dur={`${Math.max(0.6, 1.5 / speed)}s`}
              repeatCount="indefinite"
              path={edgePath}
            />
          </circle>
          <circle
            r={10}
            fill={isFallback ? "var(--accent-crimson)" : "var(--accent-cobalt)"}
            opacity={0.22}
          >
            <animateMotion
              dur={`${Math.max(0.6, 1.5 / speed)}s`}
              repeatCount="indefinite"
              path={edgePath}
            />
          </circle>
        </g>
      )}

      <EdgeLabelRenderer>
        <div
          style={{
            position: "absolute",
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: "all",
            zIndex: hovered || isActive ? 30 : 10,
            opacity: isDimmed ? 0.35 : 1,
          }}
          className="nodrag nopan"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (specEdge && data?.onInspectCapsule) {
                data.onInspectCapsule(specEdge, diffs);
              }
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-medium transition-all cursor-pointer shadow-sm"
            style={{
              backgroundColor: isActive
                ? isFallback
                  ? "var(--accent-crimson)"
                  : "var(--accent-cobalt)"
                : "var(--bg-surface)",
              color: isActive ? "#ffffff" : "var(--ink-primary)",
              border: `1px solid ${
                isActive
                  ? "transparent"
                  : isFallback
                    ? "var(--accent-crimson)"
                    : "var(--border-strong)"
              }`,
            }}
            title="点击展开该步骤的 JSON Payload Diff"
          >
            <Package className="w-3 h-3 shrink-0" />
            <span>{capsuleText}</span>
          </button>

          {/* Instant hover preview of JSON Payload Diff */}
          {hovered && diffs.length > 0 && (
            <div
              className="absolute left-1/2 -translate-x-1/2 top-full mt-2 w-64 rounded-lg p-2.5 text-left shadow-xl pointer-events-none"
              style={{
                backgroundColor: "var(--bg-surface)",
                border: "1px solid var(--border-strong)",
              }}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1.5">
                Payload Diff（点击固定查看）
              </div>
              <div className="space-y-1 font-mono text-[11px]">
                {diffs.slice(0, 4).map((d, idx) => (
                  <div key={idx} className="flex items-start gap-1.5">
                    <span
                      className="font-bold shrink-0"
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
                    <span className="text-ink truncate">
                      {d.field}:{" "}
                      {d.op === "modify"
                        ? `${JSON.stringify(d.before)} → ${JSON.stringify(d.after)}`
                        : JSON.stringify(d.after ?? d.before)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
});
