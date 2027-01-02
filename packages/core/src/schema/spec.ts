import { z } from "zod";

/**
 * 1. 上游触发（Trigger）
 */
export const TriggerSchema = z.object({
  actor: z.string().min(1).describe("发起方，如客户端用户、运营后台、第三方回调或定时调度器"),
  kind: z.enum(["api", "event", "cron", "ui_action", "webhook"]),
  entryPoint: z.string().min(1).describe("入口标识，如 POST /api/v1/coupons/claim"),
  initialPayload: z.record(z.unknown()).default({}).describe("初始入参 JSON 示例"),
  description: z.string().default(""),
});

/**
 * 字段级 Payload Diff 描述（用于活的数据胶囊展开）
 */
export const PayloadDiffEntrySchema = z.object({
  field: z.string().min(1),
  op: z.enum(["add", "modify", "remove", "unchanged"]),
  before: z.unknown().optional(),
  after: z.unknown().optional(),
  note: z.string().optional(),
});

/**
 * 状态机跃迁描述
 */
export const StateTransitionSchema = z.object({
  entity: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
});

/**
 * 4. 约束与卡点（Constraints）
 */
export const ConstraintKindSchema = z.enum([
  "validation",
  "auth",
  "idempotency",
  "lock",
  "rate_limit",
  "sla",
]);

export const SpecConstraintSchema = z.object({
  id: z.string().min(1),
  targetType: z.enum(["node", "edge"]),
  targetId: z.string().min(1),
  kind: ConstraintKindSchema,
  label: z.string().min(1),
  rule: z.string().min(1).describe("具体校验规则、权限策略、锁粒度或耗时 SLA"),
  errorCode: z.string().optional().describe("拦截时返回的业务错误码"),
  fallbackBehavior: z.string().optional().describe("触发拦截后的降级/报错/回滚说明"),
  fallbackEdgeId: z.string().optional().describe("被拦截后切换播放的异常流 Edge ID"),
  slaMs: z.number().positive().optional(),
});

/**
 * 2 & 3. 流图节点（数据载体变换 + 路径节点 + 下游落点）
 */
export const SpecNodeTypeSchema = z.enum([
  "trigger",
  "service",
  "gate",
  "transform",
  "downstream",
  "fallback",
]);

export const SpecNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  nodeType: SpecNodeTypeSchema,
  serviceRef: z.string().optional().describe("关联全局实体字典中的服务/仓库/表名"),
  roleHint: z.enum(["frontend", "backend", "fullstack", "infra", "qa"]).optional(),
  summary: z.string().default(""),
  payloadSnapshot: z.record(z.unknown()).default({}).describe("到达该节点后的核心数据载体快照"),
  payloadDiff: z.array(PayloadDiffEntrySchema).default([]).describe("经过该节点产生的字段级 Diff"),
  stateTransition: StateTransitionSchema.optional(),
  estimatedHours: z.number().positive().optional().describe("图生任务时的默认估时（小时）"),
});

/**
 * 3. 流动路径边（Happy Path & Fallback）
 */
export const SpecEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  branch: z.enum(["happy", "fallback"]).default("happy"),
  label: z.string().default(""),
  capsuleLabel: z.string().optional().describe("沿连线流动的数据胶囊短标签"),
  payloadDiff: z.array(PayloadDiffEntrySchema).default([]).describe("该连线传输时的关键字段变化"),
  condition: z.string().optional().describe("分支触发条件，如 stock <= 0 或 rate_limit_exceeded"),
});

/**
 * 5. 下游落点（Downstream）
 */
export const DownstreamTargetSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["db_table", "mq_topic", "webhook", "service", "ui_view"]),
  target: z.string().min(1),
  operation: z.string().min(1).describe("写入/更新/投递/渲染行为说明"),
  nodeId: z.string().optional().describe("关联的流图下游节点 ID"),
});

/**
 * 6. 不变量与边界（Invariants / Out-of-Scope）
 */
export const InvariantSchema = z.object({
  id: z.string().min(1),
  statement: z.string().min(1),
  severity: z.enum(["must", "should"]).default("must"),
});

/**
 * 待拍板问题与架构决策记录（Open Questions & ADR）
 */
export const OpenQuestionSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(1).describe("评审中尚未拍板或存在歧义的问题"),
  owner: z.string().optional().describe("拍板责任人或角色（如 PM / 后端 / 架构）"),
  status: z.enum(["open", "resolved"]).default("open"),
  resolution: z.string().optional().describe("最终拍板结论与权衡依据"),
});

/**
 * 实时分镜动画步骤（类 Remotion Playback Step）
 */
export const PlaybackStepSchema = z.object({
  id: z.string().min(1),
  branch: z.enum(["happy", "fallback"]).default("happy"),
  triggeredByConstraintId: z.string().optional(),
  title: z.string().min(1),
  narration: z.string().default(""),
  activeNodeIds: z.array(z.string()).default([]),
  activeEdgeIds: z.array(z.string()).default([]),
  durationMs: z.number().int().positive().default(1800),
});

