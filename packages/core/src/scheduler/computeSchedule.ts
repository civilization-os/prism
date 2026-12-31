import type {
  DailyLoadBucket,
  ScheduleResult,
  ScheduledTask,
  Task,
  TaskSegment,
} from "../schema/domain.js";

const MS_PER_HOUR = 3_600_000;

export interface ComputeScheduleOptions {
  /** 项目排期基线时间（毫秒时间戳），默认取最早任务或今天 09:00 */
  baselineStartAt?: number;
  /** 每位负责人每天标准可用工时，默认 8h */
  dailyCapacityHours?: number;
  /** 联调缓冲槽小时数，默认 4h */
  integrationBufferHours?: number;
}

/**
 * 将工作小时偏移（从 baselineStartAt 开始的逻辑工时轴）转换为挂钟时间戳。
 * 规则：每个工作日 = dailyCapacityHours（默认 8h，09:00~17:00 对应 1 个标准排期日），
 * 方便甘特图上按 Day 0, Day 1, Day 2... 对齐渲染。
 */
export function workHoursToTimestamp(
  baselineStartAt: number,
  workHours: number,
  dailyCapacityHours = 8,
): number {
  const fullDays = Math.floor(workHours / dailyCapacityHours);
  const remHours = workHours - fullDays * dailyCapacityHours;
  return baselineStartAt + fullDays * 24 * MS_PER_HOUR + remHours * MS_PER_HOUR;
}

/**
 * 将挂钟时间戳反算到逻辑工时轴（非负工作小时数）。
 */
export function timestampToWorkHours(
  baselineStartAt: number,
  timestamp: number,
  dailyCapacityHours = 8,
): number {
  if (timestamp <= baselineStartAt) return 0;
  const diffMs = timestamp - baselineStartAt;
  const fullDays = Math.floor(diffMs / (24 * MS_PER_HOUR));
  const remHours = (diffMs - fullDays * 24 * MS_PER_HOUR) / MS_PER_HOUR;
  const clampedRem = Math.min(remHours, dailyCapacityHours);
  return fullDays * dailyCapacityHours + clampedRem;
}

interface BusyBlock {
  start: number;
  end: number;
  taskId: string;
  isInterrupt: boolean;
}

/**
 * 在一个负责人的时间轨上，从 earliestStart 起分配 duration 工时，
 * 避开所有已占用的突发插单块（adhoc_interrupt）与已排期任务块；
 * 若被突发插单块物理截断，会自动拆分为多个连续段（segments）并记录被谁挤压。
 */
function allocateWithInterrupts(
  earliestStart: number,
  duration: number,
  busyBlocks: BusyBlock[],
): {
  start: number;
  end: number;
  segments: { start: number; end: number }[];
  squeezedByIds: string[];
} {
  const sorted = [...busyBlocks].sort((a, b) => a.start - b.start);
  let cursor = earliestStart;
  let remaining = duration;
  const segments: { start: number; end: number }[] = [];
  const squeezedBy = new Set<string>();

  for (const block of sorted) {
    if (remaining <= 1e-6) break;
    if (block.end <= cursor) continue;

    if (block.start > cursor) {
      const gap = block.start - cursor;
      const take = Math.min(gap, remaining);
      segments.push({ start: cursor, end: cursor + take });
      cursor += take;
      remaining -= take;
    }

    if (remaining > 1e-6 && block.start <= cursor && block.end > cursor) {
      if (block.isInterrupt) {
        squeezedBy.add(block.taskId);
      }
      cursor = block.end;
    }
  }

  if (remaining > 1e-6) {
    segments.push({ start: cursor, end: cursor + remaining });
    cursor += remaining;
  }

  const firstStart = segments.length > 0 ? segments[0].start : earliestStart;
  const lastEnd = segments.length > 0 ? segments[segments.length - 1].end : earliestStart + duration;

  return {
    start: firstStart,
    end: lastEnd,
    segments,
    squeezedByIds: Array.from(squeezedBy),
  };
}

/**
 * 纯函数多米诺排期与关键路径（CPM）算法：
 * 1. 对 DAG 做 Kahn 拓扑排序（带环检测）
 * 2. 优先锁定 adhoc_interrupt 突发插单块到对应负责人的时间轨
 * 3. 按拓扑序为普通任务计算最早开始时间（DAG 前置约束 + 显式手动起点约束）并执行多米诺挤压
 * 4. 反向传播计算 Latest Start / Latest Finish / Slack，识别关键路径（Slack == 0）
 * 5. 聚合每位负责人每日负载热力数据（DailyLoadBucket）
 */
