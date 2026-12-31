import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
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
  projectState,
  type PrismCommands,
} from "@prism/core";

function jsonResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

/**
 * 构建与 UI 100% 能力对齐的 Prism MCP Server。
 * 所有写工具直接透传调用 @prism/core 的统一 Command 层，确保落库、事件流与 WebSocket 广播完全一致。
 */
export function createPrismMcpServer(commands: PrismCommands): McpServer {
  const server = new McpServer({
    name: "prism-mcp",
    version: "0.2.2",
  });

  // --- Read Tools ---
  server.tool(
    "list_projects",
    "List all Projects organizing Requirements and P-level Sub-Requirements",
    {},
    async () => jsonResult({ projects: commands.listProjects() }),
  );

  server.tool(
    "upsert_project",
    "Create or update a Project container for Requirement breakdown trees",
    UpsertProjectInputSchema.shape,
    async (args) => jsonResult(commands.upsertProject(args)),
  );

  server.tool(
    "delete_project",
    "Delete a Project (child requirements remain safely unlinked)",
    DeleteProjectInputSchema.shape,
    async (args) => jsonResult(commands.deleteProject(args)),
  );

  server.tool(
    "list_features",
    "List all Prism requirements and P-level sub-requirements with their hierarchy, priority, and 6-dimension specs",
    {},
    async () => jsonResult({ features: commands.listFeatures() }),
  );

  server.tool(
    "get_feature_detail",
    "Get full detail for a feature including 6D spec, tasks, verifications, timeline events, and computed CPM schedule",
    { featureId: z.string().min(1) },
    async ({ featureId }) => {
      const detail = commands.getFeatureDetail(featureId);
      if (!detail) {
        return {
          isError: true,
          content: [{ type: "text", text: `Feature not found: ${featureId}` }],
        };
      }
      return jsonResult(detail);
    },
  );

  server.tool(
    "get_schedule",
    "Compute and return the Domino CPM schedule, critical path, and daily assignee load for a feature",
    {
      featureId: z.string().min(1),
      dailyCapacityHours: z.number().positive().optional(),
    },
    async ({ featureId, dailyCapacityHours }) =>
      jsonResult(commands.getSchedule(featureId, dailyCapacityHours ?? 8)),
  );

  server.tool(
    "get_timeline_events",
    "Get Event Sourcing timeline keyframes for a feature, optionally projecting state at frameIndex",
    {
      featureId: z.string().min(1),
      frameIndex: z.number().int().positive().optional(),
    },
    async ({ featureId, frameIndex }) => {
      const events = commands.listTimelineEvents(featureId);
      if (frameIndex !== undefined) {
        const sliced = events.slice(0, frameIndex);
        return jsonResult({ events: sliced, projected: projectState(sliced) });
      }
      return jsonResult({ events });
    },
  );

  server.tool(
    "list_verifications",
    "List all verification points and their Agent evidence slots for a feature",
    { featureId: z.string().min(1) },
    async ({ featureId }) => jsonResult({ verifications: commands.listVerifications(featureId) }),
  );

  server.tool(
    "list_entities",
    "List global entity dictionary entries (services, repos, environments, tables)",
    {},
    async () => jsonResult({ entities: commands.listEntities() }),
  );

  server.tool(
    "list_releases",
    "List releases and their gate statuses / frozen snapshots",
    {},
    async () => jsonResult({ releases: commands.listReleases() }),
  );

  // --- Write Tools (1:1 parity with Command Layer) ---
  server.tool(
    "upsert_feature_spec",
    "Create or update a Feature with its 6-dimension structured Spec JSON (Trigger, Data/State, Path/Branch, Constraints, Downstream, Invariants)",
    UpsertFeatureSpecInputSchema.shape,
    async (args) =>
      jsonResult(
        commands.upsertFeatureSpec({
          ...args,
          actor: args.actor ?? { actorType: "agent", actorName: "mcp-agent" },
        }),
      ),
  );

  server.tool(
    "delete_feature",
    "Delete a feature and its cascaded tasks/verifications/events",
    DeleteFeatureInputSchema.shape,
    async (args) => jsonResult(commands.deleteFeature(args)),
  );

  server.tool(
    "derive_tasks_from_graph",
    "Derive DAG execution tasks from flow graph nodes/edges with optional contract-first decoupling",
    DeriveTasksFromGraphInputSchema.shape,
    async (args) =>
      jsonResult(
        commands.deriveTasksFromGraph({
          ...args,
          actor: args.actor ?? { actorType: "agent", actorName: "mcp-agent" },
        }),
      ),
  );

  server.tool(
    "upsert_task",
    "Create or update a task and recalculate Domino CPM schedule",
    UpsertTaskInputSchema.shape,
    async (args) =>
      jsonResult(
        commands.upsertTask({
          ...args,
          actor: args.actor ?? { actorType: "agent", actorName: "mcp-agent" },
        }),
      ),
  );

  server.tool(
    "delete_task",
    "Delete a task and clean downstream dependencies",
    DeleteTaskInputSchema.shape,
    async (args) =>
      jsonResult(
        commands.deleteTask({
          ...args,
          actor: args.actor ?? { actorType: "agent", actorName: "mcp-agent" },
        }),
      ),
  );

  server.tool(
    "commit_schedule",
    "Commit schedule adjustments (startAt, assignee, estimateHours, status, deps) as a new Evolution Keyframe",
    CommitScheduleInputSchema.shape,
    async (args) =>
      jsonResult(
        commands.commitSchedule({
          ...args,
          actor: args.actor ?? { actorType: "agent", actorName: "mcp-agent" },
        }),
      ),
  );

  server.tool(
    "insert_adhoc_task",
    "Insert a first-class Ad-hoc Interrupt Block onto an assignee's track, physically squeezing overlapping tasks and cascading downstream",
    InsertAdhocTaskInputSchema.shape,
    async (args) =>
      jsonResult(
        commands.insertAdhocTask({
          ...args,
          actor: args.actor ?? { actorType: "agent", actorName: "mcp-agent" },
        }),
      ),
  );

  server.tool(
    "upsert_verification",
    "Create or update a business verification point linked to a feature/task and target environment",
    UpsertVerificationInputSchema.shape,
    async (args) =>
      jsonResult(
        commands.upsertVerification({
          ...args,
          actor: args.actor ?? { actorType: "agent", actorName: "mcp-agent" },
        }),
      ),
  );

  server.tool(
    "report_verification_result",
    "Report external agent execution status (pending/running/passed/failed) and evidence (screenshots, JSON, logs, durationMs), optionally auto-reflowing failures to the Gantt",
    ReportVerificationResultInputSchema.shape,
    async (args) =>
      jsonResult(
        commands.reportVerificationResult({
          ...args,
          actor: args.actor ?? { actorType: "agent", actorName: args.evidence?.agentName ?? "mcp-agent" },
        }),
      ),
  );

  server.tool(
    "upsert_entity",
    "Create or update a global entity dictionary item (service, repo, env, table)",
    UpsertEntityInputSchema.shape,
    async (args) => jsonResult(commands.upsertEntity(args)),
  );

  server.tool(
    "delete_entity",
    "Delete a global entity dictionary item",
    DeleteEntityInputSchema.shape,
    async (args) => jsonResult(commands.deleteEntity(args)),
  );

  server.tool(
    "upsert_release",
    "Create or update a lightweight release gate",
    UpsertReleaseInputSchema.shape,
    async (args) => jsonResult(commands.upsertRelease(args)),
  );

  server.tool(
    "freeze_release",
    "Freeze a release gate and persist a visual snapshot of all its features, schedules, and verification evidence",
    FreezeReleaseInputSchema.shape,
    async (args) =>
      jsonResult(
        commands.freezeRelease({
          ...args,
          actor: args.actor ?? { actorType: "agent", actorName: "mcp-agent" },
        }),
      ),
  );

  server.tool(
    "list_release_gates",
    "List all releases with live aggregated task completion, verification pass rate, and gate readiness blockers",
    {},
    async () => jsonResult({ releaseGates: commands.listReleaseGates() }),
  );

  server.tool(
    "generate_feature_spec",
    "Generate a valid 6-dimension FeatureSpec JSON from a natural language requirement description (optionally saving it directly as a Feature)",
    GenerateSpecFromNLInputSchema.shape,
    async (args) => jsonResult(await commands.generateFeatureSpec(args)),
  );

  server.tool(
    "list_webhooks",
    "List configured IM webhook notification channels and recent delivery logs",
    {},
    async () =>
      jsonResult({
        webhooks: commands.listWebhooks(),
        deliveries: commands.listWebhookDeliveries(20),
      }),
  );

  server.tool(
    "upsert_webhook",
    "Create or update an IM webhook notification target (generic, feishu, dingtalk, wecom, slack)",
    UpsertWebhookInputSchema.shape,
    async (args) => jsonResult(commands.upsertWebhook(args)),
  );

  server.tool(
    "delete_webhook",
    "Delete an IM webhook notification target",
    DeleteWebhookInputSchema.shape,
    async (args) => jsonResult(commands.deleteWebhook(args)),
  );

  server.tool(
    "attach_feature_demo",
    "Attach, update, or remove a Remotion video or preview URL with interactive timeline chapter markers (startSec, endSec, title, summary, kind, nodeId, constraintId) on a Feature",
    AttachFeatureDemoInputSchema.shape,
    async (args) => jsonResult(commands.attachFeatureDemo(args)),
  );

  // --- MCP Resources ---
  server.resource("prism-features", "prism://features", async (uri) => ({
    contents: [
      {
        uri: uri.href,
        mimeType: "application/json",
        text: JSON.stringify(commands.listFeatures(), null, 2),
      },
    ],
  }));

  server.resource("prism-entities", "prism://entities", async (uri) => ({
    contents: [
      {
        uri: uri.href,
        mimeType: "application/json",
        text: JSON.stringify(commands.listEntities(), null, 2),
      },
    ],
  }));

  server.resource("prism-releases", "prism://releases", async (uri) => ({
    contents: [
      {
        uri: uri.href,
        mimeType: "application/json",
        text: JSON.stringify(commands.listReleases(), null, 2),
      },
    ],
  }));

  server.resource(
    "prism-feature-detail",
    new ResourceTemplate("prism://feature/{id}", { list: undefined }),
    async (uri, variables) => {
      const id = String(variables.id ?? "");
      const detail = commands.getFeatureDetail(id);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(detail ?? { error: "not_found" }, null, 2),
          },
        ],
      };
    },
  );

  return server;
}
