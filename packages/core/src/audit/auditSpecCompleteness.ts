import { deriveEngineeringBlueprint, type FeatureSpec } from "../schema/spec.js";

export type AuditEditorSection =
  | "trigger"
  | "nodes"
  | "constraints"
  | "downstream"
  | "invariants"
  | "questions";

export interface SpecAuditItem {
  id: string;
  title: string;
  status: "pass" | "warning" | "missing";
  weight: number;
  earned: number;
  detail: string;
  suggestion?: string;
  editorSection: AuditEditorSection;
}

export interface SpecCompletenessReport {
  score: number;
  grade: "ready" | "needs_polish" | "incomplete";
  gradeLabel: string;
  passedCount: number;
  totalCount: number;
  openQuestionCount: number;
  items: SpecAuditItem[];
}

export interface DerivedVerificationTemplate {
  scenarioCode: string;
  title: string;
  expectation: string;
  targetEnv: string;
}

/**
 * 确定性 8 维「需求工程就绪度体检」引擎。
 * 帮助产品、研发与 Coding Agent 在评审和开工前 1 秒识别需求盲区与歧义。
 */
export function auditSpecCompleteness(spec: FeatureSpec): SpecCompletenessReport {
  const bp = deriveEngineeringBlueprint(spec);
  const items: SpecAuditItem[] = [];

  // 1. Trigger & Initial Payload (15)
  const hasEntry = Boolean(spec.trigger.entryPoint?.trim() && spec.trigger.actor?.trim());
  const payloadKeys = Object.keys(spec.trigger.initialPayload ?? {});
  const hasPayloadOrDataIn =
    payloadKeys.length > 0 || bp.interactions.some((ix) => ix.dataIn.length > 0);
  if (hasEntry && hasPayloadOrDataIn) {
    items.push({
      id: "trigger_io",
      title: "上游触发与入参定义",
      status: "pass",
      weight: 15,
      earned: 15,
      detail: `已明确入口 ${spec.trigger.entryPoint}（${spec.trigger.actor}）及入参字段`,
      editorSection: "trigger",
    });
  } else if (hasEntry) {
    items.push({
      id: "trigger_io",
      title: "上游触发与入参定义",
      status: "warning",
      weight: 15,
      earned: 9,
      detail: `已填写入口 ${spec.trigger.entryPoint}，但缺少初始入参载荷示例`,
      suggestion: "补充 initialPayload 字段示例，避免前后端联调字段名扯皮",
      editorSection: "trigger",
    });
  } else {
    items.push({
      id: "trigger_io",
      title: "上游触发与入参定义",
      status: "missing",
      weight: 15,
      earned: 0,
      detail: "缺少明确的触发入口或发起方说明",
      suggestion: "填清接口路径（如 POST /api/v1/...）、事件名或定时 Cron",
      editorSection: "trigger",
    });
  }

  // 2. Execution Flow & Summary (15)
  const happyNodes = spec.nodes.filter((n) => n.nodeType !== "fallback");
  const hasSummary = (spec.summary ?? "").trim().length >= 8;
  if (happyNodes.length >= 2 && spec.edges.length >= 1 && hasSummary) {
    items.push({
      id: "happy_flow",
      title: "主流程链路与节点职责",
      status: "pass",
      weight: 15,
      earned: 15,
      detail: `已拆解 ${happyNodes.length} 个主流程节点与 ${spec.edges.length} 条流转路径`,
      editorSection: "nodes",
    });
  } else if (happyNodes.length >= 2) {
    items.push({
      id: "happy_flow",
      title: "主流程链路与节点职责",
      status: "warning",
      weight: 15,
      earned: 10,
      detail: `已有 ${happyNodes.length} 个节点，但摘要或连线关系尚简略`,
      suggestion: "补全一句话业务目标摘要与节点流转说明",
      editorSection: "nodes",
    });
  } else {
    items.push({
      id: "happy_flow",
      title: "主流程链路与节点职责",
      status: "missing",
      weight: 15,
      earned: 4,
      detail: "主流程节点不足 2 个，无法说清跨环节处理链路",
      suggestion: "至少拆出「入口 → 核心处理 → 下游落点」3 步节点",
      editorSection: "nodes",
    });
  }

  // 3. Constraints & Error Codes (15)
  const hasConstraints = spec.constraints.length > 0;
  const hasErrorCodes =
    spec.constraints.some((c) => Boolean(c.errorCode?.trim())) ||
    bp.apiContracts.some((api) => api.errorContracts.length > 0);
  if (hasConstraints && hasErrorCodes) {
    items.push({
      id: "constraints_errors",
      title: "业务约束与错误码契约",
      status: "pass",
      weight: 15,
      earned: 15,
      detail: `已定义 ${spec.constraints.length} 项业务约束并明确拦截错误码`,
      editorSection: "constraints",
    });
  } else if (hasConstraints) {
    items.push({
      id: "constraints_errors",
      title: "业务约束与错误码契约",
      status: "warning",
      weight: 15,
      earned: 9,
      detail: `已定义 ${spec.constraints.length} 项约束，但未写明返回错误码（如 403/409/429）`,
      suggestion: "为每项约束补齐业务错误码与前端提示行为",
      editorSection: "constraints",
    });
  } else {
    items.push({
      id: "constraints_errors",
      title: "业务约束与错误码契约",
      status: "missing",
      weight: 15,
      earned: 0,
      detail: "尚未定义鉴权、幂等、并发锁、限流或参数校验约束",
      suggestion: "至少补充 1 条核心前置校验或幂等/权限卡点",
      editorSection: "constraints",
    });
  }

  // 4. Fallback & Failure Compensation (15)
  const hasFallbackNode = spec.nodes.some((n) => n.nodeType === "fallback");
  const hasFallbackEdge = spec.edges.some((e) => e.branch === "fallback");
  const hasFailureHandling = bp.interactions.some((ix) => Boolean(ix.failureHandling?.trim()));
  if ((hasFallbackNode || hasFallbackEdge) && (hasFailureHandling || spec.constraints.some((c) => Boolean(c.fallbackBehavior?.trim())))) {
    items.push({
      id: "fallback_recovery",
      title: "异常兜底与失败补偿策略",
      status: "pass",
      weight: 15,
      earned: 15,
      detail: "已明确异常拦截分支与超时/失败回滚降级策略",
      editorSection: "constraints",
    });
  } else if (hasFallbackNode || hasFallbackEdge || hasFailureHandling) {
    items.push({
      id: "fallback_recovery",
      title: "异常兜底与失败补偿策略",
      status: "warning",
      weight: 15,
      earned: 8,
      detail: "已有部分异常描述，但缺少清晰的回滚/降级或前端兜底说明",
      suggestion: "补充下游超时或校验失败后的回滚逻辑与用户可见提示",
      editorSection: "constraints",
    });
  } else {
    items.push({
      id: "fallback_recovery",
      title: "异常兜底与失败补偿策略",
      status: "missing",
      weight: 15,
      earned: 0,
      detail: "仅描述了正常路径，缺少异常兜底与失败回滚分支",
      suggestion: "增加至少 1 个异常兜底节点或为约束补充 fallbackBehavior",
      editorSection: "constraints",
    });
  }

  // 5. Downstream Targets & Storage (10)
  const hasDownstream = spec.downstream.length > 0 || bp.storageContracts.length > 0;
  if (hasDownstream) {
    items.push({
      id: "downstream_data",
      title: "下游数据落点与联动",
      status: "pass",
      weight: 10,
      earned: 10,
      detail: `已明确 ${Math.max(spec.downstream.length, bp.storageContracts.length)} 处库表 / MQ / 下游联动落点`,
      editorSection: "downstream",
    });
  } else {
    items.push({
      id: "downstream_data",
      title: "下游数据落点与联动",
      status: "missing",
      weight: 10,
      earned: 0,
      detail: "未说明数据写入哪张表、发送哪个 MQ 或刷新哪个界面",
      suggestion: "在「下游落点」中补全数据库表、消息队列或界面联动目标",
      editorSection: "downstream",
    });
  }

  // 6. Invariants & Out of Scope (10)
  const hasInvariants = spec.invariants.length > 0;
  const hasOutOfScope = spec.outOfScope.filter((s) => s.trim().length > 0).length > 0;
  if (hasInvariants && hasOutOfScope) {
    items.push({
      id: "invariants_boundary",
      title: "核心不变量与不做边界",
      status: "pass",
      weight: 10,
      earned: 10,
      detail: `已锁死 ${spec.invariants.length} 条业务红线与 ${spec.outOfScope.length} 条不做边界`,
      editorSection: "invariants",
    });
  } else if (hasInvariants || hasOutOfScope) {
    items.push({
      id: "invariants_boundary",
      title: "核心不变量与不做边界",
      status: "warning",
      weight: 10,
      earned: 5,
      detail: hasInvariants
        ? "已写不变量，但缺少「本期明确不做 (Out of Scope)」防蔓延边界"
        : "已写不做边界，但缺少「绝不能违反的核心不变量 (Invariants)」",
      suggestion: "同时明确业务红线与本期不做事项，避免开发期需求蔓延",
      editorSection: "invariants",
    });
  } else {
    items.push({
      id: "invariants_boundary",
      title: "核心不变量与不做边界",
      status: "missing",
      weight: 10,
      earned: 0,
      detail: "未定义核心业务不变量，也未划定本期不做范围",
      suggestion: "写出 1–2 条绝不能破的红线（如防超卖/防重发）和本期不做项",
      editorSection: "invariants",
    });
  }

  // 7. Scenario Matrix & Acceptance Clarity (10)
  const hasEdgeScenario = bp.scenarios.some((s) => s.category !== "happy");
  const hasUiAndDataOutcome = bp.scenarios.every(
    (s) => Boolean(s.expectedOutcome?.trim()) && Boolean(s.uiReaction?.trim()),
  );
  if (bp.scenarios.length >= 2 && hasEdgeScenario && hasUiAndDataOutcome) {
    items.push({
      id: "scenarios_acceptance",
      title: "场景矩阵与端到端验收预期",
      status: "pass",
      weight: 10,
      earned: 10,
      detail: `已覆盖 ${bp.scenarios.length} 个场景（含异常/边界），且明确 UI 与数据终态`,
      editorSection: "constraints",
    });
  } else if (bp.scenarios.length >= 1) {
    items.push({
      id: "scenarios_acceptance",
      title: "场景矩阵与端到端验收预期",
      status: "warning",
      weight: 10,
      earned: 5,
      detail: `当前仅推导 ${bp.scenarios.length} 个场景，缺少边界/异常场景的验收预期`,
      suggestion: "补充异常分支或约束错误码后，蓝图将自动生成多场景验收矩阵",
      editorSection: "constraints",
    });
  } else {
    items.push({
      id: "scenarios_acceptance",
      title: "场景矩阵与端到端验收预期",
      status: "missing",
      weight: 10,
      earned: 0,
      detail: "尚未形成可验收的场景矩阵",
      suggestion: "完善主流程与约束后即可生成可测试的 Given/When/Then 场景",
      editorSection: "nodes",
    });
  }

  // 8. Open Questions / Unresolved Decisions (10)
  const questions = spec.openQuestions ?? [];
  const unresolved = questions.filter((q) => q.status === "open");
  if (unresolved.length === 0) {
    items.push({
      id: "open_questions",
      title: "待拍板问题清零",
      status: "pass",
      weight: 10,
      earned: 10,
      detail:
        questions.length > 0
          ? `全部 ${questions.length} 条关键决策已拍板归档`
          : "无阻塞性未决分歧",
      editorSection: "questions",
    });
  } else {
    items.push({
      id: "open_questions",
      title: "待拍板问题清零",
      status: "warning",
      weight: 10,
      earned: Math.max(0, 10 - unresolved.length * 4),
      detail: `尚有 ${unresolved.length} 条待拍板问题未关闭，存在返工风险`,
      suggestion: `优先拍板：「${unresolved[0].question.slice(0, 28)}」`,
      editorSection: "questions",
    });
  }

  const score = Math.min(
    100,
    Math.max(
      0,
      items.reduce((sum, it) => sum + it.earned, 0),
    ),
  );
  const passedCount = items.filter((i) => i.status === "pass").length;
  const grade: SpecCompletenessReport["grade"] =
    score >= 85 && unresolved.length === 0
      ? "ready"
      : score >= 60
        ? "needs_polish"
        : "incomplete";
  const gradeLabel =
    grade === "ready"
      ? "可直接开工"
      : grade === "needs_polish"
        ? "建议补全后再评审"
        : "关键信息缺失";

  return {
    score,
    grade,
    gradeLabel,
    passedCount,
    totalCount: items.length,
    openQuestionCount: unresolved.length,
    items,
  };
}

