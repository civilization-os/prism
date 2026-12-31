import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FolderKanban,
  GitBranch,
  Layers,
  PanelLeftClose,
  Plus,
  Target,
} from "lucide-react";
import type { Feature, Priority, Project } from "@prism/core";

interface WorkspaceTreeSidebarProps {
  open: boolean;
  projects: Project[];
  selectedProjectId: string | null;
  features: Feature[];
  selectedFeatureId: string | null;
  onCollapse: () => void;
  onSelectProject: (projectId: string | null) => void;
  onCreateProject: (name: string) => Promise<void>;
  onSelectFeature: (featureId: string) => void;
  onCreateRequirement: (projectId: string | null) => void;
  onCreateSubRequirement: (parent: Feature) => void;
}

const PRIORITY_STYLE: Record<Priority, { color: string; bg: string }> = {
  P0: {
    color: "var(--accent-crimson)",
    bg: "color-mix(in srgb, var(--accent-crimson) 14%, transparent)",
  },
  P1: {
    color: "var(--accent-amber)",
    bg: "color-mix(in srgb, var(--accent-amber) 14%, transparent)",
  },
  P2: {
    color: "var(--accent-cobalt)",
    bg: "color-mix(in srgb, var(--accent-cobalt) 14%, transparent)",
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
  onSelectFeature,
  onCreateRequirement,
  onCreateSubRequirement,
}: WorkspaceTreeSidebarProps) {
  const [expandedReqs, setExpandedReqs] = useState<Record<string, boolean>>({});
  const [addingProject, setAddingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");

  if (!open) return null;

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
      aria-label="项目与需求拆解树"
      className="w-64 xl:w-72 shrink-0 border-r flex flex-col min-h-0 select-none"
      style={{
        background: "var(--bg-surface)",
        borderColor: "var(--border)",
      }}
    >
      {/* Project Header & Switcher */}
      <div className="px-3 py-2.5 border-b space-y-2" style={{ borderColor: "var(--border)" }}>
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            <FolderKanban className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
            项目 · 需求拆解树
          </div>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setAddingProject((v) => !v)}
              title="新建项目"
              aria-label="新建项目"
              className="p-1 rounded hover:bg-[var(--bg-subtle)] text-ink-secondary hover:text-ink cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onCollapse}
              title="折叠左侧拆解树"
              aria-label="折叠左侧拆解树"
              className="p-1 rounded hover:bg-[var(--bg-subtle)] text-ink-secondary hover:text-ink cursor-pointer"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <select
          aria-label="切换项目"
          value={selectedProjectId ?? ""}
          onChange={(e) => onSelectProject(e.target.value || null)}
          className="w-full text-xs font-semibold px-2.5 py-1.5 rounded-lg border bg-[var(--bg-canvas)] text-ink truncate"
          style={{ borderColor: "var(--border-strong)" }}
        >
          <option value="">全部项目 ({projects.length})</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} · {p.name}
            </option>
          ))}
        </select>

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
                }
              }}
              placeholder="输入项目名，回车创建"
              className="flex-1 min-w-0 px-2 py-1 text-xs rounded-md border bg-[var(--bg-canvas)] text-ink"
              style={{ borderColor: "var(--border-strong)" }}
            />
            <button
              type="button"
              onClick={async () => {
                if (!newProjectName.trim()) return;
                await onCreateProject(newProjectName.trim());
                setNewProjectName("");
                setAddingProject(false);
              }}
              className="px-2 py-1 rounded-md text-[11px] font-semibold text-white cursor-pointer shrink-0"
              style={{ background: "var(--accent-cobalt)" }}
            >
              建项目
            </button>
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
              const pStyle = PRIORITY_STYLE[req.priority];

              return (
                <div key={req.id} className="space-y-0.5">
                  {/* Main Requirement Row */}
                  <div
                    className="group flex items-center gap-1 px-1.5 py-1.5 rounded-lg transition-colors"
                    style={{
                      background: isReqSelected
                        ? "color-mix(in srgb, var(--accent-cobalt) 12%, transparent)"
                        : "transparent",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleExpand(req.id)}
                      aria-label={expanded ? `收起「${req.title}」子需求` : `展开「${req.title}」子需求`}
                      aria-expanded={expanded}
                      className="p-0.5 text-ink-muted hover:text-ink cursor-pointer shrink-0"
                    >
                      {expanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectFeature(req.id)}
                      aria-current={isReqSelected ? "true" : undefined}
                      className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                    >
                      <Target
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: isReqSelected ? "var(--accent-cobalt)" : "var(--ink-secondary)" }}
                      />
                      <span
                        className="font-mono text-[10px] font-bold px-1 py-0.5 rounded shrink-0"
                        style={{ background: pStyle.bg, color: pStyle.color }}
                      >
                        {req.priority}
                      </span>
                      <span className="text-xs font-semibold text-ink truncate" title={req.title}>
                        {req.reqCode ? `${req.reqCode} ` : ""}
                        {req.title}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCreateSubRequirement(req);
                      }}
                      aria-label={`在「${req.title}」下拆解 P 级子需求`}
                      title={`在「${req.title}」下拆解 P 级子需求`}
                      className="reveal-action p-1 rounded hover:bg-[var(--bg-subtle)] text-ink-secondary hover:text-ink transition-opacity cursor-pointer shrink-0"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Decomposed P-Level Sub-Requirements */}
                  {expanded && (
                    <div
                      className="ml-3.5 pl-2.5 border-l space-y-0.5"
                      style={{ borderColor: "var(--border)" }}
                    >
                      {children.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => onCreateSubRequirement(req)}
                          className="w-full text-left px-2 py-1 text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                        >
                          + 拆解首个 P 级子需求
                        </button>
                      ) : (
                        children.map((sub) => {
                          const active = selectedFeatureId === sub.id;
                          const sp = PRIORITY_STYLE[sub.priority];
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => onSelectFeature(sub.id)}
                              aria-current={active ? "true" : undefined}
                              className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer"
                              style={{
                                background: active
                                  ? "color-mix(in srgb, var(--accent-cobalt) 12%, transparent)"
                                  : "transparent",
                              }}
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
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Unparented standalone features (backward compatible with v0.1.x data) */}
            {orphanSubReqs.length > 0 && (
              <div className="pt-2 space-y-0.5">
                {topRequirements.length > 0 && (
                  <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted flex items-center gap-1">
                    <GitBranch className="w-3 h-3" /> 独立功能点
                  </div>
                )}
                {orphanSubReqs.map((sub) => {
                  const active = selectedFeatureId === sub.id;
                  const sp = PRIORITY_STYLE[sub.priority];
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => onSelectFeature(sub.id)}
                      className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer"
                      style={{
                        background: active
                          ? "color-mix(in srgb, var(--accent-cobalt) 12%, transparent)"
                          : "transparent",
                      }}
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
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom Quick Action */}
      <div className="p-2.5 border-t" style={{ borderColor: "var(--border)" }}>
        <button
          type="button"
          onClick={() => onCreateRequirement(selectedProjectId)}
          className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium border hover:bg-[var(--bg-subtle)] text-ink cursor-pointer"
          style={{ borderColor: "var(--border-strong)" }}
        >
          <Plus className="w-3.5 h-3.5" /> 新建主需求 (REQ)
        </button>
      </div>
    </aside>
  );
}
