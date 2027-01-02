import React, { createContext, useContext } from "react";
import type { StoryboardScene, StoryboardTone } from "@prism/core";

export const EXPLAINER_FPS = 30;
export const EXPLAINER_WIDTH = 1920;
export const EXPLAINER_HEIGHT = 1080;
export const TRANSITION_FRAMES = 15;

export type StageTheme = "cinema" | "paper";

/**
 * Locked Video Design System Tokens (Prism UI & Remotion Design Constitution)
 * Every scene primitive pulls colors & motion from here so every generated video
 * shares an identical visual signature across both Cinema (Dark) & Paper (Light) stages.
 */
export const VIDEO_PALETTE: Record<StoryboardTone, string> = {
  cobalt: "#60a5fa",
  emerald: "#10b981",
  amber: "#f59e0b",
  crimson: "#ef4444",
  indigo: "#818cf8",
  teal: "#14b8a6",
};

export const PAPER_PALETTE: Record<StoryboardTone, string> = {
  cobalt: "#2563eb",
  emerald: "#059669",
  amber: "#d97706",
  crimson: "#dc2626",
  indigo: "#4f46e5",
  teal: "#0d9488",
};

export const SCENE_DEFAULT_COLOR: Record<StoryboardScene["sceneType"], string> = {
  surge_conflict: VIDEO_PALETTE.cobalt,
  gate_filter: VIDEO_PALETTE.amber,
  atomic_pipeline: VIDEO_PALETTE.emerald,
  dual_track_recovery: VIDEO_PALETTE.crimson,
  outcome_scorecard: VIDEO_PALETTE.indigo,
  state_machine: VIDEO_PALETTE.teal,
  data_lineage: VIDEO_PALETTE.cobalt,
};

export interface StageSkin {
  theme: StageTheme;
  isPaper: boolean;
  bgGradient: string;
  dotColor: string;
  dotOpacity: number;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  pillBg: string;
  pillBorder: string;
  cardBg: string;
  cardBorder: string;
  cardShadow: string;
  subtitleBg: string;
  subtitleTextShadow: string;
  palette: Record<StoryboardTone, string>;
}

export function getStageSkin(theme: StageTheme): StageSkin {
  if (theme === "paper") {
    return {
      theme: "paper",
      isPaper: true,
      bgGradient: "linear-gradient(155deg, #f8fafc 0%, #ffffff 55%, #f1f5f9 100%)",
      dotColor: "rgba(15,23,42,0.16)",
      dotOpacity: 0.45,
      inkPrimary: "#0f172a",
      inkSecondary: "#475569",
      inkMuted: "#64748b",
      pillBg: "rgba(255,255,255,0.92)",
      pillBorder: "rgba(15,23,42,0.12)",
      cardBg: "#ffffff",
      cardBorder: "rgba(15,23,42,0.10)",
      cardShadow: "0 20px 50px -18px rgba(15,23,42,0.14)",
      subtitleBg:
        "linear-gradient(to top, rgba(255,255,255,0.97) 0%, rgba(255,255,255,0.84) 68%, transparent 100%)",
      subtitleTextShadow: "none",
      palette: PAPER_PALETTE,
    };
  }
  return {
    theme: "cinema",
    isPaper: false,
    bgGradient: "linear-gradient(155deg, #060913 0%, #0b1120 55%, #070b15 100%)",
    dotColor: "rgba(148,163,184,0.45)",
    dotOpacity: 0.22,
    inkPrimary: "#f8fafc",
    inkSecondary: "#cbd5e1",
    inkMuted: "#94a3b8",
    pillBg: "rgba(15,23,42,0.78)",
    pillBorder: "rgba(148,163,184,0.22)",
    cardBg: "rgba(15,23,42,0.88)",
    cardBorder: "rgba(148,163,184,0.22)",
    cardShadow: "0 28px 60px rgba(0,0,0,0.5)",
    subtitleBg:
      "linear-gradient(to top, rgba(3,6,14,0.95) 0%, rgba(3,6,14,0.75) 68%, transparent 100%)",
    subtitleTextShadow: "0 4px 20px rgba(0,0,0,0.7)",
    palette: VIDEO_PALETTE,
  };
}

export const StageThemeContext = createContext<StageSkin>(getStageSkin("cinema"));

export const StageThemeProvider: React.FC<{
  theme: StageTheme;
  children: React.ReactNode;
}> = ({ theme, children }) =>
  React.createElement(
    StageThemeContext.Provider,
    { value: getStageSkin(theme) },
    children,
  );

export function useStageSkin(): StageSkin {
  return useContext(StageThemeContext);
}
