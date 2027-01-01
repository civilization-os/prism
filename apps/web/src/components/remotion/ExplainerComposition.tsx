import React, { useMemo } from "react";
import {
  AbsoluteFill,
  Easing,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  deriveEngineeringBlueprint,
  type Feature,
  type StoryboardScene,
  type StoryboardTone,
} from "@prism/core";

export const EXPLAINER_FPS = 30;
export const EXPLAINER_WIDTH = 1920;
export const EXPLAINER_HEIGHT = 1080;

/**
 * Locked Video Design System Tokens (Prism UI & Remotion Design Constitution)
 * Every scene primitive MUST pull colors & motion from here so every generated video
 * shares an identical visual signature regardless of business domain.
 */
const VIDEO_PALETTE: Record<StoryboardTone, string> = {
  cobalt: "#60a5fa",
  emerald: "#10b981",
  amber: "#f59e0b",
  crimson: "#ef4444",
  indigo: "#818cf8",
  teal: "#14b8a6",
};

const SCENE_DEFAULT_COLOR: Record<StoryboardScene["sceneType"], string> = {
  surge_conflict: VIDEO_PALETTE.cobalt,
  gate_filter: VIDEO_PALETTE.amber,
  atomic_pipeline: VIDEO_PALETTE.emerald,
  dual_track_recovery: VIDEO_PALETTE.crimson,
  outcome_scorecard: VIDEO_PALETTE.indigo,
};

export interface ExplainerActMeta {
  id: string;
  code: string;
  title: string;
  caption: string;
  startFrame: number;
  durationInFrames: number;
  color: string;
  nodeId?: string;
}

/**
 * Universal fallback compiler: turns ANY FeatureSpec without an explicit storyboard
 * into a unified 4-act cinematic Storyboard using the exact same locked scene primitives.
 */
