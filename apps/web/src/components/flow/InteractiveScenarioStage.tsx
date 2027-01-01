import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Globe,
  Layers,
  Loader2,
  MonitorSmartphone,
  Pause,
  Play,
  Radio,
  Repeat,
  RotateCcw,
  Server,
  Shield,
  ShieldAlert,
  SkipBack,
  SkipForward,
  Sparkles,
  Ticket,
  Zap,
} from "lucide-react";
import {
  deriveEngineeringBlueprint,
  type BlueprintActor,
  type BlueprintInteraction,
  type BlueprintInteractionKind,
  type BlueprintScenario,
  type BlueprintScenarioCategory,
  type Feature,
} from "@prism/core";

interface InteractiveScenarioStageProps {
  feature: Feature;
  onJumpToBlueprintNode?: (nodeId: string) => void;
}

const SPEED_OPTIONS = [0.5, 1, 1.5, 2] as const;

const SCENARIO_TONE: Record<BlueprintScenarioCategory, string> = {
  happy: "#10b981",
  edge_case: "#3b82f6",
  rate_or_lock: "#f59e0b",
  failure_recovery: "#ef4444",
};

const INTERACTION_STYLE: Record<
  BlueprintInteractionKind,
  { label: string; color: string; dashed?: string }
> = {
  sync_call: { label: "同步调用", color: "#3b82f6" },
  sync_response: { label: "同步返回", color: "#10b981", dashed: "7 5" },
  async_event: { label: "异步推送", color: "#14b8a6", dashed: "4 4" },
  storage_read: { label: "缓存读取", color: "#f59e0b" },
  storage_write: { label: "原子写入", color: "#f59e0b" },
  compensation: { label: "拦截/补偿", color: "#ef4444", dashed: "6 4" },
  ui_feedback: { label: "界面反馈", color: "#10b981" },
};

interface StagePoint {
  x: number;
  y: number;
}

/**
 * Compute deterministic 2D architectural positions inside the middle SVG stage (viewBox 640 x 400)
 * based on actor roles so the topology always reflects real system boundaries.
 */
function computeTopologyLayout(actors: BlueprintActor[]): Map<string, StagePoint> {
  const pos = new Map<string, StagePoint>();
  const buckets: Record<string, BlueprintActor[]> = {
    client: [],
    gateway: [],
    external: [],
    core: [],
    storage: [],
  };

  for (const a of actors) {
    if (a.kind === "client_ui") buckets.client.push(a);
    else if (a.kind === "gateway") buckets.gateway.push(a);
    else if (a.kind === "external_system") buckets.external.push(a);
    else if (a.kind === "datastore" || a.kind === "mq") buckets.storage.push(a);
    else buckets.core.push(a);
  }

  // Client anchor on left edge (connects cleanly to the live Client Simulator panel)
  buckets.client.forEach((a, i) => {
    const y = buckets.client.length === 1 ? 205 : 130 + i * 150;
    pos.set(a.id, { x: 78, y });
  });

  // Gateway in left-middle
  buckets.gateway.forEach((a, i) => {
    const y = buckets.gateway.length === 1 ? 205 : 130 + i * 150;
    pos.set(a.id, { x: 224, y });
  });

  // External dependencies perched cleanly along top lane
  buckets.external.forEach((a, i) => {
    const x = buckets.external.length === 1 ? 378 : 300 + i * 150;
    pos.set(a.id, { x, y: 66 });
  });

  // Core services in dead center
  buckets.core.forEach((a, i) => {
    const y =
      buckets.external.length > 0
        ? buckets.core.length === 1
          ? 220
          : 175 + i * 110
        : buckets.core.length === 1
          ? 205
          : 130 + i * 145;
    pos.set(a.id, { x: 378, y });
  });

  // Datastore & MQ stacked cleanly on right column
  buckets.storage.forEach((a, i) => {
    const count = buckets.storage.length;
    const y = count === 1 ? 205 : count === 2 ? (i === 0 ? 122 : 292) : 95 + i * 110;
    pos.set(a.id, { x: 552, y });
  });

  return pos;
}

function getBezierGeometry(from: StagePoint, to: StagePoint, curveOffset: number) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const cx = (from.x + to.x) / 2 + nx * curveOffset;
  const cy = (from.y + to.y) / 2 + ny * curveOffset;
  const d = `M ${from.x} ${from.y} Q ${cx} ${cy} ${to.x} ${to.y}`;
  return { d, cx, cy };
}

function sampleQuadraticBezier(
  from: StagePoint,
  ctrl: StagePoint,
  to: StagePoint,
  t: number,
): StagePoint {
  const u = 1 - t;
  return {
    x: u * u * from.x + 2 * u * t * ctrl.x + t * t * to.x,
    y: u * u * from.y + 2 * u * t * ctrl.y + t * t * to.y,
  };
}

function renderActorBadgeIcon(kind: BlueprintActor["kind"]) {
  switch (kind) {
    case "client_ui":
      return <MonitorSmartphone className="w-3.5 h-3.5" />;
    case "gateway":
      return <Shield className="w-3.5 h-3.5" />;
    case "core_service":
      return <Server className="w-3.5 h-3.5" />;
    case "external_system":
      return <Globe className="w-3.5 h-3.5" />;
    case "datastore":
      return <Database className="w-3.5 h-3.5" />;
    case "mq":
      return <Radio className="w-3.5 h-3.5" />;
  }
}

interface TelemetrySnapshot {
  clientPhase:
    | "idle"
    | "clicking"
    | "loading"
    | "success_200"
    | "replay_200"
    | "rate_429"
    | "soldout_409"
    | "retry_503";
  walletBadge: number;
  stockValue: number | null;
  stockDelta: "none" | "dec" | "restored" | "zero";
  claimedUsers: string[];
  idemStatus: "idle" | "miss" | "hit" | "cached";
  mysqlState: "idle" | "writing" | "committed" | "timeout_rollback";
  kafkaDelivered: boolean;
  gatewayStatus: "idle" | "pass" | "blocked_429" | "idem_hit";
}