export const DemoChapterKindSchema = z.enum([
  "overview",
  "trigger",
  "flow",
  "constraint",
  "fallback",
  "downstream",
]);

export const DemoChapterSchema = z.object({
  id: z.string().min(1).optional(),
  title: z.string().min(1).describe("本段讲解的主题标题，显示在进度条分段与章节列表"),
  startSec: z.number().min(0).describe("本段起始时间（秒）"),
  endSec: z.number().positive().describe("本段结束时间（秒）"),
  summary: z.string().optional().describe("本段核心内容说明，悬停进度条或播放到本段时展示"),
  kind: DemoChapterKindSchema.default("flow"),
  nodeId: z.string().optional().describe("可选：关联业务流节点 ID，支持一键跳转定位"),
  constraintId: z.string().optional().describe("可选：关联业务约束 ID，播放到本段时联动高亮"),
});

export const FeatureDemoSchema = z.object({
  kind: z.enum(["video", "remotion_url"]).default("video"),
  title: z.string().default("动画演示"),
  sourceUrl: z
    .string()
    .min(1)
    .describe("本地视频路径（如 D:/remotion/out.mp4）、HTTP(S) 视频地址或 Remotion 预览 URL"),
  posterUrl: z.string().optional(),
  durationSec: z.number().positive().optional(),
  chapters: z.array(DemoChapterSchema).default([]),
  updatedAt: z.number().optional(),
  updatedBy: z.string().optional(),
});

// ============================================================================
// 工程级可执行需求蓝图模型（泳道交互 · 数据契约 · 场景矩阵 · 状态机）
// ============================================================================

export const BlueprintActorKindSchema = z.enum([
  "client_ui",
  "gateway",
  "core_service",
  "external_system",
  "datastore",
  "mq",
]);

export const BlueprintOwnershipSchema = z.enum([
  "in_scope",
  "upstream",
  "external_dep",
  "shared_infra",
]);

export const BlueprintActorSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: BlueprintActorKindSchema,
  ownership: BlueprintOwnershipSchema.default("in_scope"),
  ownerRole: z.enum(["frontend", "backend", "fullstack", "infra", "qa"]).optional(),
  techStack: z.string().optional(),
  summary: z.string().default(""),
});

export const InteractionDataFieldSchema = z.object({
  field: z.string().min(1),
  type: z.string().min(1),
  sourceOrTransform: z.string().min(1).describe("字段来源（数据血缘）或变换说明"),
  required: z.boolean().default(true),
  rule: z.string().optional(),
  example: z.string().optional(),
});

export const BlueprintInteractionKindSchema = z.enum([
  "sync_call",
  "sync_response",
  "async_event",
  "storage_read",
  "storage_write",
  "compensation",
  "ui_feedback",
]);

export const BlueprintInteractionSchema = z.object({
  id: z.string().min(1),
  seq: z.string().min(1).describe("展示序号，如 1、2、2a、E1、C1"),
  fromActorId: z.string().min(1),
  toActorId: z.string().min(1),
  kind: BlueprintInteractionKindSchema,
  protocol: z.string().optional().describe("如 HTTPS / gRPC / Redis Lua / SQL / Kafka / UI State"),
  endpoint: z.string().optional().describe("接口路径、脚本名、表操作或 MQ Topic"),
  label: z.string().min(1),
  summary: z.string().default(""),
  dataIn: z.array(InteractionDataFieldSchema).default([]),
  dataOut: z.array(InteractionDataFieldSchema).default([]),
  slaMs: z.number().positive().optional(),
  timeoutMs: z.number().positive().optional(),
  retryPolicy: z.string().optional(),
  idempotencyNote: z.string().optional(),
  failureHandling: z.string().optional(),
  relatedNodeId: z.string().optional(),
});

export const BlueprintScenarioCategorySchema = z.enum([
  "happy",
  "edge_case",
  "rate_or_lock",
  "failure_recovery",
]);

export const BlueprintScenarioSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1).describe("场景编号，如 S1 / S2 / E1"),
  name: z.string().min(1),
  category: BlueprintScenarioCategorySchema.default("happy"),
  preconditions: z.array(z.string()).default([]),
  triggerInput: z.string().default(""),
  interactionIds: z.array(z.string()).default([]),
  expectedHttpStatus: z.number().int().optional(),
  expectedErrorCode: z.string().optional(),
  expectedOutcome: z.string().default(""),
  uiReaction: z.string().default(""),
  dataFinalState: z.array(z.string()).default([]),
});

export const ApiErrorContractSchema = z.object({
  httpStatus: z.number().int(),
  errorCode: z.string().min(1),
  condition: z.string().min(1),
  responseExample: z.string().default(""),
  retryable: z.boolean().default(false),
  uiAction: z.string().default(""),
});