export function resolveExplainerStoryboard(feature: Feature): StoryboardScene[] {
  const explicit = feature.spec.blueprint?.storyboard;
  if (explicit && explicit.length > 0) {
    return explicit;
  }

  const bp = deriveEngineeringBlueprint(feature.spec);
  const { spec } = feature;
  const primaryConstraint = spec.constraints[0];
  const secondaryConstraint = spec.constraints[1] ?? spec.constraints[0];
  const primaryDown = spec.downstream[0];
  const secondaryDown = spec.downstream[1];
  const fallbackNode = spec.nodes.find((n) => n.nodeType === "fallback");

  return [
    {
      id: `${feature.id}_s1`,
      sceneType: "surge_conflict",
      actTitle: "业务背景与核心风险",
      badgeRight: spec.trigger.entryPoint,
      durationInFrames: 150,
      nodeId: spec.nodes[0]?.id,
      headlineLeft: `${feature.reqCode || "REQ"} · `,
      headlineHighlight1: spec.trigger.actor,
      headlineMid: "触发",
      headlineHighlight2: feature.title.slice(0, 12),
      triggerKindLabel: spec.trigger.kind.toUpperCase(),
      triggerTitle: feature.title.slice(0, 14),
      triggerSub: spec.trigger.entryPoint.slice(0, 28),
      triggerCta: "⚡ 发起业务请求",
      triggerFlowHint: "高并发 / 边界请求持续涌入 →",
      metricLabel: "SYSTEM INTEGRITY",
      metricTag: "核心不变量",
      startValue: "100%",
      unprotectedValue: "FAIL",
      unprotectedCaption:
        spec.invariants[0]?.statement.slice(0, 20) || "无约束保护时存在一致性风险",
      normalCaption: "需严格守住业务边界与状态一致",
      shieldTitle: "🛡 工程蓝图防护闭环",
      shieldPipeline: spec.nodes
        .filter((n) => n.nodeType !== "fallback")
        .slice(0, 4)
        .map((n) => n.label.slice(0, 8))
        .join(" → "),
      subtitleNormal: spec.summary || `围绕「${feature.title}」构建端到端可靠业务链路`,
      subtitleAlert:
        spec.invariants[0]?.statement || "若缺少前置约束与原子控制，高并发或重试会直接引发脏数据",
      subCaption: `ACT 01 · ${spec.trigger.actor} → ${spec.trigger.entryPoint}`,
    },
    {
      id: `${feature.id}_s2`,
      sceneType: "gate_filter",
      actTitle: "前置约束与防重拦截",
      badgeRight: primaryConstraint?.slaMs ? `SLA < ${primaryConstraint.slaMs}ms` : "边缘与前置校验",
      durationInFrames: 180,
      nodeId: primaryConstraint?.targetId ?? spec.nodes[1]?.id,
      gatewayTech: "EDGE & DOMAIN GUARD",
      gatewayTitle: "前置规则安检门",
      upperTitle: `🚧 ${primaryConstraint?.label.slice(0, 16) || "频率 / 权限校验"}`,
      upperDesc: (primaryConstraint?.rule || "不满足规则的异常请求直接拦截").slice(0, 26),
      upperClientTitle: "⚡ 异常 / 超频请求",
      upperClientSub: primaryConstraint?.errorCode || "触发前置规则阈值",
      upperClientResult: (primaryConstraint?.fallbackBehavior || "返回明确错误码并引导用户").slice(0, 18),
      upperPacketGo: "异常请求",
      upperPacketBounce: `⛔ ${primaryConstraint?.errorCode || "403 / 429 拦截"}`,
      lowerTitle: `🔑 ${secondaryConstraint?.label.slice(0, 16) || "幂等防重校验"}`,
      lowerDesc: (secondaryConstraint?.rule || "合法或幂等重试请求安全通过").slice(0, 26),
      lowerClientTitle: "✓ 合法业务调用",
      lowerClientSub: "携带合法凭证与幂等键",
      lowerClientResult: "✓ 安全通过进入核心处理",
      lowerPacketGo: "合法载荷",
      lowerPacketReturn: "✓ 放行 / 幂等命中 200",
      downstreamTitle: "下游核心服务",
      downstreamBadge: "✓ 0 异常流量穿透",
      subtitleUpper:
        primaryConstraint?.fallbackBehavior || "异常与违规请求在前置安检门直接拦截，保护下游稳定",
      subtitleLower:
        secondaryConstraint?.rule || "合法请求与幂等重试准确识别并放行，确保不重复执行副作用",
      subCaption: `ACT 02 · 前置约束与异常拦截`,
    },
    {
      id: `${feature.id}_s3`,
      sceneType: "dual_track_recovery",
      actTitleHappy: "核心落库与下游异步联动",
      actTitleRecovery: "异常兜底与状态回滚保障",
      badgeHappy: primaryDown?.target || "持久化与广播",
      badgeRecovery: fallbackNode?.label || "异常自动兜底",
      durationInFrames: 195,
      nodeId: primaryDown?.nodeId ?? spec.nodes[spec.nodes.length - 1]?.id,
      happyTag: "正常主路径 · S1",
      happyTitle: "核心服务编排落盘",
      happySub: (spec.nodes.find((n) => n.nodeType === "service")?.summary || spec.summary).slice(0, 26),
      happyDbLabel: primaryDown?.target || "PERSISTENT STORE",
      happyDbDone: `✓ COMMIT · ${(primaryDown?.operation || "事务落库完成").slice(0, 18)}`,
      happyDbPending: "执行核心持久化事务…",
      happyEventBadge: (secondaryDown?.target || "ASYNC EVENT").slice(0, 18),
      happyTargetTitle: (secondaryDown?.target || "下游联动视图").slice(0, 14),
      happyTargetSub: (secondaryDown?.operation || "实时刷新终端状态").slice(0, 18),
      happyTargetBadge: "OK",
      recoveryLeftLabel: "UPSTREAM STATE",
      recoveryLeftDone: "✓ 状态已安全恢复",
      recoveryLeftPending: "已预占 / 执行中",
      recoveryValBefore: "LOCK",
      recoveryValAfter: "SAFE",
      recoveryBeamLabel: "↩ 触发异常兜底 / 回滚",
      recoveryRightTag: "异常保护分支",
      recoveryRightFail: `⚠ ${(fallbackNode?.label || "下游超时 / 校验失败").slice(0, 18)}`,
      recoveryRightIdle: "若下游发生异常或超时…",
      recoveryRightNote: (fallbackNode?.summary || "快速回滚或降级，绝不残留脏数据").slice(0, 26),
      subtitleHappy: primaryDown
        ? `正常路径完成 ${primaryDown.target} 持久化，并异步联动下游刷新状态`
        : "正常主路径完整执行核心处理并向调用方返回确定结果",
      subtitleRecovery:
        fallbackNode?.summary || "一旦发生超时或异常，立即触发兜底与状态回滚，严守数据一致性",
      subCaptionHappy: "ACT 03 · 持久化落盘 & 下游解耦",
      subCaptionRecovery: "ACT 03 · 异常兜底与一致性自愈",
    },
    {
      id: `${feature.id}_s4`,
      sceneType: "outcome_scorecard",
      actTitle: "端到端场景闭环与验收标准",
      badgeRight: "READY FOR DEV & MCP AGENTS",
      durationInFrames: 165,
      cards: bp.scenarios.slice(0, 4).map((sc, i) => ({
        status: sc.expectedHttpStatus
          ? `${sc.expectedHttpStatus} ${sc.code}`
          : sc.expectedErrorCode || sc.code,
        title: sc.name.slice(0, 14),
        detail: (sc.uiReaction || sc.expectedOutcome).slice(0, 26),
        tone: (["emerald", "amber", "crimson", "indigo"][i % 4]) as StoryboardTone,
      })).concat(
        bp.scenarios.length < 2
          ? [
              {
                status: "BOUNDARY",
                title: "边界约束明确",
                detail: spec.outOfScope[0]?.slice(0, 26) || "本期范围与不做边界清晰锁死",
                tone: "indigo" as StoryboardTone,
              },
            ]
          : [],
      ),
      metrics: [
        { label: "覆盖业务场景", value: `${bp.scenarios.length} 个`, tone: "cobalt" },
        { label: "核心业务不变量", value: `${Math.max(1, spec.invariants.length)} 条`, tone: "emerald" },
        { label: "前置约束规则", value: `${spec.constraints.length} 项`, tone: "amber" },
        { label: "下游落点系统", value: `${Math.max(1, spec.downstream.length)} 个`, tone: "indigo" },
      ],
      subtitle: `${feature.title} 全链路边界、异常兜底与验收指标已完整闭环`,
      subCaption: "ACT 04 · 点击「查本幕工程契约」可复制完整接口与存储规范",
    },
  ];
}

