import { describe, expect, it } from "vitest";
import { FeatureSpecSchema, projectState } from "@prism/core";
import { createTutorialSandboxData, TUTORIAL_STEPS } from "../tutorial/tutorialFixture";

describe("Zero-DB-pollution Tutorial Sandbox Fixture", () => {
  it("validates 6D FeatureSpec schema and replays all 8 evolution keyframes cleanly", () => {
    const data = createTutorialSandboxData();
    expect(TUTORIAL_STEPS.length).toBeGreaterThanOrEqual(5);
    expect(data.features).toHaveLength(1);

    const feat = data.features[0];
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
