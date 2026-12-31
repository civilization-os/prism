import { create } from "zustand";
import {
  computeSchedule,
  synthesizeSpecFromNaturalLanguage,
  type CommitScheduleInput,
  type DeriveTasksFromGraphInput,
  type Entity,
  type Feature,
  type GeneratedSpecResult,
  type InsertAdhocTaskInput,
  type Project,
  type Release,
  type ReleaseGateSummary,
  type ReportVerificationResultInput,
  type ScheduleResult,
  type Task,
  type TimelineEvent,
  type UpsertEntityInput,
  type UpsertFeatureSpecInput,
  type UpsertProjectInput,
  type UpsertReleaseInput,
  type UpsertTaskInput,
  type UpsertVerificationInput,
  type UpsertWebhookInput,
  type Verification,
  type WebhookConfig,
  type WebhookDelivery,
} from "@prism/core";
import { prismApi } from "../lib/api";
import { createTutorialSandboxData, TUTORIAL_STEPS } from "../tutorial/tutorialFixture";

export type AppTab = "flow" | "gantt" | "verify" | "meta";
export type ThemePreference = "system" | "light" | "dark";

const LS_TUTORIAL_DISMISSED = "prism.tutorial.dismissed.v1";
const LS_THEME = "prism.theme.v1";

function readStoredTheme(): ThemePreference {
  try {
    const v = localStorage.getItem(LS_THEME);
    if (v === "light" || v === "dark" || v === "system") return v;
  } catch {
    // ignore
  }
  return "system";
}

function applyThemeToDocument(theme: ThemePreference) {
  if (typeof document === "undefined") return;
  if (theme === "system") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.setAttribute("data-theme", theme);
  }
}

interface TutorialMemoryState {
  projects: Project[];
  entities: Entity[];
  releases: Release[];
  features: Feature[];
  tasksByFeature: Record<string, Task[]>;
  verificationsByFeature: Record<string, Verification[]>;
  eventsByFeature: Record<string, TimelineEvent[]>;
  webhooks: WebhookConfig[];
  webhookDeliveries: WebhookDelivery[];
}

function computeSandboxReleaseGates(td: TutorialMemoryState): ReleaseGateSummary[] {
  return td.releases.map((release) => {
    const relFeatures = td.features.filter(
      (f) => f.releaseId === release.id && f.level !== "requirement",
    );
    let totalTasks = 0;
    let doneTasks = 0;
    let totalVerifications = 0;
    let passedVerifications = 0;
    let failedVerifications = 0;
    const blockers: string[] = [];

    for (const f of relFeatures) {
      const fTasks = td.tasksByFeature[f.id] ?? [];
      const fVers = td.verificationsByFeature[f.id] ?? [];
      totalTasks += fTasks.length;
      doneTasks += fTasks.filter((t) => t.status === "done").length;
      totalVerifications += fVers.length;
      passedVerifications += fVers.filter((v) => v.status === "passed").length;
      failedVerifications += fVers.filter((v) => v.status === "failed").length;
      for (const bt of fTasks.filter((t) => t.status === "blocked")) {
        blockers.push(`阻塞任务：${f.title} / ${bt.title}`);
      }
      for (const fv of fVers.filter((v) => v.status === "failed")) {
        blockers.push(`失败验证点：${f.title} / ${fv.title}`);
      }
    }

    return {
      release,
      featureIds: relFeatures.map((f) => f.id),
      featureCount: relFeatures.length,
      totalTasks,
      doneTasks,
      taskProgressPct: totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0,
      totalVerifications,
      passedVerifications,
      failedVerifications,
      verificationPassRatePct:
        totalVerifications > 0 ? Math.round((passedVerifications / totalVerifications) * 100) : 0,
      gateReady:
        relFeatures.length > 0 &&
        totalTasks > 0 &&
        doneTasks === totalTasks &&
        failedVerifications === 0 &&
        (totalVerifications === 0 || passedVerifications === totalVerifications),
      blockers,
    };
  });
}

interface PrismStore {
  // Navigation & Theme
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;

  // Tutorial Sandbox Mode (100% in-memory, never pollutes real DB!)
  tutorialMode: boolean;
  tutorialStepIndex: number;
  tutorialBannerDismissed: boolean;
  tutorialData: TutorialMemoryState | null;
  enterTutorialMode: (stepIndex?: number) => void;
  exitTutorialMode: () => void;
  setTutorialStep: (index: number) => void;
  dismissTutorialBanner: () => void;

  // Connection & Loading
  wsConnected: boolean;
  setWsConnected: (connected: boolean) => void;
  loading: boolean;
  error: string | null;
  toast: { id: number; message: string; tone: "info" | "success" | "warning" | "error" } | null;
  showToast: (message: string, tone?: "info" | "success" | "warning" | "error") => void;

  // Active Workspace Data (hydrated from Live SQLite or Tutorial Memory)
  projects: Project[];
  selectedProjectId: string | null;
  selectProject: (projectId: string | null) => void;
  features: Feature[];
  selectedFeatureId: string | null;
  tasks: Task[];
  verifications: Verification[];
  events: TimelineEvent[];
  schedule: ScheduleResult | null;
  entities: Entity[];
  releases: Release[];
  releaseGates: ReleaseGateSummary[];
  webhooks: WebhookConfig[];
  webhookDeliveries: WebhookDelivery[];

  // Flow focus context (used when clicking a task to jump to its flow node)
  focusedNodeId: string | null;
  setFocusedNodeId: (nodeId: string | null) => void;

  // Data loading
  loadAll: () => Promise<void>;
  selectFeature: (featureId: string | null) => Promise<void>;

