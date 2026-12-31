import { useEffect, useState } from "react";

/**
 * Modern frameless desktop window controls (Minimize / Maximize-Restore / Close)
 * Rendered flush to the top-right edge of the unified header only inside the Electron desktop app.
 */
export function WindowControls() {
  const desktop = typeof window !== "undefined" ? window.prismDesktop : undefined;
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!desktop?.isDesktop) return;
    let mounted = true;
    void desktop.isMaximized().then((v) => {
      if (mounted) setMaximized(v);
    });
    const unsubscribe = desktop.onMaximizedChange((v) => {
      if (mounted) setMaximized(v);
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [desktop]);

  if (!desktop?.isDesktop) return null;

  return (
    <div
      className="desktop-no-drag flex items-stretch h-full ml-1.5 border-l shrink-0"
      style={{ borderColor: "var(--border)" }}
      aria-label="窗口控制"
    >
      <button
        type="button"
        onClick={() => void desktop.minimize()}
        aria-label="最小化窗口"
        title="最小化"
        className="window-ctrl-btn w-11 h-full flex items-center justify-center text-ink-secondary hover:bg-[var(--bg-subtle)] hover:text-ink transition-colors cursor-pointer"
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
          <path d="M1 5.5H9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </button>

      <button
        type="button"
        onClick={async () => {
          const next = await desktop.toggleMaximize();
          setMaximized(next);
        }}
        aria-label={maximized ? "还原窗口" : "最大化窗口"}
        title={maximized ? "还原" : "最大化"}
        className="window-ctrl-btn w-11 h-full flex items-center justify-center text-ink-secondary hover:bg-[var(--bg-subtle)] hover:text-ink transition-colors cursor-pointer"
      >
        {maximized ? (
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
            <rect
              x="1.2"
              y="2.8"
              width="6"
              height="6"
              rx="1"
              stroke="currentColor"
              strokeWidth="1.15"
            />
            <path
              d="M3.2 2.8V1.8C3.2 1.47 3.47 1.2 3.8 1.2H8.2C8.53 1.2 8.8 1.47 8.8 1.8V6.2C8.8 6.53 8.53 6.8 8.2 6.8H7.2"
              stroke="currentColor"
              strokeWidth="1.15"
            />
          </svg>
        ) : (
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
            <rect
              x="1.3"
              y="1.3"
              width="7.4"
              height="7.4"
              rx="1.2"
              stroke="currentColor"
              strokeWidth="1.15"
            />
          </svg>
        )}
      </button>

      <button
        type="button"
        onClick={() => void desktop.close()}
        aria-label="关闭窗口（最小化到系统托盘）"
        title="隐藏到系统托盘（保持本地 MCP 在线）"
        className="window-ctrl-btn w-11 h-full flex items-center justify-center text-ink-secondary hover:bg-[#dc2626] hover:text-white transition-colors cursor-pointer"
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
          <path
            d="M1.8 1.8L8.2 8.2M8.2 1.8L1.8 8.2"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </div>
  );
}
