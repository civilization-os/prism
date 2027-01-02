import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-tight whitespace-nowrap shrink-0 transition-colors",
  {
    variants: {
      variant: {
        default: "bg-[var(--surface-high)] text-[var(--ink-secondary)]",
        primary: "bg-[var(--primary-container)] text-[var(--on-primary-container)]",
        success: "bg-[var(--success-container)] text-[var(--on-success-container)]",
        warning: "bg-[var(--warning-container)] text-[var(--on-warning-container)]",
        danger: "bg-[var(--danger-container)] text-[var(--on-danger-container)]",
        outline: "border border-[var(--border-strong)] bg-transparent text-[var(--ink-secondary)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