export function buildExplainerActs(feature: Feature): ExplainerActMeta[] {
  const scenes = resolveExplainerStoryboard(feature);
  let cursor = 0;
  return scenes.map((sc, idx) => {
    const title = sc.sceneType === "dual_track_recovery" ? sc.actTitleHappy : sc.actTitle;
    const caption =
      sc.sceneType === "surge_conflict"
        ? sc.subtitleNormal
        : sc.sceneType === "gate_filter"
          ? sc.subtitleUpper
          : sc.sceneType === "atomic_pipeline"
            ? sc.subtitleRunning
            : sc.sceneType === "dual_track_recovery"
              ? sc.subtitleHappy
              : sc.subtitle;
    const meta: ExplainerActMeta = {
      id: sc.id,
      code: String(idx + 1).padStart(2, "0"),
      title,
      caption,
      startFrame: cursor,
      durationInFrames: sc.durationInFrames,
      color: SCENE_DEFAULT_COLOR[sc.sceneType],
      nodeId: sc.nodeId,
    };
    cursor += sc.durationInFrames;
    return meta;
  });
}

export function getExplainerTotalFrames(feature: Feature): number {
  const acts = buildExplainerActs(feature);
  const last = acts[acts.length - 1];
  return last ? last.startFrame + last.durationInFrames : 900;
}

