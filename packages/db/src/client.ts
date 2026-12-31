import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema.js";

export type PrismDb = BetterSQLite3Database<typeof schema>;

export interface PrismDatabaseHandle {
  sqlite: Database.Database;
  db: PrismDb;
}

const BOOTSTRAP_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS entities (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  name TEXT NOT NULL UNIQUE,
  meta_json TEXT
);

CREATE TABLE IF NOT EXISTS releases (
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,
  target_date TEXT,
  frozen_snapshot_json TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS features (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  parent_id TEXT,
  level TEXT NOT NULL DEFAULT 'sub_requirement',
  priority TEXT NOT NULL DEFAULT 'P1',
  req_code TEXT NOT NULL DEFAULT '',
  release_id TEXT REFERENCES releases(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL,
  spec_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  feature_id TEXT NOT NULL REFERENCES features(id) ON DELETE CASCADE,
  source_node_id TEXT,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  assignee TEXT,
  estimate_hours REAL NOT NULL,
  start_at INTEGER,
  end_at INTEGER,
  status TEXT NOT NULL,
  deps_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tasks_feature_id ON tasks(feature_id);

CREATE TABLE IF NOT EXISTS verifications (
  id TEXT PRIMARY KEY,
  feature_id TEXT NOT NULL REFERENCES features(id) ON DELETE CASCADE,
  task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
  target_env TEXT,
  title TEXT NOT NULL,
  expectation TEXT NOT NULL,
  status TEXT NOT NULL,
  evidence_json TEXT,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_verifications_feature_id ON verifications(feature_id);

CREATE TABLE IF NOT EXISTS timeline_events (
  id TEXT PRIMARY KEY,
  feature_id TEXT NOT NULL REFERENCES features(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  actor_type TEXT NOT NULL,
  actor_name TEXT,
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  tag TEXT,
  created_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_timeline_feature_seq ON timeline_events(feature_id, seq);

CREATE TABLE IF NOT EXISTS webhooks (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  provider TEXT NOT NULL,
  url TEXT NOT NULL,
  events_json TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id TEXT PRIMARY KEY,
  webhook_id TEXT NOT NULL,
  webhook_name TEXT NOT NULL,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL,
  http_status INTEGER,
  payload_json TEXT NOT NULL,
  error_message TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_created ON webhook_deliveries(created_at DESC);
`;

export function openPrismDatabase(dbPath: string): PrismDatabaseHandle {
  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const sqlite = new Database(dbPath);
  sqlite.exec(BOOTSTRAP_SQL);

  // Seamless migration for existing v0.1.x databases upgrading to Project -> Requirement -> P-SubRequirement hierarchy
  const cols = sqlite
    .prepare("PRAGMA table_info(features)")
    .all() as { name: string }[];
  const colSet = new Set(cols.map((c) => c.name));
  if (!colSet.has("project_id")) {
    sqlite.exec("ALTER TABLE features ADD COLUMN project_id TEXT REFERENCES projects(id) ON DELETE SET NULL;");
  }
  if (!colSet.has("parent_id")) {
    sqlite.exec("ALTER TABLE features ADD COLUMN parent_id TEXT;");
  }
  if (!colSet.has("level")) {
    sqlite.exec("ALTER TABLE features ADD COLUMN level TEXT NOT NULL DEFAULT 'sub_requirement';");
  }
  if (!colSet.has("priority")) {
    sqlite.exec("ALTER TABLE features ADD COLUMN priority TEXT NOT NULL DEFAULT 'P1';");
  }
  if (!colSet.has("req_code")) {
    sqlite.exec("ALTER TABLE features ADD COLUMN req_code TEXT NOT NULL DEFAULT '';");
  }

  const db = drizzle(sqlite, { schema });
  return { sqlite, db };
}
