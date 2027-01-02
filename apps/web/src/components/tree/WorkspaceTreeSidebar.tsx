import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronRight,
  GitBranch,
  Layers,
  PanelLeftClose,
  Plus,
} from "lucide-react";
import type { Feature, Priority, Project } from "@prism/core";
import { InlineDeleteButton } from "../common/InlineDeleteButton";
import { PrismSelect } from "../common/PrismSelect";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";

interface WorkspaceTreeSidebarProps {
  open: boolean;
  projects: Project[];
  selectedProjectId: string | null;
  features: Feature[];
  selectedFeatureId: string | null;
  onCollapse: () => void;
  onSelectProject: (projectId: string | null) => void;
  onCreateProject: (name: string) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onSelectFeature: (featureId: string) => void;
  onCreateRequirement: (projectId: string | null) => void;
  onCreateSubRequirement: (parent: Feature) => void;
  onDeleteFeature: (featureId: string) => Promise<void>;
}

const PRIORITY_STYLE: Record<Priority, { color: string; bg: string }> = {
  P0: {
    color: "var(--accent-crimson)",
    bg: "color-mix(in oklab, var(--accent-crimson) 14%, transparent)",
  },
  P1: {
    color: "var(--accent-amber)",
    bg: "color-mix(in oklab, var(--accent-amber) 14%, transparent)",
  },
  P2: {
    color: "var(--accent-cobalt)",
    bg: "color-mix(in oklab, var(--accent-cobalt) 14%, transparent)",
  },
  P3: {
    color: "var(--ink-muted)",
    bg: "var(--bg-subtle)",
  },
};

const STATUS_DOT: Record<Feature["status"], string> = {
  draft: "var(--ink-muted)",
  modeling: "var(--accent-cobalt)",
  in_progress: "var(--accent-amber)",
  verifying: "var(--accent-teal)",
  done: "var(--accent-emerald)",
};