  // Unified Commands (auto-routes to live API or pure in-memory Tutorial sandbox)
  upsertProject: (input: UpsertProjectInput) => Promise<Project>;
  deleteProject: (projectId: string) => Promise<void>;
  generateFeatureSpec: (prompt: string, titleHint?: string) => Promise<GeneratedSpecResult>;
  upsertFeatureSpec: (input: UpsertFeatureSpecInput) => Promise<Feature>;
  deleteFeature: (featureId: string) => Promise<void>;
  attachFeatureDemo: (featureId: string, demo: Feature["spec"]["demo"] | null) => Promise<void>;
  uploadFeatureDemoVideo: (file: File) => Promise<{ sourceUrl: string; fileName: string }>;
  deriveTasksFromGraph: (
    featureId: string,
    input: Omit<DeriveTasksFromGraphInput, "featureId">,
  ) => Promise<void>;
  upsertTask: (featureId: string, input: Omit<UpsertTaskInput, "featureId">) => Promise<void>;
  deleteTask: (featureId: string, taskId: string) => Promise<void>;
  commitSchedule: (
    featureId: string,
    input: Omit<CommitScheduleInput, "featureId">,
  ) => Promise<void>;
  insertAdhocTask: (
    featureId: string,
    input: Omit<InsertAdhocTaskInput, "featureId">,
  ) => Promise<{ delayHours: number; squeezedCount: number }>;
  upsertVerification: (
    featureId: string,
    input: Omit<UpsertVerificationInput, "featureId">,
  ) => Promise<void>;
  reportVerificationResult: (
    verificationId: string,
    input: Omit<ReportVerificationResultInput, "verificationId">,
  ) => Promise<void>;
  upsertEntity: (input: UpsertEntityInput) => Promise<void>;
  deleteEntity: (entityId: string) => Promise<void>;
  upsertRelease: (input: UpsertReleaseInput) => Promise<void>;
  freezeRelease: (releaseId: string) => Promise<void>;
  upsertWebhook: (input: UpsertWebhookInput) => Promise<void>;
  deleteWebhook: (webhookId: string) => Promise<void>;
  testWebhook: (webhookId: string) => Promise<void>;
}

const initialTheme = readStoredTheme();
applyThemeToDocument(initialTheme);