export const ApiContractSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "EVENT", "RPC"]),
  path: z.string().min(1),
  auth: z.string().default(""),
  headers: z
    .array(
      z.object({
        name: z.string().min(1),
        required: z.boolean().default(true),
        description: z.string().default(""),
      }),
    )
    .default([]),
  requestFields: z.array(InteractionDataFieldSchema).default([]),
  responseFields: z.array(InteractionDataFieldSchema).default([]),
  successExample: z.string().default(""),
  errorContracts: z.array(ApiErrorContractSchema).default([]),
});

export const StorageContractSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["redis", "mysql", "kafka", "outbox", "external_api"]),
  target: z.string().min(1),
  keyOrTable: z.string().min(1),
  writeMode: z.string().default(""),
  indexesOrTtl: z.string().default(""),
  fields: z
    .array(
      z.object({
        name: z.string().min(1),
        type: z.string().min(1),
        constraint: z.string().optional(),
        note: z.string().default(""),
      }),
    )
    .default([]),
  consistencyNote: z.string().default(""),
});

export const EntityStateMachineSchema = z.object({
  entity: z.string().min(1),
  description: z.string().default(""),
  states: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        tone: z.enum(["neutral", "info", "success", "warning", "danger"]).default("neutral"),
      }),
    )
    .default([]),
  transitions: z
    .array(
      z.object({
        from: z.string().min(1),
        to: z.string().min(1),
        trigger: z.string().min(1),
        guard: z.string().default(""),
        sideEffect: z.string().default(""),
      }),
    )
    .default([]),
});

export const StoryboardToneSchema = z.enum(["cobalt", "emerald", "amber", "crimson", "indigo", "teal"]);

