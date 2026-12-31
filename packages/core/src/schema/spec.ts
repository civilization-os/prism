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

/**
 * 完整 6 维结构化 Feature Spec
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
  playbackSteps: z.array(PlaybackStepSchema).default([]),
  demo: FeatureDemoSchema.optional(),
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
export type PlaybackStep = z.infer<typeof PlaybackStepSchema>;
export type DemoChapterKind = z.infer<typeof DemoChapterKindSchema>;
export type DemoChapter = z.infer<typeof DemoChapterSchema>;
export type FeatureDemo = z.infer<typeof FeatureDemoSchema>;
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
