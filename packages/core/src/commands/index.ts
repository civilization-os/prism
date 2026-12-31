import type {
  Entity,
  Feature,
  NotificationEventType,
  Project,
  Release,
  ReleaseGateSummary,
  ScheduleResult,
  Task,
  TimelineEvent,
  TimelineEventType,
  Verification,
  WebhookConfig,
  WebhookDelivery,
} from "../schema/domain.js";
import {
  AttachFeatureDemoInputSchema,
  CommitScheduleInputSchema,
  DeleteEntityInputSchema,
  DeleteFeatureInputSchema,
  DeleteProjectInputSchema,
  DeleteTaskInputSchema,
  DeleteWebhookInputSchema,
  DeriveTasksFromGraphInputSchema,
  FreezeReleaseInputSchema,
  GenerateSpecFromNLInputSchema,
  InsertAdhocTaskInputSchema,
  ReportVerificationResultInputSchema,
  UpsertEntityInputSchema,
  UpsertFeatureSpecInputSchema,
  UpsertProjectInputSchema,
  UpsertReleaseInputSchema,
  UpsertTaskInputSchema,
  UpsertVerificationInputSchema,
  UpsertWebhookInputSchema,
  type ActorMeta,
  type AttachFeatureDemoInput,
  type CommitScheduleInput,
  type DeleteEntityInput,
  type DeleteFeatureInput,
  type DeleteProjectInput,
  type DeleteTaskInput,
  type DeleteWebhookInput,
  type DeriveTasksFromGraphInput,
  type FreezeReleaseInput,
  type GenerateSpecFromNLInput,
  type InsertAdhocTaskInput,
  type ReportVerificationResultInput,
  type UpsertEntityInput,
  type UpsertFeatureSpecInput,
  type UpsertProjectInput,
  type UpsertReleaseInput,
  type UpsertTaskInput,
  type UpsertVerificationInput,
  type UpsertWebhookInput,
} from "../schema/commands.js";
import {
  synthesizeSpecFromNaturalLanguage,
  type GeneratedSpecResult,
} from "../generator/generateSpecFromNL.js";
import { computeSchedule } from "../scheduler/computeSchedule.js";

export interface PrismRepository {
  // Projects
  listProjects(): Project[];
  getProject(id: string): Project | null;
  upsertProject(project: Project): Project;
  deleteProject(id: string): boolean;

  // Entities
  listEntities(): Entity[];
  upsertEntity(entity: Entity): Entity;
  deleteEntity(id: string): boolean;

  // Releases
  listReleases(): Release[];
  getRelease(id: string): Release | null;
  upsertRelease(release: Release): Release;

  // Features
  listFeatures(): Feature[];
  getFeature(id: string): Feature | null;
  upsertFeature(feature: Feature): Feature;
  deleteFeature(id: string): boolean;

  // Tasks
  listTasksByFeature(featureId: string): Task[];
  getTask(id: string): Task | null;
  upsertTask(task: Task): Task;
  replaceFeatureTasks(featureId: string, tasks: Task[]): Task[];
  deleteTask(id: string): boolean;

  // Verifications
  listVerificationsByFeature(featureId: string): Verification[];
  getVerification(id: string): Verification | null;
  upsertVerification(verification: Verification): Verification;

  // Timeline Events (Event Sourcing)
  listTimelineEvents(featureId: string): TimelineEvent[];
  appendTimelineEvent(event: Omit<TimelineEvent, "seq">): TimelineEvent;

  // Webhooks & Deliveries (Phase 3)
  listWebhooks(): WebhookConfig[];
  getWebhook(id: string): WebhookConfig | null;
  upsertWebhook(webhook: WebhookConfig): WebhookConfig;
  deleteWebhook(id: string): boolean;
  listWebhookDeliveries(limit?: number): WebhookDelivery[];
  recordWebhookDelivery(delivery: WebhookDelivery): WebhookDelivery;
}

export interface BroadcastEvent {
  type: "COMMAND_EXECUTED";
  command: string;
  featureId?: string;
  event?: TimelineEvent;
  timestamp: number;
}

export interface NotificationDispatchEvent {
  eventType: NotificationEventType;
  title: string;
  summary: string;
  featureId?: string;
  releaseId?: string;
  details: Record<string, unknown>;
  timestamp: number;
}

export interface CommandServiceOptions {
  repo: PrismRepository;
  onBroadcast?: (msg: BroadcastEvent) => void;
  onNotify?: (notification: NotificationDispatchEvent) => void;
  llmSpecGenerator?: (params: {
    prompt: string;
    titleHint?: string;
    knownEntities: { type: string; name: string }[];
  }) => Promise<GeneratedSpecResult | null>;
  now?: () => number;
}

