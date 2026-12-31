import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const entitiesTable = sqliteTable("entities", {
  id: text("id").primaryKey(),
  type: text("type").notNull(), // 'service' | 'repo' | 'env' | 'table'
  name: text("name").notNull().unique(),
  metaJson: text("meta_json"),
});

export const releasesTable = sqliteTable("releases", {
  id: text("id").primaryKey(),
  version: text("version").notNull().unique(),
  status: text("status").notNull(), // 'planning' | 'active' | 'frozen'
  targetDate: text("target_date"),
  frozenSnapshotJson: text("frozen_snapshot_json"),
  createdAt: integer("created_at").notNull(),
});

export const projectsTable = sqliteTable("projects", {
  id: text("id").primaryKey(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  status: text("status").notNull().default("active"),
  createdAt: integer("created_at").notNull(),
});

export const featuresTable = sqliteTable("features", {
  id: text("id").primaryKey(),
  projectId: text("project_id").references(() => projectsTable.id, { onDelete: "set null" }),
  parentId: text("parent_id"),
  level: text("level").notNull().default("sub_requirement"),
  priority: text("priority").notNull().default("P1"),
  reqCode: text("req_code").notNull().default(""),
  releaseId: text("release_id").references(() => releasesTable.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  status: text("status").notNull(),
  specJson: text("spec_json").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const tasksTable = sqliteTable("tasks", {
  id: text("id").primaryKey(),
  featureId: text("feature_id")
    .notNull()
    .references(() => featuresTable.id, { onDelete: "cascade" }),
  sourceNodeId: text("source_node_id"),
  title: text("title").notNull(),
  kind: text("kind").notNull(), // 'derived' | 'contract' | 'adhoc_interrupt' | 'bugfix'
  assignee: text("assignee"),
  estimateHours: real("estimate_hours").notNull(),
  startAt: integer("start_at"),
  endAt: integer("end_at"),
  status: text("status").notNull(), // 'todo' | 'in_progress' | 'done' | 'blocked'
  depsJson: text("deps_json").notNull(),
});

export const verificationsTable = sqliteTable("verifications", {
  id: text("id").primaryKey(),
  featureId: text("feature_id")
    .notNull()
    .references(() => featuresTable.id, { onDelete: "cascade" }),
  taskId: text("task_id").references(() => tasksTable.id, { onDelete: "set null" }),
  targetEnv: text("target_env"),
  title: text("title").notNull(),
  expectation: text("expectation").notNull(),
  status: text("status").notNull(), // 'pending' | 'running' | 'passed' | 'failed'
  evidenceJson: text("evidence_json"),
  updatedAt: integer("updated_at").notNull(),
});

export const timelineEventsTable = sqliteTable("timeline_events", {
  id: text("id").primaryKey(),
  featureId: text("feature_id")
    .notNull()
    .references(() => featuresTable.id, { onDelete: "cascade" }),
  seq: integer("seq").notNull(),
  actorType: text("actor_type").notNull(), // 'human' | 'agent'
  actorName: text("actor_name"),
  eventType: text("event_type").notNull(),
  payloadJson: text("payload_json").notNull(),
  tag: text("tag"),
  createdAt: integer("created_at").notNull(),
});

export const webhooksTable = sqliteTable("webhooks", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  provider: text("provider").notNull(), // 'generic' | 'feishu' | 'dingtalk' | 'wecom' | 'slack'
  url: text("url").notNull(),
  eventsJson: text("events_json").notNull(),
  enabled: integer("enabled").notNull().default(1),
  createdAt: integer("created_at").notNull(),
});

export const webhookDeliveriesTable = sqliteTable("webhook_deliveries", {
  id: text("id").primaryKey(),
  webhookId: text("webhook_id").notNull(),
  webhookName: text("webhook_name").notNull(),
  eventType: text("event_type").notNull(),
  status: text("status").notNull(), // 'sent' | 'failed'
  httpStatus: integer("http_status"),
  payloadJson: text("payload_json").notNull(),
  errorMessage: text("error_message"),
  createdAt: integer("created_at").notNull(),
});
