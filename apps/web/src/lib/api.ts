import type {
  CommitScheduleInput,
  DeriveTasksFromGraphInput,
  Entity,
  Feature,
  GeneratedSpecResult,
  GenerateSpecFromNLInput,
  InsertAdhocTaskInput,
  Project,
  Release,
  ReleaseGateSummary,
  ReportVerificationResultInput,
  ScheduleResult,
  Task,
  TimelineEvent,
  UpsertEntityInput,
  UpsertFeatureSpecInput,
  UpsertProjectInput,
  UpsertReleaseInput,
  UpsertTaskInput,
  UpsertVerificationInput,
  UpsertWebhookInput,
  Verification,
  WebhookConfig,
  WebhookDelivery,
} from "@prism/core";

export interface FeatureDetailResponse {
  feature: Feature;
  tasks: Task[];
  verifications: Verification[];
  events: TimelineEvent[];
  schedule: ScheduleResult;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`HTTP ${res.status}: ${errText}`);
  }
  return (await res.json()) as T;
}

export const prismApi = {
  listProjects: () => request<{ projects: Project[] }>("/api/projects"),
  upsertProject: (input: UpsertProjectInput) =>
    request<{ project: Project }>("/api/projects", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  deleteProject: (id: string) =>
    request<{ deleted: boolean }>(`/api/projects/${id}`, { method: "DELETE" }),

  listFeatures: () => request<{ features: Feature[] }>("/api/features"),
  getFeatureDetail: (id: string) => request<FeatureDetailResponse>(`/api/features/${id}`),
  upsertFeatureSpec: (input: UpsertFeatureSpecInput) =>
    input.id
      ? request<{ feature: Feature; event: TimelineEvent }>(`/api/features/${input.id}`, {
          method: "PUT",
          body: JSON.stringify(input),
        })
      : request<{ feature: Feature; event: TimelineEvent }>("/api/features", {
          method: "POST",
          body: JSON.stringify(input),
        }),
  deleteFeature: (id: string) =>
    request<{ deleted: boolean }>(`/api/features/${id}`, { method: "DELETE" }),

  attachFeatureDemo: (featureId: string, demo: Feature["spec"]["demo"] | null) =>
    request<{ feature: Feature; demo: Feature["spec"]["demo"] | null; event: TimelineEvent }>(
      `/api/features/${featureId}/demo`,
      {
        method: "POST",
        body: JSON.stringify({ demo }),
      },
    ),

  uploadMediaVideo: async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/media/upload", {
      method: "POST",
      body: form,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || `上传失败 (${res.status})`);
    }
    return (await res.json()) as {
      sourceUrl: string;
      filePath: string;
      fileName: string;
      sizeBytes: number;
    };
  },

  deriveTasksFromGraph: (featureId: string, input: Omit<DeriveTasksFromGraphInput, "featureId">) =>
    request<{ tasks: Task[]; schedule: ScheduleResult; event: TimelineEvent }>(
      `/api/features/${featureId}/derive-tasks`,
      { method: "POST", body: JSON.stringify(input) },
    ),

  upsertTask: (featureId: string, input: Omit<UpsertTaskInput, "featureId">) =>
    input.id
      ? request<{ task: Task; schedule: ScheduleResult; event: TimelineEvent }>(
          `/api/features/${featureId}/tasks/${input.id}`,
          { method: "PUT", body: JSON.stringify(input) },
        )
      : request<{ task: Task; schedule: ScheduleResult; event: TimelineEvent }>(
          `/api/features/${featureId}/tasks`,
          { method: "POST", body: JSON.stringify(input) },
        ),

  deleteTask: (featureId: string, taskId: string) =>
    request<{ deleted: boolean }>(`/api/features/${featureId}/tasks/${taskId}`, {
      method: "DELETE",
    }),

  commitSchedule: (featureId: string, input: Omit<CommitScheduleInput, "featureId">) =>
    request<{ tasks: Task[]; schedule: ScheduleResult; event: TimelineEvent }>(
      `/api/features/${featureId}/schedule/commit`,
      { method: "POST", body: JSON.stringify(input) },
    ),

  insertAdhocTask: (featureId: string, input: Omit<InsertAdhocTaskInput, "featureId">) =>
    request<{
      interruptTask: Task;
      delayHours: number;
      squeezedTaskIds: string[];
      schedule: ScheduleResult;
      event: TimelineEvent;
    }>(`/api/features/${featureId}/adhoc`, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  upsertVerification: (featureId: string, input: Omit<UpsertVerificationInput, "featureId">) =>
    request<{ verification: Verification; event: TimelineEvent }>(
      `/api/features/${featureId}/verifications`,
      { method: "POST", body: JSON.stringify(input) },
    ),

  reportVerificationResult: (
    verificationId: string,
    input: Omit<ReportVerificationResultInput, "verificationId">,
  ) =>
    request<{
      verification: Verification;
      reflowTask: Task | null;
      schedule: ScheduleResult | null;
      event: TimelineEvent;
    }>(`/api/verifications/${verificationId}/report`, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  listEntities: () => request<{ entities: Entity[] }>("/api/entities"),
  upsertEntity: (input: UpsertEntityInput) =>
    request<{ entity: Entity }>("/api/entities", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  deleteEntity: (id: string) =>
    request<{ deleted: boolean }>(`/api/entities/${id}`, { method: "DELETE" }),

  listReleases: () =>
    request<{ releases: Release[]; releaseGates: ReleaseGateSummary[] }>("/api/releases"),
  upsertRelease: (input: UpsertReleaseInput) =>
    request<{ release: Release }>("/api/releases", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  freezeRelease: (id: string) =>
    request<{ release: Release }>(`/api/releases/${id}/freeze`, {
      method: "POST",
      body: JSON.stringify({}),
    }),

  generateFeatureSpec: (input: GenerateSpecFromNLInput) =>
    request<GeneratedSpecResult & { feature?: Feature }>("/api/ai/generate-spec", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  listWebhooks: () =>
    request<{ webhooks: WebhookConfig[]; deliveries: WebhookDelivery[] }>("/api/webhooks"),
  upsertWebhook: (input: UpsertWebhookInput) =>
    request<{ webhook: WebhookConfig }>("/api/webhooks", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  deleteWebhook: (id: string) =>
    request<{ deleted: boolean }>(`/api/webhooks/${id}`, { method: "DELETE" }),
  testWebhook: (id: string) =>
    request<{ delivery: WebhookDelivery }>(`/api/webhooks/${id}/test`, {
      method: "POST",
      body: JSON.stringify({}),
    }),
};
