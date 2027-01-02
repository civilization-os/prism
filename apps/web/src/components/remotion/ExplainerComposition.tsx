import React, { useMemo } from "react";
import { AbsoluteFill } from "remotion";
import { TransitionSeries, springTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import type { Feature, StoryboardScene } from "@prism/core";
import {
  EXPLAINER_FPS,
  EXPLAINER_HEIGHT,
  EXPLAINER_WIDTH,
  StageThemeProvider,
  TRANSITION_FRAMES,
  getStageSkin,
  type StageTheme,
} from "./tokens";
import {
  buildExplainerActs,
  getExplainerTotalFrames,
  resolveExplainerStoryboard,
  type ExplainerActMeta,
} from "./compiler";
import {
  AtomicPipelineScene,
  DualTrackRecoveryScene,
  GateFilterScene,
  OutcomeScorecardScene,
  SurgeConflictScene,
} from "./scenes/CorePrimitives";
import { StateMachineScene } from "./scenes/StateMachineScene";
import { DataLineageScene } from "./scenes/DataLineageScene";

export {
  EXPLAINER_FPS,
  EXPLAINER_WIDTH,
  EXPLAINER_HEIGHT,
  TRANSITION_FRAMES,
  buildExplainerActs,
  getExplainerTotalFrames,
  resolveExplainerStoryboard,
  type ExplainerActMeta,
  type StageTheme,
};

export interface FeatureExplainerVideoProps {
  feature: Feature;
  stageTheme?: StageTheme;
  storyboardOverride?: StoryboardScene[] | null;
}

/**
 * Unified Storyboard-Driven Remotion Composition
 * - 7 locked visual primitives (including state_machine & data_lineage)
 * - @remotion/transitions spring-timed fade/slide scene transitions
 * - Cinema (Dark) & Paper (Light Keynote) dual stage skin
 */
export const FeatureExplainerVideo: React.FC<FeatureExplainerVideoProps> = ({
  feature,
  stageTheme = "cinema",
  storyboardOverride,
}) => {
  const scenes = useMemo(
    () => resolveExplainerStoryboard(feature, storyboardOverride),
    [feature, storyboardOverride],
  );
  const acts = useMemo(
    () => buildExplainerActs(feature, storyboardOverride),
    [feature, storyboardOverride],
  );
  const totalActs = scenes.length;
  const skin = getStageSkin(stageTheme);

  const timing = useMemo(
    () =>
      springTiming({
        config: { damping: 200 },
        durationInFrames: TRANSITION_FRAMES,
      }),
    [],
  );

  return (
    <StageThemeProvider theme={stageTheme}>
      <AbsoluteFill
        style={{
          backgroundColor: skin.isPaper ? "#f8fafc" : "#060913",
          color: skin.inkPrimary,
          fontFamily: '"Inter", "PingFang SC", "Microsoft YaHei", sans-serif',
        }}
      >
        <TransitionSeries>
          {scenes.map((scene, idx) => {
            const act = acts[idx];
            const isLast = idx === scenes.length - 1;
            const presentation =
              idx % 2 === 0
                ? fade()
                : slide({ direction: "from-right" });

            return (
              <React.Fragment key={scene.id}>
                <TransitionSeries.Sequence durationInFrames={scene.durationInFrames}>
                  {scene.sceneType === "surge_conflict" && (
                    <SurgeConflictScene scene={scene} actCode={act.code} totalActs={totalActs} />
                  )}
                  {scene.sceneType === "gate_filter" && (
                    <GateFilterScene scene={scene} actCode={act.code} totalActs={totalActs} />
                  )}
                  {scene.sceneType === "atomic_pipeline" && (
                    <AtomicPipelineScene scene={scene} actCode={act.code} totalActs={totalActs} />
                  )}
                  {scene.sceneType === "dual_track_recovery" && (
                    <DualTrackRecoveryScene scene={scene} actCode={act.code} totalActs={totalActs} />
                  )}
                  {scene.sceneType === "outcome_scorecard" && (
                    <OutcomeScorecardScene scene={scene} actCode={act.code} totalActs={totalActs} />
                  )}
                  {scene.sceneType === "state_machine" && (
                    <StateMachineScene scene={scene} actCode={act.code} totalActs={totalActs} />
                  )}
                  {scene.sceneType === "data_lineage" && (
                    <DataLineageScene scene={scene} actCode={act.code} totalActs={totalActs} />
                  )}
                </TransitionSeries.Sequence>
                {!isLast && (
                  <TransitionSeries.Transition
                    presentation={presentation}
                    timing={timing}
                  />
                )}
              </React.Fragment>
            );
          })}
        </TransitionSeries>
      </AbsoluteFill>
    </StageThemeProvider>
  );
};
