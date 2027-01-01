import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";

export interface PrismSelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface PrismSelectProps {
  value: string;
  options: PrismSelectOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
  align?: "left" | "right";
}

export function PrismSelect({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder = "请选择",
  className = "",
  align = "left",
}: PrismSelectProps) {
  const [open, setOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selectedIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (open) setFocusedIndex(selectedIdx);
  }, [open, selectedIdx]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocusedIndex((i) => (options.length > 0 ? (i + 1) % options.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocusedIndex((i) =>
        options.length > 0 ? (i - 1 + options.length) % options.length : 0,
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = options[focusedIndex];
      if (target) {
        onChange(target.value);
        setOpen(false);
      }
    }
  };

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      <button
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer"
        style={{
          background: open ? "var(--surface-high)" : "var(--bg-surface)",
          borderColor: open ? "var(--accent-cobalt)" : "var(--border-strong)",
          color: "var(--ink-primary)",
          boxShadow: open
            ? "0 0 0 2px color-mix(in srgb, var(--accent-cobalt) 18%, transparent)"
            : "inset 0 1px 0 var(--surface-highlight)",
        }}
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
        <motion.span
          aria-hidden="true"
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ type: "spring", stiffness: 460, damping: 32 }}
          className="shrink-0 inline-flex text-ink-muted"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </motion.span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 520, damping: 34, mass: 0.7 }}
            className={`absolute top-full mt-1.5 z-50 min-w-full w-max max-w-[300px] p-1 rounded-xl surface-elevated list-none m-0 space-y-0.5 max-h-64 overflow-y-auto ${
              align === "right" ? "right-0" : "left-0"
            }`}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isFocused = idx === focusedIndex;
              return (
                <li key={opt.value} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onMouseEnter={() => setFocusedIndex(idx)}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer transition-colors"
                    style={{
                      background: isSelected
                        ? "var(--primary-container)"
                        : isFocused
                          ? "var(--surface-high)"
                          : "transparent",
                      color: isSelected
                        ? "var(--on-primary-container)"
                        : "var(--ink-primary)",
                      fontWeight: isSelected ? 600 : 500,
                    }}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{opt.label}</div>
                      {opt.hint && (
                        <div className="text-[10.5px] font-mono opacity-70 truncate">
                          {opt.hint}
                        </div>
                      )}
                    </div>
                    {isSelected && (
                      <Check
                        className="w-3.5 h-3.5 shrink-0"
                        aria-hidden="true"
                        style={{ color: "var(--accent-cobalt)" }}
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
