import { asc, desc, eq, sql } from "drizzle-orm";
import type Database from "better-sqlite3";
import type {
  Entity,
  EntityType,
  Feature,
  FeatureSpec,
  FeatureStatus,
  NotificationEventType,
  Priority,
  PrismRepository,
  Project,
  ProjectStatus,
  Release,
  ReleaseStatus,
  RequirementLevel,
  Task,
  TaskKind,
  TaskStatus,
  TimelineEvent,
  TimelineEventType,
  Verification,
  VerificationEvidence,
  VerificationStatus,
  WebhookConfig,
  WebhookDelivery,
  WebhookProvider,
} from "@prism/core";
import type { PrismDb } from "./client.js";
import {
  entitiesTable,
  featuresTable,
  projectsTable,
  releasesTable,
  tasksTable,
  timelineEventsTable,
  verificationsTable,
  webhookDeliveriesTable,
  webhooksTable,
} from "./schema.js";

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class SqlitePrismRepository implements PrismRepository {
  constructor(
    private readonly db: PrismDb,
    private readonly sqlite: Database.Database,
  ) {}

  // --- Entities ---
  listEntities(): Entity[] {
    return this.db
      .select()
      .from(entitiesTable)
      .orderBy(asc(entitiesTable.type), asc(entitiesTable.name))
      .all()
      .map((row) => ({
        id: row.id,
        type: row.type as EntityType,
        name: row.name,
        meta: parseJson<Record<string, unknown>>(row.metaJson, {}),
      }));
  }

  upsertEntity(entity: Entity): Entity {
    this.db
      .insert(entitiesTable)
      .values({
        id: entity.id,
        type: entity.type,
        name: entity.name,
        metaJson: JSON.stringify(entity.meta ?? {}),
      })
      .onConflictDoUpdate({
        target: entitiesTable.id,
        set: {
          type: entity.type,
          name: entity.name,
          metaJson: JSON.stringify(entity.meta ?? {}),
        },
      })
      .run();
    return entity;
  }

  deleteEntity(id: string): boolean {
    const res = this.db.delete(entitiesTable).where(eq(entitiesTable.id, id)).run();
    return res.changes > 0;
  }

  // --- Releases ---
  listReleases(): Release[] {
    return this.db
      .select()
      .from(releasesTable)
      .orderBy(desc(releasesTable.createdAt))
      .all()
      .map((row) => ({
        id: row.id,
        version: row.version,
        status: row.status as ReleaseStatus,
        targetDate: row.targetDate,
        frozenSnapshot: parseJson<Record<string, unknown> | null>(row.frozenSnapshotJson, null),
        createdAt: row.createdAt,
      }));
  }

  getRelease(id: string): Release | null {
    const row = this.db.select().from(releasesTable).where(eq(releasesTable.id, id)).get();
    if (!row) return null;
    return {
      id: row.id,
      version: row.version,
      status: row.status as ReleaseStatus,
      targetDate: row.targetDate,
      frozenSnapshot: parseJson<Record<string, unknown> | null>(row.frozenSnapshotJson, null),
      createdAt: row.createdAt,
    };
  }

  upsertRelease(release: Release): Release {
    this.db
      .insert(releasesTable)
      .values({
        id: release.id,
        version: release.version,
        status: release.status,
        targetDate: release.targetDate,
        frozenSnapshotJson: release.frozenSnapshot ? JSON.stringify(release.frozenSnapshot) : null,
        createdAt: release.createdAt,
      })
      .onConflictDoUpdate({
        target: releasesTable.id,
        set: {
          version: release.version,
          status: release.status,
          targetDate: release.targetDate,
          frozenSnapshotJson: release.frozenSnapshot
            ? JSON.stringify(release.frozenSnapshot)
            : null,
        },
      })
      .run();
    return release;
  }

  // --- Projects ---
  listProjects(): Project[] {
    return this.db
      .select()
      .from(projectsTable)
      .orderBy(asc(projectsTable.createdAt))
      .all()
      .map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        description: row.description,
        status: row.status as ProjectStatus,
        createdAt: row.createdAt,
      }));
  }

  getProject(id: string): Project | null {
    const row = this.db.select().from(projectsTable).where(eq(projectsTable.id, id)).get();
    if (!row) return null;
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      description: row.description,
      status: row.status as ProjectStatus,
      createdAt: row.createdAt,
    };
  }

  upsertProject(project: Project): Project {
    this.db
      .insert(projectsTable)
      .values({
        id: project.id,
        code: project.code,
        name: project.name,
        description: project.description,
        status: project.status,
        createdAt: project.createdAt,
      })
      .onConflictDoUpdate({
        target: projectsTable.id,
        set: {
          code: project.code,
          name: project.name,
          description: project.description,
          status: project.status,
        },
      })
      .run();
    return project;
  }

  deleteProject(id: string): boolean {
    this.db
      .update(featuresTable)
      .set({ projectId: null })
      .where(eq(featuresTable.projectId, id))
      .run();
    const res = this.db.delete(projectsTable).where(eq(projectsTable.id, id)).run();
    return res.changes > 0;
  }

  // --- Features (Requirements & P-Level Sub-Requirements) ---
  listFeatures(): Feature[] {
    return this.db
      .select()
      .from(featuresTable)
      .orderBy(asc(featuresTable.priority), desc(featuresTable.updatedAt))
      .all()
      .map((row) => ({
        id: row.id,
        projectId: row.projectId,
        parentId: row.parentId,
        level: (row.level as RequirementLevel) || "sub_requirement",
        priority: (row.priority as Priority) || "P1",
        reqCode: row.reqCode || "",
        releaseId: row.releaseId,
        title: row.title,
        status: row.status as FeatureStatus,
        spec: JSON.parse(row.specJson) as FeatureSpec,
        updatedAt: row.updatedAt,
      }));
  }

  getFeature(id: string): Feature | null {
    const row = this.db.select().from(featuresTable).where(eq(featuresTable.id, id)).get();
    if (!row) return null;
    return {
      id: row.id,
      projectId: row.projectId,
      parentId: row.parentId,
      level: (row.level as RequirementLevel) || "sub_requirement",
      priority: (row.priority as Priority) || "P1",
      reqCode: row.reqCode || "",
      releaseId: row.releaseId,
      title: row.title,
      status: row.status as FeatureStatus,
      spec: JSON.parse(row.specJson) as FeatureSpec,
      updatedAt: row.updatedAt,
    };
  }

  upsertFeature(feature: Feature): Feature {
    this.db
      .insert(featuresTable)
      .values({
        id: feature.id,
        projectId: feature.projectId,
        parentId: feature.parentId,
        level: feature.level,
        priority: feature.priority,
        reqCode: feature.reqCode,
        releaseId: feature.releaseId,
        title: feature.title,
        status: feature.status,
        specJson: JSON.stringify(feature.spec),
        updatedAt: feature.updatedAt,
      })
      .onConflictDoUpdate({
        target: featuresTable.id,
        set: {
          projectId: feature.projectId,
          parentId: feature.parentId,
          level: feature.level,
          priority: feature.priority,
          reqCode: feature.reqCode,
          releaseId: feature.releaseId,
          title: feature.title,
          status: feature.status,
          specJson: JSON.stringify(feature.spec),
          updatedAt: feature.updatedAt,
        },
      })
      .run();
    return feature;
  }

  deleteFeature(id: string): boolean {
    // Cascade-delete decomposed child sub-requirements so no orphan P-level nodes remain
    this.db.delete(featuresTable).where(eq(featuresTable.parentId, id)).run();
    const res = this.db.delete(featuresTable).where(eq(featuresTable.id, id)).run();
    return res.changes > 0;
  }

  // --- Tasks ---
  listTasksByFeature(featureId: string): Task[] {
    return this.db
      .select()
      .from(tasksTable)
      .where(eq(tasksTable.featureId, featureId))
      .orderBy(asc(tasksTable.startAt), asc(tasksTable.id))
      .all()
      .map((row) => ({
        id: row.id,
        featureId: row.featureId,
        sourceNodeId: row.sourceNodeId,
        title: row.title,
        kind: row.kind as TaskKind,
        assignee: row.assignee,
        estimateHours: row.estimateHours,
        startAt: row.startAt,
        endAt: row.endAt,
        status: row.status as TaskStatus,
        deps: parseJson<string[]>(row.depsJson, []),
      }));
  }

  getTask(id: string): Task | null {
    const row = this.db.select().from(tasksTable).where(eq(tasksTable.id, id)).get();
    if (!row) return null;
    return {
      id: row.id,
      featureId: row.featureId,
      sourceNodeId: row.sourceNodeId,
      title: row.title,
      kind: row.kind as TaskKind,
      assignee: row.assignee,
      estimateHours: row.estimateHours,
      startAt: row.startAt,
      endAt: row.endAt,
      status: row.status as TaskStatus,
      deps: parseJson<string[]>(row.depsJson, []),
    };
  }

  upsertTask(task: Task): Task {
    this.db
      .insert(tasksTable)
      .values({
        id: task.id,
        featureId: task.featureId,
        sourceNodeId: task.sourceNodeId,
        title: task.title,
        kind: task.kind,
        assignee: task.assignee,
        estimateHours: task.estimateHours,
        startAt: task.startAt,
        endAt: task.endAt,
        status: task.status,
        depsJson: JSON.stringify(task.deps),
      })
      .onConflictDoUpdate({
        target: tasksTable.id,
        set: {
          sourceNodeId: task.sourceNodeId,
          title: task.title,
          kind: task.kind,
          assignee: task.assignee,
          estimateHours: task.estimateHours,
          startAt: task.startAt,
          endAt: task.endAt,
          status: task.status,
          depsJson: JSON.stringify(task.deps),
        },
      })
      .run();
    return task;
  }

  replaceFeatureTasks(featureId: string, tasks: Task[]): Task[] {
    const tx = this.sqlite.transaction((items: Task[]) => {
      const incomingIds = new Set(items.map((t) => t.id));
      const existing = this.listTasksByFeature(featureId);
      for (const old of existing) {
        if (!incomingIds.has(old.id)) {
          this.db.delete(tasksTable).where(eq(tasksTable.id, old.id)).run();
        }
      }
      for (const t of items) {
        this.upsertTask(t);
      }
    });
    tx(tasks);
    return tasks;
  }

  deleteTask(id: string): boolean {
    const res = this.db.delete(tasksTable).where(eq(tasksTable.id, id)).run();
    return res.changes > 0;
  }

  // --- Verifications ---
  listVerificationsByFeature(featureId: string): Verification[] {
    return this.db
      .select()
      .from(verificationsTable)
      .where(eq(verificationsTable.featureId, featureId))
      .orderBy(desc(verificationsTable.updatedAt))
      .all()
      .map((row) => ({
        id: row.id,
        featureId: row.featureId,
        taskId: row.taskId,
        targetEnv: row.targetEnv,
        title: row.title,
        expectation: row.expectation,
        status: row.status as VerificationStatus,
        evidence: parseJson<VerificationEvidence | null>(row.evidenceJson, null),
        updatedAt: row.updatedAt,
      }));
  }

  getVerification(id: string): Verification | null {
    const row = this.db
      .select()
      .from(verificationsTable)
      .where(eq(verificationsTable.id, id))
      .get();
    if (!row) return null;
    return {
      id: row.id,
      featureId: row.featureId,
      taskId: row.taskId,
      targetEnv: row.targetEnv,
      title: row.title,
      expectation: row.expectation,
      status: row.status as VerificationStatus,
      evidence: parseJson<VerificationEvidence | null>(row.evidenceJson, null),
      updatedAt: row.updatedAt,
    };
  }

  upsertVerification(verification: Verification): Verification {
    this.db
      .insert(verificationsTable)
      .values({
        id: verification.id,
        featureId: verification.featureId,
        taskId: verification.taskId,
        targetEnv: verification.targetEnv,
        title: verification.title,
        expectation: verification.expectation,
        status: verification.status,
        evidenceJson: verification.evidence ? JSON.stringify(verification.evidence) : null,
        updatedAt: verification.updatedAt,
      })
      .onConflictDoUpdate({
        target: verificationsTable.id,
        set: {
          taskId: verification.taskId,
          targetEnv: verification.targetEnv,
          title: verification.title,
          expectation: verification.expectation,
          status: verification.status,
          evidenceJson: verification.evidence ? JSON.stringify(verification.evidence) : null,
          updatedAt: verification.updatedAt,
        },
      })
      .run();
    return verification;
  }

  // --- Timeline Events ---
  listTimelineEvents(featureId: string): TimelineEvent[] {
    return this.db
      .select()
      .from(timelineEventsTable)
      .where(eq(timelineEventsTable.featureId, featureId))
      .orderBy(asc(timelineEventsTable.seq))
      .all()
      .map((row) => ({
        id: row.id,
        featureId: row.featureId,
        seq: row.seq,
        actorType: row.actorType as "human" | "agent",
        actorName: row.actorName,
        eventType: row.eventType as TimelineEventType,
        payload: parseJson<Record<string, unknown>>(row.payloadJson, {}),
        tag: row.tag,
        createdAt: row.createdAt,
      }));
  }

  appendTimelineEvent(event: Omit<TimelineEvent, "seq">): TimelineEvent {
    const tx = this.sqlite.transaction(() => {
      const row = this.db
        .select({ maxSeq: sql<number>`COALESCE(MAX(${timelineEventsTable.seq}), 0)` })
        .from(timelineEventsTable)
        .where(eq(timelineEventsTable.featureId, event.featureId))
        .get();
      const nextSeq = (row?.maxSeq ?? 0) + 1;

      this.db
        .insert(timelineEventsTable)
        .values({
          id: event.id,
          featureId: event.featureId,
          seq: nextSeq,
          actorType: event.actorType,
          actorName: event.actorName,
          eventType: event.eventType,
          payloadJson: JSON.stringify(event.payload),
          tag: event.tag,
          createdAt: event.createdAt,
        })
        .run();

      return { ...event, seq: nextSeq };
    });

    return tx();
  }

  // --- Webhooks & Deliveries ---
  listWebhooks(): WebhookConfig[] {
    return this.db
      .select()
      .from(webhooksTable)
      .orderBy(desc(webhooksTable.createdAt))
      .all()
      .map((row) => ({
        id: row.id,
        name: row.name,
        provider: row.provider as WebhookProvider,
        url: row.url,
        events: parseJson<NotificationEventType[]>(row.eventsJson, []),
        enabled: row.enabled !== 0,
        createdAt: row.createdAt,
      }));
  }

  getWebhook(id: string): WebhookConfig | null {
    const row = this.db.select().from(webhooksTable).where(eq(webhooksTable.id, id)).get();
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      provider: row.provider as WebhookProvider,
      url: row.url,
      events: parseJson<NotificationEventType[]>(row.eventsJson, []),
      enabled: row.enabled !== 0,
      createdAt: row.createdAt,
    };
  }

  upsertWebhook(webhook: WebhookConfig): WebhookConfig {
    this.db
      .insert(webhooksTable)
      .values({
        id: webhook.id,
        name: webhook.name,
        provider: webhook.provider,
        url: webhook.url,
        eventsJson: JSON.stringify(webhook.events),
        enabled: webhook.enabled ? 1 : 0,
        createdAt: webhook.createdAt,
      })
      .onConflictDoUpdate({
        target: webhooksTable.id,
        set: {
          name: webhook.name,
          provider: webhook.provider,
          url: webhook.url,
          eventsJson: JSON.stringify(webhook.events),
          enabled: webhook.enabled ? 1 : 0,
        },
      })
      .run();
    return webhook;
  }

  deleteWebhook(id: string): boolean {
    const res = this.db.delete(webhooksTable).where(eq(webhooksTable.id, id)).run();
    return res.changes > 0;
  }

  listWebhookDeliveries(limit = 30): WebhookDelivery[] {
    return this.db
      .select()
      .from(webhookDeliveriesTable)
      .orderBy(desc(webhookDeliveriesTable.createdAt))
      .limit(limit)
      .all()
      .map((row) => ({
        id: row.id,
        webhookId: row.webhookId,
        webhookName: row.webhookName,
        eventType: row.eventType as NotificationEventType,
        status: row.status as "sent" | "failed",
        httpStatus: row.httpStatus,
        payload: parseJson<Record<string, unknown>>(row.payloadJson, {}),
        errorMessage: row.errorMessage,
        createdAt: row.createdAt,
      }));
  }

  recordWebhookDelivery(delivery: WebhookDelivery): WebhookDelivery {
    this.db
      .insert(webhookDeliveriesTable)
      .values({
        id: delivery.id,
        webhookId: delivery.webhookId,
        webhookName: delivery.webhookName,
        eventType: delivery.eventType,
        status: delivery.status,
        httpStatus: delivery.httpStatus,
        payloadJson: JSON.stringify(delivery.payload),
        errorMessage: delivery.errorMessage,
        createdAt: delivery.createdAt,
      })
      .run();
    return delivery;
  }
}
