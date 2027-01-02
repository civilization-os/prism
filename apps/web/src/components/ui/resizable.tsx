import * as React from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { cn } from "../../lib/utils";

export function ResizablePanelGroup({
  className,
  ...props
}: React.ComponentProps<typeof Group>) {
  return (
    <Group
      className={cn("flex h-full w-full min-h-0 min-w-0", className)}
      {...props}
    />
  );
}

export const ResizablePanel = Panel;

export function ResizableHandle({
  className,
  withHandle = false,
  ...props
}: React.ComponentProps<typeof Separator> & {
  withHandle?: boolean;
}) {
  return (
    <Separator
      className={cn(
        "group relative flex w-px shrink-0 items-center justify-center bg-[var(--border)] transition-colors select-none outline-none",
        "after:absolute after:inset-y-0 after:-left-1.5 after:-right-1.5 after:z-20 after:content-['']",
        "hover:bg-[var(--accent-cobalt)] focus-visible:bg-[var(--accent-cobalt)] data-[separator=active]:bg-[var(--accent-cobalt)] data-[separator=hover]:bg-[var(--accent-cobalt)]",
        className,
      )}
      {...props}
    >
      {withHandle && (
        <div
          aria-hidden="true"
          className="z-10 h-6 w-1 rounded-full bg-[var(--border-strong)] opacity-0 transition-opacity group-hover:opacity-100 group-data-[separator=active]:opacity-100"
        />
      )}
    </Separator>
  );
}
