import {
  ArrowDown,
  ArrowUp,
  Play,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import type { StoryboardScene } from "@prism/core";
import { EXPLAINER_FPS } from "./tokens";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "../ui/sheet";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

interface StoryboardInspectorSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scenes: StoryboardScene[];
  activeActIndex: number;
  dirty: boolean;
  saving: boolean;
  onChangeScenes: (next: StoryboardScene[]) => void;
  onJumpToAct: (index: number) => void;
  onResetToAuto: () => void;
  onSave: () => Promise<void>;
}

const SCENE_TYPE_LABEL: Record<StoryboardScene["sceneType"], { label: string; variant: "primary" | "warning" | "success" | "danger" | "default" }> = {
  surge_conflict: { label: "背景冲突", variant: "primary" },
  gate_filter: { label: "前置拦截", variant: "warning" },
  atomic_pipeline: { label: "原子管道", variant: "success" },
  dual_track_recovery: { label: "双轨回滚", variant: "danger" },
  outcome_scorecard: { label: "闭环验收", variant: "default" },
  state_machine: { label: "状态机", variant: "success" },
  data_lineage: { label: "数据血缘", variant: "primary" },
};

function getSceneTitle(sc: StoryboardScene): string {
  return sc.sceneType === "dual_track_recovery" ? sc.actTitleHappy : sc.actTitle;
}

function getSceneSubtitle(sc: StoryboardScene): string {
  switch (sc.sceneType) {
    case "surge_conflict":
      return sc.subtitleNormal;
    case "gate_filter":
      return sc.subtitleUpper;
    case "atomic_pipeline":
      return sc.subtitleRunning;
    case "dual_track_recovery":
      return sc.subtitleHappy;
    default:
      return sc.subtitle;
  }
}

function getSceneBadge(sc: StoryboardScene): string {
  return sc.sceneType === "dual_track_recovery" ? sc.badgeHappy ?? "" : sc.badgeRight ?? "";
}

function patchSceneFields(
  sc: StoryboardScene,
  patch: { title?: string; subtitle?: string; badge?: string; durationInFrames?: number },
): StoryboardScene {
  const durationInFrames = patch.durationInFrames ?? sc.durationInFrames;
  if (sc.sceneType === "dual_track_recovery") {
    return {
      ...sc,
      durationInFrames,
      actTitleHappy: patch.title ?? sc.actTitleHappy,
      subtitleHappy: patch.subtitle ?? sc.subtitleHappy,
      badgeHappy: patch.badge ?? sc.badgeHappy,
    };
  }
  if (sc.sceneType === "surge_conflict") {
    return {
      ...sc,
      durationInFrames,
      actTitle: patch.title ?? sc.actTitle,
      subtitleNormal: patch.subtitle ?? sc.subtitleNormal,
      badgeRight: patch.badge !== undefined ? patch.badge : sc.badgeRight,
    };
  }
  if (sc.sceneType === "gate_filter") {
    return {
      ...sc,
      durationInFrames,
      actTitle: patch.title ?? sc.actTitle,
      subtitleUpper: patch.subtitle ?? sc.subtitleUpper,
      badgeRight: patch.badge !== undefined ? patch.badge : sc.badgeRight,
    };
  }
  if (sc.sceneType === "atomic_pipeline") {
    return {
      ...sc,
      durationInFrames,
      actTitle: patch.title ?? sc.actTitle,
      subtitleRunning: patch.subtitle ?? sc.subtitleRunning,
      badgeRight: patch.badge !== undefined ? patch.badge : sc.badgeRight,
    };
  }
  return {
    ...sc,
    durationInFrames,
    actTitle: patch.title ?? sc.actTitle,
    subtitle: patch.subtitle ?? sc.subtitle,
    badgeRight: patch.badge !== undefined ? patch.badge : sc.badgeRight,
  };
}

