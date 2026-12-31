import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  FolderOpen,
  GraduationCap,
  Laptop,
  Monitor,
  Moon,
  Power,
  Sun,
  Terminal,
  Wrench,
  X,
} from "lucide-react";
import type { ThemePreference } from "../../stores/usePrismStore";
import type { PrismDesktopInfo } from "../../types/desktop";

interface SettingsModalProps {
  open: boolean;
  theme: ThemePreference;
  tutorialMode: boolean;
  onChangeTheme: (theme: ThemePreference) => void;
  onRestartTutorial: () => void;
  onExitTutorial: () => void;
  onClose: () => void;
}

const MCP_STDIO_SNIPPET = JSON.stringify(
  {
    mcpServers: {
      prism: {
        command: "pnpm",
        args: ["--filter", "@prism/mcp", "start"],
        env: { PRISM_DB_PATH: "./data/prism.db" },
      },
    },
  },
  null,
  2,
);

export function SettingsModal({
  open,
  theme,
  tutorialMode,
  onChangeTheme,
  onRestartTutorial,
  onExitTutorial,
  onClose,
}: SettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState<"http" | "stdio" | null>(null);
  const [desktopInfo, setDesktopInfo] = useState<PrismDesktopInfo | null>(null);
  const desktop = typeof window !== "undefined" ? window.prismDesktop : undefined;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
      if (desktop?.isDesktop) {
        void desktop.getDesktopInfo().then(setDesktopInfo).catch(() => {});
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, desktop]);

  const activeMcpUrl = desktopInfo?.mcpUrl ?? "http://localhost:3456/mcp";
  const mcpHttpSnippet = JSON.stringify(
    {
      mcpServers: {
        prism: {
          url: activeMcpUrl,
        },
      },
    },
    null,
    2,
  );

  const copySnippet = async (kind: "http" | "stdio", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      // ignore clipboard errors in restricted frames
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="prism-modal"
      style={{ maxWidth: 580 }}
      aria-labelledby="settings-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        className="flex items-center justify-between px-5 py-3.5 border-b"
        style={{ borderColor: "var(--border)" }}
      >
        <h1 id="settings-modal-title" className="text-base font-semibold m-0 text-ink">
          系统设置与 MCP 接入
        </h1>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭设置"
          className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-ink-secondary cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-5 space-y-5 overflow-y-auto text-xs">
        {/* Desktop App Controls (replaces legacy File / View / Help menus cleanly!) */}
        {desktop?.isDesktop && desktopInfo && (
          <section
            className="rounded-xl p-4 border space-y-3"
            style={{ background: "var(--bg-canvas)", borderColor: "var(--border-strong)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Laptop className="w-4 h-4" style={{ color: "var(--accent-emerald)" }} />
                <span className="text-sm font-semibold text-ink">Prism 桌面客户端</span>
              </div>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded-full surface-subtle text-ink-secondary">
                v{desktopInfo.version}
              </span>
            </div>

            <div className="text-[11px] font-mono text-ink-muted break-all">
              本地 SQLite：{desktopInfo.dbPath}
            </div>

            <label className="flex items-center justify-between gap-2 py-1 cursor-pointer select-none">
              <span className="text-ink-secondary">开机自动启动（后台托管本地 MCP 服务）</span>
              <input
                type="checkbox"
                checked={desktopInfo.openAtLogin}
                onChange={async (e) => {
                  const next = await desktop.setOpenAtLogin(e.target.checked);
                  setDesktopInfo((prev) => (prev ? { ...prev, openAtLogin: next } : prev));
                }}
              />
            </label>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => void desktop.openDataDir()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border hover:bg-[var(--bg-subtle)] text-ink cursor-pointer"
                style={{ borderColor: "var(--border-strong)" }}
              >
                <FolderOpen className="w-3.5 h-3.5" /> 打开数据目录
              </button>
              <button
                type="button"
                onClick={() => void desktop.toggleDevTools()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border hover:bg-[var(--bg-subtle)] text-ink-secondary hover:text-ink cursor-pointer"
                style={{ borderColor: "var(--border-strong)" }}
              >
                <Wrench className="w-3.5 h-3.5" /> 开发者工具
              </button>
              <button
                type="button"
                onClick={() => void desktop.quitApp()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg ml-auto cursor-pointer font-medium"
                style={{
                  background: "color-mix(in srgb, var(--accent-crimson) 12%, transparent)",
                  color: "var(--accent-crimson)",
                }}
              >
                <Power className="w-3.5 h-3.5" /> 完全退出 Prism
              </button>
            </div>
          </section>
        )}

        {/* Interactive Tutorial Mode Control */}
        <section
          className="rounded-xl p-4 border space-y-2.5"
          style={{
            background: "color-mix(in srgb, var(--accent-cobalt) 6%, var(--bg-canvas))",
            borderColor: "var(--border-strong)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4" style={{ color: "var(--accent-cobalt)" }} />
              <span className="text-sm font-semibold text-ink">交互式静态教程沙盒</span>
            </div>
            {tutorialMode && (
              <span
                className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full"
                style={{
                  background: "color-mix(in srgb, var(--accent-cobalt) 16%, transparent)",
                  color: "var(--accent-cobalt)",
                }}
              >
                当前运行中
              </span>
            )}
          </div>
          <p className="text-ink-secondary m-0 leading-relaxed">
            采用纯内存静态演示数据体验 6 维流图动画、安检门异常流、多米诺插单挤压、15 秒演化回放与 Agent 证据回流，<strong>零写入、绝不弄脏正式 SQLite 数据库</strong>。
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onRestartTutorial();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: "var(--accent-cobalt)" }}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              {tutorialMode ? "从第 1 步重新开始教程" : "重新开启交互式教程"}
            </button>
            {tutorialMode && (
              <button
                type="button"
                onClick={() => {
                  onExitTutorial();
                  onClose();
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-medium surface-subtle text-ink-secondary hover:text-ink cursor-pointer"
              >
                退出教程，回到正式数据库
              </button>
            )}
          </div>
        </section>

        {/* Appearance Theme */}
        <section className="space-y-2">
          <div className="text-xs font-semibold text-ink">外观主题</div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "system", label: "跟随系统", icon: Monitor },
                { id: "light", label: "浅色模式", icon: Sun },
                { id: "dark", label: "深色模式", icon: Moon },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeTheme(opt.id)}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border font-medium transition-colors cursor-pointer"
                  style={{
                    borderColor: active ? "var(--accent-cobalt)" : "var(--border-strong)",
                    background: active
                      ? "color-mix(in srgb, var(--accent-cobalt) 10%, var(--bg-surface))"
                      : "var(--bg-canvas)",
                    color: active ? "var(--accent-cobalt)" : "var(--ink-secondary)",
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* MCP Connection Snippets */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Terminal className="w-3.5 h-3.5" />
            外部 Agent MCP 接入配置（UI 与 MCP 100% 能力对齐）
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-ink-secondary">
              <span>Streamable HTTP（推荐 · 实时 WebSocket 同步点亮客户端）</span>
              <button
                type="button"
                onClick={() => void copySnippet("http", mcpHttpSnippet)}
                className="inline-flex items-center gap-1 text-ink hover:underline cursor-pointer"
              >
                {copied === "http" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copied === "http" ? "已复制" : "复制"}
              </button>
            </div>
            <pre
              className="rounded-lg p-2.5 font-mono text-[11px] overflow-x-auto m-0 text-ink-secondary"
              style={{ background: "var(--bg-canvas)", border: "1px solid var(--border)" }}
            >
              {mcpHttpSnippet}
            </pre>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-ink-secondary">
              <span>本地 stdio 直连（共享 SQLite 文件）</span>
              <button
                type="button"
                onClick={() => void copySnippet("stdio", MCP_STDIO_SNIPPET)}
                className="inline-flex items-center gap-1 text-ink hover:underline cursor-pointer"
              >
                {copied === "stdio" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copied === "stdio" ? "已复制" : "复制"}
              </button>
            </div>
            <pre
              className="rounded-lg p-2.5 font-mono text-[11px] overflow-x-auto m-0 text-ink-secondary"
              style={{ background: "var(--bg-canvas)", border: "1px solid var(--border)" }}
            >
              {MCP_STDIO_SNIPPET}
            </pre>
          </div>
        </section>
      </div>
    </dialog>
  );
}
