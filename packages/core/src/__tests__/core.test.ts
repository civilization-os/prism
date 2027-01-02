import { describe, expect, it } from "vitest";
import {
  auditSpecCompleteness,
  computeSchedule,
  deriveVerificationsFromBlueprint,
  projectState,
  workHoursToTimestamp,
  type FeatureSpec,
  type Task,
  type TimelineEvent,
} from "../index.js";

const BASELINE = Date.UTC(2026, 4, 4, 9, 0, 0); // 2026-05-04 09:00 UTC

describe("computeSchedule (Domino CPM & Ad-hoc Interrupt)", () => {
  it("computes critical path and slack accurately for DAG tasks", () => {
    const tasks: Task[] = [
      {
        id: "contract",
        featureId: "f1",
        sourceNodeId: "n1",
        title: "API Contract",
        kind: "contract",
        assignee: "Alex",
        estimateHours: 2,
        startAt: null,
        endAt: null,
        status: "done",
        deps: [],
      },
      {
        id: "fe",
        featureId: "f1",
        sourceNodeId: "n1",
        title: "Frontend UI",
        kind: "derived",
        assignee: "Mia",
        estimateHours: 4,
        startAt: null,
        endAt: null,
        status: "in_progress",
        deps: ["contract"],
      },
      {
        id: "be",
        featureId: "f1",
        sourceNodeId: "n2",
        title: "Backend Lock & Ledger",
        kind: "derived",
        assignee: "Liam",
        estimateHours: 8,
        startAt: null,
        endAt: null,
        status: "in_progress",
        deps: ["contract"],
      },
      {
        id: "integration",
        featureId: "f1",
        sourceNodeId: "n3",
        title: "Integration & QA",
        kind: "derived",
        assignee: "Noah",
        estimateHours: 4,
        startAt: null,
        endAt: null,
        status: "todo",
        deps: ["fe", "be"],
      },
    ];

    const result = computeSchedule(tasks, { baselineStartAt: BASELINE, dailyCapacityHours: 8 });
    expect(result.hasCycle).toBe(false);
    expect(result.totalDurationHours).toBe(14); // 2 + 8 + 4
    expect(result.criticalPathIds).toEqual(["contract", "be", "integration"]);

    const fe = result.scheduledTasks.find((t) => t.id === "fe")!;
    expect(fe.isCritical).toBe(false);
    expect(fe.slackHours).toBe(4);
  });

  it("squeezes overlapping assignee tasks on adhoc_interrupt and cascades downstream", () => {
    const baseTasks: Task[] = [
      {
        id: "t1",
        featureId: "f1",
        sourceNodeId: "n1",
        title: "Backend Core",
        kind: "derived",
        assignee: "Liam",
        estimateHours: 8,
        startAt: null,
        endAt: null,
        status: "in_progress",
        deps: [],
      },
      {
        id: "t2",
        featureId: "f1",
        sourceNodeId: "n2",
        title: "Downstream Consumer",
        kind: "derived",
        assignee: "Mia",
        estimateHours: 4,
        startAt: null,
        endAt: null,
        status: "todo",
        deps: ["t1"],
      },
    ];

    const before = computeSchedule(baseTasks, { baselineStartAt: BASELINE, dailyCapacityHours: 8 });
    expect(before.totalDurationHours).toBe(12);

    // Insert 4h P0 ad-hoc interrupt for Liam starting at hour 2
    const interrupt: Task = {
      id: "adhoc-1",
      featureId: "f1",
      sourceNodeId: null,
      title: "P0 Production Timeout Hotfix",
      kind: "adhoc_interrupt",
      assignee: "Liam",
      estimateHours: 4,
      startAt: workHoursToTimestamp(BASELINE, 2, 8),
      endAt: null,
      status: "in_progress",
      deps: [],
    };

    const after = computeSchedule([...baseTasks, interrupt], {
      baselineStartAt: BASELINE,
      dailyCapacityHours: 8,
    });

    const t1 = after.scheduledTasks.find((t) => t.id === "t1")!;
    const t2 = after.scheduledTasks.find((t) => t.id === "t2")!;

    expect(t1.wasSqueezedByInterrupt).toBe(true);
    expect(t1.squeezedByIds).toEqual(["adhoc-1"]);
    expect(t1.segments.length).toBe(2); // Split into [0..2] and [6..12]
    expect(t1.earliestFinishHours).toBe(12);
    // Downstream task t2 automatically cascades from 8 -> 12!
    expect(t2.earliestStartHours).toBe(12);
    expect(t2.earliestFinishHours).toBe(16);
    expect(after.totalDurationHours).toBe(16);
  });
});

