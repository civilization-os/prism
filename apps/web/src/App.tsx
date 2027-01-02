import { useEffect, useMemo, useState } from "react";
import { MotionConfig, motion } from "framer-motion";
import { toast as sonnerToast } from "sonner";
import {
  Activity,
  BookMarked,
  CheckCircle2,
  GanttChart,
  GraduationCap,
  Layers,
  PanelLeftOpen,
  Search,
  Settings,
  Sparkles,
  WifiOff,
  Workflow,
} from "lucide-react";
import {
  deriveVerificationsFromBlueprint,
  projectState,
  type AuditEditorSection,
  type Feature,
} from "@prism/core";
import { usePrismStore, type AppTab } from "./stores/usePrismStore";
import { RemotionSpecStudio } from "./components/flow/RemotionSpecStudio";
import {
  SpecEditorModal,
  type SpecEditorInitialContext,
} from "./components/flow/SpecEditorModal";
import { DominoGantt } from "./components/gantt/DominoGantt";
import { VerificationPanel } from "./components/verify/VerificationPanel";
import { EntitiesReleasesView } from "./components/meta/EntitiesReleasesView";
import { TutorialWalkthrough } from "./components/tutorial/TutorialWalkthrough";
import { SettingsModal } from "./components/settings/SettingsModal";
import { WindowControls } from "./components/desktop/WindowControls";
import { WorkspaceTreeSidebar } from "./components/tree/WorkspaceTreeSidebar";
import { RequirementBreakdownView } from "./components/tree/RequirementBreakdownView";
import { CommandPalette } from "./components/common/CommandPalette";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "./components/ui/resizable";
import { Toaster } from "./components/ui/sonner";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./components/ui/tooltip";

const NAV_TABS: { id: AppTab; label: string; icon: typeof Workflow }[] = [
  { id: "flow", label: "业务", icon: Workflow },
  { id: "gantt", label: "排期", icon: GanttChart },
  { id: "verify", label: "验证", icon: CheckCircle2 },
  { id: "meta", label: "版本", icon: BookMarked },
];