/**
 * 将工程蓝图中的场景矩阵批量转化为标准 Given / When / Then 验证点模板，
 * 彻底打通「需求描述 -> 蓝图场景 -> 自动化验证」闭环。
 */
export function deriveVerificationsFromBlueprint(
  spec: FeatureSpec,
  defaultEnv = "staging",
): DerivedVerificationTemplate[] {
  const bp = deriveEngineeringBlueprint(spec);
  return bp.scenarios.map((sc) => {
    const parts: string[] = [];
    if (sc.preconditions.length > 0) {
      parts.push(`Given: ${sc.preconditions.join("；")}`);
    }
    parts.push(`When: ${sc.triggerInput}`);
    const statusTag = sc.expectedHttpStatus
      ? `HTTP ${sc.expectedHttpStatus}`
      : sc.expectedErrorCode
        ? sc.expectedErrorCode
        : "";
    parts.push(`Then: ${statusTag ? `[${statusTag}] ` : ""}${sc.expectedOutcome}`);
    if (sc.uiReaction) {
      parts.push(`UI 反馈: ${sc.uiReaction}`);
    }
    if (sc.dataFinalState.length > 0) {
      parts.push(`数据终态: ${sc.dataFinalState.join(" | ")}`);
    }
    return {
      scenarioCode: sc.code,
      title: `[${sc.code}] ${sc.name}`,
      expectation: parts.join(" · "),
      targetEnv: defaultEnv,
    };
  });
}
