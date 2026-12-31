import { z } from "zod";
import { FeatureDemoSchema, FeatureSpecSchema } from "./spec.js";
import {
  ActorTypeSchema,
  EntityTypeSchema,
  FeatureStatusSchema,
  NotificationEventTypeSchema,
  PrioritySchema,
  ProjectStatusSchema,
  ReleaseStatusSchema,
  RequirementLevelSchema,
  TaskKindSchema,
  TaskStatusSchema,
  VerificationEvidenceSchema,
  VerificationStatusSchema,
  WebhookProviderSchema,
} from "./domain.js";

export const ActorMetaSchema = z.object({
  actorType: ActorTypeSchema.default("human"),
  actorName: z.string().default("developer"),
});

export const UpsertProjectInputSchema = z.object({
  id: z.string().min(1).optional(),
  code: z.string().min(1).optional(),
  name: z.string().min(1),
  description: z.string().default(""),
  status: ProjectStatusSchema.default("active"),
});

export const DeleteProjectInputSchema = z.object({
  projectId: z.string().min(1),
});

export const UpsertFeatureSpecInputSchema = z.object({
  id: z.string().min(1).optional(),
  projectId: z.string().nullable().optional(),
  parentId: z.string().nullable().optional(),
  level: RequirementLevelSchema.optional(),
  priority: PrioritySchema.optional(),
  reqCode: z.string().optional(),
  releaseId: z.string().nullable().optional(),
  title: z.string().min(1),
  status: FeatureStatusSchema.optional(),
  spec: FeatureSpecSchema,
  tag: z.string().optional(),
  actor: ActorMetaSchema.optional(),
});

export const DeleteFeatureInputSchema = z.object({
  featureId: z.string().min(1),
});

export const DeriveTasksFromGraphInputSchema = z.object({
  featureId: z.string().min(1),
  nodeIds: z.array(z.string()).optional().describe("留空则派生流图所有主路径节点"),
  contractFirst: z
    .boolean()
    .default(true)
    .describe("启用契约先行：自动生成接口契约前置轻节点，使前后端任务自动分叉并行"),
  defaultAssignees: z
    .object({
      contract: z.string().optional(),
      frontend: z.string().optional(),
      backend: z.string().optional(),
      qa: z.string().optional(),
    })
    .optional(),
  baselineStartAt: z.number().int().optional(),
  tag: z.string().optional(),
  actor: ActorMetaSchema.optional(),
});

export const UpsertTaskInputSchema = z.object({
  id: z.string().min(1).optional(),
  featureId: z.string().min(1),
  sourceNodeId: z.string().nullable().optional(),
  title: z.string().min(1),
  kind: TaskKindSchema.default("derived"),
  assignee: z.string().nullable().optional(),
  estimateHours: z.number().positive(),
  startAt: z.number().int().nullable().optional(),
  endAt: z.number().int().nullable().optional(),
  status: TaskStatusSchema.default("todo"),
  deps: z.array(z.string()).default([]),
  tag: z.string().optional(),
  actor: ActorMetaSchema.optional(),
});

export const DeleteTaskInputSchema = z.object({
  featureId: z.string().min(1),
  taskId: z.string().min(1),
  actor: ActorMetaSchema.optional(),
});

export const ScheduleAdjustmentSchema = z.object({
  taskId: z.string().min(1),
  assignee: z.string().nullable().optional(),
  estimateHours: z.number().positive().optional(),
  startAt: z.number().int().nullable().optional(),
  endAt: z.number().int().nullable().optional(),
  status: TaskStatusSchema.optional(),
  deps: z.array(z.string()).optional(),
});

export const CommitScheduleInputSchema = z.object({
  featureId: z.string().min(1),
  adjustments: z.array(ScheduleAdjustmentSchema).default([]),
  baselineStartAt: z.number().int().optional(),
  dailyCapacityHours: z.number().positive().default(8),
  tag: z.string().optional().describe("可选里程碑关键帧标签，如 '联调提速调整'"),
  reason: z.string().optional(),
  actor: ActorMetaSchema.optional(),
});

export const InsertAdhocTaskInputSchema = z.object({
  featureId: z.string().min(1),
  title: z.string().min(1),
  assignee: z.string().min(1).describe("被插入突发块的负责人"),
  estimateHours: z.number().positive(),
  startAt: z.number().int().describe("突发块插入时间戳（毫秒）"),
  sourceNodeId: z.string().nullable().optional(),
  reason: z.string().optional(),
  tag: z.string().optional(),
  actor: ActorMetaSchema.optional(),
});

export const UpsertVerificationInputSchema = z.object({
  id: z.string().min(1).optional(),
  featureId: z.string().min(1),
  taskId: z.string().nullable().optional(),
  targetEnv: z.string().nullable().optional(),
  title: z.string().min(1),
  expectation: z.string().min(1),
  status: VerificationStatusSchema.default("pending"),
  actor: ActorMetaSchema.optional(),
});