function deriveCouponTelemetry(
  scenario: BlueprintScenario | undefined,
  stepIdx: number,
  activeIx: BlueprintInteraction | undefined,
  localProgress: number,
): TelemetrySnapshot {
  const scId = scenario?.id ?? "";
  const ixId = activeIx?.id ?? "";
  const passed = (targetId: string) => {
    const ids = scenario?.interactionIds ?? [];
    const targetPos = ids.indexOf(targetId);
    if (targetPos < 0) return false;
    return stepIdx > targetPos || (stepIdx === targetPos && localProgress >= 0.55);
  };

  if (scId === "sc_s1") {
    return {
      clientPhase: passed("ix_7")
        ? "success_200"
        : stepIdx === 0 && localProgress < 0.35
          ? "clicking"
          : "loading",
      walletBadge: passed("ix_8") ? 1 : 0,
      stockValue: passed("ix_5") ? 99 : 100,
      stockDelta: passed("ix_5") ? "dec" : "none",
      claimedUsers: passed("ix_5") ? ["usr_88241"] : [],
      idemStatus: passed("ix_7") ? "cached" : passed("ix_2") ? "miss" : "idle",
      mysqlState: passed("ix_6")
        ? "committed"
        : ixId === "ix_6"
          ? "writing"
          : "idle",
      kafkaDelivered: passed("ix_8"),
      gatewayStatus: passed("ix_2") ? "pass" : "idle",
    };
  }

  if (scId === "sc_s2") {
    return {
      clientPhase: passed("ix_idem_hit")
        ? "replay_200"
        : stepIdx === 0 && localProgress < 0.35
          ? "clicking"
          : "loading",
      walletBadge: 1,
      stockValue: 99,
      stockDelta: "none",
      claimedUsers: ["usr_88241"],
      idemStatus: passed("ix_2") ? "hit" : "cached",
      mysqlState: "committed",
      kafkaDelivered: true,
      gatewayStatus: passed("ix_2") ? "idem_hit" : "idle",
    };
  }

  if (scId === "sc_e1") {
    return {
      clientPhase: passed("ix_fb_429")
        ? "rate_429"
        : stepIdx === 0 && localProgress < 0.45
          ? "clicking"
          : "loading",
      walletBadge: 0,
      stockValue: 100,
      stockDelta: "none",
      claimedUsers: [],
      idemStatus: "idle",
      mysqlState: "idle",
      kafkaDelivered: false,
      gatewayStatus: passed("ix_2") || ixId === "ix_fb_429" ? "blocked_429" : "idle",
    };
  }

  if (scId === "sc_e2") {
    return {
      clientPhase: passed("ix_fb_409")
        ? "soldout_409"
        : stepIdx === 0 && localProgress < 0.35
          ? "clicking"
          : "loading",
      walletBadge: 0,
      stockValue: 0,
      stockDelta: "zero",
      claimedUsers: ["usr_10001", "...", "usr_99812"],
      idemStatus: passed("ix_2") ? "miss" : "idle",
      mysqlState: "idle",
      kafkaDelivered: false,
      gatewayStatus: passed("ix_2") ? "pass" : "idle",
    };
  }

  if (scId === "sc_c1") {
    const rolledBack = passed("ix_comp_rollback");
    const deducted = passed("ix_5");
    return {
      clientPhase: rolledBack
        ? "retry_503"
        : stepIdx === 0 && localProgress < 0.35
          ? "clicking"
          : "loading",
      walletBadge: 0,
      stockValue: rolledBack ? 100 : deducted ? 99 : 100,
      stockDelta: rolledBack ? "restored" : deducted ? "dec" : "none",
      claimedUsers: rolledBack ? [] : deducted ? ["usr_88241"] : [],
      idemStatus: passed("ix_2") ? "miss" : "idle",
      mysqlState:
        passed("ix_6") || ixId === "ix_comp_rollback"
          ? "timeout_rollback"
          : ixId === "ix_6"
            ? "writing"
            : "idle",
      kafkaDelivered: false,
      gatewayStatus: passed("ix_2") ? "pass" : "idle",
    };
  }

  return {
    clientPhase:
      stepIdx === 0 && localProgress < 0.3
        ? "clicking"
        : stepIdx >= Math.max(0, (scenario?.interactionIds.length ?? 1) - 1) && localProgress > 0.6
          ? scenario?.category === "happy"
            ? "success_200"
            : "soldout_409"
          : "loading",
    walletBadge: 0,
    stockValue: null,
    stockDelta: "none",
    claimedUsers: [],
    idemStatus: "idle",
    mysqlState: "idle",
    kafkaDelivered: false,
    gatewayStatus: "idle",
  };
}