export const StoryboardSceneSchema = z.discriminatedUnion("sceneType", [
  z.object({
    id: z.string().min(1),
    sceneType: z.literal("surge_conflict"),
    actTitle: z.string().min(1),
    badgeRight: z.string().optional(),
    durationInFrames: z.number().int().positive().default(150),
    nodeId: z.string().optional(),
    headlineLeft: z.string().min(1),
    headlineHighlight1: z.string().min(1),
    headlineMid: z.string().default("争抢"),
    headlineHighlight2: z.string().min(1),
    triggerKindLabel: z.string().min(1),
    triggerTitle: z.string().min(1),
    triggerSub: z.string().default(""),
    triggerCta: z.string().min(1),
    triggerFlowHint: z.string().default(""),
    metricLabel: z.string().min(1),
    metricTag: z.string().default("核心指标"),
    startValue: z.string().min(1),
    unprotectedValue: z.string().min(1),
    unprotectedCaption: z.string().min(1),
    normalCaption: z.string().default(""),
    shieldTitle: z.string().min(1),
    shieldPipeline: z.string().min(1),
    subtitleNormal: z.string().min(1),
    subtitleAlert: z.string().min(1),
    subCaption: z.string().default(""),
  }),
  z.object({
    id: z.string().min(1),
    sceneType: z.literal("gate_filter"),
    actTitle: z.string().min(1),
    badgeRight: z.string().optional(),
    durationInFrames: z.number().int().positive().default(180),
    nodeId: z.string().optional(),
    gatewayTech: z.string().min(1),
    gatewayTitle: z.string().min(1),
    upperTitle: z.string().min(1),
    upperDesc: z.string().min(1),
    upperClientTitle: z.string().min(1),
    upperClientSub: z.string().default(""),
    upperClientResult: z.string().min(1),
    upperPacketGo: z.string().min(1),
    upperPacketBounce: z.string().min(1),
    lowerTitle: z.string().min(1),
    lowerDesc: z.string().min(1),
    lowerClientTitle: z.string().min(1),
    lowerClientSub: z.string().default(""),
    lowerClientResult: z.string().min(1),
    lowerPacketGo: z.string().min(1),
    lowerPacketReturn: z.string().min(1),
    downstreamTitle: z.string().default("下游核心服务"),
    downstreamBadge: z.string().default("✓ 0 异常流量穿透"),
    subtitleUpper: z.string().min(1),
    subtitleLower: z.string().min(1),
    subCaption: z.string().default(""),
  }),
  z.object({
    id: z.string().min(1),
    sceneType: z.literal("atomic_pipeline"),
    actTitle: z.string().min(1),
    badgeRight: z.string().optional(),
    durationInFrames: z.number().int().positive().default(210),
    nodeId: z.string().optional(),
    queueTitle: z.string().min(1),
    queueSub: z.string().default(""),
    runnerIds: z.array(z.string()).min(2).max(4).default(["U1", "U2", "U3", "U4"]),
    pipeTitle: z.string().min(1),
    pipeSteps: z.array(z.string()).min(2).max(4),
    pipeFooterLeft: z.string().default(""),
    pipeFooterRight: z.string().default(""),
    passPacketText: z.string().min(1),
    rejectPacketText: z.string().min(1),
    counterLabel: z.string().min(1),
    counterStart: z.number().int().min(1).default(3),
    counterZeroBadge: z.string().min(1),
    counterRunningBadge: z.string().default("原子串行处理中…"),
    subtitleRunning: z.string().min(1),
    subtitleBlocked: z.string().min(1),
    subCaption: z.string().default(""),
  }),
  z.object({
    id: z.string().min(1),
    sceneType: z.literal("dual_track_recovery"),
    actTitleHappy: z.string().min(1),
    actTitleRecovery: z.string().min(1),
    badgeHappy: z.string().optional(),
    badgeRecovery: z.string().optional(),
    durationInFrames: z.number().int().positive().default(195),
    nodeId: z.string().optional(),
    happyTag: z.string().min(1),
    happyTitle: z.string().min(1),
    happySub: z.string().default(""),
    happyDbLabel: z.string().min(1),
    happyDbDone: z.string().min(1),
    happyDbPending: z.string().default("执行事务写入…"),
    happyEventBadge: z.string().min(1),
    happyTargetTitle: z.string().min(1),
    happyTargetSub: z.string().default(""),
    happyTargetBadge: z.string().default("+1"),
    recoveryLeftLabel: z.string().min(1),
    recoveryLeftDone: z.string().min(1),
    recoveryLeftPending: z.string().min(1),
    recoveryValBefore: z.string().min(1),
    recoveryValAfter: z.string().min(1),
    recoveryBeamLabel: z.string().min(1),
    recoveryRightTag: z.string().min(1),
    recoveryRightFail: z.string().min(1),
    recoveryRightIdle: z.string().min(1),
    recoveryRightNote: z.string().min(1),
    subtitleHappy: z.string().min(1),
    subtitleRecovery: z.string().min(1),
    subCaptionHappy: z.string().default(""),
    subCaptionRecovery: z.string().default(""),
  }),
  z.object({
    id: z.string().min(1),
    sceneType: z.literal("outcome_scorecard"),
    actTitle: z.string().min(1),
    badgeRight: z.string().optional(),
    durationInFrames: z.number().int().positive().default(165),
    nodeId: z.string().optional(),
    cards: z
      .array(
        z.object({
          status: z.string().min(1),
          title: z.string().min(1),
          detail: z.string().min(1),
          tone: StoryboardToneSchema.default("emerald"),
        }),
      )
      .min(2)
      .max(4),
    metrics: z
      .array(
        z.object({
          label: z.string().min(1),
          value: z.string().min(1),
          tone: StoryboardToneSchema.default("cobalt"),
        }),
      )
      .min(2)
      .max(4),
    subtitle: z.string().min(1),
    subCaption: z.string().default(""),
  }),
  z.object({
    id: z.string().min(1),
    sceneType: z.literal("state_machine"),
    actTitle: z.string().min(1),
    badgeRight: z.string().optional(),
    durationInFrames: z.number().int().positive().default(180),
    nodeId: z.string().optional(),
    entityName: z.string().min(1),
    states: z
      .array(
        z.object({
          id: z.string().min(1),
          label: z.string().min(1),
          tone: StoryboardToneSchema.default("cobalt"),
        }),
      )
      .min(2)
      .max(5),
    transitions: z
      .array(
        z.object({
          from: z.string().min(1),
          to: z.string().min(1),
          trigger: z.string().min(1),
          guard: z.string().optional(),
          rejected: z.boolean().default(false),
        }),
      )
      .min(1)
      .max(4),
    subtitle: z.string().min(1),
    subCaption: z.string().default(""),
  }),
  z.object({
    id: z.string().min(1),
    sceneType: z.literal("data_lineage"),
    actTitle: z.string().min(1),
    badgeRight: z.string().optional(),
    durationInFrames: z.number().int().positive().default(180),
    nodeId: z.string().optional(),
    sourceTitle: z.string().min(1),
    sourceBadge: z.string().default("INPUT PAYLOAD"),
    transformTitle: z.string().min(1),
    transformRule: z.string().min(1),
    targetTitle: z.string().min(1),
    targetBadge: z.string().default("PERSIST / EVENT"),
    mappings: z
      .array(
        z.object({
          sourceField: z.string().min(1),
          transformOp: z.string().min(1),
          targetField: z.string().min(1),
          tone: StoryboardToneSchema.default("cobalt"),
        }),
      )
      .min(2)
      .max(5),
    subtitle: z.string().min(1),
    subCaption: z.string().default(""),
  }),
]);

export const EngineeringBlueprintSchema = z.object({
  actors: z.array(BlueprintActorSchema).default([]),
  interactions: z.array(BlueprintInteractionSchema).default([]),
  scenarios: z.array(BlueprintScenarioSchema).default([]),
  apiContracts: z.array(ApiContractSchema).default([]),
  storageContracts: z.array(StorageContractSchema).default([]),
  stateMachines: z.array(EntityStateMachineSchema).default([]),
  storyboard: z.array(StoryboardSceneSchema).default([]),
});