export function StoryboardInspectorSheet({
  open,
  onOpenChange,
  scenes,
  activeActIndex,
  dirty,
  saving,
  onChangeScenes,
  onJumpToAct,
  onResetToAuto,
  onSave,
}: StoryboardInspectorSheetProps) {
  const moveScene = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= scenes.length) return;
    const next = [...scenes];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    onChangeScenes(next);
  };

  const removeScene = (idx: number) => {
    if (scenes.length <= 1) return;
    onChangeScenes(scenes.filter((_, i) => i !== idx));
  };

  const updateAt = (
    idx: number,
    patch: { title?: string; subtitle?: string; badge?: string; durationInFrames?: number },
  ) => {
    onChangeScenes(scenes.map((sc, i) => (i === idx ? patchSceneFields(sc, patch) : sc)));
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full max-w-[460px]">
        <SheetHeader>
          <SheetTitle>分镜微调台 ({scenes.length} 幕)</SheetTitle>
          <SheetDescription>
            修改标题、旁白字幕、时长或分幕顺序将实时同步到左侧 16:9 舞台预览，点击保存写回需求。
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
          {scenes.map((sc, idx) => {
            const meta = SCENE_TYPE_LABEL[sc.sceneType];
            const isHere = idx === activeActIndex;
            const durationSec = Number((sc.durationInFrames / EXPLAINER_FPS).toFixed(1));
            return (
              <div
                key={sc.id}
                className="rounded-xl border p-3.5 space-y-2.5 transition-colors"
                style={{
                  background: isHere ? "var(--bg-surface)" : "var(--bg-canvas)",
                  borderColor: isHere ? "var(--accent-cobalt)" : "var(--border)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-[11px] font-bold text-ink-muted">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                    {isHere && <Badge variant="primary">播放中</Badge>}
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onJumpToAct(idx)}
                      aria-label={`跳到第 ${idx + 1} 幕`}
                      title="跳到此幕预览"
                      className="p-1 rounded-md text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveScene(idx, -1)}
                      aria-label="上移一幕"
                      className="p-1 rounded-md text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === scenes.length - 1}
                      onClick={() => moveScene(idx, 1)}
                      aria-label="下移一幕"
                      className="p-1 rounded-md text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={scenes.length <= 1}
                      onClick={() => removeScene(idx)}
                      aria-label="删除此幕"
                      className="p-1 rounded-md text-ink-muted hover:text-[var(--accent-crimson)] hover:bg-[var(--bg-subtle)] disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <label className="block">
                  <span className="text-[11px] text-ink-muted block mb-1">分幕标题</span>
                  <Input
                    type="text"
                    value={getSceneTitle(sc)}
                    onChange={(e) => updateAt(idx, { title: e.target.value })}
                  />
                </label>

                <div className="grid grid-cols-12 gap-2">
                  <label className="col-span-8 block">
                    <span className="text-[11px] text-ink-muted block mb-1">右上角技术标牌</span>
                    <Input
                      type="text"
                      value={getSceneBadge(sc)}
                      onChange={(e) => updateAt(idx, { badge: e.target.value })}
                      className="font-mono"
                    />
                  </label>
                  <label className="col-span-4 block">
                    <span className="text-[11px] text-ink-muted block mb-1">时长 (秒)</span>
                    <Input
                      type="number"
                      min={2}
                      max={15}
                      step={0.5}
                      value={durationSec}
                      onChange={(e) => {
                        const sec = Math.max(2, Math.min(15, Number(e.target.value) || 5));
                        updateAt(idx, { durationInFrames: Math.round(sec * EXPLAINER_FPS) });
                      }}
                      className="font-mono"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="text-[11px] text-ink-muted block mb-1">底部讲解字幕</span>
                  <textarea
                    rows={2}
                    value={getSceneSubtitle(sc)}
                    onChange={(e) => updateAt(idx, { subtitle: e.target.value })}
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--ink-primary)] outline-none focus-visible:border-[var(--accent-cobalt)]"
                  />
                </label>
              </div>
            );
          })}
        </div>

        <div
          className="flex items-center justify-between gap-2 border-t px-4 py-3"
          style={{ borderColor: "var(--border)" }}
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onResetToAuto}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            恢复自动编排
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              关闭
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!dirty || saving}
              onClick={() => void onSave()}
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "保存中..." : "保存分镜"}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
