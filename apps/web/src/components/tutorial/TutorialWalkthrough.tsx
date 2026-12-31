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
  onStepChange: (idx: number) => void;
  onExit: () => void;
}

/**
 * Modern Web Guidance: Persistent non-modal interactive onboarding tour using <dialog popover="manual">
 * Does not hijack focus on initial load and never blocks clicking live controls behind it.
 */
export function TutorialWalkthrough({
  active,
  stepIndex,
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
      role="dialog"
      aria-labelledby="prism-tour-step-title"
      className="prism-tour-popover"
    >
      <div
        className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2"
        style={{
          borderColor: minimized ? "transparent" : "var(--border)",
          background: "color-mix(in srgb, var(--accent-cobalt) 8%, var(--bg-surface))",
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <GraduationCap className="w-4 h-4 shrink-0" style={{ color: "var(--accent-cobalt)" }} />
          <span className="text-xs font-semibold text-ink truncate">
            教程 · {step.stepNumber}/{TUTORIAL_STEPS.length}
            {minimized ? ` ${step.title}` : ""}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            aria-label={minimized ? "展开教程引导" : "折叠教程引导"}
            className="p-1 rounded-md hover:bg-[var(--bg-subtle)] text-ink-secondary cursor-pointer"
          >
            {minimized ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md hover:bg-[var(--bg-subtle)] text-ink-secondary cursor-pointer"
          >
            <LogOut className="w-3 h-3" /> 退出
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="p-4 space-y-3">
        <div>
          <h2 id="prism-tour-step-title" className="text-sm font-semibold m-0 text-ink">
            {step.title}
          </h2>
          <p className="text-xs text-ink-secondary mt-1.5 mb-0 leading-relaxed">{step.subtitle}</p>
        </div>

        <div
          className="rounded-lg px-3 py-2 text-[11.5px] flex items-start gap-2"
          style={{
            background: "var(--bg-canvas)",
            border: "1px solid var(--border)",
          }}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: "var(--accent-amber)" }} />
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
              className="flex-1 h-1.5 rounded-full transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  idx === stepIndex
                    ? "var(--accent-cobalt)"
                    : idx < stepIndex
                      ? "color-mix(in srgb, var(--accent-cobalt) 40%, var(--border))"
                      : "var(--bg-subtle)",
              }}
            />
          ))}
        </div>

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            disabled={stepIndex === 0}
            onClick={() => onStepChange(stepIndex - 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium surface-subtle text-ink-secondary disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" /> 上一步
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: "var(--accent-emerald)" }}
            >
              完成教程，进入正式空库
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onStepChange(stepIndex + 1)}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: "var(--accent-cobalt)" }}
            >
              下一步 <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
      )}
    </dialog>
  );
}