export function WorkspaceTreeSidebar({
  open,
  projects,
  selectedProjectId,
  features,
  selectedFeatureId,
  onCollapse,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  onSelectFeature,
  onCreateRequirement,
  onCreateSubRequirement,
  onDeleteFeature,
}: WorkspaceTreeSidebarProps) {
  const [expandedReqs, setExpandedReqs] = useState<Record<string, boolean>>({});
  const [addingProject, setAddingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");

  if (!open) return null;

  const activeProject = projects.find((p) => p.id === selectedProjectId) ?? null;

  const projectFeatures = selectedProjectId
    ? features.filter((f) => f.projectId === selectedProjectId || f.projectId === null)
    : features;

  const topRequirements = projectFeatures.filter((f) => f.level === "requirement");
  const topIds = new Set(topRequirements.map((r) => r.id));
  const orphanSubReqs = projectFeatures.filter(
    (f) => f.level !== "requirement" && (!f.parentId || !topIds.has(f.parentId)),
  );

  const isExpanded = (id: string) => expandedReqs[id] !== false;

  const toggleExpand = (id: string) =>
    setExpandedReqs((prev) => ({ ...prev, [id]: !(prev[id] !== false) }));

  return (
    <aside
      aria-label="项目与需求目录"
      className="w-full h-full flex flex-col min-h-0 select-none surface-lowest"
    >
      {/* Compact Single-Row Project Switcher (Antigravity calm style) */}
      <div className="px-2.5 pt-2.5 pb-2 space-y-2">
        <div className="flex items-center gap-1">
          <PrismSelect
            ariaLabel="切换项目"
            value={selectedProjectId ?? ""}
            onChange={(val) => onSelectProject(val || null)}
            className="flex-1"
            options={[
              { value: "", label: `全部项目 (${projects.length})` },
              ...projects.map((p) => ({
                value: p.id,
                label: `${p.code} · ${p.name}`,
              })),
            ]}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setAddingProject((v) => !v)}
                aria-label="新建项目"
                className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-ink-muted hover:text-ink cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>新建项目</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onCollapse}
                aria-label="收起左侧目录"
                className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-ink-muted hover:text-ink cursor-pointer shrink-0"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>收起左侧目录</TooltipContent>
          </Tooltip>
        </div>

        {addingProject && (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={newProjectName}
              autoFocus
              onChange={(e) => setNewProjectName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && newProjectName.trim()) {
                  void onCreateProject(newProjectName.trim()).then(() => {
                    setNewProjectName("");
                    setAddingProject(false);
                  });
                } else if (e.key === "Escape") {
                  setAddingProject(false);
                }
              }}
              placeholder="输入项目名，回车创建"
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border bg-[var(--bg-surface)] text-ink"
              style={{ borderColor: "var(--border-strong)" }}
            />
            {activeProject && (
              <InlineDeleteButton
                compact
                onConfirm={() => onDeleteProject(activeProject.id)}
                ariaLabel={`删除项目「${activeProject.name}」`}
                title={`删除项目「${activeProject.name}」`}
                confirmLabel="删项目"
              />
            )}
          </div>
        )}
      </div>

      {/* Breakdown Tree */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {topRequirements.length === 0 && orphanSubReqs.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-ink-muted space-y-2">
            <Layers className="w-6 h-6 mx-auto opacity-45" />
            <div>当前项目下暂无需求</div>
            <button
              type="button"
              onClick={() => onCreateRequirement(selectedProjectId)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-white cursor-pointer"
              style={{ background: "var(--accent-cobalt)" }}
            >
              <Plus className="w-3 h-3" /> 新建主需求
            </button>
          </div>
        ) : (
          <>
            {topRequirements.map((req) => {
              const children = projectFeatures
                .filter((f) => f.parentId === req.id)
                .sort((a, b) => a.priority.localeCompare(b.priority));
              const expanded = isExpanded(req.id);
              const isReqSelected = selectedFeatureId === req.id;

              return (
                <div key={req.id} className="space-y-0.5">
                  {/* Main Requirement Row (Clean, zero badge clutter) */}
                  <div className="relative group flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-[var(--surface-high)] transition-colors">
                    {isReqSelected && (
                      <motion.span
                        layoutId="sidebar-active-item"
                        aria-hidden="true"
                        transition={{ type: "spring", stiffness: 520, damping: 38 }}
                        className="absolute inset-0 rounded-lg pointer-events-none"
                        style={{ background: "var(--surface-highest)" }}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => toggleExpand(req.id)}
                      aria-label={expanded ? `收起「${req.title}」子需求` : `展开「${req.title}」子需求`}
                      aria-expanded={expanded}
                      className="relative z-10 p-0.5 text-ink-muted hover:text-ink cursor-pointer shrink-0"
                    >
                      <motion.span
                        animate={{ rotate: expanded ? 90 : 0 }}
                        transition={{ type: "spring", stiffness: 460, damping: 32 }}
                        className="inline-flex"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </motion.span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectFeature(req.id)}
                      aria-current={isReqSelected ? "true" : undefined}
                      className="relative z-10 flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                    >
                      <span
                        className={`text-[12.5px] truncate ${
                          isReqSelected ? "font-semibold text-ink" : "font-medium text-ink"
                        }`}
                        title={req.title}
                      >
                        {req.title}
                      </span>
                    </button>

                    <div className="relative z-10 flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCreateSubRequirement(req);
                        }}
                        aria-label={`在「${req.title}」下拆解子需求`}
                        title={`在「${req.title}」下拆解子需求`}
                        className="reveal-action p-1 rounded hover:bg-[var(--bg-subtle)] text-ink-secondary hover:text-ink transition-opacity cursor-pointer shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                      </button>

                      <InlineDeleteButton
                        compact
                        revealOnHover
                        onConfirm={() => onDeleteFeature(req.id)}
                        ariaLabel={`删除主需求「${req.title}」`}
                        title={
                          children.length > 0
                            ? `删除主需求及其下 ${children.length} 个子需求`
                            : `删除主需求「${req.title}」`
                        }
                        confirmLabel={children.length > 0 ? `删含${children.length}子项` : "确认"}
                      />
                    </div>
                  </div>

                  {/* Decomposed P-Level Sub-Requirements (Smooth Spring Accordion) */}
                  <AnimatePresence initial={false}>
                    {expanded && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="ml-3 pl-2.5 border-l space-y-0.5 py-0.5" style={{ borderColor: "var(--border)" }}>
                          {children.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => onCreateSubRequirement(req)}
                              className="w-full text-left px-2 py-1 text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                            >
                              + 拆解首个子需求
                            </button>
                          ) : (
                            children.map((sub) => {
                              const active = selectedFeatureId === sub.id;
                              return (
                                <div
                                  key={sub.id}
                                  className="relative group flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-[var(--surface-high)] transition-colors"
                                >
                                  {active && (
                                    <motion.span
                                      layoutId="sidebar-active-item"
                                      aria-hidden="true"
                                      transition={{ type: "spring", stiffness: 520, damping: 38 }}
                                      className="absolute inset-0 rounded-full pointer-events-none"
                                      style={{ background: "var(--primary-container)" }}
                                    />
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onSelectFeature(sub.id)}
                                    aria-current={active ? "true" : undefined}
                                    className="relative z-10 flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                                  >
                                    <span
                                      aria-hidden="true"
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={{
                                        background: active ? "var(--accent-cobalt)" : "var(--ink-muted)",
                                        opacity: active ? 1 : 0.45,
                                      }}
                                    />
                                    <span
                                      className="font-mono text-[10.5px] shrink-0"
                                      style={{
                                        color: active ? "var(--on-primary-container)" : "var(--ink-muted)",
                                        fontWeight: active ? 600 : 500,
                                      }}
                                    >
                                      {sub.reqCode || sub.priority}
                                    </span>
                                    <span
                                      className={`text-xs truncate ${
                                        active ? "font-semibold" : "text-ink-secondary"
                                      }`}
                                      style={active ? { color: "var(--on-primary-container)" } : undefined}
                                      title={sub.title}
                                    >
                                      {sub.title}
                                    </span>
                                  </button>

                                  <div className="relative z-10 shrink-0">
                                    <InlineDeleteButton
                                      compact
                                      revealOnHover
                                      onConfirm={() => onDeleteFeature(sub.id)}
                                      ariaLabel={`删除子需求「${sub.title}」`}
                                      confirmLabel="确认"
                                    />
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}

            {/* Unparented standalone features */}
            {orphanSubReqs.length > 0 && (
              <div className="pt-2 space-y-0.5">
                {topRequirements.length > 0 && (
                  <div className="px-2 pb-1 text-[10.5px] font-semibold text-ink-muted flex items-center gap-1">
                    <GitBranch className="w-3 h-3" /> 其他需求
                  </div>
                )}
                {orphanSubReqs.map((sub) => {
                  const active = selectedFeatureId === sub.id;
                  const sp = PRIORITY_STYLE[sub.priority];
                  return (
                    <div
                      key={sub.id}
                      className="group flex items-center gap-1 px-1.5 py-1 rounded-lg transition-colors"
                      style={{
                        background: active
                          ? "color-mix(in oklab, var(--accent-cobalt) 12%, transparent)"
                          : "transparent",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectFeature(sub.id)}
                        aria-current={active ? "true" : undefined}
                        className="flex-1 min-w-0 flex items-center gap-1.5 py-0.5 text-left cursor-pointer"
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: STATUS_DOT[sub.status] }}
                        />
                        <span
                          className="font-mono text-[10px] font-bold px-1 py-0.5 rounded shrink-0"
                          style={{ background: sp.bg, color: sp.color }}
                        >
                          {sub.reqCode || sub.priority}
                        </span>
                        <span
                          className={`text-xs truncate ${
                            active ? "font-semibold text-ink" : "text-ink-secondary"
                          }`}
                          title={sub.title}
                        >
                          {sub.title}
                        </span>
                      </button>

                      <InlineDeleteButton
                        compact
                        revealOnHover
                        onConfirm={() => onDeleteFeature(sub.id)}
                        ariaLabel={`删除需求「${sub.title}」`}
                        confirmLabel="确认"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom Quick Action (Stitch quiet full-width ghost pill) */}
      <div className="p-2.5 border-t" style={{ borderColor: "var(--border)" }}>
        <button
          type="button"
          onClick={() => onCreateRequirement(selectedProjectId)}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-full text-xs font-medium text-ink-secondary hover:text-ink hover:bg-[var(--surface-high)] transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> 新建主需求
        </button>
      </div>
    </aside>
  );
}