describe("projectState (Event Sourcing Time-lapse Projector)", () => {
  it("replays keyframes and derives nodeProgress accurately", () => {
    const spec: FeatureSpec = {
      version: "1.0",
      summary: "Test spec",
      trigger: {
        actor: "User",
        kind: "api",
        entryPoint: "POST /test",
        initialPayload: {},
        description: "",
      },
      dataEntities: [],
      nodes: [
        {
          id: "n1",
          label: "Entry",
          nodeType: "trigger",
          summary: "",
          payloadSnapshot: {},
          payloadDiff: [],
        },
        {
          id: "n2",
          label: "Service",
          nodeType: "service",
          summary: "",
          payloadSnapshot: {},
          payloadDiff: [],
        },
      ],
      edges: [
        {
          id: "e1",
          source: "n1",
          target: "n2",
          branch: "happy",
          label: "call",
          payloadDiff: [],
        },
      ],
      constraints: [],
      downstream: [],
      invariants: [],
      outOfScope: [],
      playbackSteps: [],
    };

    const events: TimelineEvent[] = [
      {
        id: "e1",
        featureId: "f1",
        seq: 1,
        actorType: "human",
        actorName: "Alex",
        eventType: "SPEC_UPDATED",
        payload: { spec },
        tag: "Day0",
        createdAt: BASELINE,
      },
      {
        id: "e2",
        featureId: "f1",
        seq: 2,
        actorType: "human",
        actorName: "Alex",
        eventType: "TASKS_DERIVED",
        payload: {
          replaceExisting: true,
          baselineStartAt: BASELINE,
          tasks: [
            {
              id: "t1",
              featureId: "f1",
              sourceNodeId: "n1",
              title: "Entry task",
              kind: "derived",
              assignee: "Mia",
              estimateHours: 4,
              startAt: BASELINE,
              endAt: workHoursToTimestamp(BASELINE, 4),
              status: "done",
              deps: [],
            },
            {
              id: "t2",
              featureId: "f1",
              sourceNodeId: "n2",
              title: "Service task",
              kind: "derived",
              assignee: "Liam",
              estimateHours: 4,
              startAt: workHoursToTimestamp(BASELINE, 4),
              endAt: workHoursToTimestamp(BASELINE, 8),
              status: "in_progress",
              deps: ["t1"],
            },
          ],
        },
        tag: "Derived",
        createdAt: BASELINE + 1000,
      },
    ];

    const frame1 = projectState(events.slice(0, 1));
    expect(frame1.tasks).toHaveLength(0);
    expect(frame1.nodeProgress.n1).toBe("idle");

    const frame2 = projectState(events);
    expect(frame2.tasks).toHaveLength(2);
    expect(frame2.nodeProgress.n1).toBe("done");
    expect(frame2.nodeProgress.n2).toBe("in_progress");
    expect(frame2.metrics.doneTasks).toBe(1);
  });

  it("audits spec completeness and derives Given/When/Then verification templates", () => {
    const bareSpec: FeatureSpec = {
      version: "1.0",
      summary: "简略",
      trigger: {
        actor: "Web",
        kind: "api",
        entryPoint: "POST /api/v1/demo",
        initialPayload: {},
        description: "",
      },
      dataEntities: [],
      nodes: [{ id: "n1", label: "唯一节点", nodeType: "service", summary: "", payloadSnapshot: {}, payloadDiff: [] }],
      edges: [],
      constraints: [],
      downstream: [],
      invariants: [],
      outOfScope: [],
      openQuestions: [
        { id: "q1", question: "超时时间是 15 分钟还是 30 分钟？", owner: "PM", status: "open" },
      ],
      playbackSteps: [],
    };

    const report = auditSpecCompleteness(bareSpec);
    expect(report.score).toBeLessThan(60);
    expect(report.grade).toBe("incomplete");
    expect(report.openQuestionCount).toBe(1);

    const templates = deriveVerificationsFromBlueprint(bareSpec);
    expect(templates.length).toBeGreaterThanOrEqual(1);
    expect(templates[0].expectation).toContain("When: POST /api/v1/demo");
  });
});
