import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GraduationCap,
  LogOut,
  Sparkles,
} from "lucide-react";
import { TUTORIAL_STEPS } from "../../tutorial/tutorialFixture";

interface TutorialWalkthroughProps {
  active: boolean;
  stepIndex: number;
  dockedInSidebar?: boolean;
  onStepChange: (idx: number) => void;
  onExit: () => void;
}

/**
 * Modern Web Guidance: Persistent non-modal interactive onboarding tour using <dialog popover="manual">
 * Docked inside the bottom whitespace of the Left Requirement Tree Sidebar so it never overlaps canvas controls.
 */
export function TutorialWalkthrough({
  active,
  stepIndex,
  dockedInSidebar = true,
  onStepChange,
  onExit,
}: TutorialWalkthroughProps) {
  const popoverRef = useRef<HTMLDialogElement>(null);
  const [minimized, setMinimized] = useState(false);
  const step = TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0];
  const isLast = stepIndex >= TUTORIAL_STEPS.length - 1;

  useEffect(() => {
    const el = popoverRef.current;
    if (!el) return;

    const supportsPopover = typeof el.showPopover === "function";
    if (active) {
      if (supportsPopover) {
        try {
          if (!el.matches(":popover-open")) el.showPopover();
        } catch {
          el.classList.add(":popover-open");
        }
      } else {
        (el as HTMLElement).classList.add(":popover-open");
      }
    } else {
      if (supportsPopover) {
        try {
          if (el.matches(":popover-open")) el.hidePopover();
        } catch {
          el.classList.remove(":popover-open");
        }
      } else {
        (el as HTMLElement).classList.remove(":popover-open");
      }
    }
  }, [active]);

  if (!active) return null;

  return (
    <dialog
      ref={popoverRef}
      {...({ popover: "manual" } as Record<string, string>)}
      data-docked={dockedInSidebar ? "sidebar" : "floating"}
      aria-labelledby="prism-tour-header-label"
      className="prism-tour-popover"
    >
      <div
        className="px-2.5 py-2 border-b flex items-center justify-between gap-1.5"
        style={{
          borderColor: minimized ? "transparent" : "var(--border)",
          background: "color-mix(in oklab, var(--accent-cobalt) 9%, var(--bg-surface))",
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <GraduationCap className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent-cobalt)" }} />
          <span id="prism-tour-header-label" className="text-[11.5px] font-semibold text-ink truncate">
            教程 {step.stepNumber}/{TUTORIAL_STEPS.length}
            {minimized ? ` · ${step.title}` : ""}
          </span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            aria-label={minimized ? "展开教程引导" : "折叠教程引导"}
            aria-expanded={!minimized}
            className="p-1 rounded-md hover:bg-[var(--bg-subtle)] text-ink-secondary cursor-pointer"
          >
            {minimized ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onExit}
            aria-label="退出交互式教程沙盒"
            title="退出交互式教程沙盒，返回干净的正式工作区"
            className="inline-flex items-center gap-0.5 text-[10.5px] font-medium px-1.5 py-0.5 rounded-md hover:bg-[var(--bg-subtle)] text-ink-secondary cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3 h-3" /> 退出
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="p-3 space-y-2.5">
          <div>
            <h2 className="text-xs font-semibold m-0 text-ink leading-snug">
              {step.title}
            </h2>
            <p className="text-[11px] text-ink-secondary mt-1 mb-0 leading-relaxed">{step.subtitle}</p>
          </div>

          <div
            className="rounded-lg px-2.5 py-1.5 text-[11px] flex items-start gap-1.5"
            style={{
              background: "var(--bg-canvas)",
              border: "1px solid var(--border)",
            }}
          >
            <Sparkles className="w-3 h-3 shrink-0 mt-0.5" style={{ color: "var(--accent-amber)" }} />
            <span className="text-ink-secondary leading-relaxed">{step.actionHint}</span>
          </div>

          {/* Step progress dots */}
          <div className="flex items-center gap-1">
            {TUTORIAL_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onStepChange(idx)}
                aria-label={`跳至第 ${idx + 1} 步：${s.title}`}
                aria-current={idx === stepIndex ? "step" : undefined}
                className="flex-1 h-1.5 rounded-full transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    idx === stepIndex
                      ? "var(--accent-cobalt)"
                      : idx < stepIndex
                        ? "color-mix(in oklab, var(--accent-cobalt) 40%, var(--border))"
                        : "var(--bg-subtle)",
                }}
              />
            ))}
          </div>

          <div className="flex items-center justify-between pt-0.5 gap-1.5">
            <button
              type="button"
              disabled={stepIndex === 0}
              onClick={() => onStepChange(stepIndex - 1)}
              className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md text-[11px] font-medium surface-subtle text-ink-secondary disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="w-3 h-3" /> 上一步
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={onExit}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--accent-emerald)" }}
              >
                完成并进空库
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onStepChange(stepIndex + 1)}
                className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-md text-[11px] font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--accent-cobalt)" }}
              >
                下一步 <ChevronRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
