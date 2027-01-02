import React from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { StoryboardScene } from "@prism/core";
import { CinemaBackdrop, FilmSubtitle, TopSlateBar } from "../chrome";
import { VIDEO_PALETTE, useStageSkin } from "../tokens";
// ============================================================================
// PRIMITIVE 1: surge_conflict
// ============================================================================

export const SurgeConflictScene: React.FC<{
  scene: Extract<StoryboardScene, { sceneType: "surge_conflict" }>;
  actCode: string;
  totalActs: number;
}> = ({ scene, actCode, totalActs }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const skin = useStageSkin();

  const titleSpring = spring({ frame, fps, config: { damping: 16, stiffness: 110 } });
  const stormProgress = interpolate(frame, [28, 86], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const alertActive = frame >= 74 && frame < 108;
  const shieldAppear = spring({
    frame: Math.max(0, frame - 108),
    fps,
    config: { damping: 14, stiffness: 130 },
  });

  const numStart = Number(scene.startValue);
  const numBad = Number(scene.unprotectedValue);
  const isNumericTransition = !Number.isNaN(numStart) && !Number.isNaN(numBad);

  const displayVal =
    frame < 62
      ? scene.startValue
      : frame < 108
        ? isNumericTransition
          ? String(
              Math.round(
                interpolate(frame, [62, 92], [numStart, numBad], {
                  extrapolateRight: "clamp",
                }),
              ),
            )
          : frame >= 74
            ? scene.unprotectedValue
            : scene.startValue
        : scene.startValue;

  const shakeX = alertActive ? Math.sin(frame * 2.8) * 14 : 0;

  const particles = Array.from({ length: 18 }, (_, i) => {
    const row = i % 6;
    const wave = Math.floor(i / 6);
    const delay = wave * 8 + row * 2;
    const t = interpolate(frame, [24 + delay, 76 + delay], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.inOut(Easing.quad),
    });
    return {
      id: i,
      x: interpolate(t, [0, 1], [480, 1270]),
      y: interpolate(t, [0, 1], [340 + row * 70, 515 + (row - 2.5) * 26]),
      visible: t > 0.02 && t < 0.98 && frame < 110,
      color: i % 3 === 0 ? VIDEO_PALETTE.amber : VIDEO_PALETTE.cobalt,
    };
  });

  return (
    <AbsoluteFill>
      <CinemaBackdrop
        accent={alertActive ? VIDEO_PALETTE.crimson : VIDEO_PALETTE.cobalt}
        spotlightX="68%"
        spotlightY="48%"
      />
      <TopSlateBar
        actCode={actCode}
        totalActs={totalActs}
        actTitle={scene.actTitle}
        accent={alertActive ? "#f87171" : VIDEO_PALETTE.cobalt}
        badgeRight={scene.badgeRight}
      />

      <div
        style={{
          position: "absolute",
          top: 138,
          left: 80,
          right: 80,
          textAlign: "center",
          opacity: titleSpring,
          transform: `translateY(${interpolate(titleSpring, [0, 1], [24, 0])}px)`,
        }}
      >
        <div style={{ fontSize: 56, fontWeight: 800, letterSpacing: "-0.02em", color: skin.inkPrimary }}>
          {scene.headlineLeft}
          <span style={{ color: skin.palette.cobalt }}>{scene.headlineHighlight1}</span>{" "}
          {scene.headlineMid}{" "}
          <span style={{ color: skin.palette.amber }}>{scene.headlineHighlight2}</span>
        </div>
      </div>

      {/* Left Trigger Card */}
      <div
        style={{
          position: "absolute",
          left: 110,
          top: 335,
          width: 390,
          borderRadius: 28,
          padding: 32,
          background: "rgba(15,23,42,0.88)",
          border: "2px solid rgba(96,165,250,0.45)",
          boxShadow: "0 30px 70px rgba(0,0,0,0.55)",
          transform: `scale(${interpolate(titleSpring, [0, 1], [0.9, 1])})`,
        }}
      >
        <div style={{ fontSize: 20, color: "#94a3b8", fontFamily: '"JetBrains Mono", monospace' }}>
          {scene.triggerKindLabel}
        </div>
        <div style={{ fontSize: 34, fontWeight: 800, marginTop: 10 }}>{scene.triggerTitle}</div>
        {scene.triggerSub && (
          <div style={{ fontSize: 19, color: "#64748b", marginTop: 6 }}>{scene.triggerSub}</div>
        )}
        <div
          style={{
            marginTop: 28,
            padding: "20px 0",
            borderRadius: 18,
            background: "linear-gradient(135deg, #2563eb, #4f46e5)",
            textAlign: "center",
            fontSize: 26,
            fontWeight: 800,
            color: "#ffffff",
            boxShadow: `0 0 ${20 + stormProgress * 36}px rgba(59,130,246,0.65)`,
            transform: `scale(${frame > 24 && frame < 40 ? 0.94 : 1})`,
          }}
        >
          {scene.triggerCta}
        </div>
        {scene.triggerFlowHint && (
          <div
            style={{
              marginTop: 18,
              fontSize: 18,
              fontFamily: '"JetBrains Mono", monospace',
              color: "#93c5fd",
              textAlign: "center",
            }}
          >
            {scene.triggerFlowHint}
          </div>
        )}
      </div>

      <svg
        viewBox="0 0 1920 1080"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      >
        <path
          d="M 500 515 L 1280 515"
          stroke="rgba(148,163,184,0.22)"
          strokeWidth={4}
          strokeDasharray="12 12"
        />
        {particles.map(
          (p) =>
            p.visible && (
              <g key={p.id} transform={`translate(${p.x}, ${p.y})`}>
                <circle r={18} fill={p.color} opacity={0.22} />
                <circle r={8} fill="#ffffff" stroke={p.color} strokeWidth={3} />
              </g>
            ),
        )}
      </svg>

      {/* Right Giant Metric Card */}
      <div
        style={{
          position: "absolute",
          right: 110,
          top: 325,
          width: 480,
          borderRadius: 30,
          padding: 36,
          background: alertActive ? "rgba(127,29,29,0.72)" : "rgba(15,23,42,0.88)",
          border: `2.5px solid ${alertActive ? VIDEO_PALETTE.crimson : "rgba(148,163,184,0.3)"}`,
          boxShadow: "0 30px 70px rgba(0,0,0,0.55)",
          transform: `translateX(${shakeX}px)`,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: 20,
            color: alertActive ? "#fca5a5" : "#94a3b8",
          }}
        >
          <span>{scene.metricLabel}</span>
          <span>{alertActive ? "⚠ 无保护风险" : scene.metricTag}</span>
        </div>
        <div
          style={{
            fontSize: displayVal.length > 4 ? 92 : 132,
            fontWeight: 900,
            fontFamily: '"JetBrains Mono", monospace',
            lineHeight: 1.08,
            marginTop: 20,
            color: alertActive ? "#f87171" : "#f8fafc",
            textAlign: "center",
          }}
        >
          {displayVal}
        </div>
        <div
          style={{
            marginTop: 14,
            textAlign: "center",
            fontSize: 23,
            fontWeight: 700,
            color: alertActive ? "#fecaca" : "#94a3b8",
          }}
        >
          {alertActive ? scene.unprotectedCaption : scene.normalCaption}
        </div>
      </div>

      {frame >= 108 && (
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: 515,
            transform: `translate(-50%, -50%) scale(${shieldAppear})`,
            padding: "26px 46px",
            borderRadius: 24,
            background: "linear-gradient(135deg, rgba(37,99,235,0.95), rgba(14,165,233,0.95))",
            border: "2px solid #93c5fd",
            boxShadow: "0 24px 60px rgba(37,99,235,0.55)",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 32, fontWeight: 900, color: "#ffffff" }}>{scene.shieldTitle}</div>
          <div
            style={{
              fontSize: 20,
              color: "#e0f2fe",
              fontFamily: '"JetBrains Mono", monospace',
              marginTop: 6,
            }}
          >
            {scene.shieldPipeline}
          </div>
        </div>
      )}

      <FilmSubtitle
        main={alertActive ? scene.subtitleAlert : scene.subtitleNormal}
        sub={scene.subCaption}
        accent={alertActive ? "#f87171" : VIDEO_PALETTE.cobalt}
      />
    </AbsoluteFill>
  );
};

