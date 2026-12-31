import {
  buildDefaultPlaybackSteps,
  FeatureSpecSchema,
  type DownstreamTarget,
  type FeatureSpec,
  type Invariant,
  type SpecConstraint,
  type SpecEdge,
  type SpecNode,
} from "../schema/spec.js";

export interface GenerateSpecOptions {
  prompt: string;
  titleHint?: string;
  knownEntities?: { type: string; name: string }[];
}

export interface GeneratedSpecResult {
  title: string;
  spec: FeatureSpec;
  engine: "llm" | "local-synthesizer";
  model?: string;
}

function inferTitle(prompt: string, titleHint?: string): string {
  if (titleHint && titleHint.trim().length > 0) return titleHint.trim();
  const firstClause = prompt
    .replace(/\s+/g, " ")
    .split(/[。！？\n;；，,]/)[0]
    ?.trim();
  if (!firstClause) return "新建业务功能需求";
  return firstClause.length > 26 ? `${firstClause.slice(0, 26)}…` : firstClause;
}

function pickEntity(
  known: { type: string; name: string }[] | undefined,
  type: string,
  fallback: string,
): string {
  const found = known?.find((e) => e.type === type);
  return found?.name ?? fallback;
}

/**
 * 零配置离线/兜底自然语言 -> 6 维结构化 Spec 合成器。
 * 从自然语言描述中提取触发入口、约束安检门（限流/幂等/分布式锁/权限/SLA）、异常兜底分支、
 * 核心业务服务、下游落点（DB/MQ/Webhook/UI）及不变量，保证 100% 通过 FeatureSpecSchema 校验。
 */
