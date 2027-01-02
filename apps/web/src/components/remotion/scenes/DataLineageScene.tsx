import React from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { StoryboardScene } from "@prism/core";
import { CinemaBackdrop, FilmSubtitle, TopSlateBar } from "../chrome";
import { useStageSkin } from "../tokens";

type DataLineageSceneData = Extract<StoryboardScene, { sceneType: "data_lineage" }>;

export const DataLineageScene: React.FC<{
  scene: DataLineageSceneData;
  actCode: string;
  totalActs: number;
}> = ({ scene, actCode, totalActs }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const skin = useStageSkin();
  const accent = skin.palette.cobalt;

  const mappings = scene.mappings;
  const rows = mappings.length;
  const startY = 270;
  const rowGap = rows <= 3 ? 150 : rows === 4 ? 124 : 102;

  const leftCardX = 110;
  const leftCardW = 470;
  const midCardX = 720;
  const midCardW = 480;
  const rightCardX = 1340;
  const rightCardW = 470;

  const colEnter = spring({ frame: frame - 4, fps, config: { damping: 20, stiffness: 130 } });

  return (
    <AbsoluteFill>
      <CinemaBackdrop accent={accent} spotlightX="50%" spotlightY="44%" />
      <TopSlateBar
        actCode={actCode}
        totalActs={totalActs}
        actTitle={scene.actTitle}
        accent={accent}
        badgeRight={scene.badgeRight || "DATA LINEAGE"}
      />

      {/* Column Headers */}
      {[
        { x: leftCardX, w: leftCardW, badge: scene.sourceBadge, title: scene.sourceTitle, color: skin.palette.cobalt },
        { x: midCardX, w: midCardW, badge: "TRANSFORM & GUARD", title: scene.transformTitle, color: skin.palette.amber },
        { x: rightCardX, w: rightCardW, badge: scene.targetBadge, title: scene.targetTitle, color: skin.palette.emerald },
      ].map((col, idx) => (
        <div
          key={col.title}
          style={{
            position: "absolute",
            left: col.x,
            top: 152,
            width: col.w,
            padding: "16px 24px",
            borderRadius: 18,
            background: skin.cardBg,
            border: `1.5px solid ${col.color}${skin.isPaper ? "44" : "55"}`,
            boxShadow: skin.cardShadow,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            opacity: colEnter,
            transform: `translateY(${interpolate(colEnter, [0, 1], [14 + idx * 4, 0])}px)`,
          }}
        >
          <span style={{ fontSize: 23, fontWeight: 800, color: skin.inkPrimary }}>
            {col.title}
          </span>
          <span
            style={{
              fontFamily: '"JetBrains Mono", monospace',
              fontSize: 14,
              fontWeight: 700,
              color: col.color,
              background: `${col.color}1a`,
              padding: "4px 10px",
              borderRadius: 8,
            }}
          >
            {col.badge}
          </span>
        </div>
      ))}

      {/* SVG Animated Data Beams */}
      <svg
        width={1920}
        height={1080}
        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      >
        {mappings.map((m, idx) => {
          const y = startY + idx * rowGap + 42;
          const color = skin.palette[m.tone] ?? skin.palette.cobalt;
          const delay = 14 + idx * 20;
          const p1 = interpolate(frame, [delay, delay + 26], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.out(Easing.cubic),
          });
          const p2 = interpolate(frame, [delay + 20, delay + 48], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.out(Easing.cubic),
          });

          const x1Start = leftCardX + leftCardW;
          const x1End = midCardX;
          const x2Start = midCardX + midCardW;
          const x2End = rightCardX;

          return (
            <g key={`beam-${idx}`}>
              <line
                x1={x1Start}
                y1={y}
                x2={x1End}
                y2={y}
                stroke={color}
                strokeOpacity={0.25}
                strokeWidth={3}
                strokeDasharray="6 6"
              />
              <line
                x1={x1Start}
                y1={y}
                x2={interpolate(p1, [0, 1], [x1Start, x1End])}
                y2={y}
                stroke={color}
                strokeWidth={4}
              />
              {p1 > 0.02 && p1 < 0.99 && (
                <circle cx={interpolate(p1, [0, 1], [x1Start, x1End])} cy={y} r={8} fill={color} />
              )}

              <line
                x1={x2Start}
                y1={y}
                x2={x2End}
                y2={y}
                stroke={color}
                strokeOpacity={0.25}
                strokeWidth={3}
                strokeDasharray="6 6"
              />
              <line
                x1={x2Start}
                y1={y}
                x2={interpolate(p2, [0, 1], [x2Start, x2End])}
                y2={y}
                stroke={color}
                strokeWidth={4}
              />
              {p2 > 0.02 && p2 < 0.99 && (
                <circle cx={interpolate(p2, [0, 1], [x2Start, x2End])} cy={y} r={8} fill={color} />
              )}
            </g>
          );
        })}
      </svg>

      {/* Field Mapping Rows */}
      {mappings.map((m, idx) => {
        const y = startY + idx * rowGap;
        const color = skin.palette[m.tone] ?? skin.palette.cobalt;
        const delay = 10 + idx * 20;
        const enter = spring({ frame: frame - delay, fps, config: { damping: 18, stiffness: 140 } });
        const targetLit = frame >= delay + 42;

        return (
          <React.Fragment key={`${m.sourceField}-${idx}`}>
            {/* Left: Source Field */}
            <div
              style={{
                position: "absolute",
                left: leftCardX,
                top: y,
                width: leftCardW,
                height: 84,
                borderRadius: 16,
                padding: "0 24px",
                background: skin.cardBg,
                border: `2px solid ${color}55`,
                boxShadow: skin.cardShadow,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                opacity: enter,
                transform: `translateX(${interpolate(enter, [0, 1], [-24, 0])}px)`,
              }}
            >
              <span
                style={{
                  fontFamily: '"JetBrains Mono", monospace',
                  fontSize: 21,
                  fontWeight: 700,
                  color: skin.inkPrimary,
                }}
              >
                {m.sourceField}
              </span>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 999,
                  background: color,
                }}
              />
            </div>

            {/* Middle: Transform Operation */}
            <div
              style={{
                position: "absolute",
                left: midCardX,
                top: y,
                width: midCardW,
                height: 84,
                borderRadius: 16,
                padding: "0 24px",
                background: skin.isPaper ? `${color}12` : `${color}1a`,
                border: `2px solid ${color}77`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                opacity: enter,
                transform: `scale(${interpolate(enter, [0, 1], [0.94, 1])})`,
              }}
            >
              <span
                style={{
                  fontSize: 21,
                  fontWeight: 700,
                  color: skin.isPaper ? skin.inkPrimary : "#f8fafc",
                  textAlign: "center",
                }}
              >
                {m.transformOp}
              </span>
            </div>

            {/* Right: Target Field */}
            <div
              style={{
                position: "absolute",
                left: rightCardX,
                top: y,
                width: rightCardW,
                height: 84,
                borderRadius: 16,
                padding: "0 24px",
                background: skin.cardBg,
                border: `2px solid ${targetLit ? skin.palette.emerald : skin.cardBorder}`,
                boxShadow: targetLit
                  ? `0 0 0 5px ${skin.palette.emerald}1e, ${skin.cardShadow}`
                  : skin.cardShadow,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                opacity: enter,
                transform: `translateX(${interpolate(enter, [0, 1], [24, 0])}px)`,
              }}
            >
              <span
                style={{
                  fontFamily: '"JetBrains Mono", monospace',
                  fontSize: 21,
                  fontWeight: 700,
                  color: targetLit ? skin.palette.emerald : skin.inkPrimary,
                }}
              >
                {m.targetField}
              </span>
              <span
                style={{
                  fontFamily: '"JetBrains Mono", monospace',
                  fontSize: 15,
                  fontWeight: 700,
                  color: targetLit ? skin.palette.emerald : skin.inkMuted,
                }}
              >
                {targetLit ? "✓ READY" : "…"}
              </span>
            </div>
          </React.Fragment>
        );
      })}

      {/* Domain Transform Rule Banner */}
      <div
        style={{
          position: "absolute",
          left: 240,
          right: 240,
          bottom: 196,
          textAlign: "center",
          fontFamily: '"JetBrains Mono", monospace',
          fontSize: 18,
          color: skin.inkSecondary,
          padding: "10px 24px",
          borderRadius: 999,
          background: skin.pillBg,
          border: `1px solid ${skin.pillBorder}`,
        }}
      >
        规则契约：{scene.transformRule}
      </div>

      <FilmSubtitle main={scene.subtitle} sub={scene.subCaption} accent={accent} />
    </AbsoluteFill>
  );
};
