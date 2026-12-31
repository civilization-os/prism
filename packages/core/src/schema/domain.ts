import { z } from "zod";
import { FeatureSpecSchema } from "./spec.js";

export const EntityTypeSchema = z.enum(["service", "repo", "env", "table"]);
export const EntitySchema = z.object({
  id: z.string().min(1),
  type: EntityTypeSchema,
  name: z.string().min(1),
  meta: z.record(z.unknown()).default({}),
});

export const ReleaseStatusSchema = z.enum(["planning", "active", "frozen"]);
export const ReleaseSchema = z.object({
  id: z.string().min(1),
  version: z.string().min(1),
  status: ReleaseStatusSchema,
  targetDate: z.string().nullable().default(null),
  frozenSnapshot: z.record(z.unknown()).nullable().default(null),
  createdAt: z.number().int(),
});

export const ProjectStatusSchema = z.enum(["active", "archived"]);
export const ProjectSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1), // e.g. 'PRJ-01'
  name: z.string().min(1),
  description: z.string().default(""),
  status: ProjectStatusSchema.default("active"),
  createdAt: z.number().int(),
});

export const RequirementLevelSchema = z.enum(["requirement", "sub_requirement"]);
export const PrioritySchema = z.enum(["P0", "P1", "P2", "P3"]);

export const FeatureStatusSchema = z.enum([
  "draft",
  "modeling",
  "in_progress",
  "verifying",
  "done",
]);

export const FeatureSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().nullable().default(null),
  parentId: z.string().nullable().default(null),
  level: RequirementLevelSchema.default("sub_requirement"),
  priority: PrioritySchema.default("P1"),
  reqCode: z.string().default(""),
  releaseId: z.string().nullable().default(null),
  title: z.string().min(1),
  status: FeatureStatusSchema,
  spec: FeatureSpecSchema,
  updatedAt: z.number().int(),
});

export const TaskKindSchema = z.enum([
  "derived",
  "contract",
  "adhoc_interrupt",
  "bugfix",
]);

export const TaskStatusSchema = z.enum(["todo", "in_progress", "done", "blocked"]);

export const TaskSchema = z.object({
  id: z.string().min(1),
  featureId: z.string().min(1),
  sourceNodeId: z.string().nullable().default(null),
  title: z.string().min(1),
  kind: TaskKindSchema,
  assignee: z.string().nullable().default(null),
  estimateHours: z.number().positive(),
  startAt: z.number().int().nullable().default(null),
  endAt: z.number().int().nullable().default(null),
  status: TaskStatusSchema,
  deps: z.array(z.string()).default([]),
});

export const VerificationStatusSchema = z.enum([
  "pending",
  "running",
  "passed",
  "failed",
]);

export const VerificationEvidenceSchema = z.object({
  summary: z.string().optional(),
  screenshotUrl: z.string().optional(),
  screenshotDataUrl: z.string().optional(),
  responseJson: z.unknown().optional(),
  logs: z.string().optional(),
  durationMs: z.number().nonnegative().optional(),
  agentName: z.string().optional(),
  reportedAt: z.number().int().optional(),
});

export const VerificationSchema = z.object({
  id: z.string().min(1),
  featureId: z.string().min(1),
  taskId: z.string().nullable().default(null),
  targetEnv: z.string().nullable().default(null),
  title: z.string().min(1),
  expectation: z.string().min(1),
  status: VerificationStatusSchema,
  evidence: VerificationEvidenceSchema.nullable().default(null),
  updatedAt: z.number().int(),
});

export const ActorTypeSchema = z.enum(["human", "agent"]);

export const TimelineEventTypeSchema = z.enum([
  "SPEC_UPDATED",
  "TASKS_DERIVED",
  "TASK_UPSERTED",
  "TASK_DELETED",
  "SCHEDULE_COMMITTED",
  "ADHOC_INSERTED",
  "VERIFICATION_UPSERTED",
  "VERIFICATION_REPORTED",
  "RELEASE_FROZEN",
]);

export const TimelineEventSchema = z.object({
  id: z.string().min(1),
  featureId: z.string().min(1),
  seq: z.number().int().positive(),
  actorType: ActorTypeSchema,
  actorName: z.string().nullable().default(null),
  eventType: TimelineEventTypeSchema,
  payload: z.record(z.unknown()),
  tag: z.string().nullable().default(null),
  createdAt: z.number().int(),
});