export function App() {
  const {
    activeTab,
    setActiveTab,
    theme,
    setTheme,
    sidebarOpen,
    setSidebarOpen,
    tutorialMode,
    tutorialStepIndex,
    enterTutorialMode,
    exitTutorialMode,
    setTutorialStep,
    wsConnected,
    setWsConnected,
    toast,
    showToast,
    projects,
    selectedProjectId,
    selectProject,
    features,
    selectedFeatureId,
    tasks,
    verifications,
    events,
    entities,
    releases,
    releaseGates,
    focusedNodeId,
    setFocusedNodeId,
    loadAll,
    selectFeature,
    upsertProject,
    deleteProject,
    generateFeatureSpec,
    upsertFeatureSpec,
    deleteFeature,
    attachFeatureDemo,
    uploadFeatureDemoVideo,
    deriveTasksFromGraph,
    upsertTask,
    deleteTask,
    commitSchedule,
    insertAdhocTask,
    upsertVerification,
    reportVerificationResult,
    upsertEntity,
    deleteEntity,
    upsertRelease,
    freezeRelease,
  } = usePrismStore();

  const [specModalOpen, setSpecModalOpen] = useState(false);
  const [editingExisting, setEditingExisting] = useState(false);
  const [editorContext, setEditorContext] = useState<SpecEditorInitialContext | null>(null);
  const [editorFocusSection, setEditorFocusSection] = useState<AuditEditorSection | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [forceStudioForRequirement, setForceStudioForRequirement] = useState(false);

  // Global Linear-style Ctrl+K / Cmd+K command palette shortcut
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, []);

  // Initial load from clean SQLite backend
  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Reset requirement overview override when switching selected node
  useEffect(() => {
    setForceStudioForRequirement(false);
  }, [selectedFeatureId]);

  // Bridge Zustand toast events into Sonner stacked notifications
  useEffect(() => {
    if (!toast) return;
    if (toast.tone === "success") sonnerToast.success(toast.message);
    else if (toast.tone === "warning") sonnerToast.warning(toast.message);
    else if (toast.tone === "error") sonnerToast.error(toast.message);
    else sonnerToast.info(toast.message);
  }, [toast]);

  // Real-time WebSocket subscription (external MCP Agent updates instantly refresh the client!)
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let closed = false;

    const connect = () => {
      if (closed) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      ws = new WebSocket(`${protocol}//${window.location.host}/ws`);

      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => {
        setWsConnected(false);
        if (!closed) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            command?: string;
            event?: { actorType?: string; actorName?: string; tag?: string };
          };
          if (msg.type === "COMMAND_EXECUTED" && !usePrismStore.getState().tutorialMode) {
            void usePrismStore.getState().loadAll();
            if (msg.event?.actorType === "agent") {
              showToast(
                `🤖 MCP Agent (${msg.event.actorName}) 触发：${msg.event.tag ?? msg.command}`,
                "info",
              );
            }
          }
        } catch {
          // ignore malformed messages
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [setWsConnected, showToast]);

  const currentFeature = useMemo(
    () => features.find((f) => f.id === selectedFeatureId) ?? null,
    [features, selectedFeatureId],
  );

  const currentProject = useMemo(
    () =>
      projects.find((p) => p.id === (currentFeature?.projectId ?? selectedProjectId)) ?? null,
    [projects, currentFeature?.projectId, selectedProjectId],
  );

  const childSubRequirements = useMemo(
    () =>
      currentFeature
        ? features
            .filter((f) => f.parentId === currentFeature.id)
            .sort((a, b) => a.priority.localeCompare(b.priority))
        : [],
    [features, currentFeature],
  );

  const allParentRequirements = useMemo(
    () => features.filter((f) => f.level === "requirement"),
    [features],
  );

  const liveNodeProgress = useMemo(() => {
    if (!currentFeature) return undefined;
    return projectState(events, { initialSpec: currentFeature.spec }).nodeProgress;
  }, [currentFeature, events]);

  const handleJumpToFlowNode = (nodeId: string) => {
    setActiveTab("flow");
    setFocusedNodeId(nodeId);
    setTimeout(() => setFocusedNodeId(null), 1200);
  };

  const openNewModal = (ctx?: SpecEditorInitialContext) => {
    setEditingExisting(false);
    setEditorContext(ctx ?? { projectId: selectedProjectId, level: "sub_requirement", priority: "P0" });
    setEditorFocusSection(null);
    setSpecModalOpen(true);
  };

  const handleSyncBlueprintVerifications = async (feature: Feature) => {
    const templates = deriveVerificationsFromBlueprint(feature.spec);
    const existingTitles = new Set(verifications.map((v) => v.title.trim()));
    const toCreate = templates.filter((t) => !existingTitles.has(t.title.trim()));
    if (toCreate.length === 0) {
      sonnerToast.info("所有蓝图场景均已同步为验证点，无需重复生成");
      return;
    }
    for (const tpl of toCreate) {
      await upsertVerification(feature.id, {
        title: tpl.title,
        expectation: tpl.expectation,
        targetEnv: tpl.targetEnv,
        status: "pending",
      });
    }
    sonnerToast.success(`已从蓝图场景同步 ${toCreate.length} 条 Given/When/Then 验证点`);
  };

  const isDesktop = typeof window !== "undefined" && Boolean(window.prismDesktop?.isDesktop);
  const showSidebar = features.length > 0 || projects.length > 0;
  const isShowingBreakdownBoard =
    activeTab === "flow" &&
    currentFeature?.level === "requirement" &&
    !forceStudioForRequirement;

  // WCAG 2.4.2: Update SPA document title on view / requirement changes
  useEffect(() => {
    const activeTabLabel = NAV_TABS.find((t) => t.id === activeTab)?.label ?? "业务流";
    if (currentFeature) {
      const code = currentFeature.reqCode ? `${currentFeature.reqCode} ` : "";
      document.title = `${code}${currentFeature.title} · ${activeTabLabel} | Prism`;
    } else {
      document.title = `${activeTabLabel} | Prism`;
    }
  }, [activeTab, currentFeature]);

  return (
    <MotionConfig reducedMotion="user">
    <TooltipProvider delayDuration={320}>
    <div className="h-full flex flex-col overflow-hidden surface-canvas">
      <a href="#prism-main-workspace" className="skip-link visually-hidden">
        跳转到主工作区
      </a>

      {/* Minimal Single Top Header (Google / Apple calm aesthetic) */}
      <header
        className={`h-11 shrink-0 border-b flex items-center justify-between gap-3 z-30 ${
          isDesktop ? "desktop-drag-region pl-3 pr-0" : "px-4"
        }`}
        style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
      >
        {/* Left: Sidebar Toggle + Clean Brand */}
        <div className="flex items-center gap-2 min-w-0">
          {showSidebar && !sidebarOpen && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="展开左侧需求目录"
                  className="desktop-no-drag p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-ink-secondary hover:text-ink cursor-pointer shrink-0"
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent>展开需求目录</TooltipContent>
            </Tooltip>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <div
              className="w-6 h-6 rounded-md flex items-center justify-center text-white font-bold text-xs"
              style={{ background: "var(--accent-cobalt)" }}
            >
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
            <span className="font-semibold text-sm tracking-tight text-ink">Prism</span>
          </div>
        </div>

        {/* Center: Stitch M3 Tonal Pill Navigation Tray */}
        <nav
          aria-label="主功能导航"
          className="desktop-no-drag flex items-center gap-0.5 p-1 rounded-full shrink-0 border"
          style={{ background: "var(--surface-high)", borderColor: "var(--border)" }}
        >
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                title={tab.label}
                aria-label={tab.label}
                onClick={() => setActiveTab(tab.id)}
                aria-current={active ? "page" : undefined}
                className="relative inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 hover:text-ink"
                style={{
                  color: active ? "var(--on-primary-container)" : "var(--ink-secondary)",
                  fontWeight: active ? 600 : 500,
                }}
              >
                {active && (
                  <motion.span
                    layoutId="prism-top-nav-pill"
                    aria-hidden="true"
                    transition={{ type: "spring", stiffness: 520, damping: 36 }}
                    className="absolute inset-0 rounded-full shadow-xs"
                    style={{ background: "var(--bg-surface)" }}
                  />
                )}
                <Icon
                  className="relative z-10 w-3.5 h-3.5 shrink-0 opacity-90"
                  aria-hidden="true"
                  style={{ color: active ? "var(--accent-cobalt)" : "currentColor" }}
                />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Quiet Tonal Pills (Stitch Variant 1 × 3) */}
        <div className="flex items-center h-full shrink-0">
          <div className="desktop-no-drag flex items-center gap-1.5 shrink-0 pr-1">
            {tutorialMode ? (
              <button
                type="button"
                onClick={exitTutorialMode}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer whitespace-nowrap transition-opacity hover:opacity-85"
                style={{
                  background: "var(--warning-container)",
                  color: "var(--on-warning-container)",
                }}
                title="当前处于纯内存示例模式，点击退出返回本地正式库"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ background: "var(--accent-amber)" }}
                />
                <span>示例模式</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => enterTutorialMode(0)}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer whitespace-nowrap"
                title="使用内置示例体验完整流程，不写入本地数据库"
              >
                <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
                <span>示例</span>
              </button>
            )}

            {!wsConnected && (
              <span
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-mono text-ink-muted"
                title="后端实时连接重连中"
              >
                <WifiOff className="w-3 h-3" aria-hidden="true" />
                <span className="hidden xl:inline">离线</span>
              </span>
            )}

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  aria-label="全局搜索与命令 (Ctrl+K)"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs text-ink-secondary hover:text-ink border cursor-pointer whitespace-nowrap"
                  style={{ background: "var(--surface-high)", borderColor: "var(--border)" }}
                >
                  <Search className="w-3.5 h-3.5" aria-hidden="true" />
                  <kbd className="hidden sm:inline font-mono text-[10px] text-ink-muted">⌘K</kbd>
                </button>
              </TooltipTrigger>
              <TooltipContent>全局搜索与命令 (Ctrl+K)</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="设置"
                  className="p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent>系统设置与 MCP 接入</TooltipContent>
            </Tooltip>
          </div>

          <WindowControls />
        </div>
      </header>

      {/* Main Split Workspace: Resizable Left Breakdown Tree + Right Active View */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {(() => {
          const mainContent = (
            <main
              id="prism-main-workspace"
              tabIndex={-1}
              className="h-full w-full flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden"
            >
          {activeTab === "meta" ? (
            <EntitiesReleasesView
              entities={entities}
              releases={releases}
              releaseGates={releaseGates}
              features={features}
              onUpsertEntity={upsertEntity}
              onDeleteEntity={deleteEntity}
              onUpsertRelease={upsertRelease}
              onFreezeRelease={freezeRelease}
            />
          ) : !currentFeature ? (
            /* Clean Empty Workspace Entry (Route A: M3 Tonal Surface × Linear Precision) */
            <div className="flex-1 flex items-center justify-center p-6 overflow-y-auto">
              <div className="max-w-2xl w-full surface-card rounded-2xl p-8 space-y-6">
                <div className="space-y-2.5">
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold border"
                    style={{
                      background: "var(--primary-container)",
                      color: "var(--on-primary-container)",
                      borderColor: "color-mix(in srgb, var(--accent-cobalt) 25%, transparent)",
                    }}
                  >
                    <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                    LOCAL SQLITE READY · MCP NATIVE
                  </div>
                  <h1 className="text-2xl font-bold tracking-tight m-0 text-ink">
                    用 Remotion 教学视频与工程蓝图，说清每一个需求
                  </h1>
                  <p className="text-sm text-ink-secondary m-0 leading-relaxed">
                    当前本地工作区干净零污染。按「项目 → 主需求 → P 级子需求」建立真实业务，或直接打开纯内存示例项目体验 16:9 教学视频、泳道蓝图、排期推演与验证闭环。
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    onClick={() => enterTutorialMode(0)}
                    className="group relative overflow-hidden flex flex-col items-start gap-2 p-4 rounded-xl text-left border transition-colors hover:bg-[var(--surface-high)] cursor-pointer"
                    style={{
                      background: "var(--bg-canvas)",
                      borderColor: "color-mix(in srgb, var(--accent-cobalt) 55%, var(--border))",
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-[2px]"
                      style={{ background: "var(--accent-cobalt)" }}
                    />
                    <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <span
                        className="p-1.5 rounded-lg inline-flex"
                        style={{
                          background: "var(--primary-container)",
                          color: "var(--on-primary-container)",
                        }}
                      >
                        <GraduationCap className="w-4 h-4" aria-hidden="true" />
                      </span>
                      体验示例项目
                    </div>
                    <span className="text-xs text-ink-secondary leading-relaxed">
                      纯内存演练双十一大促项目：5 幕 Remotion 教学视频、多泳道契约蓝图、甘特回放与验证证据，绝不写入本地库。
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openNewModal({ projectId: selectedProjectId, level: "requirement", priority: "P0" })
                    }
                    className="group relative overflow-hidden flex flex-col items-start gap-2 p-4 rounded-xl text-left border transition-colors hover:bg-[var(--surface-high)] cursor-pointer"
                    style={{
                      background: "var(--bg-canvas)",
                      borderColor: "var(--border-strong)",
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-[2px]"
                      style={{ background: "var(--accent-emerald)" }}
                    />
                    <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <span
                        className="p-1.5 rounded-lg inline-flex"
                        style={{
                          background: "var(--success-container)",
                          color: "var(--on-success-container)",
                        }}
                      >
                        <Sparkles className="w-4 h-4" aria-hidden="true" />
                      </span>
                      新建第一个需求
                    </div>
                    <span className="text-xs text-ink-secondary leading-relaxed">
                      一句话自动生成泳道数据流、约束拦截、统一风格教学视频与研发任务，直接落盘本地 SQLite。
                    </span>
                  </button>
                </div>

                <div
                  className="pt-3 border-t text-xs text-ink-muted flex flex-wrap items-center justify-between gap-2"
                  style={{ borderColor: "var(--border)" }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    随时按
                    <kbd
                      className="font-mono text-[10.5px] px-1.5 py-0.5 rounded border text-ink-secondary"
                      style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
                    >
                      Ctrl + K
                    </kbd>
                    全局检索需求、切换主题或打开 MCP 配置
                  </span>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="font-medium hover:underline cursor-pointer"
                    style={{ color: "var(--accent-cobalt)" }}
                  >
                    查看 MCP 配置 →
                  </button>
                </div>
              </div>
            </div>
          ) : isShowingBreakdownBoard ? (
            <RequirementBreakdownView
              project={currentProject}
              requirement={currentFeature}
              subRequirements={childSubRequirements}
              onSelectSubRequirement={(id) => {
                void selectFeature(id);
                setActiveTab("flow");
              }}
              onQuickGenerateSub={async ({ parentId, projectId, priority, prompt }) => {
                const generated = await generateFeatureSpec(prompt);
                await upsertFeatureSpec({
                  projectId,
                  parentId,
                  level: "sub_requirement",
                  priority,
                  title: generated.title,
                  spec: generated.spec,
                  releaseId: currentFeature.releaseId,
                });
              }}
              onOpenManualSubModal={() =>
                openNewModal({
                  projectId: currentFeature.projectId,
                  parentId: currentFeature.id,
                  level: "sub_requirement",
                  priority: currentFeature.priority,
                })
              }
              onOpenRequirementStudio={() => setForceStudioForRequirement(true)}
              onDeleteFeature={deleteFeature}
            />
          ) : activeTab === "flow" ? (
            <RemotionSpecStudio
              feature={currentFeature}
              focusedNodeId={focusedNodeId}
              nodeProgress={liveNodeProgress}
              onEditSpec={(section) => {
                setEditingExisting(true);
                setEditorContext(null);
                setEditorFocusSection(section ?? null);
                setSpecModalOpen(true);
              }}
              onSyncBlueprintVerifications={() => handleSyncBlueprintVerifications(currentFeature)}
              onNavigateToVerify={() => setActiveTab("verify")}
              onDeleteFeature={() => deleteFeature(currentFeature.id)}
              onAttachDemo={(demo) => attachFeatureDemo(currentFeature.id, demo)}
              onUploadVideo={uploadFeatureDemoVideo}
              onSaveStoryboard={async (storyboard) => {
                await upsertFeatureSpec({
                  id: currentFeature.id,
                  projectId: currentFeature.projectId,
                  parentId: currentFeature.parentId,
                  level: currentFeature.level,
                  priority: currentFeature.priority,
                  reqCode: currentFeature.reqCode ?? undefined,
                  releaseId: currentFeature.releaseId,
                  title: currentFeature.title,
                  spec: {
                    ...currentFeature.spec,
                    blueprint: {
                      actors: currentFeature.spec.blueprint?.actors ?? [],
                      interactions: currentFeature.spec.blueprint?.interactions ?? [],
                      scenarios: currentFeature.spec.blueprint?.scenarios ?? [],
                      apiContracts: currentFeature.spec.blueprint?.apiContracts ?? [],
                      storageContracts: currentFeature.spec.blueprint?.storageContracts ?? [],
                      stateMachines: currentFeature.spec.blueprint?.stateMachines ?? [],
                      storyboard,
                    },
                  },
                  tag: "微调教学视频分镜",
                });
              }}
              onDeriveTasks={async (contractFirst) => {
                await deriveTasksFromGraph(currentFeature.id, { contractFirst });
                setActiveTab("gantt");
              }}
            />
          ) : activeTab === "gantt" ? (
            <DominoGantt
              feature={currentFeature}
              tasks={tasks}
              events={events}
              onCommitSchedule={(payload) => commitSchedule(currentFeature.id, payload)}
              onInsertAdhoc={(payload) => insertAdhocTask(currentFeature.id, payload)}
              onJumpToFlowNode={handleJumpToFlowNode}
            />
          ) : (
            <VerificationPanel
              feature={currentFeature}
              tasks={tasks}
              verifications={verifications}
              entities={entities}
              onCreateVerification={(input) => upsertVerification(currentFeature.id, input)}
              onReportVerification={reportVerificationResult}
              onUpdateTaskStatus={(task, status) =>
                upsertTask(currentFeature.id, {
                  id: task.id,
                  sourceNodeId: task.sourceNodeId,
                  title: task.title,
                  kind: task.kind,
                  assignee: task.assignee,
                  estimateHours: task.estimateHours,
                  startAt: task.startAt,
                  endAt: task.endAt,
                  status,
                  deps: task.deps,
                })
              }
              onDeleteTask={(taskId) => deleteTask(currentFeature.id, taskId)}
              onJumpToFlowNode={handleJumpToFlowNode}
              onSyncFromBlueprint={() => handleSyncBlueprintVerifications(currentFeature)}
            />
          )}
            </main>
          );

          if (!showSidebar || !sidebarOpen) {
            return mainContent;
          }

          return (
            <ResizablePanelGroup orientation="horizontal">
              <ResizablePanel id="prism-sidebar" defaultSize={256} minSize={204} maxSize={420}>
                <WorkspaceTreeSidebar
                  open={sidebarOpen}
                  projects={projects}
                  selectedProjectId={selectedProjectId}
                  features={features}
                  selectedFeatureId={selectedFeatureId}
                  onCollapse={() => setSidebarOpen(false)}
                  onSelectProject={selectProject}
                  onCreateProject={async (name) => {
                    await upsertProject({ name });
                  }}
                  onDeleteProject={deleteProject}
                  onSelectFeature={(id) => {
                    void selectFeature(id);
                    if (activeTab === "meta") setActiveTab("flow");
                  }}
                  onCreateRequirement={(projId) =>
                    openNewModal({ projectId: projId, parentId: null, level: "requirement", priority: "P0" })
                  }
                  onCreateSubRequirement={(parent: Feature) =>
                    openNewModal({
                      projectId: parent.projectId,
                      parentId: parent.id,
                      level: "sub_requirement",
                      priority: parent.priority,
                    })
                  }
                  onDeleteFeature={deleteFeature}
                />
              </ResizablePanel>
              <ResizableHandle />
              <ResizablePanel id="prism-workspace" minSize="50%">
                {mainContent}
              </ResizablePanel>
            </ResizablePanelGroup>
          );
        })()}
      </div>

      {/* Modals & Non-modal Tutorial Popover */}
      <SpecEditorModal
        open={specModalOpen}
        existingFeature={editingExisting ? currentFeature : null}
        initialContext={editorContext}
        initialFormSection={editorFocusSection}
        projects={projects}
        parentRequirements={allParentRequirements}
        entities={entities}
        releases={releases}
        onClose={() => setSpecModalOpen(false)}
        onGenerateFromNL={generateFeatureSpec}
        onSave={async (payload) => {
          await upsertFeatureSpec(payload);
        }}
      />

      <SettingsModal
        open={settingsOpen}
        theme={theme}
        tutorialMode={tutorialMode}
        onChangeTheme={setTheme}
        onRestartTutorial={() => enterTutorialMode(0)}
        onExitTutorial={exitTutorialMode}
        onClose={() => setSettingsOpen(false)}
      />

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        features={features}
        theme={theme}
        tutorialMode={tutorialMode}
        onSelectFeature={(id) => void selectFeature(id)}
        onSelectTab={setActiveTab}
        onNewFeature={() =>
          openNewModal({
            projectId: selectedProjectId,
            parentId:
              currentFeature?.level === "requirement"
                ? currentFeature.id
                : currentFeature?.parentId ?? null,
            level: "sub_requirement",
            priority: "P0",
          })
        }
        onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
        onToggleTutorial={() => (tutorialMode ? exitTutorialMode() : enterTutorialMode(0))}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <TutorialWalkthrough
        active={tutorialMode && !commandOpen && !specModalOpen && !settingsOpen}
        stepIndex={tutorialStepIndex}
        dockedInSidebar={showSidebar && sidebarOpen}
        onStepChange={setTutorialStep}
        onExit={exitTutorialMode}
      />

      {/* Sonner Stacked Toast Notifications */}
      <Toaster theme={theme} />
    </div>
    </TooltipProvider>
    </MotionConfig>
  );
}
