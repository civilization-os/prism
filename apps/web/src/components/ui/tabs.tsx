import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "../../lib/utils";

export const Tabs = TabsPrimitive.Root;

export function TabsList({
  className,
  variant = "underline",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & {
  variant?: "underline" | "pill";
}) {
  return (
    <TabsPrimitive.List
      className={cn(
        variant === "underline"
          ? "inline-flex items-center gap-1 border-b border-[var(--border)] px-2 pt-1"
          : "inline-flex items-center gap-1 rounded-xl bg-[var(--surface-high)] p-1",
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({
  className,
  variant = "underline",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger> & {
  variant?: "underline" | "pill";
}) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-xs font-medium transition-colors cursor-pointer select-none outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent-cobalt)] disabled:pointer-events-none disabled:opacity-50",
        variant === "underline"
          ? "relative px-2.5 py-2 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] data-[state=active]:text-[var(--ink-primary)] data-[state=active]:font-semibold after:absolute after:inset-x-1 after:bottom-0 after:h-[2px] after:rounded-full after:bg-transparent data-[state=active]:after:bg-[var(--accent-cobalt)]"
          : "rounded-lg px-2.5 py-1 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] data-[state=active]:bg-[var(--bg-surface)] data-[state=active]:text-[var(--ink-primary)] data-[state=active]:font-semibold data-[state=active]:shadow-xs",
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      className={cn("outline-none focus-visible:outline-none", className)}
      {...props}
    />
  );
}
