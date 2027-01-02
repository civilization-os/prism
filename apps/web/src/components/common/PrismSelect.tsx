import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { cn } from "../../lib/utils";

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
  triggerClassName?: string;
  align?: "left" | "right";
  disabled?: boolean;
}

// Radix Select forbids empty string `""` on SelectItem; map transparently.
const EMPTY_SENTINEL = "__PRISM_EMPTY__";
const encodeVal = (v: string) => (v === "" ? EMPTY_SENTINEL : v);
const decodeVal = (v: string) => (v === EMPTY_SENTINEL ? "" : v);

export function PrismSelect({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder = "请选择",
  className = "",
  triggerClassName = "",
  align = "left",
  disabled = false,
}: PrismSelectProps) {
  const hasMatch = options.some((o) => o.value === value);
  const encodedValue = hasMatch ? encodeVal(value) : undefined;

  return (
    <div className={cn("min-w-0", className)}>
      <Select
        value={encodedValue}
        onValueChange={(next) => onChange(decodeVal(next))}
        disabled={disabled}
      >
        <SelectTrigger
          aria-label={ariaLabel}
          className={cn("w-full", triggerClassName)}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent align={align === "right" ? "end" : "start"}>
          {options.map((opt) => (
            <SelectItem
              key={opt.value === "" ? EMPTY_SENTINEL : opt.value}
              value={encodeVal(opt.value)}
              hint={opt.hint}
            >
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