/**
 * 完整 6 维结构化 Feature Spec（含可选工程蓝图扩展）
 */
export const FeatureSpecSchema = z.object({
  version: z.literal("1.0").default("1.0"),
  summary: z.string().default(""),
  trigger: TriggerSchema,
  dataEntities: z
    .array(
      z.object({
        name: z.string().min(1),
        fields: z.array(
          z.object({
            name: z.string().min(1),
            type: z.string().min(1),
            required: z.boolean().default(true),
            note: z.string().optional(),
          }),
        ),
      }),
    )
    .default([]),
  nodes: z.array(SpecNodeSchema).min(1),
  edges: z.array(SpecEdgeSchema).default([]),
  constraints: z.array(SpecConstraintSchema).default([]),
  downstream: z.array(DownstreamTargetSchema).default([]),
  invariants: z.array(InvariantSchema).default([]),
  outOfScope: z.array(z.string()).default([]),
  openQuestions: z.array(OpenQuestionSchema).optional(),
  playbackSteps: z.array(PlaybackStepSchema).default([]),
  demo: FeatureDemoSchema.optional(),
  blueprint: EngineeringBlueprintSchema.optional(),
});

export type Trigger = z.infer<typeof TriggerSchema>;
export type PayloadDiffEntry = z.infer<typeof PayloadDiffEntrySchema>;
export type StateTransition = z.infer<typeof StateTransitionSchema>;
export type ConstraintKind = z.infer<typeof ConstraintKindSchema>;
export type SpecConstraint = z.infer<typeof SpecConstraintSchema>;
export type SpecNodeType = z.infer<typeof SpecNodeTypeSchema>;
export type SpecNode = z.infer<typeof SpecNodeSchema>;
export type SpecEdge = z.infer<typeof SpecEdgeSchema>;
export type DownstreamTarget = z.infer<typeof DownstreamTargetSchema>;
export type Invariant = z.infer<typeof InvariantSchema>;
export type OpenQuestion = z.infer<typeof OpenQuestionSchema>;
export type PlaybackStep = z.infer<typeof PlaybackStepSchema>;
export type DemoChapterKind = z.infer<typeof DemoChapterKindSchema>;
export type DemoChapter = z.infer<typeof DemoChapterSchema>;
export type FeatureDemo = z.infer<typeof FeatureDemoSchema>;
export type BlueprintActorKind = z.infer<typeof BlueprintActorKindSchema>;
export type BlueprintOwnership = z.infer<typeof BlueprintOwnershipSchema>;
export type BlueprintActor = z.infer<typeof BlueprintActorSchema>;
export type InteractionDataField = z.infer<typeof InteractionDataFieldSchema>;
export type BlueprintInteractionKind = z.infer<typeof BlueprintInteractionKindSchema>;
export type BlueprintInteraction = z.infer<typeof BlueprintInteractionSchema>;
export type BlueprintScenarioCategory = z.infer<typeof BlueprintScenarioCategorySchema>;
export type BlueprintScenario = z.infer<typeof BlueprintScenarioSchema>;
export type ApiErrorContract = z.infer<typeof ApiErrorContractSchema>;
export type ApiContract = z.infer<typeof ApiContractSchema>;
export type StorageContract = z.infer<typeof StorageContractSchema>;
export type EntityStateMachine = z.infer<typeof EntityStateMachineSchema>;
export type StoryboardTone = z.infer<typeof StoryboardToneSchema>;
export type StoryboardScene = z.infer<typeof StoryboardSceneSchema>;
export type EngineeringBlueprint = z.infer<typeof EngineeringBlueprintSchema>;
export type FeatureSpec = z.infer<typeof FeatureSpecSchema>;

/**
 * 若 Spec 未显式提供 playbackSteps，根据流图拓扑自动编排分镜步骤
 */