// ============================================================================
// PRIMITIVE 2: gate_filter
// ============================================================================

export const GateFilterScene: React.FC<{
  scene: Extract<StoryboardScene, { sceneType: "gate_filter" }>;
  actCode: string;
  totalActs: number;
}> = ({ scene, actCode, totalActs }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 18, stiffness: 120 } });

  const spamGoT = interpolate(frame, [18, 56], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.quad),
  });
  const spamBounceT = interpolate(frame, [56, 98], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const spamHit = frame >= 56;
  const spamX = !spamHit
    ? interpolate(spamGoT, [0, 1], [380, 915])
    : interpolate(spamBounceT, [0, 1], [915, 430]);
  const spamY = !spamHit ? 365 : 365 - Math.sin(spamBounceT * Math.PI) * 78;

  const idemGoT = interpolate(frame, [78, 120], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.quad),
  });
  const idemReturnT = interpolate(frame, [120, 162], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const idemHit = frame >= 120;
  const idemX = !idemHit
    ? interpolate(idemGoT, [0, 1], [380, 920])
    : interpolate(idemReturnT, [0, 1], [920, 410]);

  const shieldFlash = spamHit && frame < 78;

  return (
    <AbsoluteFill>
      <CinemaBackdrop
        accent={idemHit ? VIDEO_PALETTE.emerald : VIDEO_PALETTE.amber}
        spotlightX="52%"
        spotlightY="50%"
      />
      <TopSlateBar
        actCode={actCode}
        totalActs={totalActs}
        actTitle={scene.actTitle}
        accent={idemHit ? "#34d399" : "#fbbf24"}
        badgeRight={scene.badgeRight}
      />

      {/* Central Gateway Pillar */}
      <div
        style={{
          position: "absolute",
          left: 930,
          top: 220,
          width: 440,
          height: 540,
          borderRadius: 32,
          padding: 32,
          background: "rgba(15,23,42,0.9)",
          border: `3px solid ${
            shieldFlash ? VIDEO_PALETTE.crimson : idemHit ? VIDEO_PALETTE.emerald : VIDEO_PALETTE.amber
          }`,
          boxShadow: `0 0 ${shieldFlash ? 70 : 35}px ${
            shieldFlash ? "rgba(239,68,68,0.45)" : "rgba(245,158,11,0.22)"
          }`,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          opacity: enter,
          transform: `scale(${interpolate(enter, [0, 1], [0.92, 1])})`,
        }}
      >
        <div>
          <div style={{ fontFamily: '"JetBrains Mono", monospace', fontSize: 18, color: "#fbbf24" }}>
            {scene.gatewayTech}
          </div>
          <div style={{ fontSize: 34, fontWeight: 800, marginTop: 6 }}>{scene.gatewayTitle}</div>
        </div>

        <div
          style={{
            borderRadius: 20,
            padding: 22,
            background: spamHit ? "rgba(127,29,29,0.55)" : "rgba(30,41,59,0.75)",
            border: `2px solid ${spamHit ? VIDEO_PALETTE.crimson : "rgba(245,158,11,0.4)"}`,
          }}
        >
          <div style={{ fontSize: 22, fontWeight: 800, color: spamHit ? "#fca5a5" : "#fbbf24" }}>
            {scene.upperTitle}
          </div>
          <div style={{ fontSize: 18, color: "#cbd5e1", marginTop: 8 }}>{scene.upperDesc}</div>
        </div>

        <div
          style={{
            borderRadius: 20,
            padding: 22,
            background: idemHit ? "rgba(6,78,59,0.65)" : "rgba(30,41,59,0.75)",
            border: `2px solid ${idemHit ? VIDEO_PALETTE.emerald : "rgba(96,165,250,0.4)"}`,
          }}
        >
          <div style={{ fontSize: 22, fontWeight: 800, color: idemHit ? "#6ee7b7" : VIDEO_PALETTE.cobalt }}>
            {scene.lowerTitle}
          </div>
          <div
            style={{
              fontSize: 17,
              fontFamily: '"JetBrains Mono", monospace',
              color: "#cbd5e1",
              marginTop: 8,
            }}
          >
            {scene.lowerDesc}
          </div>
        </div>
      </div>

      {/* Right Protected Downstream */}
      <div
        style={{
          position: "absolute",
          right: 90,
          top: 380,
          width: 340,
          padding: 28,
          borderRadius: 24,
          background: "rgba(15,23,42,0.5)",
          border: "2px dashed rgba(148,163,184,0.28)",
          textAlign: "center",
          opacity: 0.72,
        }}
      >
        <div style={{ fontSize: 26, fontWeight: 700, color: "#94a3b8" }}>{scene.downstreamTitle}</div>
        <div style={{ marginTop: 14, fontSize: 22, fontWeight: 700, color: "#34d399" }}>
          {scene.downstreamBadge}
        </div>
      </div>

      {/* Left Upper & Lower Callers */}
      <div
        style={{
          position: "absolute",
          left: 96,
          top: 280,
          width: 320,
          padding: 24,
          borderRadius: 22,
          background: "rgba(15,23,42,0.88)",
          border: `2px solid ${spamHit && frame > 82 ? VIDEO_PALETTE.amber : "rgba(148,163,184,0.25)"}`,
        }}
      >
        <div style={{ fontSize: 22, fontWeight: 800 }}>{scene.upperClientTitle}</div>
        {scene.upperClientSub && (
          <div style={{ fontSize: 18, color: "#94a3b8", marginTop: 6 }}>{scene.upperClientSub}</div>
        )}
        {spamHit && frame > 80 && (
          <div
            style={{
              marginTop: 14,
              padding: "10px 14px",
              borderRadius: 12,
              background: "rgba(245,158,11,0.2)",
              color: "#fcd34d",
              fontSize: 18,
              fontWeight: 700,
            }}
          >
            {scene.upperClientResult}
          </div>
        )}
      </div>

      <div
        style={{
          position: "absolute",
          left: 96,
          top: 560,
          width: 320,
          padding: 24,
          borderRadius: 22,
          background: "rgba(15,23,42,0.88)",
          border: `2px solid ${idemHit && frame > 145 ? VIDEO_PALETTE.emerald : "rgba(148,163,184,0.25)"}`,
        }}
      >
        <div style={{ fontSize: 22, fontWeight: 800 }}>{scene.lowerClientTitle}</div>
        {scene.lowerClientSub && (
          <div
            style={{
              fontSize: 17,
              fontFamily: '"JetBrains Mono", monospace',
              color: "#93c5fd",
              marginTop: 6,
            }}
          >
            {scene.lowerClientSub}
          </div>
        )}
        {idemHit && frame > 145 && (
          <div
            style={{
              marginTop: 14,
              padding: "10px 14px",
              borderRadius: 12,
              background: "rgba(16,185,129,0.22)",
              color: "#6ee7b7",
              fontSize: 18,
              fontWeight: 700,
            }}
          >
            {scene.lowerClientResult}
          </div>
        )}
      </div>

      <svg
        viewBox="0 0 1920 1080"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      >
        <line x1={416} y1={365} x2={930} y2={365} stroke="rgba(245,158,11,0.35)" strokeWidth={4} strokeDasharray="10 10" />
        <line x1={416} y1={640} x2={930} y2={640} stroke="rgba(96,165,250,0.35)" strokeWidth={4} strokeDasharray="10 10" />
      </svg>

      {frame >= 18 && frame <= 105 && (
        <div
          style={{
            position: "absolute",
            left: spamX,
            top: spamY,
            transform: "translate(-50%, -50%)",
            padding: "12px 22px",
            borderRadius: 999,
            background: spamHit ? "#dc2626" : VIDEO_PALETTE.amber,
            color: "#ffffff",
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: 20,
            fontWeight: 800,
            boxShadow: `0 10px 30px ${spamHit ? "rgba(220,38,38,0.6)" : "rgba(245,158,11,0.5)"}`,
            whiteSpace: "nowrap",
          }}
        >
          {spamHit ? scene.upperPacketBounce : scene.upperPacketGo}
        </div>
      )}

      {frame >= 78 && (
        <div
          style={{
            position: "absolute",
            left: idemX,
            top: 640,
            transform: "translate(-50%, -50%)",
            padding: "12px 22px",
            borderRadius: 999,
            background: idemHit ? "#059669" : "#2563eb",
            color: "#ffffff",
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: 20,
            fontWeight: 800,
            boxShadow: `0 10px 30px ${idemHit ? "rgba(16,185,129,0.55)" : "rgba(37,99,235,0.55)"}`,
            whiteSpace: "nowrap",
          }}
        >
          {idemHit ? scene.lowerPacketReturn : scene.lowerPacketGo}
        </div>
      )}

      <FilmSubtitle
        main={idemHit ? scene.subtitleLower : scene.subtitleUpper}
        sub={scene.subCaption}
        accent={idemHit ? "#34d399" : "#fbbf24"}
      />
    </AbsoluteFill>
  );
};

