import { describe, expect, it } from "vitest";
import { createPrismCommands, projectState, workHoursToTimestamp } from "@prism/core";
import { openPrismDatabase, SqlitePrismRepository } from "../index.js";

describe("@prism/db + unified commands integration", () => {
  it("runs clean empty DB -> Spec -> Graph-to-Tasks -> Ad-hoc Interrupt -> Verification Failure Reflow -> Replay", () => {
    const { db, sqlite } = openPrismDatabase(":memory:");
    const repo = new SqlitePrismRepository(db, sqlite);
    const broadcasts: string[] = [];
    const commands = createPrismCommands({
      repo,
      onBroadcast: (msg) => broadcasts.push(msg.command),
    });

    // Starts completely empty (no dirty seed data!)
    expect(commands.listFeatures()).toHaveLength(0);

    const baseline = Date.UTC(2026, 4, 4, 9, 0, 0);

    // 1. Upsert 6D Spec
    const { feature } = commands.upsertFeatureSpec({
      title: "Coupon Flash Claim",
      spec: {
        version: "1.0",
        summary: "High concurrency coupon claim",
        trigger: {
          actor: "Mobile App",
          kind: "api",
          entryPoint: "POST /api/coupons/claim",
          initialPayload: { userId: "u_1", couponId: "c_99" },
          description: "User clicks claim button",
        },
        dataEntities: [],
        nodes: [
          {
            id: "n_entry",
            label: "API Gateway",
            nodeType: "trigger",
            summary: "Entry point",
            payloadSnapshot: {},
            payloadDiff: [],
            estimatedHours: 4,
          },
          {
            id: "n_lock",
            label: "Redis Distributed Lock",
            nodeType: "gate",
            summary: "Prevent oversell",
            payloadSnapshot: {},
            payloadDiff: [],
            estimatedHours: 6,
          },
          {
            id: "n_db",
            label: "Coupon Ledger DB",
            nodeType: "downstream",
            summary: "Persist claim",
            payloadSnapshot: {},
            payloadDiff: [],
            estimatedHours: 4,
          },
        ],
        edges: [
          { id: "e1", source: "n_entry", target: "n_lock", branch: "happy", label: "validate", payloadDiff: [] },
          { id: "e2", source: "n_lock", target: "n_db", branch: "happy", label: "deduct", payloadDiff: [] },
        ],
        constraints: [],
        downstream: [],
        invariants: [],
        outOfScope: [],
        playbackSteps: [],
      },
    });

    // 2. Graph-to-Tasks with Contract First decoupling
    const derived = commands.deriveTasksFromGraph({
      featureId: feature.id,
      contractFirst: true,
      baselineStartAt: baseline,
    });
    expect(derived.tasks.length).toBe(4); // 1 contract + 3 nodes

    // 3. Ad-hoc interrupt on Liam
    const adhoc = commands.insertAdhocTask({
      featureId: feature.id,
      title: "P0 Checkout Timeout Hotfix",
      assignee: "Liam",
      estimateHours: 4,
      startAt: workHoursToTimestamp(baseline, 3, 8),
    });
    expect(adhoc.delayHours).toBeGreaterThan(0);

    // 4. Verification + Agent failure reflow
    const { verification } = commands.upsertVerification({
      featureId: feature.id,
      taskId: derived.tasks[2].id,
      targetEnv: "staging",
      title: "Concurrent 100-req oversell guard",
      expectation: "Exactly 10 coupons issued, 90 receive 409",
    });

    const reported = commands.reportVerificationResult({
      verificationId: verification.id,
      status: "failed",
      evidence: {
        summary: "11 coupons issued under race condition",
        logs: "WARN stock went to -1",
        durationMs: 1420,
        agentName: "qa-playwright-agent",
      },
      autoReflowOnFail: "bugfix",
      reflowEstimateHours: 3,
    });
    expect(reported.reflowTask?.kind).toBe("bugfix");

    // 5. Event Sourcing Replay produces exact keyframe progression
    const events = commands.listTimelineEvents(feature.id);
    expect(events.length).toBe(5);
    expect(events.map((e) => e.seq)).toEqual([1, 2, 3, 4, 5]);

    const finalProjection = projectState(events);
    expect(finalProjection.metrics.failedVerifications).toBe(1);
    expect(finalProjection.metrics.interruptCount).toBe(1);
    expect(broadcasts.length).toBe(5);

    sqlite.close();
  });
});