export function buildDefaultPlaybackSteps(spec: FeatureSpec): PlaybackStep[] {
  if (spec.playbackSteps.length > 0) {
    return spec.playbackSteps;
  }
  const steps: PlaybackStep[] = [];
  const happyEdges = spec.edges.filter((e) => e.branch === "happy");
  const nodeMap = new Map(spec.nodes.map((n) => [n.id, n]));

  // Start from trigger nodes
  const startNodes = spec.nodes.filter((n) => n.nodeType === "trigger");
  const initialIds = startNodes.length > 0 ? startNodes.map((n) => n.id) : [spec.nodes[0].id];

  steps.push({
    id: "step-happy-0",
    branch: "happy",
    title: `入口触发：${spec.trigger.entryPoint}`,
    narration: spec.trigger.description || `由 ${spec.trigger.actor} 发起请求`,
    activeNodeIds: initialIds,
    activeEdgeIds: [],
    durationMs: 1600,
  });

  happyEdges.forEach((edge, idx) => {
    const targetNode = nodeMap.get(edge.target);
    steps.push({
      id: `step-happy-${idx + 1}`,
      branch: "happy",
      title: targetNode ? targetNode.label : edge.label || `步骤 ${idx + 1}`,
      narration: targetNode?.summary || edge.label || "",
      activeNodeIds: [edge.source, edge.target],
      activeEdgeIds: [edge.id],
      durationMs: 1800,
    });
  });

  const fallbackEdges = spec.edges.filter((e) => e.branch === "fallback");
  fallbackEdges.forEach((edge, idx) => {
    const targetNode = nodeMap.get(edge.target);
    const matchedConstraint = spec.constraints.find(
      (c) => c.fallbackEdgeId === edge.id || c.targetId === edge.source,
    );
    steps.push({
      id: `step-fallback-${idx + 1}`,
      branch: "fallback",
      triggeredByConstraintId: matchedConstraint?.id,
      title: targetNode ? `异常兜底：${targetNode.label}` : `异常分支 ${idx + 1}`,
      narration: matchedConstraint?.fallbackBehavior || edge.condition || targetNode?.summary || "",
      activeNodeIds: [edge.source, edge.target],
      activeEdgeIds: [edge.id],
      durationMs: 2000,
    });
  });

  return steps;
}

/**
 * 若 FeatureSpec 已提供显式工程蓝图（blueprint），直接返回；
 * 否则从既有的 trigger / nodes / edges / constraints / downstream 自动推导出
 * 具备参与方泳道、同步/异步交互边、场景矩阵、接口/存储契约与状态机的可用蓝图，保证 100% 向后兼容。
 */