// ============================================================================
// PRIMITIVE 3: atomic_pipeline
// ============================================================================

export const AtomicPipelineScene: React.FC<{
  scene: Extract<StoryboardScene, { sceneType: "atomic_pipeline" }>;
  actCode: string;
  totalActs: number;
}> = ({ scene, actCode, totalActs }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 16, stiffness: 110 } });

  const passCount = Math.min(scene.counterStart, scene.runnerIds.length - 1);
  const runners = scene.runnerIds.map((id, idx) => ({
    id,
    start: 18 + idx * 38,
    end: idx < passCount ? 64 + idx * 38 : 196,
    success: idx < passCount,
  }));

  let remaining = scene.counterStart;
  let flipBump = false;
  runners.forEach((r) => {
    if (r.success) {
      const triggerF = r.end - 9;
      if (frame >= triggerF) remaining = Math.max(0, remaining - 1);
      if (frame >= triggerF && frame < triggerF + 12) flipBump = true;
    }
  });

  const rejectRunner = runners.find((r) => !r.success);
  const rejectHitFrame = rejectRunner ? rejectRunner.start + 24 : 156;
  const hitZeroWall = frame >= rejectHitFrame;

  return (
    <AbsoluteFill>
      <CinemaBackdrop
        accent={hitZeroWall ? VIDEO_PALETTE.crimson : VIDEO_PALETTE.emerald}
        spotlightX="54%"
        spotlightY="48%"
      />
      <TopSlateBar
        actCode={actCode}
        totalActs={totalActs}
        actTitle={scene.actTitle}
        accent={hitZeroWall ? "#f87171" : "#34d399"}
        badgeRight={scene.badgeRight}
      />

      {/* Left Queue */}
      <div
        style={{
          position: "absolute",
          left: 90,
          top: 290,
          width: 280,
          padding: 26,
          borderRadius: 24,
          background: "rgba(15,23,42,0.85)",
          border: "2px solid rgba(96,165,250,0.35)",
          opacity: enter,
        }}
      >
        <div style={{ fontSize: 22, fontWeight: 800, color: "#93c5fd" }}>{scene.queueTitle}</div>
        {scene.queueSub && (
          <div style={{ fontSize: 18, color: "#94a3b8", marginTop: 6 }}>{scene.queueSub}</div>
        )}
        <div style={{ display: "flex", gap: 12, marginTop: 22, flexWrap: "wrap" }}>
          {runners.map((r) => {
            const leftQueue = frame >= r.start;
            return (
              <div
                key={r.id}
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: 999,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: '"JetBrains Mono", monospace',
                  fontSize: 18,
                  fontWeight: 800,
                  background: leftQueue ? "rgba(51,65,85,0.4)" : "#2563eb",
                  color: leftQueue ? "#64748b" : "#ffffff",
                  border: "2px solid rgba(147,197,253,0.4)",
                }}
              >
                {r.id}
              </div>
            );
          })}
        </div>
      </div>

      {/* Center Atomic Pipe */}
      <div
        style={{
          position: "absolute",
          left: 440,
          top: 300,
          width: 820,
          height: 330,
          borderRadius: 34,
          background: "rgba(15,23,42,0.86)",
          border: `3px solid ${hitZeroWall ? VIDEO_PALETTE.crimson : VIDEO_PALETTE.emerald}`,
          boxShadow: `0 0 55px ${hitZeroWall ? "rgba(239,68,68,0.3)" : "rgba(16,185,129,0.22)"}`,
          padding: "24px 36px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          opacity: enter,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 26, fontWeight: 800, color: "#f8fafc" }}>{scene.pipeTitle}</div>
          <div
            style={{
              fontFamily: '"JetBrains Mono", monospace',
              fontSize: 18,
              color: hitZeroWall ? "#fca5a5" : "#6ee7b7",
              padding: "6px 14px",
              borderRadius: 999,
              background: hitZeroWall ? "rgba(239,68,68,0.2)" : "rgba(16,185,129,0.18)",
            }}
          >
            {hitZeroWall ? "LOCKED · 0 REMAINING" : "ATOMIC · 1 BY 1"}
          </div>
        </div>

        {/* Dedicated Upper Track Rail for Flying Token (never covers step text below!) */}
        <div
          style={{
            height: 64,
            borderRadius: 32,
            background: "rgba(2,6,23,0.92)",
            border: "2px solid rgba(148,163,184,0.28)",
          }}
        />

        {/* Step Labels cleanly below the pipe track */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 8px",
          }}
        >
          {scene.pipeSteps.map((step, idx) => (
            <div
              key={step}
              style={{
                fontFamily: '"JetBrains Mono", monospace',
                fontSize: 17,
                fontWeight: 700,
                color: idx === 1 && hitZeroWall ? "#f87171" : "#94a3b8",
              }}
            >
              {step}
            </div>
          ))}
        </div>

        <div
          style={{
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: 17,
            color: "#64748b",
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <span>{scene.pipeFooterLeft}</span>
          <span>{scene.pipeFooterRight}</span>
        </div>
      </div>

      {/* Animated Runners cleanly gliding inside the dedicated upper track rail (y=446) */}
      {runners.map((r) => {
        if (frame < r.start || frame > r.end + 12) return null;
        let x: number;
        let isRejected = false;
        if (r.success) {
          const t = interpolate(frame, [r.start, r.end], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.inOut(Easing.cubic),
          });
          x = interpolate(t, [0, 1], [370, 1340]);
        } else if (frame < rejectHitFrame) {
          const t = interpolate(frame, [r.start, rejectHitFrame], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          x = interpolate(t, [0, 1], [370, 1080]);
        } else {
          isRejected = true;
          const t = interpolate(frame, [rejectHitFrame, r.end], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.out(Easing.cubic),
          });
          x = interpolate(t, [0, 1], [1080, 560]);
        }
        return (
          <div
            key={r.id}
            style={{
              position: "absolute",
              left: x,
              top: 446,
              transform: "translate(-50%, -50%)",
              padding: "12px 22px",
              borderRadius: 999,
              background: isRejected ? "#dc2626" : VIDEO_PALETTE.emerald,
              color: "#ffffff",
              fontFamily: '"JetBrains Mono", monospace',
              fontSize: 21,
              fontWeight: 900,
              boxShadow: `0 0 32px ${isRejected ? "rgba(239,68,68,0.75)" : "rgba(16,185,129,0.7)"}`,
              whiteSpace: "nowrap",
              zIndex: 10,
            }}
          >
            {isRejected ? `${r.id} · ${scene.rejectPacketText}` : `${r.id} · ${scene.passPacketText}`}
          </div>
        );
      })}

      {/* Right Giant Flip Counter */}
      <div
        style={{
          position: "absolute",
          right: 92,
          top: 270,
          width: 470,
          borderRadius: 32,
          padding: 36,
          background: remaining === 0 ? "rgba(127,29,29,0.55)" : "rgba(15,23,42,0.92)",
          border: `3px solid ${remaining === 0 ? VIDEO_PALETTE.crimson : VIDEO_PALETTE.emerald}`,
          boxShadow: "0 28px 65px rgba(0,0,0,0.55)",
          textAlign: "center",
        }}
      >
        <div
          style={{
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: 20,
            color: remaining === 0 ? "#fca5a5" : "#6ee7b7",
          }}
        >
          {scene.counterLabel}
        </div>
        <div
          style={{
            fontSize: 168,
            fontWeight: 900,
            fontFamily: '"JetBrains Mono", monospace',
            lineHeight: 1.05,
            marginTop: 12,
            color: remaining === 0 ? "#f87171" : "#ffffff",
            transform: `scale(${flipBump ? 1.12 : 1})`,
          }}
        >
          {remaining}
        </div>
        <div
          style={{
            marginTop: 14,
            display: "inline-block",
            padding: "10px 22px",
            borderRadius: 999,
            background: remaining === 0 ? "rgba(239,68,68,0.28)" : "rgba(16,185,129,0.2)",
            color: remaining === 0 ? "#fecaca" : "#6ee7b7",
            fontSize: 22,
            fontWeight: 800,
          }}
        >
          {remaining === 0 ? scene.counterZeroBadge : scene.counterRunningBadge}
        </div>
      </div>

      <FilmSubtitle
        main={hitZeroWall ? scene.subtitleBlocked : scene.subtitleRunning}
        sub={scene.subCaption}
        accent={hitZeroWall ? "#f87171" : "#34d399"}
      />
    </AbsoluteFill>
  );
};