export function InteractiveScenarioStage({
  feature,
  onJumpToBlueprintNode,
}: InteractiveScenarioStageProps) {
  const blueprint = useMemo(
    () => deriveEngineeringBlueprint(feature.spec),
    [feature.spec],
  );
  const isCouponDemo = useMemo(
    () => blueprint.scenarios.some((s) => s.id === "sc_c1" && s.code === "C1"),
    [blueprint.scenarios],
  );

  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    blueprint.scenarios[0]?.id ?? "",
  );
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState<(typeof SPEED_OPTIONS)[number]>(1);
  const [loop, setLoop] = useState(true);
  const [playheadMs, setPlayheadMs] = useState(0);
  const [selectedActorId, setSelectedActorId] = useState<string | null>(null);
  const timelineRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSelectedScenarioId(blueprint.scenarios[0]?.id ?? "");
    setPlayheadMs(0);
    setIsPlaying(true);
    setSelectedActorId(null);
  }, [feature.id, blueprint]);

  const activeScenario = useMemo(
    () =>
      blueprint.scenarios.find((s) => s.id === selectedScenarioId) ??
      blueprint.scenarios[0],
    [blueprint.scenarios, selectedScenarioId],
  );

  const interactionMap = useMemo(
    () => new Map(blueprint.interactions.map((ix) => [ix.id, ix])),
    [blueprint.interactions],
  );

  const actorMap = useMemo(
    () => new Map(blueprint.actors.map((a) => [a.id, a])),
    [blueprint.actors],
  );

  const scenarioSteps = useMemo(() => {
    const ids = activeScenario?.interactionIds ?? [];
    const list = ids
      .map((id) => interactionMap.get(id))
      .filter((x): x is BlueprintInteraction => Boolean(x));
    return list.length > 0 ? list : blueprint.interactions.slice(0, 6);
  }, [activeScenario, interactionMap, blueprint.interactions]);

  const stepSegments = useMemo(() => {
    let cursor = 0;
    return scenarioSteps.map((ix, index) => {
      const durationMs = ix.kind === "compensation" ? 2600 : 2100;
      const seg = { ix, index, startMs: cursor, endMs: cursor + durationMs, durationMs };
      cursor += durationMs;
      return seg;
    });
  }, [scenarioSteps]);

  const totalDurationMs = useMemo(
    () => Math.max(1000, stepSegments.reduce((sum, s) => sum + s.durationMs, 0)),
    [stepSegments],
  );

  // 60fps animation clock
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (nowTs: number) => {
      const dt = (nowTs - lastTs) * speed;
      lastTs = nowTs;
      setPlayheadMs((prev) => {
        const next = prev + dt;
        if (next >= totalDurationMs) {
          if (loop) return 0;
          setIsPlaying(false);
          return totalDurationMs;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, speed, loop, totalDurationMs]);

  const activeSeg = useMemo(() => {
    return (
      stepSegments.find((s) => playheadMs >= s.startMs && playheadMs < s.endMs) ??
      stepSegments[stepSegments.length - 1]
    );
  }, [stepSegments, playheadMs]);

  const activeStepIdx = activeSeg?.index ?? 0;
  const activeIx = activeSeg?.ix;
  const localProgress = activeSeg
    ? Math.max(0, Math.min(1, (playheadMs - activeSeg.startMs) / activeSeg.durationMs))
    : 0;

  // Smooth ease-in-out for the flying packet
  const easedPacketT =
    localProgress < 0.5
      ? 2 * localProgress * localProgress
      : 1 - Math.pow(-2 * localProgress + 2, 2) / 2;

  const jumpToStep = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(stepSegments.length - 1, idx));
      const target = stepSegments[clamped];
      if (target) setPlayheadMs(target.startMs + 60);
    },
    [stepSegments],
  );

  // Keyboard shortcuts: Space play/pause, Left/Right step
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setIsPlaying(false);
        jumpToStep(activeStepIdx + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setIsPlaying(false);
        jumpToStep(activeStepIdx - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeStepIdx, jumpToStep]);

  const nodePositions = useMemo(
    () => computeTopologyLayout(blueprint.actors),
    [blueprint.actors],
  );

  const telemetry = useMemo(
    () => deriveCouponTelemetry(activeScenario, activeStepIdx, activeIx, localProgress),
    [activeScenario, activeStepIdx, activeIx, localProgress],
  );

  const handleSelectScenario = (sc: BlueprintScenario) => {
    setSelectedScenarioId(sc.id);
    setPlayheadMs(0);
    setIsPlaying(true);
    setSelectedActorId(null);
  };

  const scrubTimeline = (clientX: number) => {
    const el = timelineRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    setPlayheadMs(ratio * totalDurationMs);
  };

  const activeStyle = activeIx
    ? INTERACTION_STYLE[activeIx.kind] ?? INTERACTION_STYLE.sync_call
    : INTERACTION_STYLE.sync_call;

  // Build deduplicated curve offsets for bidirectional edges between same actor pair
  const stepGeometries = useMemo(() => {
    const pairCounts = new Map<string, number>();
    return scenarioSteps.map((ix) => {
      const from = nodePositions.get(ix.fromActorId) ?? { x: 80, y: 200 };
      const to = nodePositions.get(ix.toActorId) ?? { x: 380, y: 200 };
      const pairKey = [ix.fromActorId, ix.toActorId].sort().join("--");
      const seen = pairCounts.get(pairKey) ?? 0;
      pairCounts.set(pairKey, seen + 1);
      const isReturn = to.x < from.x;
      const baseCurve = isReturn ? 54 : ix.kind === "async_event" ? 78 : -28;
      const offset = baseCurve + (seen > 0 ? (seen % 2 === 1 ? 36 : -36) : 0);
      const bezier = getBezierGeometry(from, to, offset);
      return { ix, from, to, bezier };
    });
  }, [scenarioSteps, nodePositions]);

  const activeGeom = stepGeometries[activeStepIdx];
  const packetPos = activeGeom
    ? sampleQuadraticBezier(
        activeGeom.from,
        { x: activeGeom.bezier.cx, y: activeGeom.bezier.cy },
        activeGeom.to,
        easedPacketT,
      )
    : null;

  const clientActor = blueprint.actors.find((a) => a.kind === "client_ui") ?? blueprint.actors[0];
  const selectedActor = selectedActorId ? actorMap.get(selectedActorId) ?? null : null;

  return (
    <div className="flex-1 flex flex-col overflow-hidden min-h-0">
      {/* Row 1: Scenario Storyboard Switcher */}
      <div
        className="shrink-0 border-b px-4 py-2 flex items-center justify-between gap-3"
        style={{ background: "var(--bg-surface)", borderColor: "var(--border)" }}
      >
        <div
          role="tablist"
          aria-label="动画剧本场景切换"
          className="flex items-center gap-1.5 overflow-x-auto min-w-0 py-0.5"
        >
          <span className="text-[11px] font-semibold text-ink-muted shrink-0 mr-1 whitespace-nowrap">
            演练剧本
          </span>
          {blueprint.scenarios.map((sc) => {
            const active = activeScenario?.id === sc.id;
            const tone = SCENARIO_TONE[sc.category] ?? "#3b82f6";
            return (
              <button
                key={sc.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectScenario(sc)}
                className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer whitespace-nowrap"
                style={{
                  background: active ? `color-mix(in srgb, ${tone} 16%, var(--bg-surface))` : "var(--bg-canvas)",
                  borderColor: active ? tone : "var(--border)",
                  color: active ? "var(--ink-primary)" : "var(--ink-secondary)",
                  fontWeight: active ? 600 : 500,
                }}
              >
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: tone }} />
                <span className="font-mono text-[10px] opacity-80">{sc.code}</span>
                <span>{sc.name}</span>
                {sc.expectedHttpStatus && (
                  <span
                    className="font-mono text-[10px] px-1 rounded"
                    style={{ background: `color-mix(in srgb, ${tone} 18%, transparent)`, color: tone }}
                  >
                    {sc.expectedHttpStatus}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="hidden lg:flex items-center gap-2 text-[11px] text-ink-muted shrink-0">
          <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
          <span>实景联动：左看 UI 反应 · 中看系统调用飞线 · 右看存储实时跳变</span>
        </div>
      </div>

      {/* Main 3-Zone Live Animation Stage */}
      <div className="flex-1 overflow-y-auto p-3.5 min-h-0">
        <div
          className="max-w-[1440px] mx-auto rounded-2xl border overflow-hidden shadow-xl flex flex-col"
          style={{
            background: "linear-gradient(155deg, #0b101d 0%, #101726 55%, #0d1320 100%)",
            borderColor: "rgba(148,163,184,0.22)",
            color: "#f1f5f9",
          }}
        >
          {/* Top Stage Caption Banner */}
          <div
            className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
            style={{ borderColor: "rgba(148,163,184,0.14)", background: "rgba(15,23,42,0.55)" }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-mono font-bold shrink-0"
                style={{
                  background: `${activeStyle.color}26`,
                  color: activeStyle.color,
                  border: `1px solid ${activeStyle.color}66`,
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{
                    background: activeStyle.color,
                    boxShadow: isPlaying ? `0 0 8px ${activeStyle.color}` : undefined,
                  }}
                />
                STEP {activeStepIdx + 1}/{scenarioSteps.length} · {activeStyle.label}
              </span>
              <span className="text-sm font-bold text-slate-50 truncate">
                {activeIx?.label ?? feature.title}
              </span>
            </div>

            <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400 shrink-0">
              {activeIx?.protocol && (
                <span className="px-2 py-0.5 rounded bg-slate-800/90 text-slate-200 border border-slate-700/70">
                  {activeIx.protocol}
                </span>
              )}
              {activeIx?.slaMs && (
                <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  SLA &lt;{activeIx.slaMs}ms
                </span>
              )}
              {activeIx?.relatedNodeId && onJumpToBlueprintNode && (
                <button
                  type="button"
                  onClick={() => onJumpToBlueprintNode(activeIx.relatedNodeId!)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 border border-blue-400/30 cursor-pointer"
                >
                  <Layers className="w-3 h-3" />
                  查完整契约
                </button>
              )}
            </div>
          </div>

          {/* 3-Column Live Stage Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[420px]">
            {/* ZONE 1 (LEFT · 3 cols): Live Client / Trigger UI Simulator */}
            <div
              className="lg:col-span-3 p-3.5 border-b lg:border-b-0 lg:border-r flex flex-col justify-between gap-3"
              style={{ borderColor: "rgba(148,163,184,0.14)", background: "rgba(9,13,24,0.55)" }}
            >
              <div>
                <div className="flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider text-slate-400 mb-2">
                  <span className="inline-flex items-center gap-1.5 text-sky-300 font-semibold">
                    <MonitorSmartphone className="w-3.5 h-3.5" />
                    客户端实景模拟
                  </span>
                  <span>{clientActor?.ownerRole ?? "UI"}</span>
                </div>

                {/* Realistic Mini Phone / Activity Card */}
                <div
                  className="rounded-xl border p-3 space-y-2.5 transition-all"
                  style={{
                    background: "rgba(15,23,42,0.92)",
                    borderColor:
                      telemetry.clientPhase === "success_200" || telemetry.clientPhase === "replay_200"
                        ? "rgba(16,185,129,0.55)"
                        : telemetry.clientPhase === "rate_429"
                          ? "rgba(245,158,11,0.55)"
                          : telemetry.clientPhase === "soldout_409" || telemetry.clientPhase === "retry_503"
                            ? "rgba(239,68,68,0.55)"
                            : "rgba(148,163,184,0.22)",
                  }}
                >
                  {/* App Header & Wallet Red Dot */}
                  <div className="flex items-center justify-between text-[10.5px] text-slate-300 border-b border-slate-800 pb-2">
                    <span className="font-semibold truncate">{clientActor?.name ?? "活动页"}</span>
                    <span className="relative inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">
                      <Ticket className="w-3 h-3 text-amber-300" />
                      <span>卡包</span>
                      {telemetry.walletBadge > 0 && (
                        <span
                          className="px-1 rounded-full text-[9px] font-bold text-white animate-pulse"
                          style={{ background: "#ef4444" }}
                        >
                          +{telemetry.walletBadge}
                        </span>
                      )}
                    </span>
                  </div>

                  {/* Coupon Offer Visual */}
                  <div className="rounded-lg p-2.5 bg-gradient-to-br from-blue-600/20 to-indigo-600/10 border border-blue-400/25">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">
                        {isCouponDemo ? "双十一 ¥50 满减神券" : feature.title.slice(0, 14)}
                      </span>
                      <span className="text-[10px] font-mono text-sky-300">
                        {isCouponDemo ? "限领 1 张" : feature.reqCode ?? "P0"}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 mt-1 truncate">
                      Key: idem_9f2a4c
                      {activeScenario?.id === "sc_s2" && (
                        <span className="ml-1 text-sky-300">(复用重放)</span>
                      )}
                    </div>
                  </div>

                  {/* Dynamic Action Button State */}
                  <div className="pt-0.5">
                    {telemetry.clientPhase === "clicking" && (
                      <div className="w-full py-2 px-3 rounded-lg bg-blue-500 text-white text-xs font-bold text-center shadow-lg shadow-blue-500/30 ring-2 ring-blue-300/60">
                        {activeScenario?.id === "sc_e1"
                          ? "⚡ 高频连点中 (6 req/s)..."
                          : "👆 点击「立即抢券」"}
                      </div>
                    )}
                    {telemetry.clientPhase === "loading" && (
                      <div className="w-full py-2 px-3 rounded-lg bg-blue-600/50 text-blue-100 text-xs font-semibold flex items-center justify-center gap-1.5 border border-blue-400/40">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>抢券中 (按钮防连点锁)</span>
                      </div>
                    )}
                    {(telemetry.clientPhase === "success_200" ||
                      telemetry.clientPhase === "replay_200") && (
                      <div className="space-y-1.5">
                        <div className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-semibold text-center">
                          ✓ 已领取 · 去卡包使用
                        </div>
                        <div className="rounded-lg bg-emerald-950/60 border border-emerald-500/40 p-2 text-[10.5px] space-y-0.5">
                          <div className="text-emerald-300 font-semibold flex items-center justify-between">
                            <span>
                              {telemetry.clientPhase === "replay_200"
                                ? "200 幂等命中 · 复用原券"
                                : "200 领券成功弹窗"}
                            </span>
                          </div>
                          <div className="font-mono text-white text-xs">券码：D11-50-X9K2</div>
                        </div>
                      </div>
                    )}
                    {telemetry.clientPhase === "rate_429" && (
                      <div className="space-y-1.5">
                        <div className="w-full py-1.5 px-2.5 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-semibold text-center">
                          ⏳ 冷却倒计时 2s (禁止重试风暴)
                        </div>
                        <div className="text-[10.5px] text-amber-300 bg-amber-950/50 border border-amber-500/30 rounded p-1.5">
                          429 Toast：参与人数过多，2 秒后再试
                        </div>
                      </div>
                    )}
                    {telemetry.clientPhase === "soldout_409" && (
                      <div className="space-y-1.5">
                        <div className="w-full py-1.5 px-2.5 rounded-lg bg-slate-800 border border-slate-600 text-slate-400 text-xs font-semibold text-center">
                          已抢光 (终态置灰)
                        </div>
                        <div className="text-[10.5px] text-rose-300 bg-rose-950/50 border border-rose-500/30 rounded p-1.5">
                          409：本场库存已耗尽，停止发起请求
                        </div>
                      </div>
                    )}
                    {telemetry.clientPhase === "retry_503" && (
                      <div className="space-y-1.5">
                        <div className="w-full py-1.5 px-2.5 rounded-lg bg-rose-500/20 border border-rose-400/50 text-rose-200 text-xs font-semibold text-center">
                          🔄 系统繁忙 · 点击安全重试
                        </div>
                        <div className="text-[10.5px] text-rose-200 bg-rose-950/50 border border-rose-500/30 rounded p-1.5">
                          503：后端已回补库存，保留原 Idempotency-Key 重试
                        </div>
                      </div>
                    )}
                    {telemetry.clientPhase === "idle" && (
                      <div className="w-full py-2 px-3 rounded-lg bg-blue-600 text-white text-xs font-semibold text-center">
                        立即抢券
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Active Scenario Precondition Card */}
              {activeScenario && (
                <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-2.5 text-[11px] space-y-1">
                  <div className="text-[10px] font-mono uppercase text-slate-400">
                    剧本前置条件 ({activeScenario.code})
                  </div>
                  <ul className="m-0 pl-3.5 space-y-0.5 text-slate-300">
                    {activeScenario.preconditions.map((p, idx) => (
                      <li key={idx}>{p}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* ZONE 2 (CENTER · 6 cols): Live Architectural Topology + Flying Data Packet */}
            <div className="lg:col-span-6 relative p-3 flex flex-col justify-between overflow-hidden">
              {/* Subtle engineering grid background */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    "radial-gradient(rgba(148,163,184,0.35) 1px, transparent 1px)",
                  backgroundSize: "24px 24px",
                }}
              />

              {/* SVG Vector Layer + Interactive Positioned Actor Nodes */}
              <div className="relative w-full aspect-[16/10] min-h-[320px]">
                <svg
                  viewBox="0 0 640 400"
                  className="absolute inset-0 w-full h-full overflow-visible"
                  aria-label="系统架构实时调用与数据包飞行画布"
                >
                  <defs>
                    {Object.entries(INTERACTION_STYLE).map(([key, st]) => (
                      <marker
                        key={key}
                        id={`arrow-${key}`}
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto-start-reverse"
                      >
                        <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={st.color} />
                      </marker>
                    ))}
                    <filter id="packet-glow" x="-40%" y="-40%" width="180%" height="180%">
                      <feGaussianBlur stdDeviation="4" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  {/* Scenario Edges */}
                  {stepGeometries.map(({ ix, bezier }, idx) => {
                    const st = INTERACTION_STYLE[ix.kind] ?? INTERACTION_STYLE.sync_call;
                    const isCurrent = idx === activeStepIdx;
                    const isDone = idx < activeStepIdx;
                    return (
                      <g key={`${ix.id}-${idx}`}>
                        <path
                          d={bezier.d}
                          fill="none"
                          stroke={st.color}
                          strokeWidth={isCurrent ? 3 : isDone ? 2 : 1.5}
                          strokeDasharray={st.dashed}
                          opacity={isCurrent ? 0.95 : isDone ? 0.55 : 0.18}
                          markerEnd={`url(#arrow-${ix.kind})`}
                        />
                        {isCurrent && (
                          <path
                            d={bezier.d}
                            fill="none"
                            stroke={st.color}
                            strokeWidth={7}
                            opacity={0.18}
                          />
                        )}
                      </g>
                    );
                  })}

                  {/* Flying Packet Beacon along active Bezier path */}
                  {packetPos && activeIx && (
                    <g transform={`translate(${packetPos.x}, ${packetPos.y})`}>
                      <circle
                        r={12}
                        fill={activeStyle.color}
                        opacity={0.28}
                        filter="url(#packet-glow)"
                      />
                      <circle
                        r={6}
                        fill="#ffffff"
                        stroke={activeStyle.color}
                        strokeWidth={2.5}
                      />
                    </g>
                  )}
                </svg>

                {/* Crisp HTML Actor Cards pinned to SVG coordinates */}
                {blueprint.actors.map((actor) => {
                  const pt = nodePositions.get(actor.id);
                  if (!pt) return null;
                  const isSource = activeIx?.fromActorId === actor.id;
                  const isTarget = activeIx?.toActorId === actor.id;
                  const isHot = isSource || isTarget;
                  const isExternal = actor.ownership === "external_dep";
                  const isRedAlert =
                    (actor.kind === "gateway" && telemetry.gatewayStatus === "blocked_429") ||
                    (actor.kind === "mq" && telemetry.mysqlState === "timeout_rollback") ||
                    (isTarget && activeIx?.kind === "compensation");

                  const borderColor = isRedAlert
                    ? "#ef4444"
                    : isHot
                      ? activeStyle.color
                      : isExternal
                        ? "rgba(148,163,184,0.35)"
                        : "rgba(148,163,184,0.25)";

                  return (
                    <button
                      key={actor.id}
                      type="button"
                      onClick={() =>
                        setSelectedActorId((prev) => (prev === actor.id ? null : actor.id))
                      }
                      style={{
                        left: `${(pt.x / 640) * 100}%`,
                        top: `${(pt.y / 400) * 100}%`,
                        transform: "translate(-50%, -50%)",
                        borderColor,
                        borderStyle: isExternal ? "dashed" : "solid",
                        background: isRedAlert
                          ? "rgba(127,29,29,0.88)"
                          : isHot
                            ? "rgba(30,41,59,0.96)"
                            : "rgba(15,23,42,0.88)",
                        boxShadow: isHot
                          ? `0 0 0 2px ${borderColor}55, 0 10px 24px -8px rgba(0,0,0,0.6)`
                          : "0 6px 16px -8px rgba(0,0,0,0.5)",
                      }}
                      className="absolute z-10 w-[134px] rounded-xl border px-2.5 py-2 text-left transition-all cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1 text-[9.5px] font-mono">
                        <span
                          className="inline-flex items-center gap-1"
                          style={{ color: isRedAlert ? "#fca5a5" : isHot ? activeStyle.color : "#94a3b8" }}
                        >
                          {renderActorBadgeIcon(actor.kind)}
                          <span>
                            {isExternal
                              ? "外部依赖"
                              : actor.ownership === "shared_infra"
                                ? "基础设施"
                                : "本需求"}
                          </span>
                        </span>
                        {isSource && (
                          <span className="px-1 rounded bg-sky-500/20 text-sky-300 font-bold">
                            发
                          </span>
                        )}
                        {isTarget && (
                          <span
                            className="px-1 rounded font-bold"
                            style={{
                              background: `${activeStyle.color}28`,
                              color: isRedAlert ? "#fca5a5" : activeStyle.color,
                            }}
                          >
                            收
                          </span>
                        )}
                      </div>
                      <div className="text-[11.5px] font-bold text-slate-50 truncate mt-0.5">
                        {actor.name}
                      </div>
                      {actor.techStack && (
                        <div className="text-[9.5px] font-mono text-slate-400 truncate">
                          {actor.techStack}
                        </div>
                      )}
                    </button>
                  );
                })}

                {/* Floating Crisp Packet Data Label tracking the flying beacon */}
                {packetPos && activeIx && (
                  <div
                    className="pointer-events-none absolute z-20 px-2.5 py-1 rounded-lg border text-[10.5px] font-mono font-semibold shadow-xl whitespace-nowrap"
                    style={{
                      left: `${Math.max(14, Math.min(86, (packetPos.x / 640) * 100))}%`,
                      top: `${Math.max(10, Math.min(86, ((packetPos.y - 26) / 400) * 100))}%`,
                      transform: "translate(-50%, -100%)",
                      background: "rgba(9,13,24,0.94)",
                      borderColor: activeStyle.color,
                      color: "#f8fafc",
                    }}
                  >
                    <span style={{ color: activeStyle.color }}>[{activeIx.seq}]</span>{" "}
                    {activeIx.endpoint || activeIx.label.slice(0, 22)}
                  </div>
                )}
              </div>

              {/* Bottom Narration Strip inside Center Stage (full wrapping, never clipped) */}
              <div
                className="mt-2 rounded-xl border px-3.5 py-2.5 text-xs space-y-1"
                style={{
                  background: "rgba(15,23,42,0.85)",
                  borderColor: `${activeStyle.color}55`,
                }}
              >
                {selectedActor ? (
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sky-300">
                        系统职责：{selectedActor.name}（{selectedActor.techStack ?? selectedActor.kind}）
                      </div>
                      <p className="text-slate-300 m-0 mt-0.5 leading-relaxed">
                        {selectedActor.summary}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedActorId(null)}
                      className="text-[11px] text-slate-400 hover:text-white cursor-pointer shrink-0"
                    >
                      返回解说
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">
                        {actorMap.get(activeIx?.fromActorId ?? "")?.name} →{" "}
                        {actorMap.get(activeIx?.toActorId ?? "")?.name}
                      </span>
                      {activeIx?.endpoint && (
                        <code className="text-[11px] font-mono text-sky-300">
                          {activeIx.endpoint}
                        </code>
                      )}
                    </div>
                    <p className="text-slate-300 m-0 leading-relaxed">
                      {activeIx?.summary || activeScenario?.expectedOutcome}
                    </p>
                    {activeIx?.failureHandling && (
                      <div className="text-[11px] text-amber-300 flex items-start gap-1.5 pt-0.5">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>兜底：{activeIx.failureHandling}</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* ZONE 3 (RIGHT · 3 cols): Real-time Data & Storage State Telemetry */}
            <div
              className="lg:col-span-3 p-3.5 border-t lg:border-t-0 lg:border-l flex flex-col gap-3"
              style={{ borderColor: "rgba(148,163,184,0.14)", background: "rgba(9,13,24,0.55)" }}
            >
              <div className="flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider text-slate-400">
                <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
                  <Database className="w-3.5 h-3.5" />
                  实时数据与存储状态
                </span>
                <span>LIVE</span>
              </div>

              {isCouponDemo ? (
                <>
                  {/* Redis Live Card */}
                  <div
                    className="rounded-xl border p-2.5 space-y-2 transition-all"
                    style={{
                      background: "rgba(15,23,42,0.92)",
                      borderColor:
                        telemetry.stockDelta === "restored"
                          ? "rgba(239,68,68,0.65)"
                          : telemetry.stockDelta === "dec"
                            ? "rgba(16,185,129,0.55)"
                            : "rgba(148,163,184,0.22)",
                    }}
                  >
                    <div className="flex items-center justify-between text-[10.5px] font-mono">
                      <span className="text-amber-300 font-semibold">REDIS CLUSTER</span>
                      <span className="text-slate-400">Lua 原子域</span>
                    </div>

                    <div className="flex items-end justify-between rounded-lg bg-slate-950/70 px-2.5 py-2 border border-slate-800">
                      <div>
                        <div className="text-[10px] font-mono text-slate-400">
                          coupon:stock
                        </div>
                        <div className="text-2xl font-mono font-bold tabular-nums text-white leading-tight">
                          {telemetry.stockValue}
                        </div>
                      </div>
                      <div className="text-right">
                        {telemetry.stockDelta === "dec" && (
                          <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono font-bold">
                            DECR -1 ✓
                          </span>
                        )}
                        {telemetry.stockDelta === "restored" && (
                          <span className="inline-block px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200 text-[10px] font-mono font-bold animate-pulse">
                            补偿回补 +1 ↩
                          </span>
                        )}
                        {telemetry.stockDelta === "zero" && (
                          <span className="inline-block px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-mono font-bold">
                            ZERO OVERSELL
                          </span>
                        )}
                        {telemetry.stockDelta === "none" && (
                          <span className="text-[10px] font-mono text-slate-500">未变动</span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1 text-[10.5px] font-mono">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">claimed Set</span>
                        <span className="text-slate-200 truncate">
                          {telemetry.claimedUsers.length > 0
                            ? `[${telemetry.claimedUsers.join(", ")}]`
                            : "[]"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">idem 30s 缓存</span>
                        <span
                          className={
                            telemetry.idemStatus === "hit"
                              ? "text-sky-300 font-bold"
                              : telemetry.idemStatus === "cached"
                                ? "text-emerald-300"
                                : "text-slate-400"
                          }
                        >
                          {telemetry.idemStatus === "hit"
                            ? "HIT · 直接复用"
                            : telemetry.idemStatus === "cached"
                              ? "SET (TTL 30s)"
                              : telemetry.idemStatus === "miss"
                                ? "MISS · 放行"
                                : "待查询"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* MySQL & Kafka Live Card */}
                  <div
                    className="rounded-xl border p-2.5 space-y-2 transition-all"
                    style={{
                      background: "rgba(15,23,42,0.92)",
                      borderColor:
                        telemetry.mysqlState === "timeout_rollback"
                          ? "rgba(239,68,68,0.65)"
                          : telemetry.mysqlState === "committed"
                            ? "rgba(16,185,129,0.5)"
                            : "rgba(148,163,184,0.22)",
                    }}
                  >
                    <div className="flex items-center justify-between text-[10.5px] font-mono">
                      <span className="text-emerald-300 font-semibold">MYSQL + KAFKA</span>
                      <span className="text-slate-400">持久化落点</span>
                    </div>

                    <div className="rounded-lg bg-slate-950/70 p-2 border border-slate-800 space-y-1 text-[10.5px] font-mono">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">coupon_ledger</span>
                        {telemetry.mysqlState === "committed" && (
                          <span className="text-emerald-300 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> COMMIT
                          </span>
                        )}
                        {telemetry.mysqlState === "writing" && (
                          <span className="text-amber-300 inline-flex items-center gap-1">
                            <Loader2 className="w-3 h-3 animate-spin" /> TX...
                          </span>
                        )}
                        {telemetry.mysqlState === "timeout_rollback" && (
                          <span className="text-rose-400 inline-flex items-center gap-1 font-bold">
                            <AlertTriangle className="w-3 h-3" /> 超时回滚!
                          </span>
                        )}
                        {telemetry.mysqlState === "idle" && (
                          <span className="text-slate-500">未写入</span>
                        )}
                      </div>
                      {telemetry.mysqlState === "committed" && (
                        <div className="text-[10px] text-emerald-200 bg-emerald-950/50 rounded px-1.5 py-1">
                          rcp_770192 · D11-50-X9K2 · ISSUED
                        </div>
                      )}
                      {telemetry.mysqlState === "timeout_rollback" && (
                        <div className="text-[10px] text-rose-200 bg-rose-950/50 rounded px-1.5 py-1">
                          事务失败 → 触发 C1 rollback_coupon.lua
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-[10.5px] font-mono px-1">
                      <span className="text-slate-400">kafka://coupon.claimed</span>
                      <span
                        className={
                          telemetry.kafkaDelivered ? "text-teal-300 font-bold" : "text-slate-500"
                        }
                      >
                        {telemetry.kafkaDelivered ? "已广播 (+1) ✓" : "待投递"}
                      </span>
                    </div>
                  </div>
                </>
              ) : null}

              {/* Universal Live Packet Field Diffs (works for ANY feature!) */}
              {activeIx && (activeIx.dataIn.length > 0 || activeIx.dataOut.length > 0) && (
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2.5 space-y-1.5 text-[10.5px]">
                  <div className="font-mono text-[10px] uppercase text-slate-400 flex items-center gap-1">
                    <Zap className="w-3 h-3 text-sky-400" />
                    当前飞行数据包字段
                  </div>
                  <div className="space-y-1 font-mono">
                    {activeIx.dataIn.slice(0, 3).map((d, i) => (
                      <div key={`in-${i}`} className="flex items-center justify-between gap-2">
                        <span className="text-slate-400 truncate">入 {d.field}</span>
                        <span className="text-slate-200 truncate">{d.example ?? d.type}</span>
                      </div>
                    ))}
                    {activeIx.dataOut.slice(0, 3).map((d, i) => (
                      <div key={`out-${i}`} className="flex items-center justify-between gap-2">
                        <span className="text-emerald-300 truncate">出 {d.field}</span>
                        <span className="text-emerald-100 truncate">{d.example ?? d.type}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Cinema Segmented Timeline & Playback Controls */}
          <div
            className="px-4 py-3 border-t space-y-2.5"
            style={{ borderColor: "rgba(148,163,184,0.16)", background: "rgba(9,13,24,0.85)" }}
          >
            {/* Segmented Step Progress Bar */}
            <div
              ref={timelineRef}
              onClick={(e) => scrubTimeline(e.clientX)}
              className="flex items-center gap-1 cursor-pointer select-none"
              role="slider"
              aria-label="实景动画播放进度"
              aria-valuemin={0}
              aria-valuemax={Math.round(totalDurationMs / 1000)}
              aria-valuenow={Math.round(playheadMs / 1000)}
              tabIndex={0}
            >
              {stepSegments.map((seg) => {
                const st = INTERACTION_STYLE[seg.ix.kind] ?? INTERACTION_STYLE.sync_call;
                const fillRatio =
                  playheadMs >= seg.endMs
                    ? 1
                    : playheadMs <= seg.startMs
                      ? 0
                      : (playheadMs - seg.startMs) / seg.durationMs;
                const isCurrent = seg.index === activeStepIdx;
                return (
                  <div
                    key={seg.ix.id}
                    style={{ flex: seg.durationMs }}
                    title={`[${seg.ix.seq}] ${seg.ix.label}`}
                    className="group space-y-1 min-w-0"
                  >
                    <div
                      className="h-2 rounded-full overflow-hidden transition-all"
                      style={{
                        background: "rgba(148,163,184,0.22)",
                        boxShadow: isCurrent ? `0 0 0 1px ${st.color}` : undefined,
                      }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${fillRatio * 100}%`,
                          background: st.color,
                        }}
                      />
                    </div>
                    <div
                      className="text-[10px] truncate px-0.5 font-mono"
                      style={{ color: isCurrent ? "#f8fafc" : "#94a3b8" }}
                    >
                      {seg.ix.seq}. {seg.ix.label}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Playback Transport Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (playheadMs >= totalDurationMs - 50) setPlayheadMs(0);
                    setIsPlaying((p) => !p);
                  }}
                  aria-label={isPlaying ? "暂停动画" : "播放动画"}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-white cursor-pointer"
                  style={{ background: "#2563eb" }}
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlaying ? "暂停" : "播放"}</span>
                </button>

                <button
                  type="button"
                  aria-label="上一步"
                  onClick={() => {
                    setIsPlaying(false);
                    jumpToStep(activeStepIdx - 1);
                  }}
                  className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 cursor-pointer"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  aria-label="下一步"
                  onClick={() => {
                    setIsPlaying(false);
                    jumpToStep(activeStepIdx + 1);
                  }}
                  className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  aria-label="从头重播"
                  onClick={() => {
                    setPlayheadMs(0);
                    setIsPlaying(true);
                  }}
                  className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setLoop((v) => !v)}
                  aria-pressed={loop}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] cursor-pointer border"
                  style={{
                    background: loop ? "rgba(59,130,246,0.18)" : "transparent",
                    borderColor: loop ? "rgba(59,130,246,0.5)" : "rgba(148,163,184,0.22)",
                    color: loop ? "#93c5fd" : "#94a3b8",
                  }}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  <span>循环</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-slate-400 tabular-nums inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {(playheadMs / 1000).toFixed(1)}s / {(totalDurationMs / 1000).toFixed(1)}s
                </span>
                <div className="inline-flex rounded-lg border border-slate-700/80 overflow-hidden">
                  {SPEED_OPTIONS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSpeed(sp)}
                      className="px-2 py-1 font-mono text-[11px] cursor-pointer"
                      style={{
                        background: speed === sp ? "#2563eb" : "transparent",
                        color: speed === sp ? "#ffffff" : "#94a3b8",
                      }}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
                <span className="hidden md:inline text-[10.5px] font-mono text-slate-500">
                  Space 播放/暂停 · ←/→ 单步定格 · 点击系统节点看职责
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