function makeId(prefix: string): string {
  const uuid =
    typeof globalThis.crypto?.randomUUID === "function"
      ? globalThis.crypto.randomUUID().replace(/-/g, "")
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${uuid.slice(0, 12)}`;
}

function resolveActor(actor?: ActorMeta): { actorType: "human" | "agent"; actorName: string } {
  return {
    actorType: actor?.actorType ?? "human",
    actorName: actor?.actorName ?? "developer",
  };
}

/**
 * 统一 Command 层：UI REST API 与 MCP Server 100% 透传调用的唯一写入口。
 * 所有写操作内部自动完成：Zod 参数校验 -> 持久化 -> 追加 Timeline Event -> WebSocket 实时广播 & Webhook 通知。
 */
export function createPrismCommands(options: CommandServiceOptions) {
  const { repo, onBroadcast, onNotify, llmSpecGenerator } = options;
  const now = options.now ?? (() => Date.now());

  const recordEvent = (params: {
    featureId: string;
    eventType: TimelineEventType;
    payload: Record<string, unknown>;
    tag?: string;
    actor?: ActorMeta;
    commandName: string;
  }): TimelineEvent => {
    const actor = resolveActor(params.actor);
    const created = repo.appendTimelineEvent({
      id: makeId("evt"),
      featureId: params.featureId,
      actorType: actor.actorType,
      actorName: actor.actorName,
      eventType: params.eventType,
      payload: params.payload,
      tag: params.tag ?? null,
      createdAt: now(),
    });
    onBroadcast?.({
      type: "COMMAND_EXECUTED",
      command: params.commandName,
      featureId: params.featureId,
      event: created,
      timestamp: now(),
    });
    return created;
  };

  return {
    // --- Queries (also shared cleanly by REST & MCP) ---
    listProjects: () => repo.listProjects(),
    listFeatures: () => repo.listFeatures(),
    getFeatureDetail: (featureId: string) => {
      const feature = repo.getFeature(featureId);
      if (!feature) return null;
      const tasks = repo.listTasksByFeature(featureId);
      const verifications = repo.listVerificationsByFeature(featureId);
      const events = repo.listTimelineEvents(featureId);
      const schedule = computeSchedule(tasks);
      return { feature, tasks, verifications, events, schedule };
    },
    getSchedule: (featureId: string, dailyCapacityHours = 8): ScheduleResult => {
      const tasks = repo.listTasksByFeature(featureId);
      return computeSchedule(tasks, { dailyCapacityHours });
    },
    listTimelineEvents: (featureId: string) => repo.listTimelineEvents(featureId),
    listVerifications: (featureId: string) => repo.listVerificationsByFeature(featureId),
    listEntities: () => repo.listEntities(),
    listReleases: () => repo.listReleases(),

    // --- Unified Commands (1:1 UI & MCP) ---
    upsertProject(rawInput: UpsertProjectInput) {
      const input = UpsertProjectInputSchema.parse(rawInput);
      const existing = input.id ? repo.getProject(input.id) : null;
      const count = repo.listProjects().length;
      const project: Project = {
        id: input.id ?? makeId("prj"),
        code: input.code ?? existing?.code ?? `PRJ-${String(count + 1).padStart(2, "0")}`,
        name: input.name,
        description: input.description ?? existing?.description ?? "",
        status: input.status ?? existing?.status ?? "active",
        createdAt: existing?.createdAt ?? now(),
      };
      const saved = repo.upsertProject(project);
      onBroadcast?.({
        type: "COMMAND_EXECUTED",
        command: "upsertProject",
        timestamp: now(),
      });
      return { project: saved };
    },

    deleteProject(rawInput: DeleteProjectInput) {
      const input = DeleteProjectInputSchema.parse(rawInput);
      const deleted = repo.deleteProject(input.projectId);
      onBroadcast?.({
        type: "COMMAND_EXECUTED",
        command: "deleteProject",
        timestamp: now(),
      });
      return { deleted, projectId: input.projectId };
    },

    upsertFeatureSpec(rawInput: UpsertFeatureSpecInput) {
      const input = UpsertFeatureSpecInputSchema.parse(rawInput);
      const existing = input.id ? repo.getFeature(input.id) : null;
      const allFeatures = repo.listFeatures();
      const level = input.level ?? existing?.level ?? (input.parentId ? "sub_requirement" : "sub_requirement");
      const priority = input.priority ?? existing?.priority ?? "P1";
      const autoCode =
        level === "requirement"
          ? `REQ-${String(allFeatures.filter((f) => f.level === "requirement").length + 1).padStart(2, "0")}`
          : `${priority}-${allFeatures.filter((f) => f.level === "sub_requirement").length + 1}`;

      const feature: Feature = {
        id: input.id ?? makeId("feat"),
        projectId:
          input.projectId !== undefined ? input.projectId : (existing?.projectId ?? null),
        parentId:
          input.parentId !== undefined ? input.parentId : (existing?.parentId ?? null),
        level,
        priority,
        reqCode: input.reqCode ?? existing?.reqCode ?? autoCode,
        releaseId: input.releaseId !== undefined ? input.releaseId : (existing?.releaseId ?? null),
        title: input.title,
        status: input.status ?? existing?.status ?? "modeling",
        spec: input.spec,
        updatedAt: now(),
      };
      const saved = repo.upsertFeature(feature);
      const event = recordEvent({
        featureId: saved.id,
        eventType: "SPEC_UPDATED",
        payload: { title: saved.title, status: saved.status, spec: saved.spec },
        tag: input.tag ?? (existing ? undefined : "Day0 初始 Spec"),
        actor: input.actor,
        commandName: "upsertFeatureSpec",
      });
      return { feature: saved, event };
    },

    deleteFeature(rawInput: DeleteFeatureInput) {
      const input = DeleteFeatureInputSchema.parse(rawInput);
      const deleted = repo.deleteFeature(input.featureId);
      onBroadcast?.({
        type: "COMMAND_EXECUTED",
        command: "deleteFeature",
        featureId: input.featureId,
        timestamp: now(),
      });
      return { deleted, featureId: input.featureId };
    },

    deriveTasksFromGraph(rawInput: DeriveTasksFromGraphInput) {
      const input = DeriveTasksFromGraphInputSchema.parse(rawInput);
      const feature = repo.getFeature(input.featureId);
      if (!feature) {
        throw new Error(`Feature not found: ${input.featureId}`);
      }

      const spec = feature.spec;
      const existingTasks = repo.listTasksByFeature(feature.id);
      const selectedNodes =
        input.nodeIds && input.nodeIds.length > 0
          ? spec.nodes.filter((n) => input.nodeIds!.includes(n.id))
          : spec.nodes.filter((n) => n.nodeType !== "fallback");

      const derivedTasks: Task[] = [];
      const nodeToTaskIds = new Map<string, string[]>();

      let contractTaskId: string | null = null;
      if (input.contractFirst) {
        contractTaskId = makeId("tsk");
        derivedTasks.push({
          id: contractTaskId,
          featureId: feature.id,
          sourceNodeId: selectedNodes[0]?.id ?? null,
          title: `接口契约与 Mock 就绪：${spec.trigger.entryPoint}`,
          kind: "contract",
          assignee: input.defaultAssignees?.contract ?? "Alex",
          estimateHours: 2,
          startAt: input.baselineStartAt ?? null,
          endAt: null,
          status: "todo",
          deps: [],
        });
      }

      // First pass: create task(s) per selected flow node
      for (const node of selectedNodes) {
        if (input.contractFirst && node.nodeType === "trigger") {
          const feTaskId = makeId("tsk");
          derivedTasks.push({
            id: feTaskId,
            featureId: feature.id,
            sourceNodeId: node.id,
            title: `[前端/接入] ${node.label}`,
            kind: "derived",
            assignee: input.defaultAssignees?.frontend ?? "Mia",
            estimateHours: node.estimatedHours ?? 4,
            startAt: null,
            endAt: null,
            status: "todo",
            deps: contractTaskId ? [contractTaskId] : [],
          });
          nodeToTaskIds.set(node.id, [feTaskId]);
          continue;
        }

        const taskId = makeId("tsk");
        const role = node.roleHint ?? (node.nodeType === "downstream" ? "backend" : "backend");
        const assignee =
          role === "frontend"
            ? (input.defaultAssignees?.frontend ?? "Mia")
            : role === "qa"
              ? (input.defaultAssignees?.qa ?? "Noah")
              : (input.defaultAssignees?.backend ?? "Liam");

        derivedTasks.push({
          id: taskId,
          featureId: feature.id,
          sourceNodeId: node.id,
          title: node.label,
          kind: "derived",
          assignee,
          estimateHours: node.estimatedHours ?? (node.nodeType === "gate" ? 3 : 5),
          startAt: null,
          endAt: null,
          status: "todo",
          deps: contractTaskId ? [contractTaskId] : [],
        });
        nodeToTaskIds.set(node.id, [taskId]);
      }

      // Second pass: inherit DAG dependencies from happy-path edges
      const happyEdges = spec.edges.filter((e) => e.branch === "happy");
      for (const edge of happyEdges) {
        const srcTasks = nodeToTaskIds.get(edge.source);
        const dstTasks = nodeToTaskIds.get(edge.target);
        if (!srcTasks || !dstTasks) continue;

        // With contractFirst enabled, trigger->first-backend decouples so FE and BE run in parallel after contract!
        const srcNode = spec.nodes.find((n) => n.id === edge.source);
        if (input.contractFirst && srcNode?.nodeType === "trigger") {
          continue;
        }

        for (const dstId of dstTasks) {
          const dst = derivedTasks.find((t) => t.id === dstId);
          if (!dst) continue;
          for (const srcId of srcTasks) {
            if (!dst.deps.includes(srcId)) {
              dst.deps.push(srcId);
            }
          }
        }
      }

      const merged = [...existingTasks, ...derivedTasks];
      const schedule = computeSchedule(merged, {
        baselineStartAt: input.baselineStartAt,
      });

      const persistedTasks: Task[] = schedule.scheduledTasks.map((st) => ({
        id: st.id,
        featureId: st.featureId,
        sourceNodeId: st.sourceNodeId,
        title: st.title,
        kind: st.kind,
        assignee: st.assignee,
        estimateHours: st.estimateHours,
        startAt: st.computedStartAt,
        endAt: st.computedEndAt,
        status: st.status,
        deps: st.deps,
      }));

      repo.replaceFeatureTasks(feature.id, persistedTasks);

      const event = recordEvent({
        featureId: feature.id,
        eventType: "TASKS_DERIVED",
        payload: {
          derivedCount: derivedTasks.length,
          contractFirst: input.contractFirst,
          baselineStartAt: schedule.baselineStartAt,
          replaceExisting: true,
          tasks: persistedTasks,
        },
        tag: input.tag ?? "图生任务初始排期",
        actor: input.actor,
        commandName: "deriveTasksFromGraph",
      });

      return { tasks: persistedTasks, schedule, event };
    },

    upsertTask(rawInput: UpsertTaskInput) {
      const input = UpsertTaskInputSchema.parse(rawInput);
      const feature = repo.getFeature(input.featureId);
      if (!feature) {
        throw new Error(`Feature not found: ${input.featureId}`);
      }
      const prevTask = input.id ? repo.getTask(input.id) : null;
      const task: Task = {
        id: input.id ?? makeId("tsk"),
        featureId: input.featureId,
        sourceNodeId: input.sourceNodeId ?? null,
        title: input.title,
        kind: input.kind,
        assignee: input.assignee ?? null,
        estimateHours: input.estimateHours,
        startAt: input.startAt ?? null,
        endAt: input.endAt ?? null,
        status: input.status,
        deps: input.deps,
      };
      repo.upsertTask(task);
      const allTasks = repo.listTasksByFeature(input.featureId);
      const schedule = computeSchedule(allTasks);
      const persisted = schedule.scheduledTasks.map((st) => ({
        id: st.id,
        featureId: st.featureId,
        sourceNodeId: st.sourceNodeId,
        title: st.title,
        kind: st.kind,
        assignee: st.assignee,
        estimateHours: st.estimateHours,
        startAt: st.computedStartAt,
        endAt: st.computedEndAt,
        status: st.status,
        deps: st.deps,
      }));
      repo.replaceFeatureTasks(input.featureId, persisted);
      const savedTask = persisted.find((t) => t.id === task.id) ?? task;

      const event = recordEvent({
        featureId: input.featureId,
        eventType: "TASK_UPSERTED",
        payload: { task: savedTask, tasks: persisted },
        tag: input.tag,
        actor: input.actor,
        commandName: "upsertTask",
      });

      if (prevTask?.status === "blocked" && savedTask.status !== "blocked") {
        onNotify?.({
          eventType: "BLOCKER_RESOLVED",
          title: `阻塞解除：${savedTask.title}`,
          summary: `功能「${feature.title}」中的任务「${savedTask.title}」已解除阻塞，当前状态：${savedTask.status}`,
          featureId: feature.id,
          details: { taskId: savedTask.id, assignee: savedTask.assignee, status: savedTask.status },
          timestamp: now(),
        });
      }

      return { task: savedTask, schedule, event };
    },

    deleteTask(rawInput: DeleteTaskInput) {
      const input = DeleteTaskInputSchema.parse(rawInput);
      const deleted = repo.deleteTask(input.taskId);
      const remaining = repo.listTasksByFeature(input.featureId).map((t) => ({
        ...t,
        deps: t.deps.filter((d) => d !== input.taskId),
      }));
      const schedule = computeSchedule(remaining);
      const persisted = schedule.scheduledTasks.map((st) => ({
        id: st.id,
        featureId: st.featureId,
        sourceNodeId: st.sourceNodeId,
        title: st.title,
        kind: st.kind,
        assignee: st.assignee,
        estimateHours: st.estimateHours,
        startAt: st.computedStartAt,
        endAt: st.computedEndAt,
        status: st.status,
        deps: st.deps,
      }));
      repo.replaceFeatureTasks(input.featureId, persisted);
      const event = recordEvent({
        featureId: input.featureId,
        eventType: "TASK_DELETED",
        payload: { taskId: input.taskId, tasks: persisted },
        actor: input.actor,
        commandName: "deleteTask",
      });
      return { deleted, schedule, event };
    },

    commitSchedule(rawInput: CommitScheduleInput) {
      const input = CommitScheduleInputSchema.parse(rawInput);
      const existing = repo.listTasksByFeature(input.featureId);
      const adjMap = new Map(input.adjustments.map((a) => [a.taskId, a]));

      const updated = existing.map((t) => {
        const adj = adjMap.get(t.id);
        if (!adj) return t;
        return {
          ...t,
          assignee: adj.assignee !== undefined ? adj.assignee : t.assignee,
          estimateHours: adj.estimateHours ?? t.estimateHours,
          startAt: adj.startAt !== undefined ? adj.startAt : t.startAt,
          endAt: adj.endAt !== undefined ? adj.endAt : t.endAt,
          status: adj.status ?? t.status,
          deps: adj.deps ?? t.deps,
        };
      });

      const schedule = computeSchedule(updated, {
        baselineStartAt: input.baselineStartAt,
        dailyCapacityHours: input.dailyCapacityHours,
      });

      const persisted: Task[] = schedule.scheduledTasks.map((st) => ({
        id: st.id,
        featureId: st.featureId,
        sourceNodeId: st.sourceNodeId,
        title: st.title,
        kind: st.kind,
        assignee: st.assignee,
        estimateHours: st.estimateHours,
        startAt: st.computedStartAt,
        endAt: st.computedEndAt,
        status: st.status,
        deps: st.deps,
      }));
      repo.replaceFeatureTasks(input.featureId, persisted);

      const event = recordEvent({
        featureId: input.featureId,
        eventType: "SCHEDULE_COMMITTED",
        payload: {
          reason: input.reason ?? "排期关键帧提交",
          baselineStartAt: schedule.baselineStartAt,
          projectEndAt: schedule.projectEndAt,
          criticalPathIds: schedule.criticalPathIds,
          tasks: persisted,
        },
        tag: input.tag ?? "排期演化提交",
        actor: input.actor,
        commandName: "commitSchedule",
      });

      return { tasks: persisted, schedule, event };
    },

    insertAdhocTask(rawInput: InsertAdhocTaskInput) {
      const input = InsertAdhocTaskInputSchema.parse(rawInput);
      const existing = repo.listTasksByFeature(input.featureId);
      const beforeSchedule = computeSchedule(existing);

      const interruptTask: Task = {
        id: makeId("adhoc"),
        featureId: input.featureId,
        sourceNodeId: input.sourceNodeId ?? null,
        title: input.title,
        kind: "adhoc_interrupt",
        assignee: input.assignee,
        estimateHours: input.estimateHours,
        startAt: input.startAt,
        endAt: null,
        status: "in_progress",
        deps: [],
      };

      const nextTasks = [...existing, interruptTask];
      const afterSchedule = computeSchedule(nextTasks, {
        baselineStartAt: beforeSchedule.baselineStartAt,
      });

      const persisted: Task[] = afterSchedule.scheduledTasks.map((st) => ({
        id: st.id,
        featureId: st.featureId,
        sourceNodeId: st.sourceNodeId,
        title: st.title,
        kind: st.kind,
        assignee: st.assignee,
        estimateHours: st.estimateHours,
        startAt: st.computedStartAt,
        endAt: st.computedEndAt,
        status: st.status,
        deps: st.deps,
      }));
      repo.replaceFeatureTasks(input.featureId, persisted);

      const delayHours = Number(
        Math.max(0, afterSchedule.totalDurationHours - beforeSchedule.totalDurationHours).toFixed(2),
      );
      const squeezedTaskIds = afterSchedule.scheduledTasks
        .filter((t) => t.wasSqueezedByInterrupt)
        .map((t) => t.id);

      const savedInterrupt = persisted.find((t) => t.id === interruptTask.id) ?? interruptTask;

      const event = recordEvent({
        featureId: input.featureId,
        eventType: "ADHOC_INSERTED",
        payload: {
          interruptTask: savedInterrupt,
          reason: input.reason ?? "临时插单挤压",
          delayHours,
          squeezedTaskIds,
          tasks: persisted,
        },
        tag: input.tag ?? `突发插单：${input.title}`,
        actor: input.actor,
        commandName: "insertAdhocTask",
      });

      if (delayHours > 0) {
        const feat = repo.getFeature(input.featureId);
        onNotify?.({
          eventType: "ADHOC_DELAY_IMPACT",
          title: `临时插单导致排期顺延 +${delayHours}h`,
          summary: `「${feat?.title ?? input.featureId}」插入突发任务「${input.title}」（负责人 ${input.assignee}，${input.estimateHours}h），挤压 ${squeezedTaskIds.length} 个任务并导致发版顺延 +${delayHours}h`,
          featureId: input.featureId,
          details: {
            interruptTaskId: savedInterrupt.id,
            assignee: input.assignee,
            delayHours,
            squeezedTaskIds,
          },
          timestamp: now(),
        });
      }

      return {
        interruptTask: savedInterrupt,
        delayHours,
        squeezedTaskIds,
        schedule: afterSchedule,
        event,
      };
    },

    upsertVerification(rawInput: UpsertVerificationInput) {
      const input = UpsertVerificationInputSchema.parse(rawInput);
      const existing = input.id ? repo.getVerification(input.id) : null;
      const verification: Verification = {
        id: input.id ?? makeId("ver"),
        featureId: input.featureId,
        taskId: input.taskId ?? existing?.taskId ?? null,
        targetEnv: input.targetEnv ?? existing?.targetEnv ?? null,
        title: input.title,
        expectation: input.expectation,
        status: input.status,
        evidence: existing?.evidence ?? null,
        updatedAt: now(),
      };
      const saved = repo.upsertVerification(verification);
      const event = recordEvent({
        featureId: saved.featureId,
        eventType: "VERIFICATION_UPSERTED",
        payload: { verification: saved },
        actor: input.actor,
        commandName: "upsertVerification",
      });
      return { verification: saved, event };
    },

    reportVerificationResult(rawInput: ReportVerificationResultInput) {
      const input = ReportVerificationResultInputSchema.parse(rawInput);
      const existing = repo.getVerification(input.verificationId);
      if (!existing) {
        throw new Error(`Verification not found: ${input.verificationId}`);
      }

      const updated: Verification = {
        ...existing,
        status: input.status,
        evidence: input.evidence
          ? { ...input.evidence, reportedAt: input.evidence.reportedAt ?? now() }
          : existing.evidence,
        updatedAt: now(),
      };
      const saved = repo.upsertVerification(updated);

      let reflowTask: Task | null = null;
      let schedule: ScheduleResult | null = null;
      let persistedTasks: Task[] | undefined;

      if (input.status === "failed" && input.autoReflowOnFail !== "none") {
        const currentTasks = repo.listTasksByFeature(saved.featureId);
        const relatedTask = saved.taskId
          ? currentTasks.find((t) => t.id === saved.taskId)
          : undefined;
        const assignee = input.reflowAssignee ?? relatedTask?.assignee ?? "Liam";
        const currentSchedule = computeSchedule(currentTasks);

        reflowTask = {
          id: makeId(input.autoReflowOnFail === "adhoc_interrupt" ? "adhoc" : "fix"),
          featureId: saved.featureId,
          sourceNodeId: relatedTask?.sourceNodeId ?? null,
          title: `[验证失败修复] ${saved.title}`,
          kind: input.autoReflowOnFail === "adhoc_interrupt" ? "adhoc_interrupt" : "bugfix",
          assignee,
          estimateHours: input.reflowEstimateHours,
          startAt:
            input.autoReflowOnFail === "adhoc_interrupt"
              ? relatedTask?.endAt ?? currentSchedule.baselineStartAt
              : null,
          endAt: null,
          status: "todo",
          deps:
            input.autoReflowOnFail === "bugfix" && relatedTask ? [relatedTask.id] : [],
        };

        const nextTasks = [...currentTasks, reflowTask];
        schedule = computeSchedule(nextTasks, {
          baselineStartAt: currentSchedule.baselineStartAt,
        });
        persistedTasks = schedule.scheduledTasks.map((st) => ({
          id: st.id,
          featureId: st.featureId,
          sourceNodeId: st.sourceNodeId,
          title: st.title,
          kind: st.kind,
          assignee: st.assignee,
          estimateHours: st.estimateHours,
          startAt: st.computedStartAt,
          endAt: st.computedEndAt,
          status: st.status,
          deps: st.deps,
        }));
        repo.replaceFeatureTasks(saved.featureId, persistedTasks);
        reflowTask = persistedTasks.find((t) => t.id === reflowTask!.id) ?? reflowTask;
      }

      const event = recordEvent({
        featureId: saved.featureId,
        eventType: "VERIFICATION_REPORTED",
        payload: {
          verification: saved,
          reflowTask,
          ...(persistedTasks ? { tasks: persistedTasks } : {}),
        },
        tag:
          input.tag ??
          (saved.status === "passed"
            ? `验证通过：${saved.title}`
            : saved.status === "failed"
              ? `验证失败：${saved.title}`
              : undefined),
        actor: input.actor ?? { actorType: "agent", actorName: input.evidence?.agentName ?? "external-agent" },
        commandName: "reportVerificationResult",
      });

      const feat = repo.getFeature(saved.featureId);
      if (saved.status === "failed") {
        onNotify?.({
          eventType: "VERIFICATION_FAILED",
          title: `验证失败：${saved.title}`,
          summary: `「${feat?.title ?? saved.featureId}」验证点「${saved.title}」执行失败${reflowTask ? `，已自动派生修复任务「${reflowTask.title}」` : ""}`,
          featureId: saved.featureId,
          details: {
            verificationId: saved.id,
            targetEnv: saved.targetEnv,
            evidenceSummary: saved.evidence?.summary ?? null,
            reflowTaskId: reflowTask?.id ?? null,
          },
          timestamp: now(),
        });
      } else if (saved.status === "passed") {
        const allVers = repo.listVerificationsByFeature(saved.featureId);
        if (allVers.length > 0 && allVers.every((v) => v.status === "passed")) {
          onNotify?.({
            eventType: "VERIFICATION_ALL_PASSED",
            title: `验证全绿：${feat?.title ?? saved.featureId}`,
            summary: `功能「${feat?.title ?? saved.featureId}」全部 ${allVers.length} 个验证点均已通过！`,
            featureId: saved.featureId,
            details: { totalVerifications: allVers.length, lastVerificationId: saved.id },
            timestamp: now(),
          });
        }
      }

      return { verification: saved, reflowTask, schedule, event };
    },

    upsertEntity(rawInput: UpsertEntityInput) {
      const input = UpsertEntityInputSchema.parse(rawInput);
      const entity: Entity = {
        id: input.id ?? makeId("ent"),
        type: input.type,
        name: input.name,
        meta: input.meta,
      };
      const saved = repo.upsertEntity(entity);
      onBroadcast?.({
        type: "COMMAND_EXECUTED",
        command: "upsertEntity",
        timestamp: now(),
      });
      return { entity: saved };
    },

    deleteEntity(rawInput: DeleteEntityInput) {
      const input = DeleteEntityInputSchema.parse(rawInput);
      const deleted = repo.deleteEntity(input.entityId);
      onBroadcast?.({
        type: "COMMAND_EXECUTED",
        command: "deleteEntity",
        timestamp: now(),
      });
      return { deleted, entityId: input.entityId };
    },

    upsertRelease(rawInput: UpsertReleaseInput) {
      const input = UpsertReleaseInputSchema.parse(rawInput);
      const existing = input.id ? repo.getRelease(input.id) : null;
      const release: Release = {
        id: input.id ?? makeId("rel"),
        version: input.version,
        status: input.status,
        targetDate: input.targetDate ?? existing?.targetDate ?? null,
        frozenSnapshot: existing?.frozenSnapshot ?? null,
        createdAt: existing?.createdAt ?? now(),
      };
      const saved = repo.upsertRelease(release);
      onBroadcast?.({
        type: "COMMAND_EXECUTED",
        command: "upsertRelease",
        timestamp: now(),
      });
      return { release: saved };
    },

    listReleaseGates(): ReleaseGateSummary[] {
      const releases = repo.listReleases();
      const allFeatures = repo.listFeatures();
      return releases.map((release) => {
        const relFeatures = allFeatures.filter((f) => f.releaseId === release.id);
        let totalTasks = 0;
        let doneTasks = 0;
        let totalVerifications = 0;
        let passedVerifications = 0;
        let failedVerifications = 0;
        const blockers: string[] = [];

        for (const f of relFeatures) {
          const tasks = repo.listTasksByFeature(f.id);
          const vers = repo.listVerificationsByFeature(f.id);
          totalTasks += tasks.length;
          doneTasks += tasks.filter((t) => t.status === "done").length;
          totalVerifications += vers.length;
          passedVerifications += vers.filter((v) => v.status === "passed").length;
          failedVerifications += vers.filter((v) => v.status === "failed").length;

          const blockedTasks = tasks.filter((t) => t.status === "blocked");
          for (const bt of blockedTasks) {
            blockers.push(`阻塞任务：${f.title} / ${bt.title}`);
          }
          for (const fv of vers.filter((v) => v.status === "failed")) {
            blockers.push(`失败验证点：${f.title} / ${fv.title}`);
          }
        }

        const taskProgressPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
        const verificationPassRatePct =
          totalVerifications > 0
            ? Math.round((passedVerifications / totalVerifications) * 100)
            : 0;
        const gateReady =
          relFeatures.length > 0 &&
          totalTasks > 0 &&
          doneTasks === totalTasks &&
          failedVerifications === 0 &&
          (totalVerifications === 0 || passedVerifications === totalVerifications);

        return {
          release,
          featureIds: relFeatures.map((f) => f.id),
          featureCount: relFeatures.length,
          totalTasks,
          doneTasks,
          taskProgressPct,
          totalVerifications,
          passedVerifications,
          failedVerifications,
          verificationPassRatePct,
          gateReady,
          blockers,
        };
      });
    },

    freezeRelease(rawInput: FreezeReleaseInput) {
      const input = FreezeReleaseInputSchema.parse(rawInput);
      const existing = repo.getRelease(input.releaseId);
      if (!existing) {
        throw new Error(`Release not found: ${input.releaseId}`);
      }
      const features = repo.listFeatures().filter((f) => f.releaseId === existing.id);
      const featureSnapshots = features.map((f) => {
        const tasks = repo.listTasksByFeature(f.id);
        const verifications = repo.listVerificationsByFeature(f.id);
        const events = repo.listTimelineEvents(f.id);
        const schedule = computeSchedule(tasks);
        return { feature: f, tasks, verifications, events, schedule };
      });

      const frozen: Release = {
        ...existing,
        status: "frozen",
        frozenSnapshot: {
          frozenAt: now(),
          featureCount: features.length,
          features: featureSnapshots,
        },
      };
      const saved = repo.upsertRelease(frozen);

      for (const f of features) {
        recordEvent({
          featureId: f.id,
          eventType: "RELEASE_FROZEN",
          payload: { releaseId: saved.id, version: saved.version },
          tag: `版本封板 ${saved.version}`,
          actor: input.actor,
          commandName: "freezeRelease",
        });
      }

      onBroadcast?.({
        type: "COMMAND_EXECUTED",
        command: "freezeRelease",
        timestamp: now(),
      });

      onNotify?.({
        eventType: "RELEASE_FROZEN",
        title: `版本已封板冻结：${saved.version}`,
        summary: `版本 ${saved.version} 已冻结快照，包含 ${features.length} 个功能点的流图、排期关键帧与验证证据。`,
        releaseId: saved.id,
        details: { version: saved.version, featureCount: features.length },
        timestamp: now(),
      });

      return { release: saved };
    },

    // --- Phase 3: Webhooks (IM Notifications) ---
    listWebhooks: () => repo.listWebhooks(),
    listWebhookDeliveries: (limit = 30) => repo.listWebhookDeliveries(limit),

    upsertWebhook(rawInput: UpsertWebhookInput) {
      const input = UpsertWebhookInputSchema.parse(rawInput);
      const existing = input.id ? repo.getWebhook(input.id) : null;
      const webhook: WebhookConfig = {
        id: input.id ?? makeId("wh"),
        name: input.name,
        provider: input.provider,
        url: input.url,
        events: input.events,
        enabled: input.enabled,
        createdAt: existing?.createdAt ?? now(),
      };
      const saved = repo.upsertWebhook(webhook);
      onBroadcast?.({
        type: "COMMAND_EXECUTED",
        command: "upsertWebhook",
        timestamp: now(),
      });
      return { webhook: saved };
    },

    deleteWebhook(rawInput: DeleteWebhookInput) {
      const input = DeleteWebhookInputSchema.parse(rawInput);
      const deleted = repo.deleteWebhook(input.webhookId);
      onBroadcast?.({
        type: "COMMAND_EXECUTED",
        command: "deleteWebhook",
        timestamp: now(),
      });
      return { deleted, webhookId: input.webhookId };
    },

    recordWebhookDelivery(delivery: Omit<WebhookDelivery, "id" | "createdAt">) {
      return repo.recordWebhookDelivery({
        ...delivery,
        id: makeId("whd"),
        createdAt: now(),
      });
    },

    // --- Phase 3: Natural Language -> 6D Spec Generation ---
    async generateFeatureSpec(rawInput: GenerateSpecFromNLInput) {
      const input = GenerateSpecFromNLInputSchema.parse(rawInput);
      const knownEntities = repo.listEntities().map((e) => ({ type: e.type, name: e.name }));

      let generated: GeneratedSpecResult | null = null;
      if (llmSpecGenerator) {
        try {
          generated = await llmSpecGenerator({
            prompt: input.prompt,
            titleHint: input.titleHint,
            knownEntities,
          });
        } catch {
          generated = null;
        }
      }

      if (!generated) {
        generated = synthesizeSpecFromNaturalLanguage({
          prompt: input.prompt,
          titleHint: input.titleHint,
          knownEntities,
        });
      }

      if (input.autoSave) {
        const existing = repo.listFeatures();
        const level = input.level ?? "sub_requirement";
        const priority = input.priority ?? "P1";
        const savedFeature: Feature = {
          id: makeId("feat"),
          projectId: input.projectId ?? null,
          parentId: input.parentId ?? null,
          level,
          priority,
          reqCode:
            input.reqCode ??
            (level === "requirement"
              ? `REQ-${String(existing.filter((f) => f.level === "requirement").length + 1).padStart(2, "0")}`
              : `${priority}-${existing.filter((f) => f.level === "sub_requirement").length + 1}`),
          releaseId: input.releaseId ?? null,
          title: generated.title,
          status: "modeling",
          spec: generated.spec,
          updatedAt: now(),
        };
        repo.upsertFeature(savedFeature);
        const event = recordEvent({
          featureId: savedFeature.id,
          eventType: "SPEC_UPDATED",
          payload: { title: savedFeature.title, status: savedFeature.status, spec: savedFeature.spec },
          tag: `AI 生成 6 维 Spec (${generated.engine})`,
          actor: input.actor ?? { actorType: "agent", actorName: generated.engine },
          commandName: "generateFeatureSpec",
        });
        return { ...generated, feature: savedFeature, event, existingCount: existing.length };
      }

      return generated;
    },

    /**
     * 挂载、更新或移除需求关联的 Remotion 动画/视频演示与分段章节标记
     */
    attachFeatureDemo(rawInput: AttachFeatureDemoInput) {
      const input = AttachFeatureDemoInputSchema.parse(rawInput);
      const existing = repo.getFeature(input.featureId);
      if (!existing) {
        throw new Error(`Feature ${input.featureId} not found`);
      }

      const actor = resolveActor(input.actor);
      const normalizedDemo = input.demo
        ? {
            ...input.demo,
            chapters: [...input.demo.chapters]
              .sort((a, b) => a.startSec - b.startSec)
              .map((ch, idx) => ({
                ...ch,
                id: ch.id ?? `ch_${idx + 1}`,
                endSec: Math.max(ch.endSec, ch.startSec + 1),
              })),
            updatedAt: now(),
            updatedBy: input.demo.updatedBy ?? actor.actorName,
          }
        : undefined;

      const nextSpec = { ...existing.spec };
      if (normalizedDemo) {
        nextSpec.demo = normalizedDemo;
      } else {
        delete nextSpec.demo;
      }

      const updated: Feature = {
        ...existing,
        spec: nextSpec,
        updatedAt: now(),
      };
      repo.upsertFeature(updated);

      const event = recordEvent({
        featureId: updated.id,
        eventType: "SPEC_UPDATED",
        payload: {
          title: updated.title,
          status: updated.status,
          spec: updated.spec,
        },
        tag: normalizedDemo
          ? `挂载动画演示（${normalizedDemo.chapters.length} 个章节）`
          : "移除动画演示",
        actor: input.actor,
        commandName: "attachFeatureDemo",
      });

      return { feature: updated, demo: normalizedDemo ?? null, event };
    },
  };
}

export type PrismCommands = ReturnType<typeof createPrismCommands>;
