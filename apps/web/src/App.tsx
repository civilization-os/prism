import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  BookMarked,
  CheckCircle2,
  GanttChart,
  GraduationCap,
  Layers,
  Plus,
  Settings,
  Sparkles,
  Wifi,
  WifiOff,
  Workflow,
} from "lucide-react";
import { projectState } from "@prism/core";
import { usePrismStore, type AppTab } from "./stores/usePrismStore";
import { FlowCanvas } from "./components/flow/FlowCanvas";
import { SpecEditorModal } from "./components/flow/SpecEditorModal";
import { DominoGantt } from "./components/gantt/DominoGantt";
import { VerificationPanel } from "./components/verify/VerificationPanel";
import { EntitiesReleasesView } from "./components/meta/EntitiesReleasesView";
import { TutorialWalkthrough } from "./components/tutorial/TutorialWalkthrough";
import { SettingsModal } from "./components/settings/SettingsModal";
import { WindowControls } from "./components/desktop/WindowControls";

const NAV_TABS: { id: AppTab; label: string; icon: typeof Workflow }[] = [
  { id: "flow", label: "6 维流图动画", icon: Workflow },
  { id: "gantt", label: "多米诺排期 & 回放", icon: GanttChart },
  { id: "verify", label: "任务 & 验证闭环", icon: CheckCircle2 },
  { id: "meta", label: "实体字典 & 版本", icon: BookMarked },
];

export function App() {
  const {
    activeTab,
    setActiveTab,
    theme,
    setTheme,
    tutorialMode,
    tutorialStepIndex,
    enterTutorialMode,
    exitTutorialMode,
    setTutorialStep,
    wsConnected,
    setWsConnected,
    toast,
    showToast,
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
    generateFeatureSpec,
    upsertFeatureSpec,
    deriveTasksFromGraph,
    upsertTask,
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
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Initial load from clean SQLite backend
  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Real-time WebSocket subscription (external MCP Agent updates instantly refresh the browser!)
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

  const liveNodeProgress = useMemo(() => {
    if (!currentFeature) return undefined;
    return projectState(events, { initialSpec: currentFeature.spec }).nodeProgress;
  }, [currentFeature, events]);

  const handleJumpToFlowNode = (nodeId: string) => {
    setActiveTab("flow");
    setFocusedNodeId(nodeId);
    setTimeout(() => setFocusedNodeId(null), 1200);
  };

  const isDesktop = typeof window !== "undefined" && Boolean(window.prismDesktop?.isDesktop);

  return (
    <div className="h-full flex flex-col overflow-hidden surface-canvas">
      {/* Top Studio Header (doubles as Modern Frameless Desktop Titlebar in Electron) */}
      <header
        className={`h-12 shrink-0 border-b flex items-center justify-between gap-3 z-30 ${
          isDesktop ? "desktop-drag-region pl-3.5 pr-0" : "px-4"
        }`}
        style={{ background: "var(--bg-surface)", borderColor: "var(--border)" }}
      >
        {/* Left: Brand + Feature Switcher */}
        <div className="flex items-center gap-2.5 min-w-0">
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

          {features.length > 0 ? (
            <select
              aria-label="切换功能点"
              value={selectedFeatureId ?? ""}
              onChange={(e) => void selectFeature(e.target.value)}
              className="desktop-no-drag max-w-[170px] xl:max-w-[240px] text-xs font-semibold px-2.5 py-1.5 rounded-lg border bg-[var(--bg-canvas)] text-ink truncate"
              style={{ borderColor: "var(--border-strong)" }}
            >
              {features.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.title}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs text-ink-muted whitespace-nowrap">空工作区</span>
          )}

          <button
            type="button"
            onClick={() => {
              setEditingExisting(false);
              setSpecModalOpen(true);
            }}
            className="desktop-no-drag inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border hover:bg-[var(--bg-subtle)] text-ink cursor-pointer shrink-0 whitespace-nowrap"
            style={{ borderColor: "var(--border-strong)" }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">新建 Feature</span>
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
                  background: "color-mix(in srgb, var(--accent-amber) 16%, transparent)",
                  color: "var(--accent-amber)",
                  border: "1px solid color-mix(in srgb, var(--accent-amber) 35%, transparent)",
                }}
                title="点击退出教程沙盒，返回干净的正式数据库"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>教程沙盒 · 零写库</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => enterTutorialMode(0)}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium surface-subtle text-ink-secondary hover:text-ink cursor-pointer whitespace-nowrap"
                title="使用静态演示数据体验完整工作流，不弄脏正式库"
              >
                <GraduationCap className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
                <span>交互教程</span>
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
              <span className="hidden xl:inline">{wsConnected ? "MCP LIVE" : "OFFLINE"}</span>
            </span>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="打开设置与教程开关"
              className="p-1.5 rounded-lg border hover:bg-[var(--bg-subtle)] text-ink-secondary hover:text-ink cursor-pointer"
              style={{ borderColor: "var(--border-strong)" }}
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>

          <WindowControls />
        </div>
      </header>

      {/* Main Content Surface */}
      <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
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
                  CLEAN WORKSPACE · SQLITE READY
                </div>
                <h1 className="text-2xl font-bold tracking-tight m-0 text-ink">
                  用活的 6 维流图与多米诺甘特驱动开发
                </h1>
                <p className="text-sm text-ink-secondary m-0 leading-relaxed">
                  当前正式数据库完全干净，无任何预置脏数据。你可以直接用自然语言一键生成第一个 6 维 Feature Spec（或通过 MCP 由 Agent 写入），也可以进入「交互式教程沙盒」零污染体验全套动态能力。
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
                    开启交互式教程沙盒
                  </div>
                  <span className="text-xs opacity-90 leading-relaxed">
                    纯内存静态演练：流图播放、安检门切异常流、突发插单挤压、15 秒演化回放，绝不污染数据库。
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditingExisting(false);
                    setSpecModalOpen(true);
                  }}
                  className="flex flex-col items-start gap-1.5 p-4 rounded-xl text-left border transition-transform hover:-translate-y-0.5 cursor-pointer"
                  style={{
                    background: "var(--bg-canvas)",
                    borderColor: "var(--border-strong)",
                  }}
                >
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                    <Sparkles className="w-4 h-4" style={{ color: "var(--accent-emerald)" }} />
                    创建我的第一个 Feature
                  </div>
                  <span className="text-xs text-ink-secondary leading-relaxed">
                    支持自然语言一键生成 6 维 Spec、表单录入或粘贴 JSON，写入本地 SQLite 并自动排版。
                  </span>
                </button>
              </div>

              <div className="pt-2 border-t text-xs text-ink-muted flex items-center justify-between" style={{ borderColor: "var(--border)" }}>
                <span>随时可在右上角「设置」中重新开启教程或复制 MCP 接入配置</span>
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
        ) : activeTab === "flow" ? (
          <FlowCanvas
            feature={currentFeature}
            focusedNodeId={focusedNodeId}
            nodeProgress={liveNodeProgress}
            onEditSpec={() => {
              setEditingExisting(true);
              setSpecModalOpen(true);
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
            onJumpToFlowNode={handleJumpToFlowNode}
          />
        )}
      </main>

      {/* Modals & Non-modal Tutorial Popover */}
      <SpecEditorModal
        open={specModalOpen}
        existingFeature={editingExisting ? currentFeature : null}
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
        onStepChange={setTutorialStep}
        onExit={exitTutorialMode}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed top-16 right-4 z-50 px-3.5 py-2 rounded-xl shadow-lg text-xs font-medium border max-w-sm"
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
