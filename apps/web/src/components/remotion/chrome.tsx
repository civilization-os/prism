import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { useStageSkin } from "./tokens";

export const CinemaBackdrop: React.FC<{
  accent: string;
  spotlightX?: string;
  spotlightY?: string;
}> = ({ accent, spotlightX = "50%", spotlightY = "42%" }) => {
  const skin = useStageSkin();
  const frame = useCurrentFrame();
  // Subtle organic camera drift on the ambient spotlight
  const driftX = Math.sin(frame / 42) * 3.2;
  const driftY = Math.cos(frame / 54) * 2.4;
  const glowAlpha = skin.isPaper ? "18" : "26";
  const midAlpha = skin.isPaper ? "06" : "08";

  return (
    <AbsoluteFill
      style={{
        background: skin.bgGradient,
        fontFamily: '"Inter", "PingFang SC", "Microsoft YaHei", sans-serif',
        color: skin.inkPrimary,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: -60,
          transform: `translate(${driftX}%, ${driftY}%)`,
          background: `radial-gradient(circle at ${spotlightX} ${spotlightY}, ${accent}${glowAlpha} 0%, ${accent}${midAlpha} 38%, transparent 72%)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: skin.dotOpacity,
          backgroundImage: `radial-gradient(${skin.dotColor} 1.5px, transparent 1.5px)`,
          backgroundSize: "56px 56px",
        }}
      />
    </AbsoluteFill>
  );
};

export const TopSlateBar: React.FC<{
  actCode: string;
  totalActs: number;
  actTitle: string;
  accent: string;
  badgeRight?: string;
}> = ({ actCode, totalActs, actTitle, accent, badgeRight }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const skin = useStageSkin();
  const enter = spring({ frame, fps, config: { damping: 18, stiffness: 120 } });

  return (
    <div
      style={{
        position: "absolute",
        top: 44,
        left: 72,
        right: 72,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        opacity: enter,
        transform: `translateY(${interpolate(enter, [0, 1], [-18, 0])}px)`,
      }}
    >
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 16,
          padding: "12px 24px",
          borderRadius: 999,
          background: skin.pillBg,
          border: `1.5px solid ${accent}${skin.isPaper ? "44" : "66"}`,
          boxShadow: skin.isPaper ? "0 6px 20px -10px rgba(15,23,42,0.12)" : "none",
        }}
      >
        <span
          style={{
            width: 12,
            height: 12,
            borderRadius: 999,
            background: accent,
            boxShadow: skin.isPaper ? `0 0 8px ${accent}66` : `0 0 16px ${accent}`,
          }}
        />
        <span
          style={{
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: 20,
            fontWeight: 700,
            color: accent,
            letterSpacing: "0.08em",
          }}
        >
          ACT {actCode} / {String(totalActs).padStart(2, "0")}
        </span>
        <span style={{ color: skin.inkMuted, opacity: 0.45, fontSize: 20 }}>|</span>
        <span style={{ fontSize: 24, fontWeight: 700, color: skin.inkPrimary }}>{actTitle}</span>
      </div>

      {badgeRight && (
        <div
          style={{
            padding: "10px 22px",
            borderRadius: 999,
            background: skin.pillBg,
            border: `1px solid ${skin.pillBorder}`,
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: 20,
            color: skin.inkSecondary,
            boxShadow: skin.isPaper ? "0 6px 20px -10px rgba(15,23,42,0.08)" : "none",
          }}
        >
          {badgeRight}
        </div>
      )}
    </div>
  );
};

export const FilmSubtitle: React.FC<{ main: string; sub?: string; accent: string }> = ({
  main,
  sub,
  accent,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const skin = useStageSkin();
  const enter = spring({ frame, fps, config: { damping: 20, stiffness: 140 } });

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        padding: "46px 120px 44px",
        background: skin.subtitleBg,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        gap: 10,
        opacity: enter,
        transform: `translateY(${interpolate(enter, [0, 1], [16, 0])}px)`,
      }}
    >
      <div
        style={{
          fontSize: 34,
          fontWeight: 700,
          color: skin.inkPrimary,
          lineHeight: 1.38,
          letterSpacing: "0.01em",
          textShadow: skin.subtitleTextShadow,
        }}
      >
        {main}
      </div>
      {sub && (
        <div
          style={{
            fontSize: 21,
            fontFamily: '"JetBrains Mono", monospace',
            color: accent,
            fontWeight: 600,
          }}
        >
          {sub}
        </div>
      )}
    </div>
  );
};