// ============================================================================
// Locked Cinema Chrome (Shared by ALL 5 Scene Primitives)
// ============================================================================

const CinemaBackdrop: React.FC<{ accent: string; spotlightX?: string; spotlightY?: string }> = ({
  accent,
  spotlightX = "50%",
  spotlightY = "42%",
}) => (
  <AbsoluteFill
    style={{
      background: "linear-gradient(155deg, #060913 0%, #0b1120 55%, #070b15 100%)",
      fontFamily: '"Inter", "PingFang SC", "Microsoft YaHei", sans-serif',
      color: "#f8fafc",
    }}
  >
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: `radial-gradient(circle at ${spotlightX} ${spotlightY}, ${accent}26 0%, ${accent}08 38%, transparent 72%)`,
      }}
    />
    <div
      style={{
        position: "absolute",
        inset: 0,
        opacity: 0.22,
        backgroundImage: "radial-gradient(rgba(148,163,184,0.45) 1.5px, transparent 1.5px)",
        backgroundSize: "56px 56px",
      }}
    />
  </AbsoluteFill>
);

const TopSlateBar: React.FC<{
  actCode: string;
  totalActs: number;
  actTitle: string;
  accent: string;
  badgeRight?: string;
}> = ({ actCode, totalActs, actTitle, accent, badgeRight }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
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
          background: "rgba(15,23,42,0.78)",
          border: `1.5px solid ${accent}66`,
        }}
      >
        <span
          style={{
            width: 12,
            height: 12,
            borderRadius: 999,
            background: accent,
            boxShadow: `0 0 16px ${accent}`,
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
        <span style={{ color: "rgba(148,163,184,0.4)", fontSize: 20 }}>|</span>
        <span style={{ fontSize: 24, fontWeight: 700, color: "#f8fafc" }}>{actTitle}</span>
      </div>

      {badgeRight && (
        <div
          style={{
            padding: "10px 22px",
            borderRadius: 999,
            background: "rgba(15,23,42,0.72)",
            border: "1px solid rgba(148,163,184,0.22)",
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: 20,
            color: "#94a3b8",
          }}
        >
          {badgeRight}
        </div>
      )}
    </div>
  );
};

const FilmSubtitle: React.FC<{ main: string; sub?: string; accent: string }> = ({
  main,
  sub,
  accent,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 20, stiffness: 140 } });

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        padding: "46px 120px 44px",
        background:
          "linear-gradient(to top, rgba(3,6,14,0.95) 0%, rgba(3,6,14,0.75) 68%, transparent 100%)",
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
          color: "#f8fafc",
          lineHeight: 1.38,
          letterSpacing: "0.01em",
          textShadow: "0 4px 20px rgba(0,0,0,0.7)",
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

// ============================================================================
// PRIMITIVE 1: surge_conflict
// ============================================================================