export function synthesizeSpecFromNaturalLanguage(
  options: GenerateSpecOptions,
): GeneratedSpecResult {
  const prompt = options.prompt.trim();
  const lower = prompt.toLowerCase();
  const title = inferTitle(prompt, options.titleHint);

  const isCron = /定时|调度|cron|扫描|每分钟|每小时|超时自动/.test(prompt);
  const isWebhook = /回调|webhook|通知回调|三方通知/.test(lower);
  const hasAuth = /权限|鉴权|登录|rbac|token|jwt|角色|校验/.test(lower);
  const hasIdempotency = /幂等|防重|重复提交|重放|去重/.test(lower);
  const hasRateLimit = /限流|秒杀|抢购|高并发|熔断|降级|qps/.test(lower);
  const hasLock = /锁|超卖|库存|并发|扣减|余额|账本|原子/.test(lower);
  const hasMq = /mq|kafka|消息队列|异步|广播|事件|通知物流|邮件|短信/.test(lower);
  const hasDb = /库|表|mysql|postgres|sqlite|订单|流水|落盘|持久化|记录/.test(lower);
  const hasWebhookOut = /webhook|推送|回调下游|企微|飞书|钉钉/.test(lower);

  const apiMatch = prompt.match(/(GET|POST|PUT|PATCH|DELETE)\s+\/[A-Za-z0-9_/:.-]+/i);
  const entryPoint = apiMatch
    ? apiMatch[0].toUpperCase()
    : isCron
      ? "CRON */1 * * * * · timeout-scanner"
      : isWebhook
        ? "POST /webhooks/provider/callback"
        : "POST /api/v1/business/execute";

  const triggerKind = isCron ? "cron" : isWebhook ? "webhook" : "api";
  const triggerActor = isCron
    ? "分布式定时调度器"
    : isWebhook
      ? "第三方支付/外部平台回调"
      : "Web / 移动端客户端";

  const gatewayRef = pickEntity(options.knownEntities, "service", "api-gateway");
  const coreServiceRef = pickEntity(options.knownEntities, "service", "core-domain-service");
  const tableRef = pickEntity(options.knownEntities, "table", "business_records");

  const nodes: SpecNode[] = [];
  const edges: SpecEdge[] = [];
  const constraints: SpecConstraint[] = [];
  const downstream: DownstreamTarget[] = [];
  const invariants: Invariant[] = [];

  // 1. Trigger Node
  nodes.push({
    id: "n_trigger",
    label: isCron ? "定时扫描触发器" : isWebhook ? "三方回调接入入口" : "业务网关入口",
    nodeType: "trigger",
    serviceRef: gatewayRef,
    roleHint: isCron ? "backend" : "frontend",
    summary: `接收 ${entryPoint} 请求并注入全链路 traceId 与基础上下文`,
    payloadSnapshot: {
      requestId: "req_9012a",
      actor: triggerActor,
      timestamp: "2026-05-04T09:00:00Z",
    },
    payloadDiff: [
      { field: "traceId", op: "add", after: "tr_auto_01", note: "入口注入链路追踪标识" },
      { field: "idempotencyKey", op: "add", after: "idem_8821", note: "用于下游防重控制" },
    ],
    estimatedHours: 3,
  });

  let prevHappyNodeId = "n_trigger";

  // 2. Security / Rate Limit / Idempotency Gate
  if (hasAuth || hasIdempotency || hasRateLimit || !hasLock) {
    const gateId = "n_gate_guard";
    const fbId = "n_fb_guard";
    const fbEdgeId = "e_fb_guard";
    const gateLabel = hasRateLimit
      ? "限流与幂等安检门"
      : hasIdempotency
        ? "幂等防重与参数校验门"
        : "权限鉴权与参数校验门";
    const errCode = hasRateLimit
      ? "RATE_LIMITED (429)"
      : hasIdempotency
        ? "DUPLICATE_REQUEST (409)"
        : "FORBIDDEN_OR_INVALID (403)";

    nodes.push({
      id: gateId,
      label: gateLabel,
      nodeType: "gate",
      serviceRef: gatewayRef,
      roleHint: "backend",
      summary: "执行入口规则拦截，校验权限、幂等键与频率阈值，防止非法或重放流量击穿核心服务",
      payloadSnapshot: {
        verified: true,
        idempotencyLock: "ACQUIRED",
      },
      payloadDiff: [
        { field: "authVerified", op: "add", after: true },
        { field: "idempotencyLock", op: "add", after: "ACQUIRED(TTL=30s)" },
      ],
      estimatedHours: 4,
    });

    nodes.push({
      id: fbId,
      label: `${errCode.split(" ")[0]} 快速拦截兜底`,
      nodeType: "fallback",
      serviceRef: gatewayRef,
      roleHint: "frontend",
      summary: "拦截不满足前置约束的请求，返回明确错误码与重试建议，保护下游稳定",
      payloadSnapshot: { rejected: true, errorCode: errCode },
      payloadDiff: [{ field: "errorCode", op: "add", after: errCode }],
    });

    edges.push({
      id: "e_to_guard",
      source: prevHappyNodeId,
      target: gateId,
      branch: "happy",
      label: "进入入口安检门",
      capsuleLabel: "+traceId",
      payloadDiff: [{ field: "traceId", op: "add", after: "tr_auto_01" }],
    });

    edges.push({
      id: fbEdgeId,
      source: gateId,
      target: fbId,
      branch: "fallback",
      label: "触发约束拦截",
      capsuleLabel: errCode,
      condition: hasRateLimit ? "qps > threshold" : "auth_failed || duplicate_key",
      payloadDiff: [{ field: "errorCode", op: "add", after: errCode }],
    });

    constraints.push({
      id: "c_guard",
      targetType: "node",
      targetId: gateId,
      kind: hasRateLimit ? "rate_limit" : hasIdempotency ? "idempotency" : "auth",
      label: gateLabel,
      rule: "严格执行前置校验与幂等拦截，异常请求必须在边缘层 10ms 内快速失败",
      errorCode: errCode,
      fallbackBehavior: "阻断进入核心事务层并返回结构化错误码",
      fallbackEdgeId: fbEdgeId,
      slaMs: 10,
    });

    prevHappyNodeId = gateId;
  }

  // 3. Concurrency Lock / Atomic Inventory Gate if relevant
  if (hasLock) {
    const lockId = "n_gate_lock";
    const fbLockId = "n_fb_lock";
    const fbLockEdgeId = "e_fb_lock";

    nodes.push({
      id: lockId,
      label: "分布式并发锁与原子校验门",
      nodeType: "gate",
      serviceRef: "redis-cluster",
      roleHint: "backend",
      summary: "通过分布式锁 / Lua 原子脚本校验余量或资源状态，杜绝并发竞态与脏写",
      payloadSnapshot: {
        resourceAvailable: true,
        lockToken: "lk_7782",
      },
      payloadDiff: [
        { field: "availableQuota", op: "modify", before: 10, after: 9, note: "原子扣减" },
        { field: "lockToken", op: "add", after: "lk_7782" },
      ],
      stateTransition: {
        entity: "ResourceState",
        from: "AVAILABLE",
        to: "LOCKED",
      },
      estimatedHours: 6,
    });

    nodes.push({
      id: fbLockId,
      label: "409 资源不足 / 并发冲突回滚",
      nodeType: "fallback",
      serviceRef: coreServiceRef,
      roleHint: "backend",
      summary: "库存/余额不足或锁竞争超时，立即释放临时占用并返回友好提示",
      payloadSnapshot: { httpStatus: 409, errorCode: "CONFLICT_OR_INSUFFICIENT" },
      payloadDiff: [{ field: "httpStatus", op: "add", after: 409 }],
    });

    edges.push({
      id: "e_to_lock",
      source: prevHappyNodeId,
      target: lockId,
      branch: "happy",
      label: "申请并发锁与资源校验",
      capsuleLabel: "LOCK CHECK",
      payloadDiff: [{ field: "lockToken", op: "add", after: "lk_7782" }],
    });

    edges.push({
      id: fbLockEdgeId,
      source: lockId,
      target: fbLockId,
      branch: "fallback",
      label: "资源不足或锁超时",
      capsuleLabel: "409 ROLLBACK",
      condition: "quota <= 0 || lock_timeout",
      payloadDiff: [{ field: "httpStatus", op: "add", after: 409 }],
    });

    constraints.push({
      id: "c_lock",
      targetType: "node",
      targetId: lockId,
      kind: "lock",
      label: "原子并发锁（防超卖/防双扣）",
      rule: "单条原子操作内完成余额/状态校验与扣减，禁止应用层先查后写",
      errorCode: "CONFLICT_OR_INSUFFICIENT (409)",
      fallbackBehavior: "快速回滚并释放锁，通知前端刷新最新状态",
      fallbackEdgeId: fbLockEdgeId,
      slaMs: 20,
    });

    invariants.push({
      id: "inv_no_negative",
      statement: "核心资源余量在任意并发压力下严禁扣减为负数，确保强一致",
      severity: "must",
    });

    prevHappyNodeId = lockId;
  }

  // 4. Core Domain Transform Service
  const svcId = "n_service_core";
  nodes.push({
    id: svcId,
    label: "核心业务处理与状态跃迁",
    nodeType: "service",
    serviceRef: coreServiceRef,
    roleHint: "backend",
    summary: `围绕「${title}」执行核心领域计算、生成业务凭证并推进状态机`,
    payloadSnapshot: {
      recordId: "rec_55019",
      status: "COMPLETED",
    },
    payloadDiff: [
      { field: "recordId", op: "add", after: "rec_55019" },
      { field: "status", op: "modify", before: "PENDING", after: "COMPLETED" },
    ],
    stateTransition: {
      entity: "DomainRecord",
      from: "PENDING",
      to: "COMPLETED",
    },
    estimatedHours: 6,
  });

  edges.push({
    id: "e_to_core",
    source: prevHappyNodeId,
    target: svcId,
    branch: "happy",
    label: "执行领域状态变更",
    capsuleLabel: "PENDING→COMPLETED",
    payloadDiff: [{ field: "status", op: "modify", before: "PENDING", after: "COMPLETED" }],
  });

  // 5. Downstream Persistence & Events
  const downId = "n_downstream";
  nodes.push({
    id: downId,
    label: hasMq ? "事务落库 & 异步消息广播" : "数据持久化与视图回写",
    nodeType: "downstream",
    serviceRef: tableRef,
    roleHint: "backend",
    summary: hasMq
      ? "本地事务表持久化主记录并可靠投递 MQ 事件通知下游系统"
      : "写入核心数据库表并返回最新状态供前端视图更新",
    payloadSnapshot: {
      table: tableRef,
      persisted: true,
      ...(hasMq ? { mqTopic: "domain.events" } : {}),
    },
    payloadDiff: [
      { field: "persisted", op: "add", after: true },
      ...(hasMq ? [{ field: "mqPublished", op: "add" as const, after: true }] : []),
    ],
    estimatedHours: 4,
  });

  edges.push({
    id: "e_to_down",
    source: svcId,
    target: downId,
    branch: "happy",
    label: hasMq ? "写入流水并异步通知下游" : "持久化写入并响应客户端",
    capsuleLabel: "COMMIT + OUTBOX",
    payloadDiff: [{ field: "persisted", op: "add", after: true }],
  });

  if (hasDb || true) {
    downstream.push({
      id: "d_db",
      kind: "db_table",
      target: tableRef,
      operation: "写入核心业务记录与审计状态流水",
      nodeId: downId,
    });
  }
  if (hasMq) {
    downstream.push({
      id: "d_mq",
      kind: "mq_topic",
      target: "mq://domain.state.changed",
      operation: "广播异步领域事件供下游服务订阅消费",
      nodeId: downId,
    });
  }
  if (hasWebhookOut) {
    downstream.push({
      id: "d_wh",
      kind: "webhook",
      target: "downstream.callback.webhook",
      operation: "推送状态变更通知至外部订阅方",
      nodeId: downId,
    });
  }
  downstream.push({
    id: "d_ui",
    kind: "ui_view",
    target: "客户端操作结果与状态视图",
    operation: "展示执行结果及异常降级提示",
    nodeId: "n_trigger",
  });

  invariants.push({
    id: "inv_idem",
    statement: "同一业务幂等键重复触发不得造成重复扣减或脏数据双写",
    severity: "must",
  });
  invariants.push({
    id: "inv_compat",
    statement: "向后兼容现有线上接口协议，不破坏既有调用方字段解析",
    severity: "should",
  });

  const draftSpec: FeatureSpec = {
    version: "1.0",
    summary: prompt,
    trigger: {
      actor: triggerActor,
      kind: triggerKind,
      entryPoint,
      initialPayload: { requestId: "req_9012a", idempotencyKey: "idem_8821" },
      description: prompt,
    },
    dataEntities: [
      {
        name: "ExecutionContext",
        fields: [
          { name: "requestId", type: "string", required: true },
          { name: "idempotencyKey", type: "string", required: true },
          { name: "status", type: "string", required: true },
        ],
      },
    ],
    nodes,
    edges,
    constraints,
    downstream,
    invariants,
    outOfScope: ["本期不引入上游审批流与跨系统离线对账报表"],
    playbackSteps: [],
  };

  draftSpec.playbackSteps = buildDefaultPlaybackSteps(draftSpec);

  return {
    title,
    spec: FeatureSpecSchema.parse(draftSpec),
    engine: "local-synthesizer",
  };
}
