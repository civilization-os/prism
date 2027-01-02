import React from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { StoryboardScene } from "@prism/core";
import { CinemaBackdrop, FilmSubtitle, TopSlateBar } from "../chrome";
import { useStageSkin } from "../tokens";

type StateMachineSceneData = Extract<StoryboardScene, { sceneType: "state_machine" }>;

export const StateMachineScene: React.FC<{
  scene: StateMachineSceneData;
  actCode: string;
  totalActs: number;
}> = ({ scene, actCode, totalActs }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const skin = useStageSkin();

  const states = scene.states;
  const transitions = scene.transitions;
  const count = states.length;

  // Step through each transition sequentially across the scene timeline
  const stepWindow = Math.max(32, Math.floor((scene.durationInFrames - 28) / Math.max(1, transitions.length)));
  const activeStepIdx = Math.min(
    transitions.length - 1,
    Math.max(0, Math.floor(Math.max(0, frame - 18) / stepWindow)),
  );
  const activeTr = transitions[activeStepIdx];
  const stepLocalFrame = Math.max(0, frame - 18 - activeStepIdx * stepWindow);
  const travelProgress = interpolate(stepLocalFrame, [4, Math.max(16, stepWindow - 10)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });

  const isRejectedStep = Boolean(activeTr?.rejected);
  const accent = isRejectedStep ? skin.palette.crimson : skin.palette.teal;

  // Layout state nodes evenly across 1920px canvas
  const leftMargin = 160;
  const rightMargin = 160;
  const usableW = 1920 - leftMargin - rightMargin;
  const nodeY = 470;
  const nodeW = count <= 3 ? 310 : count === 4 ? 260 : 220;
  const nodeH = 128;

  const nodeCenters = states.map((_, i) => ({
    x: count === 1 ? 960 : leftMargin + nodeW / 2 + (i * (usableW - nodeW)) / (count - 1),
    y: nodeY,
  }));

  const stateIndexMap = new Map(states.map((s, idx) => [s.id, idx]));
  const fromIdx = activeTr ? (stateIndexMap.get(activeTr.from) ?? 0) : 0;
  const toIdx = activeTr ? (stateIndexMap.get(activeTr.to) ?? Math.min(count - 1, fromIdx + 1)) : 0;
  const fromPt = nodeCenters[fromIdx] ?? nodeCenters[0];
  const toPt = nodeCenters[toIdx] ?? nodeCenters[nodeCenters.length - 1];

  // If rejected, packet advances 52% then bounces back
  const effectiveT = isRejectedStep
    ? travelProgress < 0.55
      ? interpolate(travelProgress, [0, 0.55], [0, 0.52])
      : interpolate(travelProgress, [0.55, 1], [0.52, 0.12])
    : travelProgress;

  // Quadratic arc midpoint (above for forward, below for backward/self/rejected)
  const isSelf = fromIdx === toIdx;
  const isForward = toIdx > fromIdx;
  const midX = isSelf ? fromPt.x : (fromPt.x + toPt.x) / 2;
  const arcOffset = isSelf ? -175 : isRejectedStep ? 175 : isForward ? -135 : 155;
  const ctrlY = nodeY + arcOffset;

  const packetX = isSelf
    ? fromPt.x + Math.sin(effectiveT * Math.PI * 2) * 84
    : (1 - effectiveT) * (1 - effectiveT) * fromPt.x +
      2 * (1 - effectiveT) * effectiveT * midX +
      effectiveT * effectiveT * toPt.x;
  const packetY = isSelf
    ? nodeY - nodeH / 2 - Math.sin(effectiveT * Math.PI) * 110
    : (1 - effectiveT) * (1 - effectiveT) * nodeY +
      2 * (1 - effectiveT) * effectiveT * ctrlY +
      effectiveT * effectiveT * nodeY;

  const headerEnter = spring({ frame: frame - 6, fps, config: { damping: 20, stiffness: 130 } });

  return (
    <AbsoluteFill>
      <CinemaBackdrop accent={accent} spotlightX="50%" spotlightY="45%" />
      <TopSlateBar
        actCode={actCode}
        totalActs={totalActs}
        actTitle={scene.actTitle}
        accent={accent}
        badgeRight={scene.badgeRight || scene.entityName}
      />

      {/* Entity Header Strip */}
      <div
        style={{
          position: "absolute",
          top: 152,
          left: 120,
          right: 120,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          opacity: headerEnter,
          transform: `translateY(${interpolate(headerEnter, [0, 1], [14, 0])}px)`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span
            style={{
              padding: "8px 18px",
              borderRadius: 10,
              fontFamily: '"JetBrains Mono", monospace',
              fontSize: 18,
              fontWeight: 700,
              background: `${accent}20`,
              color: accent,
              border: `1.5px solid ${accent}55`,
            }}
          >
            STATE MACHINE
          </span>
          <span style={{ fontSize: 30, fontWeight: 800, color: skin.inkPrimary }}>
            {scene.entityName}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {transitions.map((tr, i) => {
            const done = i < activeStepIdx;
            const current = i === activeStepIdx;
            const pillColor = tr.rejected ? skin.palette.crimson : skin.palette.teal;
            return (
              <div
                key={`${tr.from}-${tr.to}-${i}`}
                style={{
                  padding: "8px 16px",
                  borderRadius: 999,
                  fontSize: 16,
                  fontFamily: '"JetBrains Mono", monospace',
                  fontWeight: current ? 700 : 500,
                  background: current ? `${pillColor}22` : skin.pillBg,
                  border: `1.5px solid ${current ? pillColor : skin.pillBorder}`,
                  color: current ? pillColor : done ? skin.inkSecondary : skin.inkMuted,
                }}
              >
                {tr.rejected ? "⛔ " : `${i + 1}. `}
                {tr.trigger.slice(0, 14)}
              </div>
            );
          })}
        </div>
      </div>

      {/* SVG Transition Arcs Layer */}
      <svg
        width={1920}
        height={1080}
        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      >
        <defs>
          <marker id="sm-arrow-teal" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
            <path d="M0,1 L9,5 L0,9 Z" fill={skin.palette.teal} />
          </marker>
          <marker id="sm-arrow-crimson" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
            <path d="M0,1 L9,5 L0,9 Z" fill={skin.palette.crimson} />
          </marker>
          <marker id="sm-arrow-muted" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
            <path d="M0,1 L9,5 L0,9 Z" fill={skin.inkMuted} opacity="0.45" />
          </marker>
        </defs>

        {/* Baseline sequential rails between adjacent states */}
        {nodeCenters.slice(0, -1).map((pt, i) => {
          const next = nodeCenters[i + 1];
          return (
            <line
              key={`rail-${i}`}
              x1={pt.x + nodeW / 2 + 8}
              y1={nodeY}
              x2={next.x - nodeW / 2 - 12}
              y2={nodeY}
              stroke={skin.inkMuted}
              strokeOpacity={0.28}
              strokeWidth={3}
              strokeDasharray="6 6"
              markerEnd="url(#sm-arrow-muted)"
            />
          );
        })}

        {/* Active Animated Transition Arc */}
        {activeTr && !isSelf && (
          <path
            d={`M ${fromPt.x} ${nodeY + (arcOffset < 0 ? -nodeH / 2 : nodeH / 2)} Q ${midX} ${ctrlY} ${toPt.x} ${nodeY + (arcOffset < 0 ? -nodeH / 2 : nodeH / 2)}`}
            fill="none"
            stroke={accent}
            strokeWidth={4.5}
            strokeDasharray={isRejectedStep ? "10 8" : undefined}
            strokeOpacity={0.9}
            markerEnd={isRejectedStep ? "url(#sm-arrow-crimson)" : "url(#sm-arrow-teal)"}
          />
        )}

        {/* Traveling State Token */}
        {activeTr && (
          <g>
            <circle
              cx={packetX}
              cy={packetY}
              r={18}
              fill={accent}
              opacity={0.22}
            />
            <circle
              cx={packetX}
              cy={packetY}
              r={10}
              fill={accent}
            />
          </g>
        )}
      </svg>

      {/* State Nodes Row */}
      {states.map((st, idx) => {
        const pt = nodeCenters[idx];
        const stColor = skin.palette[st.tone] ?? skin.palette.cobalt;
        const isSource = idx === fromIdx;
        const isTargetReached = !isRejectedStep && idx === toIdx && travelProgress > 0.72;
        const isActive = isTargetReached || (isSource && travelProgress <= 0.72);
        const nodeEnter = spring({ frame: frame - idx * 5, fps, config: { damping: 18, stiffness: 140 } });

        return (
          <div
            key={st.id}
            style={{
              position: "absolute",
              left: pt.x - nodeW / 2,
              top: pt.y - nodeH / 2,
              width: nodeW,
              height: nodeH,
              borderRadius: 22,
              background: isActive ? (skin.isPaper ? "#ffffff" : "rgba(15,23,42,0.95)") : skin.cardBg,
              border: `2.5px solid ${isActive ? stColor : skin.cardBorder}`,
              boxShadow: isActive
                ? `0 0 0 6px ${stColor}1f, ${skin.cardShadow}`
                : skin.cardShadow,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              padding: "0 18px",
              opacity: nodeEnter,
              transform: `scale(${interpolate(nodeEnter, [0, 1], [0.9, isActive ? 1.04 : 1])})`,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 999,
                  background: stColor,
                  boxShadow: isActive ? `0 0 12px ${stColor}` : "none",
                }}
              />
              <span
                style={{
                  fontFamily: '"JetBrains Mono", monospace',
                  fontSize: 16,
                  fontWeight: 700,
                  color: stColor,
                  letterSpacing: "0.06em",
                }}
              >
                {st.id.toUpperCase()}
              </span>
            </div>
            <div
              style={{
                fontSize: 25,
                fontWeight: 800,
                color: skin.inkPrimary,
                textAlign: "center",
                lineHeight: 1.2,
              }}
            >
              {st.label}
            </div>
          </div>
        );
      })}

      {/* Active Transition Callout Card */}
      {activeTr && (
        <div
          style={{
            position: "absolute",
            left: 260,
            right: 260,
            bottom: 205,
            borderRadius: 20,
            padding: "24px 34px",
            background: skin.cardBg,
            border: `2px solid ${accent}${skin.isPaper ? "55" : "77"}`,
            boxShadow: skin.cardShadow,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 28,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <span
              style={{
                padding: "8px 16px",
                borderRadius: 10,
                fontFamily: '"JetBrains Mono", monospace',
                fontSize: 18,
                fontWeight: 800,
                background: `${accent}20`,
                color: accent,
              }}
            >
              {isRejectedStep ? "⛔ 非法跃迁拦截" : "✓ 合法状态跃迁"}
            </span>
            <span style={{ fontSize: 26, fontWeight: 700, color: skin.inkPrimary }}>
              {activeTr.trigger}
            </span>
          </div>
          {activeTr.guard && (
            <div
              style={{
                fontFamily: '"JetBrains Mono", monospace',
                fontSize: 19,
                color: skin.inkSecondary,
                padding: "8px 18px",
                borderRadius: 10,
                background: skin.isPaper ? "#f1f5f9" : "rgba(30,41,59,0.8)",
                border: `1px solid ${skin.cardBorder}`,
              }}
            >
              Guard: {activeTr.guard}
            </div>
          )}
        </div>
      )}

      <FilmSubtitle main={scene.subtitle} sub={scene.subCaption} accent={accent} />
    </AbsoluteFill>
  );
};
