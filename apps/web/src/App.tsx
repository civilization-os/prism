import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  BookMarked,
  CheckCircle2,
  GanttChart,
  GraduationCap,
  Layers,
  PanelLeftOpen,
  Plus,
  Settings,
  Sparkles,
  Wifi,
  WifiOff,
  Workflow,
} from "lucide-react";
import { projectState, type Feature } from "@prism/core";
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

const NAV_TABS: { id: AppTab; label: string; icon: typeof Workflow }[] = [
  { id: "flow", label: "业务流", icon: Workflow },
  { id: "gantt", label: "排期计划", icon: GanttChart },
  { id: "verify", label: "任务与验证", icon: CheckCircle2 },
  { id: "meta", label: "版本与资源", icon: BookMarked },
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
    webhooks,
    webhookDeliveries,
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
    upsertWebhook,
    deleteWebhook,
    testWebhook,
  } = usePrismStore();

  const [specModalOpen, setSpecModalOpen] = useState(false);
  const [editingExisting, setEditingExisting] = useState(false);
  const [editorContext, setEditorContext] = useState<SpecEditorInitialContext | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [forceStudioForRequirement, setForceStudioForRequirement] = useState(false);

  // Initial load from clean SQLite backend
  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Reset requirement overview override when switching selected node
  useEffect(() => {
    setForceStudioForRequirement(false);
  }, [selectedFeatureId]);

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

  const parentRequirement = useMemo(
    () =>
      currentFeature?.parentId
        ? features.find((f) => f.id === currentFeature.parentId) ?? null
        : null,
    [features, currentFeature?.parentId],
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
    setSpecModalOpen(true);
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
    <div className="h-full flex flex-col overflow-hidden surface-canvas">
      <a href="#prism-main-workspace" className="skip-link visually-hidden">
        跳转到主工作区
      </a>

      {/* Top Studio Header (doubles as Modern Frameless Desktop Titlebar in Electron) */}
      <header
        className={`h-12 shrink-0 border-b flex items-center justify-between gap-3 z-30 ${
          isDesktop ? "desktop-drag-region pl-3 pr-0" : "px-3.5"
        }`}
        style={{ background: "var(--bg-surface)", borderColor: "var(--border)" }}
      >
        {/* Left: Sidebar Toggle + Brand + Hierarchy Breadcrumb */}
        <div className="flex items-center gap-2 min-w-0">
          {showSidebar && !sidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="展开左侧需求拆解树"
              title="展开项目与需求拆解树"
              className="desktop-no-drag p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-ink-secondary hover:text-ink cursor-pointer shrink-0"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <div
              className="w-6.5 h-6.5 rounded-lg flex items-center justify-center text-white font-bold text-xs shadow-sm"
              style={{ background: "var(--accent-cobalt)" }}
            >
              <Layers className="w-3.5 h-3.5" />
            </div>
            <span className="font-bold text-sm tracking-tight text-ink">Prism</span>
          </div>

          <span className="text-ink-muted">/</span>

          {currentFeature ? (
            <div className="flex items-center gap-1.5 min-w-0 text-xs">
              {parentRequirement && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      void selectFeature(parentRequirement.id);
                      setActiveTab("flow");
                    }}
                    className="desktop-no-drag hidden md:inline text-ink-muted hover:text-ink truncate max-w-[120px] cursor-pointer"
                    title={parentRequirement.title}
                  >
                    {parentRequirement.reqCode || parentRequirement.title}
                  </button>
                  <span className="hidden md:inline text-ink-muted">/</span>
                </>
              )}
              <span
                className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0"
                style={{
                  background:
                    currentFeature.priority === "P0"
                      ? "color-mix(in srgb, var(--accent-crimson) 14%, transparent)"
                      : "color-mix(in srgb, var(--accent-cobalt) 14%, transparent)",
                  color:
                    currentFeature.priority === "P0"
                      ? "var(--accent-crimson)"
                      : "var(--accent-cobalt)",
                }}
              >
                {currentFeature.reqCode || currentFeature.priority}
              </span>
              <span className="font-semibold text-ink truncate max-w-[180px] xl:max-w-[260px]">
                {currentFeature.title}
              </span>
            </div>
          ) : (
            <span className="text-xs text-ink-muted whitespace-nowrap">空工作区</span>
          )}

          <button
            type="button"
            onClick={() =>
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
            className="desktop-no-drag inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border hover:bg-[var(--bg-subtle)] text-ink cursor-pointer shrink-0 whitespace-nowrap"
            style={{ borderColor: "var(--border-strong)" }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">拆解需求</span>
          </button>
        </div>

        {/* Center: Primary Workspace Tabs */}
        <nav aria-label="主功能导航" className="desktop-no-drag flex items-center gap-1 shrink-0">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={active ? "page" : undefined}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  background: active ? "var(--bg-subtle)" : "transparent",
                  color: active ? "var(--ink-primary)" : "var(--ink-secondary)",
                  fontWeight: active ? 600 : 500,
                }}
              >
                <Icon
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: active ? "var(--accent-cobalt)" : "currentColor" }}
                />
                <span className="hidden lg:inline">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Tutorial Sandbox Pill + Live WS + Settings + Desktop Window Controls */}
        <div className="flex items-center h-full shrink-0">
          <div className="desktop-no-drag flex items-center gap-2 shrink-0 pr-2">
            {tutorialMode ? (
              <button
                type="button"
                onClick={exitTutorialMode}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  background: "color-mix(in oklab, var(--accent-amber) 16%, transparent)",
                  color: "var(--accent-amber)",
                  border: "1px solid color-mix(in oklab, var(--accent-amber) 35%, transparent)",
                }}
                title="点击退出示例模式，返回本地正式工作区"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>示例模式 · 不写入</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => enterTutorialMode(0)}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium surface-subtle text-ink-secondary hover:text-ink cursor-pointer whitespace-nowrap"
                title="使用内置示例数据体验完整研发流程，不写入本地数据库"
              >
                <GraduationCap className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
                <span>体验示例</span>
              </button>
            )}

            <span
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono whitespace-nowrap"
              style={{
                background: "var(--bg-canvas)",
                color: wsConnected ? "var(--accent-emerald)" : "var(--ink-muted)",
                border: "1px solid var(--border)",
              }}
              title={wsConnected ? "WebSocket 已连接，实时接收 MCP Agent 回填" : "离线重连中"}
            >
              {wsConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              <span className="hidden xl:inline">{wsConnected ? "MCP 在线" : "离线"}</span>
            </span>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="打开设置与示例开关"
              className="p-1.5 rounded-lg border hover:bg-[var(--bg-subtle)] text-ink-secondary hover:text-ink cursor-pointer"
              style={{ borderColor: "var(--border-strong)" }}
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>

          <WindowControls />
        </div>
      </header>

      {/* Main Split Workspace: Left Breakdown Tree + Right Active View */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {showSidebar && (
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
        )}

        <main
          id="prism-main-workspace"
          tabIndex={-1}
          className="flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden"
        >
          {activeTab === "meta" ? (
            <EntitiesReleasesView
              entities={entities}
              releases={releases}
              releaseGates={releaseGates}
              features={features}
              webhooks={webhooks}
              webhookDeliveries={webhookDeliveries}
              onUpsertEntity={upsertEntity}
              onDeleteEntity={deleteEntity}
              onUpsertRelease={upsertRelease}
              onFreezeRelease={freezeRelease}
              onUpsertWebhook={upsertWebhook}
              onDeleteWebhook={deleteWebhook}
              onTestWebhook={testWebhook}
            />
          ) : !currentFeature ? (
            /* Clean Empty Workspace Entry (Zero dirty seed data!) */
            <div className="flex-1 flex items-center justify-center p-6 overflow-y-auto">
              <div className="max-w-xl w-full surface-card rounded-2xl p-8 space-y-6 shadow-sm">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-ink-muted">
                    <Activity className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
                    LOCAL SQLITE READY
                  </div>
                  <h1 className="text-2xl font-bold tracking-tight m-0 text-ink">
                    梳理业务流、拆解任务与排期验证
                  </h1>
                  <p className="text-sm text-ink-secondary m-0 leading-relaxed">
                    当前本地工作区为空，没有预置任何演示数据。你可以按「项目 → 主需求 → P 级子需求」开始整理真实业务，或先打开示例项目快速浏览完整流程。
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => enterTutorialMode(0)}
                    className="flex flex-col items-start gap-1.5 p-4 rounded-xl text-left text-white transition-transform hover:-translate-y-0.5 cursor-pointer"
                    style={{ background: "var(--accent-cobalt)" }}
                  >
                    <div className="flex items-center gap-1.5 text-sm font-semibold">
                      <GraduationCap className="w-4 h-4" />
                      体验示例项目
                    </div>
                    <span className="text-xs opacity-90 leading-relaxed">
                      纯内存演练真实大促项目：需求拆解、上下游业务流与约束拦截、排期联动及验证记录，不会写入本地库。
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openNewModal({ projectId: selectedProjectId, level: "requirement", priority: "P0" })
                    }
                    className="flex flex-col items-start gap-1.5 p-4 rounded-xl text-left border transition-transform hover:-translate-y-0.5 cursor-pointer"
                    style={{
                      background: "var(--bg-canvas)",
                      borderColor: "var(--border-strong)",
                    }}
                  >
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                      <Sparkles className="w-4 h-4" style={{ color: "var(--accent-emerald)" }} />
                      新建第一个需求
                    </div>
                    <span className="text-xs text-ink-secondary leading-relaxed">
                      一句话生成上下游数据流、业务约束与边界范围，写入本地 SQLite 并立即拆解研发任务。
                    </span>
                  </button>
                </div>

                <div
                  className="pt-2 border-t text-xs text-ink-muted flex items-center justify-between"
                  style={{ borderColor: "var(--border)" }}
                >
                  <span>随时可在右上角「设置」中体验示例项目或复制 MCP 接入配置</span>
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
              onEditSpec={() => {
                setEditingExisting(true);
                setEditorContext(null);
                setSpecModalOpen(true);
              }}
              onDeleteFeature={() => deleteFeature(currentFeature.id)}
              onAttachDemo={(demo) => attachFeatureDemo(currentFeature.id, demo)}
              onUploadVideo={uploadFeatureDemoVideo}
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
            />
          )}
        </main>
      </div>

      {/* Modals & Non-modal Tutorial Popover */}
      <SpecEditorModal
        open={specModalOpen}
        existingFeature={editingExisting ? currentFeature : null}
        initialContext={editorContext}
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

      <TutorialWalkthrough
        active={tutorialMode}
        stepIndex={tutorialStepIndex}
        dockedInSidebar={showSidebar && sidebarOpen}
        onStepChange={setTutorialStep}
        onExit={exitTutorialMode}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-xl shadow-lg text-xs font-medium border max-w-md pointer-events-none"
          style={{
            background: "var(--bg-surface)",
            borderColor:
              toast.tone === "success"
                ? "var(--accent-emerald)"
                : toast.tone === "warning"
                  ? "var(--accent-amber)"
                  : toast.tone === "error"
                    ? "var(--accent-crimson)"
                    : "var(--accent-cobalt)",
            color: "var(--ink-primary)",
          }}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
