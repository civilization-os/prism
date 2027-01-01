import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookMarked,
  CheckCircle2,
  GanttChart,
  GraduationCap,
  Layers,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  Workflow,
} from "lucide-react";
import type { Feature } from "@prism/core";
import type { AppTab } from "../../stores/usePrismStore";

interface CommandItem {
  id: string;
  group: "需求跳转" | "工作台视图" | "快捷操作";
  label: string;
  hint?: string;
  keywords?: string;
  icon: typeof Workflow;
  accent?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  features: Feature[];
  theme: "light" | "dark" | "system";
  tutorialMode: boolean;
  onSelectFeature: (id: string) => void;
  onSelectTab: (tab: AppTab) => void;
  onNewFeature: () => void;
  onToggleTheme: () => void;
  onToggleTutorial: () => void;
  onOpenSettings: () => void;
}

export function CommandPalette({
  open,
  onClose,
  features,
  theme,
  tutorialMode,
  onSelectFeature,
  onSelectTab,
  onNewFeature,
  onToggleTheme,
  onToggleTutorial,
  onOpenSettings,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const allItems = useMemo<CommandItem[]>(() => {
    const featureItems: CommandItem[] = features.map((f) => ({
      id: `feat-${f.id}`,
      group: "需求跳转",
      label: `${f.reqCode ? `${f.reqCode} · ` : ""}${f.title}`,
      hint: f.level === "requirement" ? "主需求拆解看板" : f.spec.trigger.entryPoint,
      keywords: `${f.reqCode ?? ""} ${f.title} ${f.spec.summary} ${f.priority}`,
      icon: Layers,
      accent:
        f.priority === "P0"
          ? "var(--accent-crimson)"
          : f.priority === "P1"
            ? "var(--accent-amber)"
            : "var(--accent-cobalt)",
      run: () => {
        onSelectFeature(f.id);
        onSelectTab("flow");
      },
    }));

    const navItems: CommandItem[] = [
      {
        id: "tab-flow",
        group: "工作台视图",
        label: "切换到「业务流 & 教学视频」",
        hint: "实景动画 / 工程蓝图 / 全景流图",
        keywords: "flow 业务流 动画 蓝图 remotion",
        icon: Workflow,
        run: () => onSelectTab("flow"),
      },
      {
        id: "tab-gantt",
        group: "工作台视图",
        label: "切换到「排期计划」",
        hint: "CPM 关键路径、试排预览与变更回放",
        keywords: "gantt 排期 甘特 回放 插单",
        icon: GanttChart,
        run: () => onSelectTab("gantt"),
      },
      {
        id: "tab-verify",
        group: "工作台视图",
        label: "切换到「任务与验证」",
        hint: "Agent 证据槽与自动回流修复",
        keywords: "verify 验证 测试 agent mcp",
        icon: CheckCircle2,
        run: () => onSelectTab("verify"),
      },
      {
        id: "tab-meta",
        group: "工作台视图",
        label: "切换到「版本与资源」",
        hint: "全局实体字典与轻量版本门禁",
        keywords: "meta release 版本 门禁 实体",
        icon: BookMarked,
        run: () => onSelectTab("meta"),
      },
    ];

    const actionItems: CommandItem[] = [
      {
        id: "act-new",
        group: "快捷操作",
        label: "新建 / 拆解需求",
        hint: "输入一句话生成工程蓝图与业务流",
        keywords: "new create 新建 拆解",
        icon: Plus,
        accent: "var(--accent-cobalt)",
        run: onNewFeature,
      },
      {
        id: "act-tutorial",
        group: "快捷操作",
        label: tutorialMode ? "退出纯内存示例项目" : "进入示例项目（不写本地库）",
        hint: tutorialMode ? "返回正式本地 SQLite 工作区" : "预览完整双十一大促需求与教学视频",
        keywords: "demo sample 示例 演练",
        icon: GraduationCap,
        accent: "var(--accent-amber)",
        run: onToggleTutorial,
      },
      {
        id: "act-theme",
        group: "快捷操作",
        label: theme === "dark" ? "切换至浅色主题（Light）" : "切换至暗黑主题（Dark）",
        hint: "符合 M3 双主题色彩对比度标准",
        keywords: "theme dark light 主题 暗黑 浅色",
        icon: theme === "dark" ? Sun : Moon,
        run: onToggleTheme,
      },
      {
        id: "act-settings",
        group: "快捷操作",
        label: "打开设置与 MCP 接入配置",
        hint: "复制 Streamable HTTP / stdio MCP JSON",
        keywords: "settings mcp config 设置",
        icon: Settings,
        run: onOpenSettings,
      },
    ];

    return [...featureItems, ...navItems, ...actionItems];
  }, [
    features,
    theme,
    tutorialMode,
    onSelectFeature,
    onSelectTab,
    onNewFeature,
    onToggleTheme,
    onToggleTutorial,
    onOpenSettings,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.hint?.toLowerCase().includes(q) ?? false) ||
        (item.keywords?.toLowerCase().includes(q) ?? false),
    );
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const executeItem = (item: CommandItem | undefined) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="全局命令面板"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-[80] flex items-start justify-center pt-[12vh] px-4"
          style={{ background: "rgba(6, 8, 12, 0.52)", backdropFilter: "blur(6px)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -6 }}
            transition={{ type: "spring", stiffness: 520, damping: 36, mass: 0.75 }}
            className="w-full max-w-xl rounded-2xl overflow-hidden surface-elevated"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) =>
                  filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0,
                );
              } else if (e.key === "Enter") {
                e.preventDefault();
                executeItem(filtered[activeIndex]);
              }
            }}
          >
            {/* Search Input Row */}
            <div
              className="flex items-center gap-2.5 px-4 py-3 border-b"
              style={{ borderColor: "var(--border)" }}
            >
              <Search className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索需求编号/名称、切换视图或执行快捷命令…"
                className="flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted"
              />
              <kbd
                className="px-1.5 py-0.5 rounded text-[10px] font-mono text-ink-muted border"
                style={{ background: "var(--bg-surface)", borderColor: "var(--border)" }}
              >
                ESC
              </kbd>
            </div>

            {/* Results List with layoutId tracking highlight */}
            <div className="max-h-[54vh] overflow-y-auto py-2 px-2 space-y-0.5">
              {filtered.length === 0 ? (
                <div className="py-10 text-center text-xs text-ink-muted">
                  没有匹配「{query}」的需求或命令
                </div>
              ) : (
                filtered.map((item, idx) => {
                  const Icon = item.icon;
                  const isSelected = idx === activeIndex;
                  const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
                  const showGroup = item.group !== prevGroup;
                  return (
                    <div key={item.id}>
                      {showGroup && (
                        <div className="px-2.5 pt-2 pb-1 text-[10.5px] font-semibold text-ink-muted">
                          {item.group}
                        </div>
                      )}
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => executeItem(item)}
                        className="relative w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left cursor-pointer transition-colors"
                        style={{
                          color: isSelected ? "var(--on-primary-container)" : "var(--ink-primary)",
                        }}
                      >
                        {isSelected && (
                          <motion.span
                            layoutId="cmd-palette-highlight"
                            aria-hidden="true"
                            transition={{ type: "spring", stiffness: 560, damping: 38 }}
                            className="absolute inset-0 rounded-lg"
                            style={{ background: "var(--primary-container)" }}
                          />
                        )}
                        <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                          <Icon
                            className="w-4 h-4 shrink-0"
                            aria-hidden="true"
                            style={{
                              color: isSelected
                                ? "var(--on-primary-container)"
                                : item.accent ?? "var(--ink-secondary)",
                            }}
                          />
                          <span className="text-xs font-medium truncate">{item.label}</span>
                        </div>
                        {item.hint && (
                          <span
                            className="relative z-10 text-[11px] font-mono truncate max-w-[200px] shrink-0 opacity-75"
                            style={{
                              color: isSelected ? "var(--on-primary-container)" : "var(--ink-muted)",
                            }}
                          >
                            {item.hint}
                          </span>
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer Key Hints */}
            <div
              className="px-4 py-2 border-t flex items-center justify-between text-[10.5px] font-mono text-ink-muted"
              style={{ background: "var(--bg-surface)", borderColor: "var(--border)" }}
            >
              <span>↑/↓ 选择 · Enter 确认</span>
              <span>Prism Command Palette</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