export function deriveEngineeringBlueprint(spec: FeatureSpec): EngineeringBlueprint {
  if (spec.blueprint && spec.blueprint.actors.length > 0 && spec.blueprint.interactions.length > 0) {
    return spec.blueprint;
  }

  const actors: BlueprintActor[] = [
    {
      id: "act_client",
      name: spec.trigger.actor || "调用方 / 客户端",
      kind: spec.trigger.kind === "cron" || spec.trigger.kind === "webhook" ? "external_system" : "client_ui",
      ownership: spec.trigger.kind === "webhook" ? "upstream" : "in_scope",
      ownerRole: spec.trigger.kind === "cron" ? "backend" : "frontend",
      techStack: spec.trigger.kind === "cron" ? "Cron Scheduler" : "Web / App",
      summary: spec.trigger.description || `通过 ${spec.trigger.entryPoint} 发起业务调用`,
    },
    {
      id: "act_gateway",
      name: "网关与前置约束层",
      kind: "gateway",
      ownership: "in_scope",
      ownerRole: "backend",
      summary: "鉴权、限流、幂等与前置校验",
    },
    {
      id: "act_service",
      name: "核心业务服务",
      kind: "core_service",
      ownership: "in_scope",
      ownerRole: "backend",
      summary: spec.summary || "核心领域编排与状态流转",
    },
  ];

  const hasDownstream =
    spec.downstream.length > 0 || spec.nodes.some((n) => n.nodeType === "downstream");
  if (hasDownstream) {
    actors.push({
      id: "act_storage",
      name: "数据存储与消息下游",
      kind: "datastore",
      ownership: "shared_infra",
      ownerRole: "backend",
      summary:
        spec.downstream.map((d) => d.target).join(" · ") || "持久化落库与异步广播",
    });
  }

  const mapNodeToActor = (node: SpecNode | undefined): string => {
    if (!node) return "act_service";
    if (node.nodeType === "trigger") return "act_gateway";
    if (node.nodeType === "gate") return "act_gateway";
    if (node.nodeType === "downstream") return hasDownstream ? "act_storage" : "act_service";
    if (node.nodeType === "fallback") return "act_client";
    return "act_service";
  };

  const interactions: BlueprintInteraction[] = [];
  const happyIds: string[] = [];

  const initialFields: InteractionDataField[] = Object.entries(
    spec.trigger.initialPayload ?? {},
  ).map(([k, v]) => ({
    field: k,
    type: typeof v,
    sourceOrTransform: `来自 ${spec.trigger.actor}`,
    required: true,
    example: typeof v === "string" ? v : JSON.stringify(v),
  }));

  const triggerNode = spec.nodes.find((n) => n.nodeType === "trigger") ?? spec.nodes[0];
  interactions.push({
    id: "ix_trigger",
    seq: "1",
    fromActorId: "act_client",
    toActorId: "act_gateway",
    kind: "sync_call",
    protocol: spec.trigger.kind.toUpperCase(),
    endpoint: spec.trigger.entryPoint,
    label: triggerNode?.label ?? "发起业务请求",
    summary: spec.trigger.description || triggerNode?.summary || "",
    dataIn: initialFields,
    dataOut: (triggerNode?.payloadDiff ?? []).map((d) => ({
      field: d.field,
      type: typeof d.after === "undefined" ? "any" : typeof d.after,
      sourceOrTransform: d.note || `${d.op} 变更`,
      required: true,
      example: d.after !== undefined ? String(d.after) : undefined,
    })),
    relatedNodeId: triggerNode?.id,
  });
  happyIds.push("ix_trigger");

  const nodeMap = new Map(spec.nodes.map((n) => [n.id, n]));
  const happyEdges = spec.edges.filter((e) => e.branch === "happy");

  happyEdges.forEach((edge, idx) => {
    const src = nodeMap.get(edge.source);
    const tgt = nodeMap.get(edge.target);
    const fromActor = mapNodeToActor(src);
    const toActor = mapNodeToActor(tgt);
    const isDown = tgt?.nodeType === "downstream";
    const id = `ix_h_${idx + 1}`;
    interactions.push({
      id,
      seq: String(idx + 2),
      fromActorId: fromActor,
      toActorId: toActor,
      kind: isDown ? "storage_write" : "sync_call",
      protocol: isDown ? "DB / MQ" : "Internal",
      endpoint: tgt?.serviceRef,
      label: tgt?.label || edge.label || `步骤 ${idx + 2}`,
      summary: tgt?.summary || edge.label || "",
      dataIn: edge.payloadDiff.map((d) => ({
        field: d.field,
        type: typeof d.after === "undefined" ? "any" : typeof d.after,
        sourceOrTransform: d.note || `${d.op} 透传`,
        required: true,
        example: d.after !== undefined ? String(d.after) : undefined,
      })),
      dataOut: (tgt?.payloadDiff ?? []).map((d) => ({
        field: d.field,
        type: typeof d.after === "undefined" ? "any" : typeof d.after,
        sourceOrTransform: d.note || `${d.op} 更新`,
        required: true,
        example: d.after !== undefined ? String(d.after) : undefined,
      })),
      relatedNodeId: tgt?.id,
    });
    happyIds.push(id);
  });

  // Add sync response back to client on happy path
  const lastHappyTarget = happyEdges.length > 0 ? nodeMap.get(happyEdges[happyEdges.length - 1].target) : triggerNode;
  interactions.push({
    id: "ix_happy_resp",
    seq: String(happyIds.length + 1),
    fromActorId: "act_service",
    toActorId: "act_client",
    kind: "sync_response",
    protocol: "HTTPS 200",
    label: "返回处理结果并更新客户端状态",
    summary: lastHappyTarget?.summary || "主流程执行完成，回传成功响应给调用方",
    dataIn: [],
    dataOut: Object.entries(lastHappyTarget?.payloadSnapshot ?? {}).map(([k, v]) => ({
      field: k,
      type: typeof v,
      sourceOrTransform: "主流程最终输出",
      required: true,
      example: typeof v === "string" ? v : JSON.stringify(v),
    })),
    relatedNodeId: lastHappyTarget?.id,
  });
  happyIds.push("ix_happy_resp");

  const scenarios: BlueprintScenario[] = [
    {
      id: "sc_happy",
      code: "S1",
      name: "主流程正常执行",
      category: "happy",
      preconditions: ["所有前置校验与业务约束均满足"],
      triggerInput: spec.trigger.entryPoint,
      interactionIds: happyIds,
      expectedHttpStatus: 200,
      expectedOutcome: spec.summary || "完整完成业务流转并落盘",
      uiReaction: "展示成功反馈并刷新页面状态",
      dataFinalState: spec.downstream.map((d) => `${d.target}：${d.operation}`),
    },
  ];

  const fallbackEdges = spec.edges.filter((e) => e.branch === "fallback");
  fallbackEdges.forEach((edge, idx) => {
    const src = nodeMap.get(edge.source);
    const tgt = nodeMap.get(edge.target);
    const constraint = spec.constraints.find(
      (c) => c.fallbackEdgeId === edge.id || c.targetId === edge.source,
    );
    const fbIxId = `ix_fb_${idx + 1}`;
    interactions.push({
      id: fbIxId,
      seq: `E${idx + 1}`,
      fromActorId: mapNodeToActor(src),
      toActorId: "act_client",
      kind: "compensation",
      protocol: constraint?.errorCode || "ERROR",
      label: tgt?.label || constraint?.label || `异常拦截 ${idx + 1}`,
      summary: constraint?.fallbackBehavior || tgt?.summary || edge.condition || "",
      dataIn: [],
      dataOut: (tgt?.payloadDiff ?? []).map((d) => ({
        field: d.field,
        type: typeof d.after === "undefined" ? "string" : typeof d.after,
        sourceOrTransform: d.note || "异常返回字段",
        required: true,
        example: d.after !== undefined ? String(d.after) : undefined,
      })),
      failureHandling: constraint?.fallbackBehavior,
      relatedNodeId: tgt?.id,
    });

    // Prefix happy interactions up to source node
    const prefixIds: string[] = ["ix_trigger"];
    for (let i = 0; i < happyEdges.length; i++) {
      if (happyEdges[i].source === edge.source) break;
      prefixIds.push(`ix_h_${i + 1}`);
      if (happyEdges[i].target === edge.source) break;
    }
    prefixIds.push(fbIxId);

    scenarios.push({
      id: `sc_fb_${idx + 1}`,
      code: `E${idx + 1}`,
      name: constraint?.label || tgt?.label || `异常场景 ${idx + 1}`,
      category:
        constraint?.kind === "rate_limit" || constraint?.kind === "lock"
          ? "rate_or_lock"
          : "edge_case",
      preconditions: [edge.condition || constraint?.rule || "触发拦截约束"],
      triggerInput: spec.trigger.entryPoint,
      interactionIds: prefixIds,
      expectedErrorCode: constraint?.errorCode,
      expectedOutcome: constraint?.fallbackBehavior || tgt?.summary || "拦截请求并执行兜底",
      uiReaction: tgt?.summary || "按错误码给出明确前端引导",
      dataFinalState: ["核心写操作未执行，保持数据一致性"],
    });
  });

  // Derive basic API & Storage contracts
  const entryMatch = /^(GET|POST|PUT|PATCH|DELETE)\s+(.+)$/i.exec(spec.trigger.entryPoint.trim());
  const method = (entryMatch?.[1]?.toUpperCase() ??
    (spec.trigger.kind === "event" || spec.trigger.kind === "cron" ? "EVENT" : "POST")) as ApiContract["method"];
  const path = entryMatch?.[2] ?? spec.trigger.entryPoint;

  const apiContracts: ApiContract[] = [
    {
      id: "api_primary",
      name: "主入口接口契约",
      method,
      path,
      auth: spec.constraints.some((c) => c.kind === "auth") ? "Bearer JWT" : "按网关默认鉴权",
      headers: spec.constraints.some((c) => c.kind === "idempotency")
        ? [{ name: "Idempotency-Key", required: true, description: "客户端生成的请求幂等键" }]
        : [],
      requestFields: initialFields,
      responseFields: Object.entries(lastHappyTarget?.payloadSnapshot ?? {}).map(([k, v]) => ({
        field: k,
        type: typeof v,
        sourceOrTransform: "主服务响应输出",
        required: true,
        example: typeof v === "string" ? v : JSON.stringify(v),
      })),
      successExample: JSON.stringify(lastHappyTarget?.payloadSnapshot ?? { ok: true }, null, 2),
      errorContracts: spec.constraints
        .filter((c) => Boolean(c.errorCode))
        .map((c) => ({
          httpStatus: c.errorCode?.includes("429")
            ? 429
            : c.errorCode?.includes("409")
              ? 409
              : c.errorCode?.includes("403")
                ? 403
                : 400,
          errorCode: c.errorCode!,
          condition: c.rule,
          responseExample: "",
          retryable: c.kind === "rate_limit",
          uiAction: c.fallbackBehavior || "向用户展示错误提示",
        })),
    },
  ];

  const storageContracts: StorageContract[] = spec.downstream.map((d, idx) => ({
    id: `st_${idx + 1}`,
    kind:
      d.kind === "mq_topic"
        ? "kafka"
        : d.kind === "db_table"
          ? "mysql"
          : d.kind === "webhook" || d.kind === "service"
            ? "external_api"
            : "redis",
    target: d.target,
    keyOrTable: d.target,
    writeMode: d.operation,
    indexesOrTtl: "",
    fields: [],
    consistencyNote: "请结合业务不变量补充事务与幂等保障",
  }));

  // Derive state machines from node stateTransitions
  const smMap = new Map<string, EntityStateMachine>();
  for (const node of spec.nodes) {
    if (!node.stateTransition) continue;
    const { entity, from, to } = node.stateTransition;
    let sm = smMap.get(entity);
    if (!sm) {
      sm = { entity, description: `${entity} 核心状态流转`, states: [], transitions: [] };
      smMap.set(entity, sm);
    }
    if (!sm.states.some((s) => s.id === from)) {
      sm.states.push({ id: from, label: from, tone: "info" });
    }
    if (!sm.states.some((s) => s.id === to)) {
      sm.states.push({ id: to, label: to, tone: "success" });
    }
    sm.transitions.push({
      from,
      to,
      trigger: node.label,
      guard: "",
      sideEffect: node.summary,
    });
  }

  return {
    actors,
    interactions,
    scenarios,
    apiContracts,
    storageContracts,
    stateMachines: Array.from(smMap.values()),
    storyboard: spec.blueprint?.storyboard ?? [],
  };
}
