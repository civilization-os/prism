import { describe, expect, it } from "vitest";
import { FeatureSpecSchema, projectState } from "@prism/core";
import { createTutorialSandboxData, TUTORIAL_STEPS } from "../tutorial/tutorialFixture";

describe("Zero-DB-pollution Tutorial Sandbox Fixture", () => {
  it("builds Project -> Requirement -> P-SubRequirement tree and replays all 8 evolution keyframes cleanly", () => {
    const data = createTutorialSandboxData();
    expect(TUTORIAL_STEPS.length).toBeGreaterThanOrEqual(5);
    expect(data.projects).toHaveLength(1);
    expect(data.features.filter((f) => f.level === "requirement")).toHaveLength(2);
    expect(data.features.filter((f) => f.level === "sub_requirement")).toHaveLength(4);

    const feat = data.features.find((f) => f.id === "demo_feat_coupon")!;
    expect(feat.priority).toBe("P0");
    expect(feat.reqCode).toBe("P0-1");
    expect(() => FeatureSpecSchema.parse(feat.spec)).not.toThrow();

    const events = data.eventsByFeature[feat.id];
    expect(events).toHaveLength(8);

    // Frame 4 must show Ad-hoc Interrupt squeezing
    const frame4 = projectState(events.slice(0, 4), { initialSpec: feat.spec });
    expect(frame4.metrics.interruptCount).toBe(1);
    expect(frame4.schedule.scheduledTasks.some((t) => t.wasSqueezedByInterrupt)).toBe(true);

    // Frame 6 must show failed verification + auto-derived bugfix task
    const frame6 = projectState(events.slice(0, 6), { initialSpec: feat.spec });
    expect(frame6.metrics.failedVerifications).toBe(1);
    expect(frame6.tasks.some((t) => t.kind === "bugfix")).toBe(true);

    // Final frame 8 must be green on the concurrency check
    const frame8 = projectState(events, { initialSpec: feat.spec });
    expect(frame8.metrics.passedVerifications).toBeGreaterThanOrEqual(1);
  });
});