export function computeSchedule(
  tasks: Task[],
  options: ComputeScheduleOptions = {},
): ScheduleResult {
  const dailyCapacity = options.dailyCapacityHours ?? 8;
  const integrationBufferHours = options.integrationBufferHours ?? 4;

  // 默认基线时间：优先用 options.baselineStartAt，否则取所有任务中最早的 startAt，否则当天 09:00 UTC
  const minExplicitStart = tasks
    .map((t) => t.startAt)
    .filter((v): v is number => typeof v === "number")
    .sort((a, b) => a - b)[0];

  const todayNineAm = (() => {
    const d = new Date();
    d.setUTCHours(9, 0, 0, 0);
    return d.getTime();
  })();

  const baselineStartAt = options.baselineStartAt ?? minExplicitStart ?? todayNineAm;

  if (tasks.length === 0) {
    return {
      baselineStartAt,
      projectEndAt: baselineStartAt,
      totalDurationHours: 0,
      integrationBufferHours,
      criticalPathIds: [],
      scheduledTasks: [],
      assigneeDailyLoad: [],
      hasCycle: false,
      cycleTaskIds: [],
    };
  }

  const taskMap = new Map(tasks.map((t) => [t.id, t]));

  // 1. Kahn 拓扑排序（过滤不存在的脏依赖）
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();
  const validDeps = new Map<string, string[]>();

  for (const t of tasks) {
    const deps = t.deps.filter((depId) => depId !== t.id && taskMap.has(depId));
    validDeps.set(t.id, deps);
    inDegree.set(t.id, deps.length);
    for (const depId of deps) {
      const list = dependents.get(depId) ?? [];
      list.push(t.id);
      dependents.set(depId, list);
    }
  }

  const queue: string[] = [];
  for (const t of tasks) {
    if ((inDegree.get(t.id) ?? 0) === 0) {
      queue.push(t.id);
    }
  }
  // 保持稳定顺序：优先 contract，再按显式 startAt 升序
  queue.sort((a, b) => {
    const ta = taskMap.get(a)!;
    const tb = taskMap.get(b)!;
    if (ta.kind === "contract" && tb.kind !== "contract") return -1;
    if (tb.kind === "contract" && ta.kind !== "contract") return 1;
    return (ta.startAt ?? Number.MAX_SAFE_INTEGER) - (tb.startAt ?? Number.MAX_SAFE_INTEGER);
  });

  const topoOrder: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    topoOrder.push(id);
    for (const nextId of dependents.get(id) ?? []) {
      const nextDeg = (inDegree.get(nextId) ?? 1) - 1;
      inDegree.set(nextId, nextDeg);
      if (nextDeg === 0) {
        queue.push(nextId);
      }
    }
  }

  const hasCycle = topoOrder.length < tasks.length;
  const cycleTaskIds = hasCycle
    ? tasks.filter((t) => !topoOrder.includes(t.id)).map((t) => t.id)
    : [];
  const fullOrder = [...topoOrder, ...cycleTaskIds];

  // 2. 预锁定所有 adhoc_interrupt 突发插单块
  const assigneeBusy = new Map<string, BusyBlock[]>();
  const computedWork = new Map<
    string,
    {
      es: number;
      ef: number;
      segments: { start: number; end: number }[];
      squeezedByIds: string[];
    }
  >();

  for (const t of tasks) {
    if (t.kind !== "adhoc_interrupt") continue;
    const desiredStart =
      t.startAt !== null
        ? timestampToWorkHours(baselineStartAt, t.startAt, dailyCapacity)
        : 0;
    const end = desiredStart + t.estimateHours;
    computedWork.set(t.id, {
      es: desiredStart,
      ef: end,
      segments: [{ start: desiredStart, end }],
      squeezedByIds: [],
    });

    if (t.assignee) {
      const blocks = assigneeBusy.get(t.assignee) ?? [];
      blocks.push({
        start: desiredStart,
        end,
        taskId: t.id,
        isInterrupt: true,
      });
      assigneeBusy.set(t.assignee, blocks);
    }
  }

  // 3. 正向排期 + 负责人时间轨冲突消解 & 突发块物理挤压
  for (const id of fullOrder) {
    const task = taskMap.get(id)!;
    if (task.kind === "adhoc_interrupt") continue;

    const deps = validDeps.get(id) ?? [];
    let earliestStart = 0;
    for (const depId of deps) {
      const depResult = computedWork.get(depId);
      if (depResult) {
        earliestStart = Math.max(earliestStart, depResult.ef);
      }
    }

    // 若用户显式拖后了起点，尊重最早不早于手动起点
    if (task.startAt !== null) {
      const explicitHours = timestampToWorkHours(baselineStartAt, task.startAt, dailyCapacity);
      earliestStart = Math.max(earliestStart, explicitHours);
    }

    if (task.assignee) {
      const blocks = assigneeBusy.get(task.assignee) ?? [];
      const alloc = allocateWithInterrupts(earliestStart, task.estimateHours, blocks);
      computedWork.set(id, {
        es: alloc.start,
        ef: alloc.end,
        segments: alloc.segments,
        squeezedByIds: alloc.squeezedByIds,
      });
      for (const seg of alloc.segments) {
        blocks.push({
          start: seg.start,
          end: seg.end,
          taskId: id,
          isInterrupt: false,
        });
      }
      assigneeBusy.set(task.assignee, blocks);
    } else {
      const end = earliestStart + task.estimateHours;
      computedWork.set(id, {
        es: earliestStart,
        ef: end,
        segments: [{ start: earliestStart, end }],
        squeezedByIds: [],
      });
    }
  }

  // 4. 反向传播计算 CPM（Latest Start / Latest Finish / Slack）
  let projectFinishHours = 0;
  for (const r of computedWork.values()) {
    projectFinishHours = Math.max(projectFinishHours, r.ef);
  }

  const latestStart = new Map<string, number>();
  const latestFinish = new Map<string, number>();

  for (let i = fullOrder.length - 1; i >= 0; i--) {
    const id = fullOrder[i];
    const work = computedWork.get(id)!;
    const nextIds = dependents.get(id) ?? [];

    let lf = projectFinishHours;
    if (nextIds.length > 0) {
      lf = Math.min(
        ...nextIds.map((nextId) => latestStart.get(nextId) ?? projectFinishHours),
      );
    }
    const span = Math.max(work.ef - work.es, 0);
    const ls = lf - span;
    latestFinish.set(id, lf);
    latestStart.set(id, ls);
  }

  // 5. 组装 ScheduledTask
  const scheduledTasks: ScheduledTask[] = tasks.map((task) => {
    const work = computedWork.get(task.id)!;
    const ls = latestStart.get(task.id) ?? work.es;
    const lf = latestFinish.get(task.id) ?? work.ef;
    const slackHours = Math.max(0, Number((lf - work.ef).toFixed(2)));
    const isCritical = slackHours <= 0.05 && task.kind !== "adhoc_interrupt";

    const segments: TaskSegment[] = work.segments.map((seg) => ({
      startAt: workHoursToTimestamp(baselineStartAt, seg.start, dailyCapacity),
      endAt: workHoursToTimestamp(baselineStartAt, seg.end, dailyCapacity),
      hours: Number((seg.end - seg.start).toFixed(2)),
    }));

    return {
      ...task,
      computedStartAt: workHoursToTimestamp(baselineStartAt, work.es, dailyCapacity),
      computedEndAt: workHoursToTimestamp(baselineStartAt, work.ef, dailyCapacity),
      earliestStartHours: Number(work.es.toFixed(2)),
      earliestFinishHours: Number(work.ef.toFixed(2)),
      latestStartHours: Number(ls.toFixed(2)),
      latestFinishHours: Number(lf.toFixed(2)),
      slackHours,
      isCritical,
      wasSqueezedByInterrupt: work.squeezedByIds.length > 0,
      squeezedByIds: work.squeezedByIds,
      segments,
    };
  });

  const criticalPathIds = scheduledTasks
    .filter((t) => t.isCritical)
    .sort((a, b) => a.earliestStartHours - b.earliestStartHours)
    .map((t) => t.id);

  // 6. 统计每位负责人每日负载热力条
  const totalDays = Math.max(1, Math.ceil((projectFinishHours + integrationBufferHours) / dailyCapacity));
  const assignees = Array.from(
    new Set(tasks.map((t) => t.assignee).filter((a): a is string => Boolean(a))),
  ).sort();

  const assigneeDailyLoad: DailyLoadBucket[] = [];
  for (const assignee of assignees) {
    const blocks = assigneeBusy.get(assignee) ?? [];
    for (let day = 0; day < totalDays; day++) {
      const dayStartH = day * dailyCapacity;
      const dayEndH = (day + 1) * dailyCapacity;
      let allocated = 0;
      let hasInterrupt = false;

      for (const b of blocks) {
        const overlapStart = Math.max(b.start, dayStartH);
        const overlapEnd = Math.min(b.end, dayEndH);
        if (overlapEnd > overlapStart) {
          allocated += overlapEnd - overlapStart;
          if (b.isInterrupt) hasInterrupt = true;
        }
      }

      const dayStartAt = workHoursToTimestamp(baselineStartAt, dayStartH, dailyCapacity);
      const utilization = Number((allocated / dailyCapacity).toFixed(2));
      assigneeDailyLoad.push({
        assignee,
        dayIndex: day,
        dayLabel: `D${day + 1}`,
        dayStartAt,
        allocatedHours: Number(allocated.toFixed(2)),
        capacityHours: dailyCapacity,
        utilization,
        hasInterrupt,
        isOverloaded: utilization > 1.0,
      });
    }
  }

  return {
    baselineStartAt,
    projectEndAt: workHoursToTimestamp(baselineStartAt, projectFinishHours, dailyCapacity),
    totalDurationHours: Number(projectFinishHours.toFixed(2)),
    integrationBufferHours,
    criticalPathIds,
    scheduledTasks,
    assigneeDailyLoad,
    hasCycle,
    cycleTaskIds,
  };
}