export const ReportVerificationResultInputSchema = z.object({
  verificationId: z.string().min(1),
  status: VerificationStatusSchema,
  evidence: VerificationEvidenceSchema.optional(),
  autoReflowOnFail: z
    .enum(["none", "bugfix", "adhoc_interrupt"])
    .default("none")
    .describe("当验证失败时是否自动派生修复子任务或写入突发插单块"),
  reflowAssignee: z.string().optional(),
  reflowEstimateHours: z.number().positive().default(4),
  tag: z.string().optional(),
  actor: ActorMetaSchema.optional(),
});

export const UpsertEntityInputSchema = z.object({
  id: z.string().min(1).optional(),
  type: EntityTypeSchema,
  name: z.string().min(1),
  meta: z.record(z.unknown()).default({}),
});

export const DeleteEntityInputSchema = z.object({
  entityId: z.string().min(1),
});

export const UpsertReleaseInputSchema = z.object({
  id: z.string().min(1).optional(),
  version: z.string().min(1),
  status: ReleaseStatusSchema.default("planning"),
  targetDate: z.string().nullable().optional(),
});

export const FreezeReleaseInputSchema = z.object({
  releaseId: z.string().min(1),
  actor: ActorMetaSchema.optional(),
});

export const UpsertWebhookInputSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  provider: WebhookProviderSchema.default("generic"),
  url: z.string().url(),
  events: z
    .array(NotificationEventTypeSchema)
    .min(1)
    .default([
      "VERIFICATION_ALL_PASSED",
      "VERIFICATION_FAILED",
      "BLOCKER_RESOLVED",
      "ADHOC_DELAY_IMPACT",
    ]),
  enabled: z.boolean().default(true),
});

export const DeleteWebhookInputSchema = z.object({
  webhookId: z.string().min(1),
});

export const TestWebhookInputSchema = z.object({
  webhookId: z.string().min(1),
});

export const GenerateSpecFromNLInputSchema = z.object({
  prompt: z.string().min(4).describe("自然语言功能描述，如业务流程、限流锁规则、下游落点等"),
  titleHint: z.string().optional(),
  autoSave: z.boolean().default(false).describe("生成后是否直接保存为新的 Feature"),
  projectId: z.string().nullable().optional(),
  parentId: z.string().nullable().optional(),
  level: RequirementLevelSchema.optional(),
  priority: PrioritySchema.optional(),
  reqCode: z.string().optional(),
  releaseId: z.string().nullable().optional(),
  actor: ActorMetaSchema.optional(),
});

export const AttachFeatureDemoInputSchema = z.object({
  featureId: z.string().min(1),
  demo: FeatureDemoSchema.nullable().describe("Remotion 视频/预览链接与分段章节；传 null 表示移除"),
  actor: ActorMetaSchema.optional(),
});

export type ActorMeta = z.input<typeof ActorMetaSchema>;
export type UpsertProjectInput = z.input<typeof UpsertProjectInputSchema>;
export type DeleteProjectInput = z.input<typeof DeleteProjectInputSchema>;
export type UpsertFeatureSpecInput = z.input<typeof UpsertFeatureSpecInputSchema>;
export type DeleteFeatureInput = z.input<typeof DeleteFeatureInputSchema>;
export type DeriveTasksFromGraphInput = z.input<typeof DeriveTasksFromGraphInputSchema>;
export type UpsertTaskInput = z.input<typeof UpsertTaskInputSchema>;
export type DeleteTaskInput = z.input<typeof DeleteTaskInputSchema>;
export type ScheduleAdjustment = z.input<typeof ScheduleAdjustmentSchema>;
export type CommitScheduleInput = z.input<typeof CommitScheduleInputSchema>;
export type InsertAdhocTaskInput = z.input<typeof InsertAdhocTaskInputSchema>;
export type UpsertVerificationInput = z.input<typeof UpsertVerificationInputSchema>;
export type ReportVerificationResultInput = z.input<typeof ReportVerificationResultInputSchema>;
export type UpsertEntityInput = z.input<typeof UpsertEntityInputSchema>;
export type DeleteEntityInput = z.input<typeof DeleteEntityInputSchema>;
export type UpsertReleaseInput = z.input<typeof UpsertReleaseInputSchema>;
export type FreezeReleaseInput = z.input<typeof FreezeReleaseInputSchema>;
export type UpsertWebhookInput = z.input<typeof UpsertWebhookInputSchema>;
export type DeleteWebhookInput = z.input<typeof DeleteWebhookInputSchema>;
export type TestWebhookInput = z.input<typeof TestWebhookInputSchema>;
export type GenerateSpecFromNLInput = z.input<typeof GenerateSpecFromNLInputSchema>;
export type AttachFeatureDemoInput = z.input<typeof AttachFeatureDemoInputSchema>;
