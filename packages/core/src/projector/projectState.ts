import type { FeatureSpec } from "../schema/spec.js";
import type {
  ScheduleResult,
  Task,
  TimelineEvent,
  Verification,
} from "../schema/domain.js";
import { computeSchedule } from "../scheduler/computeSchedule.js";

export type NodeProgressStatus = "idle" | "todo" | "in_progress" | "done" | "blocked" | "failed";

export interface ProjectedState {
  frameIndex: number;
  totalFrames: number;
  activeEvent: TimelineEvent | null;
  spec: FeatureSpec | null;
  tasks: Task[];
  verifications: Verification[];
  schedule: ScheduleResult;
  nodeProgress: Record<string, NodeProgressStatus>;
  metrics: {
    totalTasks: number;
    doneTasks: number;
    interruptCount: number;
    passedVerifications: number;
    failedVerifications: number;
    totalVerifications: number;
  };
}

/**
 * Event Sourcing 状态重放器：
 * 传入 timeline_events 的前 k 个关键帧，纯函数还原该时间点的 Spec、任务、验证状态、多米诺排期与流图节点点亮状态。
 */
export function projectState(
  events: TimelineEvent[],
  options?: {
    initialSpec?: FeatureSpec | null;
    baselineStartAt?: number;
    dailyCapacityHours?: number;
  },
): ProjectedState {
  const sorted = [...events].sort((a, b) => a.seq - b.seq);
  let spec: FeatureSpec | null = options?.initialSpec ?? null;
  const taskMap = new Map<string, Task>();
  const verificationMap = new Map<string, Verification>();
  let baselineStartAt = options?.baselineStartAt;

  for (const event of sorted) {
    const p = event.payload;
    switch (event.eventType) {
      case "SPEC_UPDATED": {
        if (p.spec) {
          spec = p.spec as FeatureSpec;
        }
        break;
      }
      case "TASKS_DERIVED": {
        const derived = (p.tasks as Task[] | undefined) ?? [];
        if (p.replaceExisting) {
          taskMap.clear();
        }
        for (const t of derived) {
          taskMap.set(t.id, t);
        }
        if (typeof p.baselineStartAt === "number") {
          baselineStartAt = p.baselineStartAt;
        }
        break;
      }
      case "TASK_UPSERTED": {
        if (p.task) {
          const t = p.task as Task;
          taskMap.set(t.id, t);
        }
        break;
      }
      case "TASK_DELETED": {
        const taskId = p.taskId as string | undefined;
        if (taskId) {
          taskMap.delete(taskId);
          for (const [id, task] of taskMap.entries()) {
            if (task.deps.includes(taskId)) {
              taskMap.set(id, { ...task, deps: task.deps.filter((d) => d !== taskId) });
            }
          }
        }
        break;
      }
      case "SCHEDULE_COMMITTED": {
        const snapshotTasks = p.tasks as Task[] | undefined;
        if (Array.isArray(snapshotTasks)) {
          taskMap.clear();
          for (const t of snapshotTasks) {
            taskMap.set(t.id, t);
          }
        }
        if (typeof p.baselineStartAt === "number") {
          baselineStartAt = p.baselineStartAt;
        }
        break;
      }
      case "ADHOC_INSERTED": {
        if (p.interruptTask) {
          const t = p.interruptTask as Task;
          taskMap.set(t.id, t);
        }
        const snapshotTasks = p.tasks as Task[] | undefined;
        if (Array.isArray(snapshotTasks)) {
          taskMap.clear();
          for (const t of snapshotTasks) {
            taskMap.set(t.id, t);
          }
        }
        break;
      }
      case "VERIFICATION_UPSERTED": {
        if (p.verification) {
          const v = p.verification as Verification;
          verificationMap.set(v.id, v);
        }
        break;
      }
      case "VERIFICATION_REPORTED": {
        if (p.verification) {
          const v = p.verification as Verification;
          verificationMap.set(v.id, v);
        }
        if (p.reflowTask) {
          const t = p.reflowTask as Task;
          taskMap.set(t.id, t);
        }
        const snapshotTasks = p.tasks as Task[] | undefined;
        if (Array.isArray(snapshotTasks)) {
          taskMap.clear();
          for (const t of snapshotTasks) {
            taskMap.set(t.id, t);
          }
        }
        break;
      }
      default:
        break;
    }
  }

  const tasks = Array.from(taskMap.values());
  const verifications = Array.from(verificationMap.values());
  const schedule = computeSchedule(tasks, {
    baselineStartAt,
    dailyCapacityHours: options?.dailyCapacityHours ?? 8,
  });

  // 计算流图上每个节点的实时点亮状态（供演化回放时同步点亮上方流图）
  const nodeProgress: Record<string, NodeProgressStatus> = {};
  if (spec) {
    for (const node of spec.nodes) {
      const nodeTasks = tasks.filter((t) => t.sourceNodeId === node.id);
      const nodeTaskIds = new Set(nodeTasks.map((t) => t.id));
      const relatedVerifications = verifications.filter(
        (v) => v.taskId && nodeTaskIds.has(v.taskId),
      );

      if (relatedVerifications.some((v) => v.status === "failed")) {
        nodeProgress[node.id] = "failed";
      } else if (nodeTasks.length === 0) {
        nodeProgress[node.id] = "idle";
      } else if (nodeTasks.some((t) => t.status === "blocked")) {
        nodeProgress[node.id] = "blocked";
      } else if (nodeTasks.every((t) => t.status === "done")) {
        nodeProgress[node.id] = "done";
      } else if (nodeTasks.some((t) => t.status === "in_progress" || t.status === "done")) {
        nodeProgress[node.id] = "in_progress";
      } else {
        nodeProgress[node.id] = "todo";
      }
    }
  }

  return {
    frameIndex: sorted.length,
    totalFrames: sorted.length,
    activeEvent: sorted.length > 0 ? sorted[sorted.length - 1] : null,
    spec,
    tasks,
    verifications,
    schedule,
    nodeProgress,
    metrics: {
      totalTasks: tasks.length,
      doneTasks: tasks.filter((t) => t.status === "done").length,
      interruptCount: tasks.filter((t) => t.kind === "adhoc_interrupt").length,
      passedVerifications: verifications.filter((v) => v.status === "passed").length,
      failedVerifications: verifications.filter((v) => v.status === "failed").length,
      totalVerifications: verifications.length,
    },
  };
}
