import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";

interface InlineDeleteButtonProps {
  onConfirm: () => void | Promise<void>;
  ariaLabel: string;
  label?: string;
  confirmLabel?: string;
  compact?: boolean;
  revealOnHover?: boolean;
  title?: string;
}

/**
 * In-place two-step delete confirmation control (zero modals / zero browser confirm dialogs).
 */
export function InlineDeleteButton({
  onConfirm,
  ariaLabel,
  label,
  confirmLabel = "确认删除",
  compact = false,
  revealOnHover = false,
  title,
}: InlineDeleteButtonProps) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!confirming) return;
    const timer = window.setTimeout(() => setConfirming(false), 4500);
    return () => window.clearTimeout(timer);
  }, [confirming]);

  if (confirming) {
    return (
      <span
        className="inline-flex items-center gap-1 shrink-0"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            setConfirming(false);
          }
        }}
      >
        <button
          type="button"
          disabled={busy}
          onClick={async (e) => {
            e.stopPropagation();
            setBusy(true);
            try {
              await onConfirm();
            } finally {
              setBusy(false);
              setConfirming(false);
            }
          }}
          className={`rounded font-semibold text-white cursor-pointer whitespace-nowrap disabled:opacity-50 ${
            compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-[11px]"
          }`}
          style={{ background: "var(--accent-crimson)" }}
        >
          {busy ? "删除中..." : confirmLabel}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={(e) => {
            e.stopPropagation();
            setConfirming(false);
          }}
          className={`rounded surface-subtle text-ink-secondary hover:text-ink cursor-pointer whitespace-nowrap ${
            compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-[11px]"
          }`}
        >
          取消
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setConfirming(true);
      }}
      aria-label={ariaLabel}
      title={title ?? ariaLabel}
      className={`${revealOnHover ? "reveal-action" : ""} inline-flex items-center gap-1 rounded text-ink-muted hover:text-[var(--accent-crimson)] hover:bg-[var(--bg-subtle)] cursor-pointer shrink-0 ${
        label
          ? "px-2.5 py-1.5 text-xs font-medium border"
          : compact
            ? "p-1"
            : "p-1.5"
      }`}
      style={label ? { borderColor: "var(--border-strong)" } : undefined}
    >
      <Trash2 className={compact ? "w-3 h-3" : "w-3.5 h-3.5"} />
      {label && <span>{label}</span>}
    </button>
  );
}
