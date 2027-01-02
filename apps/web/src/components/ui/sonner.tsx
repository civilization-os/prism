import { Toaster as Sonner, type ToasterProps } from "sonner";

export function Toaster({ theme = "system", ...props }: ToasterProps) {
  return (
    <Sonner
      theme={theme}
      position="bottom-right"
      closeButton
      richColors={false}
      toastOptions={{
        style: {
          background: "var(--bg-surface)",
          color: "var(--ink-primary)",
          border: "1px solid var(--border-strong)",
          borderRadius: "12px",
          fontSize: "12.5px",
          boxShadow: "0 14px 36px -12px rgb(0 0 0 / 0.24)",
        },
        classNames: {
          description: "text-[var(--ink-secondary)]",
          actionButton: "bg-[var(--accent-cobalt)] text-white",
          cancelButton: "bg-[var(--surface-high)] text-[var(--ink-primary)]",
        },
      }}
      {...props}
    />
  );
}