function makeSandboxId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export const usePrismStore = create<PrismStore>((set, get) => ({
  activeTab: "flow",
  setActiveTab: (tab) => set({ activeTab: tab }),

  theme: initialTheme,
  setTheme: (theme) => {
    try {
      localStorage.setItem(LS_THEME, theme);
    } catch {
      // ignore
    }
    applyThemeToDocument(theme);
    set({ theme });
  },

  sidebarOpen: true,
  setSidebarOpen: (open) => set({ sidebarOpen: open }),

  tutorialMode: false,
  tutorialStepIndex: 0,
  tutorialBannerDismissed: (() => {
    try {
      return localStorage.getItem(LS_TUTORIAL_DISMISSED) === "1";
    } catch {
      return false;
    }
  })(),
  tutorialData: null,

  enterTutorialMode: (stepIndex = 0) => {
    const raw = createTutorialSandboxData();
    const fresh: TutorialMemoryState = {
      ...raw,
      webhooks: [
        {
          id: "dwh_1",
          name: "研发 IM 告警群（沙盒示例）",
          provider: "feishu",
          url: "https://open.feishu.cn/open-apis/bot/v2/hook/demo-sandbox",
          events: ["VERIFICATION_ALL_PASSED", "VERIFICATION_FAILED", "ADHOC_DELAY_IMPACT"],
          enabled: true,
          createdAt: Date.now(),
        },
      ],
      webhookDeliveries: [
        {
          id: "dwhd_1",
          webhookId: "dwh_1",
          webhookName: "研发 IM 告警群（沙盒示例）",
          eventType: "ADHOC_DELAY_IMPACT",
          status: "sent",
          httpStatus: 200,
          payload: { title: "临时插单导致排期顺延 +4h", assignee: "Liam" },
          errorMessage: null,
          createdAt: Date.now() - 3600_000,
        },
      ],
    };
    // Select P0-1 sub-requirement immediately so Remotion Studio opens with rich 8-frame data
    const defaultFeature =
      fresh.features.find((f) => f.id === "demo_feat_coupon") ?? fresh.features[0];
    const tasks = fresh.tasksByFeature[defaultFeature.id] ?? [];
    const verifications = fresh.verificationsByFeature[defaultFeature.id] ?? [];
    const events = fresh.eventsByFeature[defaultFeature.id] ?? [];
    const schedule = computeSchedule(tasks);
    const step = TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0];

    set({
      tutorialMode: true,
      tutorialStepIndex: stepIndex,
      tutorialData: fresh,
      sidebarOpen: true,
      activeTab: step.targetTab,
      projects: fresh.projects,
      selectedProjectId: fresh.projects[0]?.id ?? null,
      features: fresh.features,
      selectedFeatureId: defaultFeature.id,
      tasks,
      verifications,
      events,
      schedule,
      entities: fresh.entities,
      releases: fresh.releases,
      releaseGates: computeSandboxReleaseGates(fresh),
      webhooks: fresh.webhooks,
      webhookDeliveries: fresh.webhookDeliveries,
      error: null,
    });
    get().showToast("已进入示例模式（纯内存运行，不会写入本地数据库）", "info");
  },

  exitTutorialMode: () => {
    try {
      localStorage.setItem(LS_TUTORIAL_DISMISSED, "1");
    } catch {
      // ignore
    }
    set({
      tutorialMode: false,
      tutorialData: null,
      tutorialBannerDismissed: true,
      projects: [],
      selectedProjectId: null,
      selectedFeatureId: null,
      features: [],
      tasks: [],
      verifications: [],
      events: [],
      schedule: null,
      releaseGates: [],
      webhooks: [],
      webhookDeliveries: [],
      activeTab: "flow",
    });
    void get().loadAll();
    get().showToast("已退出示例模式，返回本地工作区", "success");
  },

  setTutorialStep: (index) => {
    const clamped = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, index));
    const step = TUTORIAL_STEPS[clamped];
    set({
      tutorialStepIndex: clamped,
      activeTab: step.targetTab,
    });
  },

  dismissTutorialBanner: () => {
    try {
      localStorage.setItem(LS_TUTORIAL_DISMISSED, "1");
    } catch {
      // ignore
    }
    set({ tutorialBannerDismissed: true });
  },

  wsConnected: false,
  setWsConnected: (connected) => set({ wsConnected: connected }),
  loading: false,
  error: null,
  toast: null,
  showToast: (message, tone = "info") => {
    const id = Date.now();
    set({ toast: { id, message, tone } });
    setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null });
      }
    }, 3600);
  },

  projects: [],
  selectedProjectId: null,
  selectProject: (projectId) => set({ selectedProjectId: projectId }),
  features: [],
  selectedFeatureId: null,
  tasks: [],
  verifications: [],
  events: [],
  schedule: null,
  entities: [],
  releases: [],
  releaseGates: [],
  webhooks: [],
  webhookDeliveries: [],

  focusedNodeId: null,
  setFocusedNodeId: (nodeId) => set({ focusedNodeId: nodeId }),

  loadAll: async () => {
    if (get().tutorialMode) return;
    set({ loading: true, error: null });
    try {
      const [{ projects }, { features }, { entities }, relRes, whRes] = await Promise.all([
        prismApi.listProjects(),
        prismApi.listFeatures(),
        prismApi.listEntities(),
        prismApi.listReleases(),
        prismApi.listWebhooks(),
      ]);
      const currentSelected = get().selectedFeatureId;
      const nextSelected =
        currentSelected && features.some((f) => f.id === currentSelected)
          ? currentSelected
          : features.find((f) => f.level === "sub_requirement")?.id ?? features[0]?.id ?? null;

      const currentProject = get().selectedProjectId;
      const nextProject =
        currentProject && projects.some((p) => p.id === currentProject)
          ? currentProject
          : projects[0]?.id ?? null;

      set({
        projects,
        selectedProjectId: nextProject,
        features,
        entities,
        releases: relRes.releases,
        releaseGates: relRes.releaseGates ?? [],
        webhooks: whRes.webhooks,
        webhookDeliveries: whRes.deliveries,
        selectedFeatureId: nextSelected,
      });

      if (nextSelected) {
        const detail = await prismApi.getFeatureDetail(nextSelected);
        set({
          tasks: detail.tasks,
          verifications: detail.verifications,
          events: detail.events,
          schedule: detail.schedule,
        });
      } else {
        set({ tasks: [], verifications: [], events: [], schedule: null });
      }
    } catch (err) {
      set({ error: err instanceof Error ? err.message : "加载数据失败" });
    } finally {
      set({ loading: false });
    }
  },

  selectFeature: async (featureId) => {
    if (!featureId) {
      set({ selectedFeatureId: null, tasks: [], verifications: [], events: [], schedule: null });
      return;
    }
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const tasks = td.tasksByFeature[featureId] ?? [];
      set({
        selectedFeatureId: featureId,
        tasks,
        verifications: td.verificationsByFeature[featureId] ?? [],
        events: td.eventsByFeature[featureId] ?? [],
        schedule: computeSchedule(tasks),
      });
      return;
    }
    set({ selectedFeatureId: featureId, loading: true });
    try {
      const detail = await prismApi.getFeatureDetail(featureId);
      set({
        tasks: detail.tasks,
        verifications: detail.verifications,
        events: detail.events,
        schedule: detail.schedule,
      });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : "加载功能详情失败" });
    } finally {
      set({ loading: false });
    }
  },

  upsertProject: async (input) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const id = input.id ?? makeSandboxId("dprj");
      const proj: Project = {
        id,
        code: input.code ?? `PRJ-${String(td.projects.length + 1).padStart(2, "0")}`,
        name: input.name,
        description: input.description ?? "",
        status: input.status ?? "active",
        createdAt: Date.now(),
      };
      const nextProjects = td.projects.some((p) => p.id === id)
        ? td.projects.map((p) => (p.id === id ? proj : p))
        : [...td.projects, proj];
      set({
        tutorialData: { ...td, projects: nextProjects },
        projects: nextProjects,
        selectedProjectId: proj.id,
      });
      get().showToast(`已创建项目：${proj.name}（沙盒）`, "success");
      return proj;
    }
    const { project } = await prismApi.upsertProject(input);
    await get().loadAll();
    set({ selectedProjectId: project.id });
    get().showToast(`已创建项目：${project.code} · ${project.name}`, "success");
    return project;
  },

  deleteProject: async (projectId) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const nextProjects = td.projects.filter((p) => p.id !== projectId);
      const nextFeatures = td.features.map((f) =>
        f.projectId === projectId ? { ...f, projectId: null } : f,
      );
      set({
        tutorialData: { ...td, projects: nextProjects, features: nextFeatures },
        projects: nextProjects,
        features: nextFeatures,
        selectedProjectId: nextProjects[0]?.id ?? null,
      });
      get().showToast("已删除项目（示例模式）", "info");
      return;
    }
    await prismApi.deleteProject(projectId);
    await get().loadAll();
    get().showToast("已删除项目", "info");
  },

  upsertFeatureSpec: async (input) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const existing = input.id ? td.features.find((f) => f.id === input.id) : undefined;
      const id = input.id ?? makeSandboxId("demo_feat");
      const level = input.level ?? existing?.level ?? (input.parentId ? "sub_requirement" : "sub_requirement");
      const priority = input.priority ?? existing?.priority ?? "P1";
      const autoCode =
        level === "requirement"
          ? `REQ-${String(td.features.filter((f) => f.level === "requirement").length + 1).padStart(2, "0")}`
          : `${priority}-${td.features.filter((f) => f.level === "sub_requirement").length + 1}`;
      const feature: Feature = {
        id,
        projectId:
          input.projectId !== undefined ? input.projectId : (existing?.projectId ?? get().selectedProjectId ?? null),
        parentId: input.parentId !== undefined ? input.parentId : (existing?.parentId ?? null),
        level,
        priority,
        reqCode: input.reqCode ?? existing?.reqCode ?? autoCode,
        releaseId: input.releaseId !== undefined ? input.releaseId : (existing?.releaseId ?? null),
        title: input.title,
        status: input.status ?? existing?.status ?? "modeling",
        spec: input.spec as Feature["spec"],
        updatedAt: Date.now(),
      };
      const nextFeatures = td.features.some((f) => f.id === id)
        ? td.features.map((f) => (f.id === id ? feature : f))
        : [...td.features, feature];
      const existingEvents = td.eventsByFeature[id] ?? [];
      const evt: TimelineEvent = {
        id: makeSandboxId("devt"),
        featureId: id,
        seq: existingEvents.length + 1,
        actorType: "human",
        actorName: "TutorialUser",
        eventType: "SPEC_UPDATED",
        payload: { spec: feature.spec },
        tag: input.tag ?? "更新需求规格",
        createdAt: Date.now(),
      };
      const nextEvents = [...existingEvents, evt];
      const nextTd: TutorialMemoryState = {
        ...td,
        features: nextFeatures,
        eventsByFeature: { ...td.eventsByFeature, [id]: nextEvents },
        tasksByFeature: { ...td.tasksByFeature, [id]: td.tasksByFeature[id] ?? [] },
        verificationsByFeature: {
          ...td.verificationsByFeature,
          [id]: td.verificationsByFeature[id] ?? [],
        },
      };
      set({
        tutorialData: nextTd,
        features: nextFeatures,
        selectedFeatureId: id,
        tasks: nextTd.tasksByFeature[id],
        verifications: nextTd.verificationsByFeature[id],
        events: nextEvents,
        schedule: computeSchedule(nextTd.tasksByFeature[id]),
      });
      get().showToast("需求已在示例模式中更新（不写入本地库）", "success");
      return feature;
    }

    const res = await prismApi.upsertFeatureSpec(input);
    await get().loadAll();
    await get().selectFeature(res.feature.id);
    get().showToast(`已保存需求：${res.feature.title}`, "success");
    return res.feature;
  },

  deleteFeature: async (featureId) => {
    const target = get().features.find((f) => f.id === featureId);
    const preferredNextId = target?.parentId ?? null;

    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const nextFeatures = td.features.filter(
        (f) => f.id !== featureId && f.parentId !== featureId,
      );
      const nextSelected =
        get().selectedFeatureId === featureId ||
        !nextFeatures.some((f) => f.id === get().selectedFeatureId)
          ? (preferredNextId && nextFeatures.some((f) => f.id === preferredNextId)
              ? preferredNextId
              : (nextFeatures[0]?.id ?? null))
          : get().selectedFeatureId;

      const nextTasks = nextSelected ? (td.tasksByFeature[nextSelected] ?? []) : [];
      const nextVerifications = nextSelected ? (td.verificationsByFeature[nextSelected] ?? []) : [];
      const nextEvents = nextSelected ? (td.eventsByFeature[nextSelected] ?? []) : [];

      set({
        tutorialData: { ...td, features: nextFeatures },
        features: nextFeatures,
        selectedFeatureId: nextSelected,
        tasks: nextTasks,
        verifications: nextVerifications,
        events: nextEvents,
        schedule: nextSelected ? computeSchedule(nextTasks) : null,
      });
      get().showToast(`已删除需求${target ? `：${target.title}` : ""}`, "info");
      return;
    }
    await prismApi.deleteFeature(featureId);
    await get().loadAll();
    if (preferredNextId && get().features.some((f) => f.id === preferredNextId)) {
      await get().selectFeature(preferredNextId);
    }
    get().showToast(`已删除需求${target ? `：${target.title}` : ""}`, "info");
  },

  attachFeatureDemo: async (featureId, demo) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const nextFeatures = td.features.map((f) => {
        if (f.id !== featureId) return f;
        const nextSpec = { ...f.spec };
        if (demo) {
          nextSpec.demo = {
            ...demo,
            chapters: [...demo.chapters].sort((a, b) => a.startSec - b.startSec),
            updatedAt: Date.now(),
          };
        } else {
          delete nextSpec.demo;
        }
        return { ...f, spec: nextSpec, updatedAt: Date.now() };
      });
      set({
        tutorialData: { ...td, features: nextFeatures },
        features: nextFeatures,
      });
      get().showToast(
        demo ? "已保存动画演示与分段标记（示例模式）" : "已移除动画演示（示例模式）",
        "success",
      );
      return;
    }

    await prismApi.attachFeatureDemo(featureId, demo);
    await get().loadAll();
    await get().selectFeature(featureId);
    get().showToast(demo ? "已保存动画演示与进度条分段" : "已移除动画演示", "success");
  },

  uploadFeatureDemoVideo: async (file) => {
    if (get().tutorialMode) {
      const objectUrl = URL.createObjectURL(file);
      get().showToast(`已在示例模式加载本地视频：${file.name}`, "info");
      return { sourceUrl: objectUrl, fileName: file.name };
    }
    const res = await prismApi.uploadMediaVideo(file);
    get().showToast(`已上传视频：${res.fileName}`, "success");
    return { sourceUrl: res.sourceUrl, fileName: res.fileName };
  },

  deriveTasksFromGraph: async (featureId, input) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const feat = td.features.find((f) => f.id === featureId);
      if (!feat) return;
      const existing = td.tasksByFeature[featureId] ?? [];
      const contractFirst = input.contractFirst ?? true;
      const selectedNodes = feat.spec.nodes.filter((n) => n.nodeType !== "fallback");
      const newTasks: Task[] = [];
      let contractId: string | null = null;
      if (contractFirst) {
        contractId = makeSandboxId("dtsk");
        newTasks.push({
          id: contractId,
          featureId,
          sourceNodeId: selectedNodes[0]?.id ?? null,
          title: `契约与 Mock 就绪：${feat.spec.trigger.entryPoint}`,
          kind: "contract",
          assignee: "Alex",
          estimateHours: 2,
          startAt: null,
          endAt: null,
          status: "todo",
          deps: [],
        });
      }
      for (const node of selectedNodes) {
        newTasks.push({
          id: makeSandboxId("dtsk"),
          featureId,
          sourceNodeId: node.id,
          title: `[派生] ${node.label}`,
          kind: "derived",
          assignee: node.roleHint === "frontend" ? "Mia" : "Liam",
          estimateHours: node.estimatedHours ?? 4,
          startAt: null,
          endAt: null,
          status: "todo",
          deps: contractId ? [contractId] : [],
        });
      }
      const merged = [...existing, ...newTasks];
      const schedule = computeSchedule(merged);
      const persisted = schedule.scheduledTasks.map((st) => ({
        id: st.id,
        featureId: st.featureId,
        sourceNodeId: st.sourceNodeId,
        title: st.title,
        kind: st.kind,
        assignee: st.assignee,
        estimateHours: st.estimateHours,
        startAt: st.computedStartAt,
        endAt: st.computedEndAt,
        status: st.status,
        deps: st.deps,
      }));
      const prevEvents = td.eventsByFeature[featureId] ?? [];
      const evt: TimelineEvent = {
        id: makeSandboxId("devt"),
        featureId,
        seq: prevEvents.length + 1,
        actorType: "human",
        actorName: "TutorialUser",
        eventType: "TASKS_DERIVED",
        payload: { replaceExisting: true, baselineStartAt: schedule.baselineStartAt, tasks: persisted },
        tag: `沙盒派生 ${newTasks.length} 个任务`,
        createdAt: Date.now(),
      };
      const nextEvents = [...prevEvents, evt];
      set({
        tutorialData: {
          ...td,
          tasksByFeature: { ...td.tasksByFeature, [featureId]: persisted },
          eventsByFeature: { ...td.eventsByFeature, [featureId]: nextEvents },
        },
        tasks: persisted,
        events: nextEvents,
        schedule,
      });
      get().showToast(`已从流图派生 ${newTasks.length} 个任务（示例模式）`, "success");
      return;
    }

    const res = await prismApi.deriveTasksFromGraph(featureId, input);
    await get().selectFeature(featureId);
    get().showToast(`已从流图派生 ${res.tasks.length} 个排期任务`, "success");
  },

  upsertTask: async (featureId, input) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const existing = td.tasksByFeature[featureId] ?? [];
      const id = input.id ?? makeSandboxId("dtsk");
      const task: Task = {
        id,
        featureId,
        sourceNodeId: input.sourceNodeId ?? null,
        title: input.title,
        kind: input.kind ?? "derived",
        assignee: input.assignee ?? null,
        estimateHours: input.estimateHours,
        startAt: input.startAt ?? null,
        endAt: input.endAt ?? null,
        status: input.status ?? "todo",
        deps: input.deps ?? [],
      };
      const merged = existing.some((t) => t.id === id)
        ? existing.map((t) => (t.id === id ? task : t))
        : [...existing, task];
      const schedule = computeSchedule(merged);
      const persisted = schedule.scheduledTasks.map((st) => ({
        id: st.id,
        featureId: st.featureId,
        sourceNodeId: st.sourceNodeId,
        title: st.title,
        kind: st.kind,
        assignee: st.assignee,
        estimateHours: st.estimateHours,
        startAt: st.computedStartAt,
        endAt: st.computedEndAt,
        status: st.status,
        deps: st.deps,
      }));
      const prevEvents = td.eventsByFeature[featureId] ?? [];
      const evt: TimelineEvent = {
        id: makeSandboxId("devt"),
        featureId,
        seq: prevEvents.length + 1,
        actorType: "human",
        actorName: "TutorialUser",
        eventType: "TASK_UPSERTED",
        payload: { task, tasks: persisted },
        tag: input.tag ?? `更新任务：${task.title}`,
        createdAt: Date.now(),
      };
      const nextEvents = [...prevEvents, evt];
      set({
        tutorialData: {
          ...td,
          tasksByFeature: { ...td.tasksByFeature, [featureId]: persisted },
          eventsByFeature: { ...td.eventsByFeature, [featureId]: nextEvents },
        },
        tasks: persisted,
        events: nextEvents,
        schedule,
      });
      return;
    }

    await prismApi.upsertTask(featureId, input);
    await get().selectFeature(featureId);
    get().showToast("任务已保存并重算排期", "success");
  },

  deleteTask: async (featureId, taskId) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const remaining = (td.tasksByFeature[featureId] ?? [])
        .filter((t) => t.id !== taskId)
        .map((t) => ({ ...t, deps: t.deps.filter((d) => d !== taskId) }));
      const schedule = computeSchedule(remaining);
      set({
        tutorialData: {
          ...td,
          tasksByFeature: { ...td.tasksByFeature, [featureId]: remaining },
        },
        tasks: remaining,
        schedule,
      });
      return;
    }
    await prismApi.deleteTask(featureId, taskId);
    await get().selectFeature(featureId);
  },

  commitSchedule: async (featureId, input) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const existing = td.tasksByFeature[featureId] ?? [];
      const adjMap = new Map((input.adjustments ?? []).map((a) => [a.taskId, a]));
      const updated = existing.map((t) => {
        const adj = adjMap.get(t.id);
        if (!adj) return t;
        return {
          ...t,
          assignee: adj.assignee !== undefined ? adj.assignee : t.assignee,
          estimateHours: adj.estimateHours ?? t.estimateHours,
          startAt: adj.startAt !== undefined ? adj.startAt : t.startAt,
          endAt: adj.endAt !== undefined ? adj.endAt : t.endAt,
          status: adj.status ?? t.status,
          deps: adj.deps ?? t.deps,
        };
      });
      const schedule = computeSchedule(updated, {
        baselineStartAt: input.baselineStartAt ?? get().schedule?.baselineStartAt,
        dailyCapacityHours: input.dailyCapacityHours ?? 8,
      });
      const persisted = schedule.scheduledTasks.map((st) => ({
        id: st.id,
        featureId: st.featureId,
        sourceNodeId: st.sourceNodeId,
        title: st.title,
        kind: st.kind,
        assignee: st.assignee,
        estimateHours: st.estimateHours,
        startAt: st.computedStartAt,
        endAt: st.computedEndAt,
        status: st.status,
        deps: st.deps,
      }));
      const prevEvents = td.eventsByFeature[featureId] ?? [];
      const evt: TimelineEvent = {
        id: makeSandboxId("devt"),
        featureId,
        seq: prevEvents.length + 1,
        actorType: "human",
        actorName: "TutorialUser",
        eventType: "SCHEDULE_COMMITTED",
        payload: {
          baselineStartAt: schedule.baselineStartAt,
          tasks: persisted,
          reason: input.reason ?? "沙盒排期关键帧提交",
        },
        tag: input.tag ?? "排期演化提交",
        createdAt: Date.now(),
      };
      const nextEvents = [...prevEvents, evt];
      set({
        tutorialData: {
          ...td,
          tasksByFeature: { ...td.tasksByFeature, [featureId]: persisted },
          eventsByFeature: { ...td.eventsByFeature, [featureId]: nextEvents },
        },
        tasks: persisted,
        events: nextEvents,
        schedule,
      });
      get().showToast("已记录新的排期演化关键帧（示例模式）", "success");
      return;
    }

    await prismApi.commitSchedule(featureId, input);
    await get().selectFeature(featureId);
    get().showToast("排期调整已提交并记入演化关键帧", "success");
  },

  insertAdhocTask: async (featureId, input) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const existing = td.tasksByFeature[featureId] ?? [];
      const before = computeSchedule(existing);
      const interruptTask: Task = {
        id: makeSandboxId("dadhoc"),
        featureId,
        sourceNodeId: input.sourceNodeId ?? null,
        title: input.title,
        kind: "adhoc_interrupt",
        assignee: input.assignee,
        estimateHours: input.estimateHours,
        startAt: input.startAt,
        endAt: null,
        status: "in_progress",
        deps: [],
      };
      const after = computeSchedule([...existing, interruptTask], {
        baselineStartAt: before.baselineStartAt,
      });
      const persisted = after.scheduledTasks.map((st) => ({
        id: st.id,
        featureId: st.featureId,
        sourceNodeId: st.sourceNodeId,
        title: st.title,
        kind: st.kind,
        assignee: st.assignee,
        estimateHours: st.estimateHours,
        startAt: st.computedStartAt,
        endAt: st.computedEndAt,
        status: st.status,
        deps: st.deps,
      }));
      const delayHours = Number(
        Math.max(0, after.totalDurationHours - before.totalDurationHours).toFixed(1),
      );
      const squeezedCount = after.scheduledTasks.filter((t) => t.wasSqueezedByInterrupt).length;
      const prevEvents = td.eventsByFeature[featureId] ?? [];
      const evt: TimelineEvent = {
        id: makeSandboxId("devt"),
        featureId,
        seq: prevEvents.length + 1,
        actorType: "human",
        actorName: "TutorialUser",
        eventType: "ADHOC_INSERTED",
        payload: { interruptTask, tasks: persisted, delayHours },
        tag: `⚡ 突发插单：${input.title}`,
        createdAt: Date.now(),
      };
      const nextEvents = [...prevEvents, evt];
      set({
        tutorialData: {
          ...td,
          tasksByFeature: { ...td.tasksByFeature, [featureId]: persisted },
          eventsByFeature: { ...td.eventsByFeature, [featureId]: nextEvents },
        },
        tasks: persisted,
        events: nextEvents,
        schedule: after,
      });
      get().showToast(
        `已插入突发块，挤压 ${squeezedCount} 个任务，发版影响 +${delayHours}h`,
        delayHours > 0 ? "warning" : "info",
      );
      return { delayHours, squeezedCount };
    }

    const res = await prismApi.insertAdhocTask(featureId, input);
    await get().selectFeature(featureId);
    get().showToast(
      `已插入突发块，挤压 ${res.squeezedTaskIds.length} 个任务，发版顺延 +${res.delayHours}h`,
      res.delayHours > 0 ? "warning" : "info",
    );
    return { delayHours: res.delayHours, squeezedCount: res.squeezedTaskIds.length };
  },

  upsertVerification: async (featureId, input) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const existing = td.verificationsByFeature[featureId] ?? [];
      const id = input.id ?? makeSandboxId("dver");
      const ver: Verification = {
        id,
        featureId,
        taskId: input.taskId ?? null,
        targetEnv: input.targetEnv ?? "staging",
        title: input.title,
        expectation: input.expectation,
        status: input.status ?? "pending",
        evidence: null,
        updatedAt: Date.now(),
      };
      const nextVers = existing.some((v) => v.id === id)
        ? existing.map((v) => (v.id === id ? ver : v))
        : [ver, ...existing];
      set({
        tutorialData: {
          ...td,
          verificationsByFeature: { ...td.verificationsByFeature, [featureId]: nextVers },
        },
        verifications: nextVers,
      });
      get().showToast("已新增验证点（示例模式）", "success");
      return;
    }

    await prismApi.upsertVerification(featureId, input);
    await get().selectFeature(featureId);
    get().showToast("已创建验证点", "success");
  },

  reportVerificationResult: async (verificationId, input) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const featureId = get().selectedFeatureId!;
      const existingVers = td.verificationsByFeature[featureId] ?? [];
      const target = existingVers.find((v) => v.id === verificationId);
      if (!target) return;
      const updatedVer: Verification = {
        ...target,
        status: input.status,
        evidence: input.evidence
          ? { ...input.evidence, reportedAt: Date.now() }
          : target.evidence,
        updatedAt: Date.now(),
      };
      const nextVers = existingVers.map((v) => (v.id === verificationId ? updatedVer : v));

      let nextTasks = td.tasksByFeature[featureId] ?? [];
      let reflowTask: Task | null = null;
      if (input.status === "failed" && input.autoReflowOnFail && input.autoReflowOnFail !== "none") {
        const before = computeSchedule(nextTasks);
        reflowTask = {
          id: makeSandboxId("dfix"),
          featureId,
          sourceNodeId:
            nextTasks.find((t) => t.id === target.taskId)?.sourceNodeId ?? null,
          title: `[验证失败回流] ${target.title}`,
          kind: input.autoReflowOnFail === "adhoc_interrupt" ? "adhoc_interrupt" : "bugfix",
          assignee: input.reflowAssignee ?? "Liam",
          estimateHours: input.reflowEstimateHours ?? 3,
          startAt:
            input.autoReflowOnFail === "adhoc_interrupt"
              ? before.baselineStartAt + 12 * 3_600_000
              : null,
          endAt: null,
          status: "todo",
          deps: input.autoReflowOnFail === "bugfix" && target.taskId ? [target.taskId] : [],
        };
        const after = computeSchedule([...nextTasks, reflowTask], {
          baselineStartAt: before.baselineStartAt,
        });
        nextTasks = after.scheduledTasks.map((st) => ({
          id: st.id,
          featureId: st.featureId,
          sourceNodeId: st.sourceNodeId,
          title: st.title,
          kind: st.kind,
          assignee: st.assignee,
          estimateHours: st.estimateHours,
          startAt: st.computedStartAt,
          endAt: st.computedEndAt,
          status: st.status,
          deps: st.deps,
        }));
      }

      const schedule = computeSchedule(nextTasks);
      const prevEvents = td.eventsByFeature[featureId] ?? [];
      const evt: TimelineEvent = {
        id: makeSandboxId("devt"),
        featureId,
        seq: prevEvents.length + 1,
        actorType: "agent",
        actorName: input.evidence?.agentName ?? "mcp-agent",
        eventType: "VERIFICATION_REPORTED",
        payload: { verification: updatedVer, reflowTask, tasks: nextTasks },
        tag:
          input.status === "failed"
            ? `🤖 验证失败回流：${target.title}`
            : `✅ 验证通过：${target.title}`,
        createdAt: Date.now(),
      };
      const nextEvents = [...prevEvents, evt];

      set({
        tutorialData: {
          ...td,
          verificationsByFeature: { ...td.verificationsByFeature, [featureId]: nextVers },
          tasksByFeature: { ...td.tasksByFeature, [featureId]: nextTasks },
          eventsByFeature: { ...td.eventsByFeature, [featureId]: nextEvents },
        },
        verifications: nextVers,
        tasks: nextTasks,
        events: nextEvents,
        schedule,
      });
      get().showToast(
        reflowTask
          ? `验证失败已自动回流至甘特图：${reflowTask.title}`
          : `已回传验证状态：${input.status}`,
        input.status === "failed" ? "warning" : "success",
      );
      return;
    }

    const res = await prismApi.reportVerificationResult(verificationId, input);
    const featureId = get().selectedFeatureId;
    if (featureId) await get().selectFeature(featureId);
    get().showToast(
      res.reflowTask
        ? `验证失败已自动回流任务：${res.reflowTask.title}`
        : `Agent 验证状态已更新：${res.verification.status}`,
      input.status === "failed" ? "warning" : "success",
    );
  },

  upsertEntity: async (input) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const ent: Entity = {
        id: input.id ?? makeSandboxId("dent"),
        type: input.type,
        name: input.name,
        meta: input.meta ?? {},
      };
      const next = td.entities.some((e) => e.id === ent.id)
        ? td.entities.map((e) => (e.id === ent.id ? ent : e))
        : [...td.entities, ent];
      set({ tutorialData: { ...td, entities: next }, entities: next });
      return;
    }
    await prismApi.upsertEntity(input);
    await get().loadAll();
    get().showToast(`已保存实体：${input.name}`, "success");
  },

  deleteEntity: async (entityId) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const next = td.entities.filter((e) => e.id !== entityId);
      set({ tutorialData: { ...td, entities: next }, entities: next });
      return;
    }
    await prismApi.deleteEntity(entityId);
    await get().loadAll();
  },

  generateFeatureSpec: async (prompt, titleHint) => {
    if (get().tutorialMode) {
      const knownEntities = get().entities.map((e) => ({ type: e.type, name: e.name }));
      return synthesizeSpecFromNaturalLanguage({ prompt, titleHint, knownEntities });
    }
    return prismApi.generateFeatureSpec({ prompt, titleHint, autoSave: false });
  },

  upsertRelease: async (input) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const rel: Release = {
        id: input.id ?? makeSandboxId("drel"),
        version: input.version,
        status: input.status ?? "planning",
        targetDate: input.targetDate ?? null,
        frozenSnapshot: null,
        createdAt: Date.now(),
      };
      const next = [rel, ...td.releases.filter((r) => r.id !== rel.id)];
      const nextTd = { ...td, releases: next };
      set({
        tutorialData: nextTd,
        releases: next,
        releaseGates: computeSandboxReleaseGates(nextTd),
      });
      return;
    }
    await prismApi.upsertRelease(input);
    await get().loadAll();
    get().showToast(`已保存版本：${input.version}`, "success");
  },

  freezeRelease: async (releaseId) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const relFeatures = td.features.filter((f) => f.releaseId === releaseId);
      const featureSnapshots = relFeatures.map((f) => ({
        feature: f,
        tasks: td.tasksByFeature[f.id] ?? [],
        verifications: td.verificationsByFeature[f.id] ?? [],
        events: td.eventsByFeature[f.id] ?? [],
      }));
      const next = td.releases.map((r) =>
        r.id === releaseId
          ? {
              ...r,
              status: "frozen" as const,
              frozenSnapshot: {
                frozenAt: Date.now(),
                featureCount: relFeatures.length,
                features: featureSnapshots,
              },
            }
          : r,
      );
      const nextTd = { ...td, releases: next };
      set({
        tutorialData: nextTd,
        releases: next,
        releaseGates: computeSandboxReleaseGates(nextTd),
      });
      get().showToast("版本快照已冻结（示例模式）", "success");
      return;
    }
    await prismApi.freezeRelease(releaseId);
    await get().loadAll();
    get().showToast("版本门禁已冻结并生成可回溯快照", "success");
  },

  upsertWebhook: async (input) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const wh: WebhookConfig = {
        id: input.id ?? makeSandboxId("dwh"),
        name: input.name,
        provider: input.provider ?? "generic",
        url: input.url,
        events: input.events ?? [
          "VERIFICATION_ALL_PASSED",
          "VERIFICATION_FAILED",
          "BLOCKER_RESOLVED",
          "ADHOC_DELAY_IMPACT",
        ],
        enabled: input.enabled ?? true,
        createdAt: Date.now(),
      };
      const next = [wh, ...td.webhooks.filter((w) => w.id !== wh.id)];
      set({ tutorialData: { ...td, webhooks: next }, webhooks: next });
      get().showToast(`已保存 Webhook 通道：${wh.name}（沙盒）`, "success");
      return;
    }
    await prismApi.upsertWebhook(input);
    await get().loadAll();
    get().showToast(`已保存 Webhook 通道：${input.name}`, "success");
  },

  deleteWebhook: async (webhookId) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const next = td.webhooks.filter((w) => w.id !== webhookId);
      set({ tutorialData: { ...td, webhooks: next }, webhooks: next });
      return;
    }
    await prismApi.deleteWebhook(webhookId);
    await get().loadAll();
    get().showToast("已删除 Webhook 通道", "info");
  },

  testWebhook: async (webhookId) => {
    if (get().tutorialMode && get().tutorialData) {
      const td = get().tutorialData!;
      const wh = td.webhooks.find((w) => w.id === webhookId);
      if (!wh) return;
      const delivery: WebhookDelivery = {
        id: makeSandboxId("dwhd"),
        webhookId: wh.id,
        webhookName: wh.name,
        eventType: "VERIFICATION_ALL_PASSED",
        status: "sent",
        httpStatus: 200,
        payload: { title: "Prism Webhook 沙盒测试推送", provider: wh.provider },
        errorMessage: null,
        createdAt: Date.now(),
      };
      const nextDel = [delivery, ...td.webhookDeliveries];
      set({
        tutorialData: { ...td, webhookDeliveries: nextDel },
        webhookDeliveries: nextDel,
      });
      get().showToast(`沙盒模拟推送成功：${wh.name}`, "success");
      return;
    }
    const { delivery } = await prismApi.testWebhook(webhookId);
    await get().loadAll();
    get().showToast(
      delivery.status === "sent"
        ? `Webhook 推送成功 (HTTP ${delivery.httpStatus})`
        : `Webhook 推送失败：${delivery.errorMessage}`,
      delivery.status === "sent" ? "success" : "warning",
    );
  },
}));
