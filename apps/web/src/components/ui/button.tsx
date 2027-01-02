import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-45 shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--accent-cobalt)] text-white hover:opacity-90 shadow-xs",
        secondary:
          "bg-[var(--surface-high)] text-[var(--ink-primary)] hover:bg-[var(--surface-highest)]",
        outline:
          "border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--surface-high)]",
        ghost:
          "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]",
        destructive:
          "bg-[var(--danger-container)] text-[var(--on-danger-container)] hover:opacity-90",
        warning:
          "bg-[var(--warning-container)] text-[var(--on-warning-container)] border border-[color-mix(in_srgb,var(--accent-amber)_45%,transparent)] hover:opacity-90",
      },
      size: {
        sm: "h-7 px-2.5 text-[11px]",
        default: "h-8 px-3 text-xs",
        lg: "h-9 px-4 text-xs font-semibold",
        icon: "h-7 w-7 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  type = "button",
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}