// ============================================================================
// PRIMITIVE 4: dual_track_recovery
// ============================================================================

export const DualTrackRecoveryScene: React.FC<{
  scene: Extract<StoryboardScene, { sceneType: "dual_track_recovery" }>;
  actCode: string;
  totalActs: number;
}> = ({ scene, actCode, totalActs }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 18, stiffness: 120 } });

  const happyCommitted = frame >= 36;
  const kafkaT = interpolate(frame, [42, 84], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const badgePopped = frame >= 80;

  const failurePhase = frame >= 96;
  const dbFailed = frame >= 112;
  const rollbackT = interpolate(frame, [120, 162], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const restored = frame >= 160;
  const dbShake = dbFailed && frame < 132 ? Math.sin(frame * 3.2) * 10 : 0;

  return (
    <AbsoluteFill>
      <CinemaBackdrop
        accent={failurePhase ? VIDEO_PALETTE.crimson : VIDEO_PALETTE.teal}
        spotlightX="50%"
        spotlightY={failurePhase ? "68%" : "36%"}
      />
      <TopSlateBar
        actCode={actCode}
        totalActs={totalActs}
        actTitle={failurePhase ? scene.actTitleRecovery : scene.actTitleHappy}
        accent={failurePhase ? "#f87171" : "#2dd4bf"}
        badgeRight={failurePhase ? scene.badgeRecovery : scene.badgeHappy}
      />

      {/* UPPER TRACK: Happy Path */}
      <div
        style={{
          position: "absolute",
          left: 96,
          right: 96,
          top: 175,
          height: 290,
          borderRadius: 28,
          padding: "26px 36px",
          background: "rgba(15,23,42,0.82)",
          border: `2px solid ${failurePhase ? "rgba(148,163,184,0.18)" : "rgba(45,212,191,0.5)"}`,
          opacity: failurePhase ? 0.42 : enter,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 20,
        }}
      >
        <div style={{ width: 310 }}>
          <div style={{ fontSize: 18, color: "#2dd4bf", fontFamily: '"JetBrains Mono", monospace' }}>
            {scene.happyTag}
          </div>
          <div style={{ fontSize: 30, fontWeight: 800, marginTop: 6 }}>{scene.happyTitle}</div>
          {scene.happySub && (
            <div style={{ fontSize: 18, color: "#94a3b8", marginTop: 6 }}>{scene.happySub}</div>
          )}
        </div>

        <div
          style={{
            width: 470,
            padding: 24,
            borderRadius: 20,
            background: happyCommitted ? "rgba(6,78,59,0.55)" : "rgba(30,41,59,0.8)",
            border: `2px solid ${happyCommitted ? VIDEO_PALETTE.emerald : "rgba(148,163,184,0.3)"}`,
          }}
        >
          <div style={{ fontFamily: '"JetBrains Mono", monospace', fontSize: 18, color: "#6ee7b7" }}>
            {scene.happyDbLabel}
          </div>
          <div style={{ fontSize: 21, fontWeight: 700, marginTop: 8, whiteSpace: "nowrap" }}>
            {happyCommitted ? scene.happyDbDone : scene.happyDbPending}
          </div>
        </div>

        <div style={{ position: "relative", width: 200, height: 60 }}>
          <div
            style={{
              position: "absolute",
              top: 28,
              left: 0,
              right: 0,
              height: 4,
              background: "repeating-linear-gradient(90deg, #14b8a6 0 10px, transparent 10px 18px)",
            }}
          />
          {frame >= 42 && (
            <div
              style={{
                position: "absolute",
                left: `${kafkaT * 100}%`,
                top: 28,
                transform: "translate(-50%, -50%)",
                padding: "8px 16px",
                borderRadius: 999,
                background: "#0d9488",
                color: "#ffffff",
                fontFamily: '"JetBrains Mono", monospace',
                fontSize: 16,
                fontWeight: 800,
                whiteSpace: "nowrap",
              }}
            >
              {scene.happyEventBadge}
            </div>
          )}
        </div>

        <div
          style={{
            width: 310,
            padding: 24,
            borderRadius: 20,
            background: "rgba(30,41,59,0.85)",
            border: `2px solid ${badgePopped ? VIDEO_PALETTE.emerald : "rgba(148,163,184,0.28)"}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div>
            <div style={{ fontSize: 24, fontWeight: 800 }}>{scene.happyTargetTitle}</div>
            {scene.happyTargetSub && (
              <div style={{ fontSize: 17, color: "#94a3b8", marginTop: 4 }}>{scene.happyTargetSub}</div>
            )}
          </div>
          <div
            style={{
              padding: "10px 18px",
              borderRadius: 999,
              background: badgePopped ? VIDEO_PALETTE.crimson : "rgba(148,163,184,0.18)",
              color: "#ffffff",
              fontFamily: '"JetBrains Mono", monospace',
              fontSize: 24,
              fontWeight: 900,
              transform: `scale(${badgePopped ? 1.1 : 1})`,
            }}
          >
            {badgePopped ? scene.happyTargetBadge : "—"}
          </div>
        </div>
      </div>

      {/* LOWER TRACK: Failure / Timeout Rollback */}
      <div
        style={{
          position: "absolute",
          left: 96,
          right: 96,
          top: 505,
          height: 310,
          borderRadius: 28,
          padding: "28px 36px",
          background: failurePhase ? "rgba(30,15,24,0.9)" : "rgba(15,23,42,0.5)",
          border: `2.5px solid ${failurePhase ? VIDEO_PALETTE.crimson : "rgba(148,163,184,0.18)"}`,
          opacity: failurePhase ? 1 : 0.45,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            width: 410,
            padding: 24,
            borderRadius: 22,
            background: restored ? "rgba(6,78,59,0.65)" : "rgba(15,23,42,0.9)",
            border: `2.5px solid ${restored ? VIDEO_PALETTE.emerald : VIDEO_PALETTE.amber}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          <div>
            <div style={{ fontFamily: '"JetBrains Mono", monospace', fontSize: 18, color: "#fbbf24" }}>
              {scene.recoveryLeftLabel}
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>
              {restored ? scene.recoveryLeftDone : scene.recoveryLeftPending}
            </div>
          </div>
          <div
            style={{
              fontSize: (restored ? scene.recoveryValAfter : scene.recoveryValBefore).length > 4 ? 36 : 68,
              fontWeight: 900,
              fontFamily: '"JetBrains Mono", monospace',
              color: restored ? "#34d399" : "#fbbf24",
              whiteSpace: "nowrap",
            }}
          >
            {restored ? scene.recoveryValAfter : scene.recoveryValBefore}
          </div>
        </div>

        <div style={{ position: "relative", width: 390, height: 80 }}>
          <div
            style={{
              position: "absolute",
              top: 38,
              left: 0,
              right: 0,
              height: 4,
              background: dbFailed
                ? "repeating-linear-gradient(90deg, #ef4444 0 12px, transparent 12px 20px)"
                : "rgba(148,163,184,0.22)",
            }}
          />
          {dbFailed && (
            <div
              style={{
                position: "absolute",
                left: `${(1 - rollbackT) * 100}%`,
                top: 38,
                transform: "translate(-50%, -50%)",
                padding: "12px 22px",
                borderRadius: 999,
                background: "#dc2626",
                color: "#ffffff",
                fontFamily: '"JetBrains Mono", monospace',
                fontSize: 20,
                fontWeight: 900,
                boxShadow: "0 0 34px rgba(239,68,68,0.75)",
                whiteSpace: "nowrap",
              }}
            >
              {scene.recoveryBeamLabel}
            </div>
          )}
        </div>

        <div
          style={{
            width: 480,
            padding: 26,
            borderRadius: 22,
            background: dbFailed ? "rgba(127,29,29,0.72)" : "rgba(30,41,59,0.8)",
            border: `2.5px solid ${dbFailed ? VIDEO_PALETTE.crimson : "rgba(148,163,184,0.3)"}`,
            transform: `translateX(${dbShake}px)`,
          }}
        >
          <div style={{ fontFamily: '"JetBrains Mono", monospace', fontSize: 18, color: "#fca5a5" }}>
            {scene.recoveryRightTag}
          </div>
          <div style={{ fontSize: 28, fontWeight: 900, color: "#ffffff", marginTop: 6 }}>
            {dbFailed ? scene.recoveryRightFail : scene.recoveryRightIdle}
          </div>
          <div style={{ fontSize: 18, color: "#fecaca", marginTop: 8 }}>{scene.recoveryRightNote}</div>
        </div>
      </div>

      <FilmSubtitle
        main={failurePhase ? scene.subtitleRecovery : scene.subtitleHappy}
        sub={failurePhase ? scene.subCaptionRecovery : scene.subCaptionHappy}
        accent={failurePhase ? "#f87171" : "#2dd4bf"}
      />
    </AbsoluteFill>
  );
};

// ============================================================================
// PRIMITIVE 5: outcome_scorecard
// ============================================================================

export const OutcomeScorecardScene: React.FC<{
  scene: Extract<StoryboardScene, { sceneType: "outcome_scorecard" }>;
  actCode: string;
  totalActs: number;
}> = ({ scene, actCode, totalActs }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const skin = useStageSkin();
  const metricsSpring = spring({
    frame: Math.max(0, frame - 66),
    fps,
    config: { damping: 16, stiffness: 110 },
  });

  return (
    <AbsoluteFill>
      <CinemaBackdrop accent={skin.palette.indigo} spotlightX="50%" spotlightY="45%" />
      <TopSlateBar
        actCode={actCode}
        totalActs={totalActs}
        actTitle={scene.actTitle}
        accent={skin.isPaper ? skin.palette.indigo : "#a5b4fc"}
        badgeRight={scene.badgeRight}
      />

      <div
        style={{
          position: "absolute",
          left: 96,
          right: 96,
          top: 195,
          display: "grid",
          gridTemplateColumns: `repeat(${scene.cards.length}, 1fr)`,
          gap: 28,
        }}
      >
        {scene.cards.map((c, idx) => {
          const color = skin.palette[c.tone] ?? skin.palette.cobalt;
          const sp = spring({
            frame: Math.max(0, frame - 6 - idx * 12),
            fps,
            config: { damping: 15, stiffness: 120 },
          });
          return (
            <div
              key={`${c.status}-${idx}`}
              style={{
                borderRadius: 26,
                padding: 30,
                background: skin.cardBg,
                border: `2px solid ${color}${skin.isPaper ? "55" : "88"}`,
                boxShadow: skin.cardShadow,
                opacity: sp,
                transform: `translateY(${interpolate(sp, [0, 1], [36, 0])}px) scale(${interpolate(sp, [0, 1], [0.92, 1])})`,
              }}
            >
              <div
                style={{
                  display: "inline-block",
                  padding: "8px 16px",
                  borderRadius: 999,
                  background: `${color}${skin.isPaper ? "18" : "24"}`,
                  color,
                  fontFamily: '"JetBrains Mono", monospace',
                  fontSize: 20,
                  fontWeight: 900,
                }}
              >
                {c.status}
              </div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 20, color: skin.inkPrimary }}>
                {c.title}
              </div>
              <div style={{ fontSize: 21, color: skin.inkSecondary, marginTop: 14, lineHeight: 1.5 }}>
                {c.detail}
              </div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          position: "absolute",
          left: 96,
          right: 96,
          top: 575,
          borderRadius: 30,
          padding: "36px 48px",
          background: skin.isPaper
            ? "#ffffff"
            : "linear-gradient(135deg, rgba(30,41,59,0.92), rgba(15,23,42,0.95))",
          border: `2px solid ${skin.isPaper ? "rgba(79,70,229,0.22)" : "rgba(129,140,248,0.45)"}`,
          boxShadow: skin.cardShadow,
          display: "grid",
          gridTemplateColumns: `repeat(${scene.metrics.length}, 1fr)`,
          gap: 24,
          opacity: metricsSpring,
          transform: `translateY(${interpolate(metricsSpring, [0, 1], [28, 0])}px)`,
        }}
      >
        {scene.metrics.map((m) => {
          const color = skin.palette[m.tone] ?? skin.palette.cobalt;
          return (
            <div key={m.label} style={{ textAlign: "center" }}>
              <div style={{ fontSize: 20, color: skin.inkMuted, fontWeight: 600 }}>{m.label}</div>
              <div
                style={{
                  fontSize: 46,
                  fontWeight: 900,
                  fontFamily: '"JetBrains Mono", monospace',
                  color,
                  marginTop: 10,
                }}
              >
                {m.value}
              </div>
            </div>
          );
        })}
      </div>

      <FilmSubtitle
        main={scene.subtitle}
        sub={scene.subCaption}
        accent={skin.isPaper ? skin.palette.indigo : "#a5b4fc"}
      />
    </AbsoluteFill>
  );
};