const SurgeConflictScene: React.FC<{
  scene: Extract<StoryboardScene, { sceneType: "surge_conflict" }>;
  actCode: string;
  totalActs: number;
}> = ({ scene, actCode, totalActs }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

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
        <div style={{ fontSize: 56, fontWeight: 800, letterSpacing: "-0.02em" }}>
          {scene.headlineLeft}
          <span style={{ color: VIDEO_PALETTE.cobalt }}>{scene.headlineHighlight1}</span>{" "}
          {scene.headlineMid}{" "}
          <span style={{ color: "#fbbf24" }}>{scene.headlineHighlight2}</span>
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

const GateFilterScene: React.FC<{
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

const AtomicPipelineScene: React.FC<{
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

const DualTrackRecoveryScene: React.FC<{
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

const OutcomeScorecardScene: React.FC<{
  scene: Extract<StoryboardScene, { sceneType: "outcome_scorecard" }>;
  actCode: string;
  totalActs: number;
}> = ({ scene, actCode, totalActs }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const metricsSpring = spring({
    frame: Math.max(0, frame - 66),
    fps,
    config: { damping: 16, stiffness: 110 },
  });

  return (
    <AbsoluteFill>
      <CinemaBackdrop accent={VIDEO_PALETTE.indigo} spotlightX="50%" spotlightY="45%" />
      <TopSlateBar
        actCode={actCode}
        totalActs={totalActs}
        actTitle={scene.actTitle}
        accent="#a5b4fc"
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
          const color = VIDEO_PALETTE[c.tone] ?? VIDEO_PALETTE.cobalt;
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
                background: "rgba(15,23,42,0.9)",
                border: `2px solid ${color}88`,
                boxShadow: "0 24px 50px rgba(0,0,0,0.45)",
                opacity: sp,
                transform: `translateY(${interpolate(sp, [0, 1], [36, 0])}px) scale(${interpolate(sp, [0, 1], [0.92, 1])})`,
              }}
            >
              <div
                style={{
                  display: "inline-block",
                  padding: "8px 16px",
                  borderRadius: 999,
                  background: `${color}24`,
                  color,
                  fontFamily: '"JetBrains Mono", monospace',
                  fontSize: 20,
                  fontWeight: 900,
                }}
              >
                {c.status}
              </div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 20, color: "#f8fafc" }}>
                {c.title}
              </div>
              <div style={{ fontSize: 21, color: "#cbd5e1", marginTop: 14, lineHeight: 1.5 }}>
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
          background: "linear-gradient(135deg, rgba(30,41,59,0.92), rgba(15,23,42,0.95))",
          border: "2px solid rgba(129,140,248,0.45)",
          display: "grid",
          gridTemplateColumns: `repeat(${scene.metrics.length}, 1fr)`,
          gap: 24,
          opacity: metricsSpring,
          transform: `translateY(${interpolate(metricsSpring, [0, 1], [28, 0])}px)`,
        }}
      >
        {scene.metrics.map((m) => {
          const color = VIDEO_PALETTE[m.tone] ?? VIDEO_PALETTE.cobalt;
          return (
            <div key={m.label} style={{ textAlign: "center" }}>
              <div style={{ fontSize: 20, color: "#94a3b8", fontWeight: 600 }}>{m.label}</div>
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

      <FilmSubtitle main={scene.subtitle} sub={scene.subCaption} accent="#a5b4fc" />
    </AbsoluteFill>
  );
};

// ============================================================================
// Unified Storyboard-Driven Remotion Composition (100% Consistent Visual Style)
// ============================================================================

export interface FeatureExplainerVideoProps {
  feature: Feature;
}

export const FeatureExplainerVideo: React.FC<FeatureExplainerVideoProps> = ({ feature }) => {
  const scenes = useMemo(() => resolveExplainerStoryboard(feature), [feature]);
  const acts = useMemo(() => buildExplainerActs(feature), [feature]);
  const totalActs = scenes.length;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#060913",
        color: "#f8fafc",
        fontFamily: '"Inter", "PingFang SC", "Microsoft YaHei", sans-serif',
      }}
    >
      {scenes.map((scene, idx) => {
        const act = acts[idx];
        return (
          <Sequence
            key={scene.id}
            from={act.startFrame}
            durationInFrames={scene.durationInFrames}
          >
            {scene.sceneType === "surge_conflict" && (
              <SurgeConflictScene scene={scene} actCode={act.code} totalActs={totalActs} />
            )}
            {scene.sceneType === "gate_filter" && (
              <GateFilterScene scene={scene} actCode={act.code} totalActs={totalActs} />
            )}
            {scene.sceneType === "atomic_pipeline" && (
              <AtomicPipelineScene scene={scene} actCode={act.code} totalActs={totalActs} />
            )}
            {scene.sceneType === "dual_track_recovery" && (
              <DualTrackRecoveryScene scene={scene} actCode={act.code} totalActs={totalActs} />
            )}
            {scene.sceneType === "outcome_scorecard" && (
              <OutcomeScorecardScene scene={scene} actCode={act.code} totalActs={totalActs} />
            )}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