/**
 * 排期计算结果（CPM + 多米诺挤压 + 人员负载热力）
 */
export interface TaskSegment {
  startAt: number;
  endAt: number;
  hours: number;
}

export interface ScheduledTask extends Task {
  computedStartAt: number;
  computedEndAt: number;
  earliestStartHours: number;
  earliestFinishHours: number;
  latestStartHours: number;
  latestFinishHours: number;
  slackHours: number;
  isCritical: boolean;
  wasSqueezedByInterrupt: boolean;
  squeezedByIds: string[];
  segments: TaskSegment[];
}

export interface DailyLoadBucket {
  assignee: string;
  dayIndex: number;
  dayLabel: string;
  dayStartAt: number;
  allocatedHours: number;
  capacityHours: number;
  utilization: number;
  hasInterrupt: boolean;
  isOverloaded: boolean;
}

export interface ScheduleResult {
  baselineStartAt: number;
  projectEndAt: number;
  totalDurationHours: number;
  integrationBufferHours: number;
  criticalPathIds: string[];
  scheduledTasks: ScheduledTask[];
  assigneeDailyLoad: DailyLoadBucket[];
  hasCycle: boolean;
  cycleTaskIds: string[];
}

export type EntityType = z.infer<typeof EntityTypeSchema>;
export type Entity = z.infer<typeof EntitySchema>;
export type ReleaseStatus = z.infer<typeof ReleaseStatusSchema>;
export type Release = z.infer<typeof ReleaseSchema>;
export type FeatureStatus = z.infer<typeof FeatureStatusSchema>;
export type Feature = z.infer<typeof FeatureSchema>;
export type TaskKind = z.infer<typeof TaskKindSchema>;
export type TaskStatus = z.infer<typeof TaskStatusSchema>;
export type Task = z.infer<typeof TaskSchema>;
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;
export type VerificationEvidence = z.infer<typeof VerificationEvidenceSchema>;
export type Verification = z.infer<typeof VerificationSchema>;
export type ActorType = z.infer<typeof ActorTypeSchema>;
export type TimelineEventType = z.infer<typeof TimelineEventTypeSchema>;
export type TimelineEvent = z.infer<typeof TimelineEventSchema>;

// --- Phase 3: Webhooks (IM Notifications) & Release Gate Summary ---
export const WebhookProviderSchema = z.enum([
  "generic",
  "feishu",
  "dingtalk",
  "wecom",
  "slack",
]);

export const NotificationEventTypeSchema = z.enum([
  "VERIFICATION_ALL_PASSED",
  "VERIFICATION_FAILED",
  "BLOCKER_RESOLVED",
  "ADHOC_DELAY_IMPACT",
  "RELEASE_FROZEN",
]);

export const WebhookConfigSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  provider: WebhookProviderSchema,
  url: z.string().url(),
  events: z.array(NotificationEventTypeSchema).min(1),
  enabled: z.boolean().default(true),
  createdAt: z.number().int(),
});

export const WebhookDeliverySchema = z.object({
  id: z.string().min(1),
  webhookId: z.string().min(1),
  webhookName: z.string().min(1),
  eventType: NotificationEventTypeSchema,
  status: z.enum(["sent", "failed"]),
  httpStatus: z.number().int().nullable().default(null),
  payload: z.record(z.unknown()),
  errorMessage: z.string().nullable().default(null),
  createdAt: z.number().int(),
});

export interface ReleaseGateSummary {
  release: Release;
  featureIds: string[];
  featureCount: number;
  totalTasks: number;
  doneTasks: number;
  taskProgressPct: number;
  totalVerifications: number;
  passedVerifications: number;
  failedVerifications: number;
  verificationPassRatePct: number;
  gateReady: boolean;
  blockers: string[];
}

export type ProjectStatus = z.infer<typeof ProjectStatusSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type RequirementLevel = z.infer<typeof RequirementLevelSchema>;
export type Priority = z.infer<typeof PrioritySchema>;
export type WebhookProvider = z.infer<typeof WebhookProviderSchema>;
export type NotificationEventType = z.infer<typeof NotificationEventTypeSchema>;
export type WebhookConfig = z.infer<typeof WebhookConfigSchema>;
export type WebhookDelivery = z.infer<typeof WebhookDeliverySchema>;

