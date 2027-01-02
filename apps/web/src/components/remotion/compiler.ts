import {
  deriveEngineeringBlueprint,
  type Feature,
  type StoryboardScene,
  type StoryboardTone,
} from "@prism/core";
import { SCENE_DEFAULT_COLOR, TRANSITION_FRAMES } from "./tokens";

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
 * Universal intelligent compiler: turns ANY FeatureSpec without an explicit storyboard
 * into a unified cinematic Storyboard using the locked 7 scene primitives,
 * automatically emitting `state_machine` and `data_lineage` acts when the spec has them.
 */
export function resolveExplainerStoryboard(
  feature: Feature,
  override?: StoryboardScene[] | null,
): StoryboardScene[] {
  if (override && override.length > 0) {
    return override;
  }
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
  const primarySm = bp.stateMachines[0];
  const richInteraction = bp.interactions.find(
    (ix) => ix.dataIn.length > 0 || ix.dataOut.length > 0,
  );

  const scenes: StoryboardScene[] = [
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
      durationInFrames: 175,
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
  ];

  // Auto-emit `state_machine` act when the blueprint defines an entity state machine
  if (primarySm && primarySm.states.length >= 2 && primarySm.transitions.length >= 1) {
    const smStates = primarySm.states.slice(0, 5).map((st, idx) => ({
      id: st.id,
      label: st.label,
      tone: (st.tone === "success"
        ? "emerald"
        : st.tone === "warning"
          ? "amber"
          : st.tone === "danger"
            ? "crimson"
            : idx === 0
              ? "cobalt"
              : "teal") as StoryboardTone,
    }));
    const smTransitions = primarySm.transitions.slice(0, 3).map((tr) => ({
      from: tr.from,
      to: tr.to,
      trigger: tr.trigger,
      guard: tr.guard,
      rejected: false,
    }));
    // Append an invariant guard bounce if there is room
    if (smStates.length >= 2 && smTransitions.length < 4) {
      smTransitions.push({
        from: smStates[smStates.length - 1].id,
        to: smStates[0].id,
        trigger: "重复 / 终态非法回写",
        guard: spec.invariants[0]?.statement.slice(0, 24) || "终态不可逆约束",
        rejected: true,
      });
    }
    scenes.push({
      id: `${feature.id}_s_sm`,
      sceneType: "state_machine",
      actTitle: "实体状态机与非法跃迁拦截",
      badgeRight: primarySm.entity,
      durationInFrames: 180,
      nodeId: spec.nodes[2]?.id ?? spec.nodes[0]?.id,
      entityName: primarySm.entity,
      states: smStates,
      transitions: smTransitions,
      subtitle: `${primarySm.entity} 严格按状态机跃迁，终态回写与越权操作由 Guard 实时拦截`,
      subCaption: `STATE MACHINE · ${smStates.map((s) => s.label).join(" → ")}`,
    });
  } else if (richInteraction) {
    // Auto-emit `data_lineage` act when field-level dataIn/dataOut contracts exist
    const rawMappings = [
      ...richInteraction.dataIn.map((d, i) => ({
        sourceField: d.field.slice(0, 24),
        transformOp: d.sourceOrTransform.slice(0, 22),
        targetField: (richInteraction.dataOut[i]?.field ?? d.field).slice(0, 24),
        tone: (["cobalt", "amber", "emerald", "teal"][i % 4]) as StoryboardTone,
      })),
    ].slice(0, 4);

    if (rawMappings.length >= 2) {
      scenes.push({
        id: `${feature.id}_s_dl`,
        sceneType: "data_lineage",
        actTitle: "字段级数据血缘与契约映射",
        badgeRight: richInteraction.endpoint || richInteraction.protocol || "SCHEMA LINEAGE",
        durationInFrames: 175,
        nodeId: richInteraction.relatedNodeId ?? spec.nodes[1]?.id,
        sourceTitle: spec.trigger.actor.slice(0, 14),
        sourceBadge: "INPUT PAYLOAD",
        transformTitle: richInteraction.label.slice(0, 16),
        transformRule:
          primaryConstraint?.rule || "字段校验、上下文注入与强类型契约映射",
        targetTitle: primaryDown?.target.slice(0, 16) || "持久化 / 下游事件",
        targetBadge: "TARGET SCHEMA",
        mappings: rawMappings,
        subtitle: `入参字段经过「${richInteraction.label}」校验变换后，精准落入目标契约字段`,
        subCaption: `DATA LINEAGE · ${rawMappings.length} 条关键字段血缘已对齐`,
      });
    }
  }

  scenes.push(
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
      subCaptionHappy: "持久化落盘 & 下游解耦",
      subCaptionRecovery: "异常兜底与一致性自愈",
    },
    {
      id: `${feature.id}_s4`,
      sceneType: "outcome_scorecard",
      actTitle: "端到端场景闭环与验收标准",
      badgeRight: "READY FOR DEV & MCP AGENTS",
      durationInFrames: 165,
      cards: bp.scenarios
        .slice(0, 4)
        .map((sc, i) => ({
          status: sc.expectedHttpStatus
            ? `${sc.expectedHttpStatus} ${sc.code}`
            : sc.expectedErrorCode || sc.code,
          title: sc.name.slice(0, 14),
          detail: (sc.uiReaction || sc.expectedOutcome).slice(0, 26),
          tone: (["emerald", "amber", "crimson", "indigo"][i % 4]) as StoryboardTone,
        }))
        .concat(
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
      subCaption: "点击「查看本幕契约」可复制完整接口与存储规范",
    },
  );

  return scenes;
}

/**
 * Computes exact frame offsets accounting for @remotion/transitions overlap
 * so progress bar, chapter seeking, and act looping stay 100% frame-accurate.
 */
export function buildExplainerActs(
  feature: Feature,
  override?: StoryboardScene[] | null,
): ExplainerActMeta[] {
  const scenes = resolveExplainerStoryboard(feature, override);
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
    const startFrame = idx === 0 ? 0 : Math.max(0, cursor - TRANSITION_FRAMES);
    const meta: ExplainerActMeta = {
      id: sc.id,
      code: String(idx + 1).padStart(2, "0"),
      title,
      caption,
      startFrame,
      durationInFrames: sc.durationInFrames,
      color: SCENE_DEFAULT_COLOR[sc.sceneType],
      nodeId: sc.nodeId,
    };
    cursor = startFrame + sc.durationInFrames;
    return meta;
  });
}

export function getExplainerTotalFrames(
  feature: Feature,
  override?: StoryboardScene[] | null,
): number {
  const acts = buildExplainerActs(feature, override);
  const last = acts[acts.length - 1];
  return last ? last.startFrame + last.durationInFrames : 900;
}
