import {
  computeSchedule,
  synthesizeSpecFromNaturalLanguage,
  workHoursToTimestamp,
  type Entity,
  type Feature,
  type FeatureSpec,
  type Project,
  type Release,
  type Task,
  type TimelineEvent,
  type Verification,
} from "@prism/core";

export interface TutorialStepGuide {
  id: string;
  stepNumber: number;
  title: string;
  subtitle: string;
  targetTab: "flow" | "gantt" | "verify" | "meta";
  highlightHint: string;
  actionHint: string;
}

export const TUTORIAL_STEPS: TutorialStepGuide[] = [
  {
    id: "step-tree-hierarchy",
    stepNumber: 1,
    title: "项目 → 主需求 → P 级子需求",
    subtitle:
      "左侧目录按真实研发层级组织：项目下挂主需求（REQ-01），主需求向下拆解为 P0/P1/P2 子需求，并支持随时新增或原地二次确认删除。",
    targetTab: "flow",
    highlightHint: "试试点击左侧的 REQ-01 或切换 P0-1 / P0-2 查看不同子需求。",
    actionHint: "点击左侧 REQ-01 进入需求拆解看板，或留在本页查看业务流",
  },
  {
    id: "step-remotion-cinema",
    stepNumber: 2,
    title: "上下游业务流与数据变化演示",
    subtitle:
      "一屏看清业务目标、上游触发、每步流转的数据变化与下游落点；点击底部「播放演示」或拖拽进度条，逐步跟进状态流转。",
    targetTab: "flow",
    highlightHint: "按 Space 播放/暂停，需要看接口字段时可点击「查看原始 JSON」按需展开。",
    actionHint: "点击底部「播放演示」或点击任意流程节点，观察每步数据变化与下游落点",
  },
  {
    id: "step-constraint-gate",
    stepNumber: 3,
    title: "业务约束与异常拦截演示",
    subtitle:
      "右侧清晰列出限流、幂等、并发锁与 SLA 规则。点击任意规则的「演示拦截」，左侧流程会立刻分叉演示被拦截后的兜底处理。",
    targetTab: "flow",
    highlightHint: "点击右侧或底部规则轨道中的「库存售罄」即可切换 409 异常路径。",
    actionHint: "点击右侧约束卡上的「演示拦截」，查看异常兜底流程",
  },
  {
    id: "step-domino-gantt",
    stepNumber: 4,
    title: "依赖排期、试排预览与临时插单",
    subtitle:
      "红色高亮为关键路径，底部展示人员日负载热力条。横向拖拽任务条可实时试排，点击「+ 插入临时任务」可查看下游自动顺延。",
    targetTab: "gantt",
    highlightHint: "当前处于纯内存示例模式，任何拖拽、插单或删除都不会影响本地数据库。",
    actionHint: "试试点击「+ 插入临时任务」或左右拖拽甘特任务条",
  },
  {
    id: "step-evolution-replay",
    stepNumber: 5,
    title: "排期变更历史回放",
    subtitle:
      "每次排期调整、临时插单与验证失败都会按时间留痕。开启「变更回放」拖动进度条，即可完整复盘从初始基线到交付的演变过程。",
    targetTab: "gantt",
    highlightHint: "点击顶部「变更回放」按钮，查看 8 个关键节点的状态变化。",
    actionHint: "开启「变更回放」并点击播放，回看排期调整历史",
  },
  {
    id: "step-verify-evidence",
    stepNumber: 6,
    title: "测试验证记录与 Agent 证据回流",
    subtitle:
      "外部 Agent 可通过 MCP 回传验证结果、日志与响应详情；验证失败时支持一键创建修复任务写回排期。",
    targetTab: "verify",
    highlightHint: "点击任意验证项查看右侧证据抽屉，体验完随时可退出回到正式工作区。",
    actionHint: "体验完毕后点击「退出」，进入干净的本地工作区",
  },
];

const DEMO_BASELINE = Date.UTC(2026, 4, 4, 9, 0, 0);

// Inline crisp SVG screenshot mock for Agent Evidence Drawer (no external network dependency)
const MOCK_EVIDENCE_SVG_DATA_URL =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="340" viewBox="0 0 640 340">
  <rect width="640" height="340" rx="10" fill="#111317"/>
  <rect x="0" y="0" width="640" height="36" fill="#1a1d24"/>
  <circle cx="20" cy="18" r="5" fill="#ef4444"/><circle cx="38" cy="18" r="5" fill="#f59e0b"/><circle cx="56" cy="18" r="5" fill="#10b981"/>
  <text x="84" y="22" fill="#9ca3af" font-family="monospace" font-size="12">staging.prism.internal · k6 + playwright-agent · 100 concurrent claim requests</text>
  <rect x="24" y="56" width="184" height="84" rx="8" fill="#181c23" stroke="#2a3140"/>
  <text x="40" y="82" fill="#9ca3af" font-family="sans-serif" font-size="11">ISSUED COUPONS</text>
  <text x="40" y="118" fill="#34d399" font-family="monospace" font-size="28" font-weight="700">10 / 10</text>
  <rect x="228" y="56" width="184" height="84" rx="8" fill="#181c23" stroke="#2a3140"/>
  <text x="244" y="82" fill="#9ca3af" font-family="sans-serif" font-size="11">409 SOLD-OUT GUARD</text>
  <text x="244" y="118" fill="#60a5fa" font-family="monospace" font-size="28" font-weight="700">90 / 90</text>
  <rect x="432" y="56" width="184" height="84" rx="8" fill="#181c23" stroke="#2a3140"/>
  <text x="448" y="82" fill="#9ca3af" font-family="sans-serif" font-size="11">P99 LATENCY (SLA &lt; 15ms)</text>
  <text x="448" y="118" fill="#fbbf24" font-family="monospace" font-size="28" font-weight="700">11.4ms</text>
  <rect x="24" y="160" width="592" height="156" rx="8" fill="#0c0e12" stroke="#262b36"/>
  <text x="40" y="186" fill="#34d399" font-family="monospace" font-size="12">✓ ASSERT stock_after == 0 (never negative)</text>
  <text x="40" y="210" fill="#34d399" font-family="monospace" font-size="12">✓ ASSERT unique(user_id, coupon_id) == 10</text>
  <text x="40" y="234" fill="#34d399" font-family="monospace" font-size="12">✓ ASSERT mq_topic['coupon.claimed'].offset_delta == 10</text>
  <text x="40" y="258" fill="#34d399" font-family="monospace" font-size="12">✓ ASSERT duplicate_idempotency_key returns HTTP 200 cached receipt</text>
  <text x="40" y="294" fill="#9ca3af" font-family="monospace" font-size="11">Verified by browser-use + k6-mcp · duration 1,180ms · ZERO OVERSELL</text>
</svg>`);

export function createTutorialSandboxData(): {
  projects: Project[];
  entities: Entity[];
  releases: Release[];
  features: Feature[];
  tasksByFeature: Record<string, Task[]>;
  verificationsByFeature: Record<string, Verification[]>;
  eventsByFeature: Record<string, TimelineEvent[]>;
} {
  const spec: FeatureSpec = {
    version: "1.0",
    summary: "高并发秒杀场景下的优惠券原子抢购、幂等防重领与库存防超卖全链路",
    trigger: {
      actor: "移动端 App / H5 活动页",
      kind: "api",
      entryPoint: "POST /api/v1/coupons/claim",
      initialPayload: {
        userId: "usr_88241",
        couponId: "cpn_double11_50",
        idempotencyKey: "idem_9f2a4c",
        deviceFingerprint: "fp_ios_91a",
      },
      description: "用户在秒杀倒计时归零后点击「立即抢券」，携带幂等键发起请求",
    },
    dataEntities: [
      {
        name: "CouponClaimCommand",
        fields: [
          { name: "userId", type: "string", required: true },
          { name: "couponId", type: "string", required: true },
          { name: "idempotencyKey", type: "string", required: true, note: "24h 幂等防重" },
          { name: "remainingStock", type: "number", required: false, note: "Lua 扣减后回写" },
          { name: "claimReceiptId", type: "string", required: false, note: "领券成功凭证" },
        ],
      },
    ],
    nodes: [
      {
        id: "n_trigger",
        label: "抢券网关入口",
        nodeType: "trigger",
        serviceRef: "api-gateway",
        roleHint: "frontend",
        summary: "校验 JWT 登录态、提取幂等键并透传活动上下文",
        payloadSnapshot: {
          userId: "usr_88241",
          couponId: "cpn_double11_50",
          idempotencyKey: "idem_9f2a4c",
        },
        payloadDiff: [
          { field: "traceId", op: "add", after: "tr_82a10c", note: "网关注入全链路追踪 ID" },
          { field: "userTier", op: "add", after: "VIP_2", note: "JWT 解析会员等级" },
        ],
        estimatedHours: 4,
      },
      {
        id: "n_gate_rate",
        label: "限流与幂等安检门",
        nodeType: "gate",
        serviceRef: "coupon-edge-guard",
        roleHint: "backend",
        summary: "单用户 5 req/s 令牌桶限流 + Redis SETNX 幂等防重放",
        payloadSnapshot: {
          userId: "usr_88241",
          idempotencyKey: "idem_9f2a4c",
          rateQuotaRemaining: 4,
        },
        payloadDiff: [
          { field: "idempotencyLock", op: "add", after: "ACQUIRED(TTL=30s)" },
          { field: "rateQuotaRemaining", op: "modify", before: 5, after: 4 },
        ],
        estimatedHours: 4,
      },
      {
        id: "n_gate_stock",
        label: "Redis Lua 原子扣库存安检门",
        nodeType: "gate",
        serviceRef: "redis-cluster-promo",
        roleHint: "backend",
        summary: "单线程 Lua 脚本原子校验库存 > 0 且用户未领过，随后 DECR 扣减",
        payloadSnapshot: {
          couponId: "cpn_double11_50",
          stockBefore: 100,
          stockAfter: 99,
          lockLatencyMs: 6.2,
        },
        payloadDiff: [
          { field: "stock", op: "modify", before: 100, after: 99, note: "Lua 原子扣减 -1" },
          { field: "userClaimedSet", op: "add", after: "usr_88241" },
        ],
        stateTransition: {
          entity: "CouponInventory",
          from: "AVAILABLE(100)",
          to: "RESERVED(99)",
        },
        estimatedHours: 6,
      },
      {
        id: "n_service_issue",
        label: "领券凭证生成服务",
        nodeType: "service",
        serviceRef: "coupon-core-service",
        roleHint: "backend",
        summary: "生成唯一券码、写入本地事务表并组装返回给客户端的卡包凭证",
        payloadSnapshot: {
          claimReceiptId: "rcp_770192",
          couponCode: "D11-50-X9K2",
          status: "ISSUED",
          expiresAt: "2026-11-12T23:59:59Z",
        },
        payloadDiff: [
          { field: "claimReceiptId", op: "add", after: "rcp_770192" },
          { field: "status", op: "modify", before: "RESERVED", after: "ISSUED" },
        ],
        stateTransition: {
          entity: "UserCoupon",
          from: "RESERVED",
          to: "ISSUED",
        },
        estimatedHours: 6,
      },
      {
        id: "n_down_persist",
        label: "MySQL 流水落库 & Kafka 广播",
        nodeType: "downstream",
        serviceRef: "db.coupon_ledger",
        roleHint: "backend",
        summary: "异步消费落库 coupon_ledger，同时广播 coupon.claimed 通知卡包红点刷新",
        payloadSnapshot: {
          table: "coupon_ledger",
          mqTopic: "coupon.claimed",
          walletBadgeDelta: "+1",
        },
        payloadDiff: [
          { field: "persistedAt", op: "add", after: "2026-11-11T00:00:00.142Z" },
          { field: "outboxPublished", op: "add", after: true },
        ],
        estimatedHours: 4,
      },
      {
        id: "n_fb_rate",
        label: "429 限流降级兜底响应",
        nodeType: "fallback",
        serviceRef: "api-gateway",
        roleHint: "frontend",
        summary: "触发令牌桶阈值，直接返回 Retry-After: 2s，前端展示温和排队提示不重试风暴",
        payloadSnapshot: {
          httpStatus: 429,
          errorCode: "COUPON_RATE_LIMITED",
          retryAfterSec: 2,
        },
        payloadDiff: [
          { field: "httpStatus", op: "add", after: 429 },
          { field: "errorCode", op: "add", after: "COUPON_RATE_LIMITED" },
        ],
      },
      {
        id: "n_fb_soldout",
        label: "409 库存售罄 / 重复领券兜底",
        nodeType: "fallback",
        serviceRef: "coupon-core-service",
        roleHint: "frontend",
        summary: "Lua 检测到 stock <= 0 或已领取，快速失败并刷新前端按钮为「已抢光」",
        payloadSnapshot: {
          httpStatus: 409,
          errorCode: "COUPON_SOLD_OUT",
          stockAfter: 0,
        },
        payloadDiff: [
          { field: "stock", op: "modify", before: 100, after: 0, note: "Lua 检测到库存已耗尽 (0)" },
          { field: "httpStatus", op: "add", after: 409 },
          { field: "errorCode", op: "add", after: "COUPON_SOLD_OUT" },
          { field: "uiButtonState", op: "modify", before: "CLAIMABLE", after: "SOLD_OUT" },
        ],
        stateTransition: {
          entity: "CouponInventory",
          from: "DEPLETED(0)",
          to: "REJECTED_409",
        },
      },
    ],
    edges: [
      {
        id: "e_1",
        source: "n_trigger",
        target: "n_gate_rate",
        branch: "happy",
        label: "透传鉴权上下文",
        capsuleLabel: "+traceId +VIP_2",
        payloadDiff: [
          { field: "traceId", op: "add", after: "tr_82a10c" },
          { field: "idempotencyKey", op: "unchanged", after: "idem_9f2a4c" },
        ],
      },
      {
        id: "e_2",
        source: "n_gate_rate",
        target: "n_gate_stock",
        branch: "happy",
        label: "放行至原子库存扣减",
        capsuleLabel: "SETNX OK",
        payloadDiff: [{ field: "idempotencyLock", op: "add", after: "ACQUIRED" }],
      },
      {
        id: "e_3",
        source: "n_gate_stock",
        target: "n_service_issue",
        branch: "happy",
        label: "扣减成功(stock: 100→99)",
        capsuleLabel: "stock: 100→99",
        payloadDiff: [{ field: "stock", op: "modify", before: 100, after: 99 }],
      },
      {
        id: "e_4",
        source: "n_service_issue",
        target: "n_down_persist",
        branch: "happy",
        label: "写入流水并广播卡包",
        capsuleLabel: "ISSUED rcp_770192",
        payloadDiff: [{ field: "status", op: "modify", before: "RESERVED", after: "ISSUED" }],
      },
      {
        id: "e_fb_rate",
        source: "n_gate_rate",
        target: "n_fb_rate",
        branch: "fallback",
        label: "触发限流阈值",
        capsuleLabel: "429 RATE_LIMIT",
        condition: "qps_per_user > 5",
        payloadDiff: [{ field: "httpStatus", op: "add", after: 429 }],
      },
      {
        id: "e_fb_soldout",
        source: "n_gate_stock",
        target: "n_fb_soldout",
        branch: "fallback",
        label: "库存不足 / 重复领取",
        capsuleLabel: "409 SOLD_OUT",
        condition: "stock <= 0 || SISMEMBER(userId)",
        payloadDiff: [{ field: "httpStatus", op: "add", after: 409 }],
      },
    ],
    constraints: [
      {
        id: "c_rate",
        targetType: "node",
        targetId: "n_gate_rate",
        kind: "rate_limit",
        label: "单用户 5 req/s 令牌桶 + 幂等锁",
        rule: "同一 userId 每秒最多 5 次请求；同 idempotencyKey 30s 内命中直接返回缓存凭证",
        errorCode: "COUPON_RATE_LIMITED (429)",
        fallbackBehavior: "快速拦截返回 429 与 Retry-After，保护下游 Redis 集群不被刷爆",
        fallbackEdgeId: "e_fb_rate",
        slaMs: 5,
      },
      {
        id: "c_lock",
        targetType: "node",
        targetId: "n_gate_stock",
        kind: "lock",
        label: "Redis Lua 原子库存防超卖锁",
        rule: "单条 Lua 脚本内完成 SISMEMBER + GET stock > 0 + DECR + SADD，禁止应用层先查后改",
        errorCode: "COUPON_SOLD_OUT (409)",
        fallbackBehavior: "库存归零或重复领券立即走 409 兜底，前端按钮置灰为已抢光",
        fallbackEdgeId: "e_fb_soldout",
        slaMs: 15,
      },
      {
        id: "c_sla",
        targetType: "edge",
        targetId: "e_4",
        kind: "sla",
        label: "异步落库最终一致 SLA < 500ms",
        rule: "事务发件箱保障 coupon_ledger 写入与 Kafka 投递至少一次，消费端按 receiptId 幂等",
        slaMs: 500,
      },
    ],
    downstream: [
      {
        id: "d_db",
        kind: "db_table",
        target: "mysql.coupon_ledger",
        operation: "INSERT 唯一索引 (user_id, coupon_id) 持久化领券记录",
        nodeId: "n_down_persist",
      },
      {
        id: "d_mq",
        kind: "mq_topic",
        target: "kafka://coupon.claimed",
        operation: "广播领券成功事件，驱动消息触达与 BI 实时看板",
        nodeId: "n_down_persist",
      },
      {
        id: "d_ui",
        kind: "ui_view",
        target: "App 卡包红点 & 抢券结果弹窗",
        operation: "展示券码与倒计时过期提示，售罄时即时切换按钮状态",
        nodeId: "n_trigger",
      },
    ],
    invariants: [
      { id: "inv_1", statement: "库存余额在任何并发压力下严禁扣减为负数（Zero Oversell）", severity: "must" },
      { id: "inv_2", statement: "同一用户同一活动券严禁重复发放两张有效凭证", severity: "must" },
      { id: "inv_3", statement: "兼容旧版 v1.3 领券接口的响应字段，不破坏老版本 App 解析", severity: "should" },
    ],
    outOfScope: [
      "本期不做跨店铺满减叠加计算引擎",
      "本期不做运营侧审批流与预算财务对账报表",
    ],
    playbackSteps: [
      {
        id: "ps_1",
        branch: "happy",
        title: "1. 入口触发 · 抢券请求进入网关",
        narration: "App 携带 JWT 与 idempotencyKey 发起 POST /api/v1/coupons/claim，网关注入 traceId。",
        activeNodeIds: ["n_trigger"],
        activeEdgeIds: [],
        durationMs: 1800,
      },
      {
        id: "ps_2",
        branch: "happy",
        title: "2. 限流与幂等安检门放行",
        narration: "令牌桶配额充足且 Redis SETNX 幂等锁抢占成功，数据胶囊携锁状态流入库存节点。",
        activeNodeIds: ["n_trigger", "n_gate_rate"],
        activeEdgeIds: ["e_1"],
        durationMs: 2000,
      },
      {
        id: "ps_3",
        branch: "happy",
        title: "3. Redis Lua 原子扣减库存（100 → 99）",
        narration: "单线程 Lua 原子完成防重校验与 DECR，6.2ms 内将状态从 AVAILABLE 跃迁为 RESERVED。",
        activeNodeIds: ["n_gate_rate", "n_gate_stock"],
        activeEdgeIds: ["e_2"],
        durationMs: 2200,
      },
      {
        id: "ps_4",
        branch: "happy",
        title: "4. 生成领券凭证（RESERVED → ISSUED）",
        narration: "核心服务签发唯一券码 D11-50-X9K2 与凭证 rcp_770192，准备异步落盘。",
        activeNodeIds: ["n_gate_stock", "n_service_issue"],
        activeEdgeIds: ["e_3"],
        durationMs: 2000,
      },
      {
        id: "ps_5",
        branch: "happy",
        title: "5. MySQL 流水落库 & Kafka 广播",
        narration: "流水持久化到 coupon_ledger 并投递 coupon.claimed，端到端主路径闭环完成。",
        activeNodeIds: ["n_service_issue", "n_down_persist"],
        activeEdgeIds: ["e_4"],
        durationMs: 2000,
      },
      {
        id: "ps_fb_1",
        branch: "fallback",
        triggeredByConstraintId: "c_rate",
        title: "异常流 · 限流安检门拦截（HTTP 429）",
        narration: "单用户 QPS 超出 5 req/s 阈值，请求在网关边缘被拦截并直接返回 Retry-After: 2s。",
        activeNodeIds: ["n_gate_rate", "n_fb_rate"],
        activeEdgeIds: ["e_fb_rate"],
        durationMs: 2400,
      },
      {
        id: "ps_fb_2",
        branch: "fallback",
        triggeredByConstraintId: "c_lock",
        title: "异常流 · 库存售罄安检门拦截（HTTP 409）",
        narration: "Lua 脚本检测到 stock == 0，立即阻断下游发券并通知前端切换按钮为「已抢光」。",
        activeNodeIds: ["n_gate_stock", "n_fb_soldout"],
        activeEdgeIds: ["e_fb_soldout"],
        durationMs: 2400,
      },
    ],
    demo: {
      kind: "video",
      title: "高并发抢券与库存防超卖 · Remotion 业务动画",
      sourceUrl: "prism://demo-coupon",
      durationSec: 36,
      chapters: [
        {
          id: "ch_1",
          title: "业务目标与抢券入口",
          startSec: 0,
          endSec: 7,
          summary: "双十一零点大促抢券入口：App 携带 JWT 与幂等键发起 POST /api/v1/coupons/claim。",
          kind: "trigger",
          nodeId: "n_trigger",
        },
        {
          id: "ch_2",
          title: "限流与幂等拦截 (429)",
          startSec: 7,
          endSec: 14,
          summary: "单用户 5 req/s 令牌桶 + 30s 幂等防重放，超频请求边缘拦截返回 Retry-After: 2s。",
          kind: "constraint",
          nodeId: "n_gate_rate",
          constraintId: "c_rate",
        },
        {
          id: "ch_3",
          title: "Redis Lua 原子扣库存",
          startSec: 14,
          endSec: 22,
          summary: "单线程 Lua 原子校验并扣减库存（100 → 99），彻底消灭并发超卖。",
          kind: "flow",
          nodeId: "n_gate_stock",
          constraintId: "c_lock",
        },
        {
          id: "ch_4",
          title: "库存售罄 409 兜底路径",
          startSec: 22,
          endSec: 29,
          summary: "当库存归零或重复领券时立即阻断下游发券，返回 409 并刷新前端按钮为「已抢光」。",
          kind: "fallback",
          nodeId: "n_fb_soldout",
          constraintId: "c_lock",
        },
        {
          id: "ch_5",
          title: "MySQL 落库与 Kafka 广播",
          startSec: 29,
          endSec: 36,
          summary: "通过事务发件箱异步落库 coupon_ledger，广播 coupon.claimed 通知卡包红点刷新。",
          kind: "downstream",
          nodeId: "n_down_persist",
          constraintId: "c_sla",
        },
      ],
      updatedBy: "Remotion-Agent",
    },
  };

  const projectId = "demo_prj_double11";
  const req1Id = "demo_req_coupon_hub";
  const req2Id = "demo_req_risk_guard";
  const featureId = "demo_feat_coupon";
  const feature: Feature = {
    id: featureId,
    projectId,
    parentId: req1Id,
    level: "sub_requirement",
    priority: "P0",
    reqCode: "P0-1",
    releaseId: "demo_rel_140",
    title: "高并发优惠券抢购与库存防超卖",
    status: "verifying",
    spec,
    updatedAt: DEMO_BASELINE + 4 * 24 * 3_600_000,
  };

  // Helper to produce scheduled Task snapshots at each historical milestone
  const buildSnapshot = (rawTasks: Task[]) => {
    const sched = computeSchedule(rawTasks, { baselineStartAt: DEMO_BASELINE, dailyCapacityHours: 8 });
    return sched.scheduledTasks.map((st) => ({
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
  };

  // Frame 2 tasks: Day 0 derived with contract-first decoupling
  const tasksDay0Base: Task[] = [
    {
      id: "dt_contract",
      featureId,
      sourceNodeId: "n_trigger",
      title: "接口契约与 Mock 就绪：POST /coupons/claim",
      kind: "contract",
      assignee: "Alex",
      estimateHours: 2,
      startAt: DEMO_BASELINE,
      endAt: null,
      status: "todo",
      deps: [],
    },
    {
      id: "dt_fe",
      featureId,
      sourceNodeId: "n_trigger",
      title: "[前端] 秒杀按钮防抖、429/409 态与卡包弹窗",
      kind: "derived",
      assignee: "Mia",
      estimateHours: 6,
      startAt: null,
      endAt: null,
      status: "todo",
      deps: ["dt_contract"],
    },
    {
      id: "dt_rate",
      featureId,
      sourceNodeId: "n_gate_rate",
      title: "令牌桶限流与 Redis SETNX 幂等网关",
      kind: "derived",
      assignee: "Alex",
      estimateHours: 4,
      startAt: null,
      endAt: null,
      status: "todo",
      deps: ["dt_contract"],
    },
    {
      id: "dt_lua",
      featureId,
      sourceNodeId: "n_gate_stock",
      title: "Redis Lua 原子扣库存脚本与压测调优",
      kind: "derived",
      assignee: "Liam",
      estimateHours: 8,
      startAt: null,
      endAt: null,
      status: "todo",
      deps: ["dt_rate"],
    },
    {
      id: "dt_issue",
      featureId,
      sourceNodeId: "n_service_issue",
      title: "领券凭证生成服务 & Outbox 事务表",
      kind: "derived",
      assignee: "Liam",
      estimateHours: 6,
      startAt: null,
      endAt: null,
      status: "todo",
      deps: ["dt_lua"],
    },
    {
      id: "dt_down",
      featureId,
      sourceNodeId: "n_down_persist",
      title: "MySQL 流水消费落库与 Kafka 广播联调",
      kind: "derived",
      assignee: "Mia",
      estimateHours: 4,
      startAt: null,
      endAt: null,
      status: "todo",
      deps: ["dt_fe", "dt_issue"],
    },
  ];
  const snapDay0 = buildSnapshot(tasksDay0Base);

  // Frame 3: Day 1 progress (contract & rate done, lua & fe in progress)
  const snapDay1 = buildSnapshot(
    tasksDay0Base.map((t) =>
      t.id === "dt_contract" || t.id === "dt_rate"
        ? { ...t, status: "done" }
        : t.id === "dt_fe" || t.id === "dt_lua"
          ? { ...t, status: "in_progress" }
          : t,
    ),
  );

  // Frame 4: Day 2 P0 Ad-hoc Interrupt hits Liam for 4h right in the middle of dt_lua!
  const interruptTask: Task = {
    id: "dt_adhoc_p0",
    featureId,
    sourceNodeId: null,
    title: "P0 突发插单：支付回调超时紧急止血",
    kind: "adhoc_interrupt",
    assignee: "Liam",
    estimateHours: 4,
    startAt: workHoursToTimestamp(DEMO_BASELINE, 9, 8),
    endAt: null,
    status: "done",
    deps: [],
  };
  const snapDay2Interrupt = buildSnapshot([
    ...tasksDay0Base.map((t) =>
      t.id === "dt_contract" || t.id === "dt_rate" || t.id === "dt_fe"
        ? { ...t, status: "done" as const }
        : t.id === "dt_lua"
          ? { ...t, status: "in_progress" as const }
          : t,
    ),
    interruptTask,
  ]);

  // Frame 5: Day 2 Rebalance — Alex picks up dt_issue to absorb delay and rescue release!
  const snapDay2Rebalanced = buildSnapshot([
    ...tasksDay0Base.map((t) => {
      if (t.id === "dt_contract" || t.id === "dt_rate" || t.id === "dt_fe") {
        return { ...t, status: "done" as const };
      }
      if (t.id === "dt_lua") return { ...t, status: "done" as const };
      if (t.id === "dt_issue") return { ...t, assignee: "Alex", status: "in_progress" as const };
      return t;
    }),
    interruptTask,
  ]);

  // Frame 6: Day 3 Agent Verification fails on concurrency race -> auto reflows a 3h bugfix task!
  const ver1Pass: Verification = {
    id: "dv_1",
    featureId,
    taskId: "dt_rate",
    targetEnv: "staging",
    title: "单用户高频点击 429 限流与幂等缓存验证",
    expectation: "1 秒内连续 10 次同幂等键请求仅发 1 张券，超频返回 HTTP 429 + Retry-After",
    status: "passed",
    evidence: {
      summary: "10 次重放返回同一 receiptId，第 6 次起精准返回 HTTP 429",
      responseJson: { httpStatus: 429, errorCode: "COUPON_RATE_LIMITED", retryAfterSec: 2 },
      logs: "[playwright-agent] POST /api/v1/coupons/claim x10\n[assert] unique_receipts=1 PASS\n[assert] status_429_count=5 PASS",
      durationMs: 640,
      agentName: "browser-use-agent",
      reportedAt: DEMO_BASELINE + 2 * 24 * 3_600_000,
    },
    updatedAt: DEMO_BASELINE + 2 * 24 * 3_600_000,
  };

  const ver2Fail: Verification = {
    id: "dv_2",
    featureId,
    taskId: "dt_lua",
    targetEnv: "staging",
    title: "100 并发抢 10 张券零超卖压测",
    expectation: "准确发出 10 张券，90 个请求收到 409 SOLD_OUT，P99 耗时 < 15ms，库存严禁为负",
    status: "failed",
    evidence: {
      summary: "库存未超卖，但 Redis 连接池默认上限过小导致 P99 达到 38.4ms（超 SLA 15ms）",
      responseJson: { issued: 10, soldOut409: 90, stockAfter: 0, p99LatencyMs: 38.4, slaMs: 15 },
      logs: "[k6-mcp] VUs=100 stock=10\n[OK] oversell=0\n[FAIL] http_req_duration p(99)=38.4ms > threshold 15ms\n[HINT] redis pool maxActive=16 saturated",
      durationMs: 1520,
      agentName: "k6-stress-agent",
      reportedAt: DEMO_BASELINE + 3 * 24 * 3_600_000,
    },
    updatedAt: DEMO_BASELINE + 3 * 24 * 3_600_000,
  };

  const bugfixTask: Task = {
    id: "dt_fix_pool",
    featureId,
    sourceNodeId: "n_gate_stock",
    title: "[验证失败修复] 扩容 Redis Lua 连接池并启用 Pipeline 预热",
    kind: "bugfix",
    assignee: "Liam",
    estimateHours: 3,
    startAt: null,
    endAt: null,
    status: "in_progress",
    deps: ["dt_lua"],
  };

  const snapDay3FailReflow = buildSnapshot([
    ...tasksDay0Base.map((t) => {
      if (t.id === "dt_issue") return { ...t, assignee: "Alex", status: "done" as const };
      if (t.id === "dt_down") return { ...t, status: "in_progress" as const, deps: ["dt_fe", "dt_issue", "dt_fix_pool"] };
      return { ...t, status: "done" as const };
    }),
    interruptTask,
    bugfixTask,
  ]);

  // Frame 7: Day 4 Fix landed, all tasks Done
  const snapDay4AllDone = buildSnapshot([
    ...tasksDay0Base.map((t) => {
      if (t.id === "dt_issue") return { ...t, assignee: "Alex", status: "done" as const };
      if (t.id === "dt_down") return { ...t, status: "done" as const, deps: ["dt_fe", "dt_issue", "dt_fix_pool"] };
      return { ...t, status: "done" as const };
    }),
    interruptTask,
    { ...bugfixTask, status: "done" },
  ]);

  // Frame 8: Final Agent regression all green!
  const ver2Passed: Verification = {
    ...ver2Fail,
    status: "passed",
    evidence: {
      summary: "扩容连接池后回归通过：10/10 准确发券，90/90 409 拦截，P99 降至 11.4ms",
      screenshotDataUrl: MOCK_EVIDENCE_SVG_DATA_URL,
      responseJson: { issued: 10, soldOut409: 90, stockAfter: 0, p99LatencyMs: 11.4, slaMs: 15 },
      logs: "[k6-mcp] VUs=100 stock=10\n[PASS] oversell=0 (stock_after=0)\n[PASS] unique_users=10\n[PASS] p99=11.4ms < 15ms SLA",
      durationMs: 1180,
      agentName: "k6-stress-agent",
      reportedAt: DEMO_BASELINE + 4 * 24 * 3_600_000,
    },
    updatedAt: DEMO_BASELINE + 4 * 24 * 3_600_000,
  };

  const ver3Passed: Verification = {
    id: "dv_3",
    featureId,
    taskId: "dt_down",
    targetEnv: "staging",
    title: "MySQL 流水落库与 Kafka 卡包红点端到端验证",
    expectation: "领券成功 500ms 内 coupon_ledger 存在记录且 App 卡包徽标 +1",
    status: "passed",
    evidence: {
      summary: "Outbox 投递耗时 142ms，UI 卡包红点实时更新为 1",
      responseJson: { ledgerRowFound: true, kafkaLagMs: 142, uiBadgeCount: 1 },
      logs: "[browser-use-agent] clicked #claim-btn -> toast '已入卡包'\n[ssh-mcp] SELECT count(*) FROM coupon_ledger -> 10",
      durationMs: 910,
      agentName: "browser-use-agent",
      reportedAt: DEMO_BASELINE + 4 * 24 * 3_600_000 + 60_000,
    },
    updatedAt: DEMO_BASELINE + 4 * 24 * 3_600_000 + 60_000,
  };

  const ver4Pending: Verification = {
    id: "dv_4",
    featureId,
    taskId: "dt_fe",
    targetEnv: "pre-prod",
    title: "弱网重试与旧版 v1.3 客户端兼容回归",
    expectation: "旧版客户端解析返回字段无空指针异常，弱网重试不触发重复提示",
    status: "pending",
    evidence: null,
    updatedAt: DEMO_BASELINE + 4 * 24 * 3_600_000 + 120_000,
  };

  const events: TimelineEvent[] = [
    {
      id: "devt_1",
      featureId,
      seq: 1,
      actorType: "human",
      actorName: "Alex",
      eventType: "SPEC_UPDATED",
      payload: { spec },
      tag: "Day 0 · 6 维 Spec 建模完成",
      createdAt: DEMO_BASELINE,
    },
    {
      id: "devt_2",
      featureId,
      seq: 2,
      actorType: "human",
      actorName: "Alex",
      eventType: "TASKS_DERIVED",
      payload: { replaceExisting: true, baselineStartAt: DEMO_BASELINE, tasks: snapDay0 },
      tag: "Day 0 · 契约先行派生 6 个任务",
      createdAt: DEMO_BASELINE + 30 * 60_000,
    },
    {
      id: "devt_3",
      featureId,
      seq: 3,
      actorType: "human",
      actorName: "Alex",
      eventType: "SCHEDULE_COMMITTED",
      payload: { baselineStartAt: DEMO_BASELINE, tasks: snapDay1, reason: "契约与限流网关完工" },
      tag: "Day 1 · 契约与限流网关率先完工",
      createdAt: DEMO_BASELINE + 24 * 3_600_000,
    },
    {
      id: "devt_4",
      featureId,
      seq: 4,
      actorType: "human",
      actorName: "OnCall",
      eventType: "ADHOC_INSERTED",
      payload: {
        interruptTask,
        tasks: snapDay2Interrupt,
        delayHours: 4,
        reason: "线上支付回调超时 P0 紧急止血，挤压 Liam 4h",
      },
      tag: "Day 2 · ⚡ P0 突发插单挤压下游 +4h",
      createdAt: DEMO_BASELINE + 48 * 3_600_000,
    },
    {
      id: "devt_5",
      featureId,
      seq: 5,
      actorType: "human",
      actorName: "Alex",
      eventType: "SCHEDULE_COMMITTED",
      payload: {
        baselineStartAt: DEMO_BASELINE,
        tasks: snapDay2Rebalanced,
        reason: "Alex 接手发券凭证服务，吸收插单延期救场",
      },
      tag: "Day 2 · 换人救场吸收延期",
      createdAt: DEMO_BASELINE + 52 * 3_600_000,
    },
    {
      id: "devt_6",
      featureId,
      seq: 6,
      actorType: "agent",
      actorName: "k6-stress-agent",
      eventType: "VERIFICATION_REPORTED",
      payload: {
        verification: ver2Fail,
        reflowTask: bugfixTask,
        tasks: snapDay3FailReflow,
      },
      tag: "Day 3 · 🤖 压测 P99 超 SLA，自动派生修复任务",
      createdAt: DEMO_BASELINE + 72 * 3_600_000,
    },
    {
      id: "devt_7",
      featureId,
      seq: 7,
      actorType: "human",
      actorName: "Liam",
      eventType: "SCHEDULE_COMMITTED",
      payload: {
        baselineStartAt: DEMO_BASELINE,
        tasks: snapDay4AllDone,
        reason: "连接池扩容修复落地，所有任务全部完工",
      },
      tag: "Day 4 · 修复落地，全链路开发完工",
      createdAt: DEMO_BASELINE + 92 * 3_600_000,
    },
    {
      id: "devt_8",
      featureId,
      seq: 8,
      actorType: "agent",
      actorName: "k6-stress-agent",
      eventType: "VERIFICATION_REPORTED",
      payload: {
        verification: ver2Passed,
      },
      tag: "Day 4 · ✅ 100 并发压测回归全绿（P99 11.4ms）",
      createdAt: DEMO_BASELINE + 96 * 3_600_000,
    },
  ];

  const entities: Entity[] = [
    {
      id: "de_1",
      type: "service",
      name: "coupon-core-service",
      meta: { owner: "Liam", repo: "github.com/team/coupon-core", port: 8082 },
    },
    {
      id: "de_2",
      type: "service",
      name: "api-gateway",
      meta: { owner: "Alex", tech: "Envoy + Hono Edge" },
    },
    {
      id: "de_3",
      type: "env",
      name: "staging",
      meta: { url: "https://staging.prism.internal", redis: "redis-cluster-promo" },
    },
    {
      id: "de_4",
      type: "table",
      name: "mysql.coupon_ledger",
      meta: { uniqueKey: "(user_id, coupon_id)", shardCount: 16 },
    },
  ];

  const releases: Release[] = [
    {
      id: "demo_rel_140",
      version: "v1.4.0",
      status: "active",
      targetDate: "2026-05-08",
      frozenSnapshot: null,
      createdAt: DEMO_BASELINE,
    },
  ];

  const projects: Project[] = [
    {
      id: projectId,
      code: "PRJ-01",
      name: "双十一大促交易中枢",
      description: "大促高并发营销发券、核销回滚与风控防刷一体化改造项目",
      status: "active",
      createdAt: DEMO_BASELINE,
    },
  ];

  const req1: Feature = {
    id: req1Id,
    projectId,
    parentId: null,
    level: "requirement",
    priority: "P0",
    reqCode: "REQ-01",
    releaseId: "demo_rel_140",
    title: "营销发券与核销闭环体系",
    status: "in_progress",
    spec,
    updatedAt: DEMO_BASELINE + 4 * 24 * 3_600_000,
  };

  const p0_2Spec = synthesizeSpecFromNaturalLanguage({
    titleHint: "下单核销与超时未支付自动回滚",
    prompt:
      "每分钟定时扫描超时未支付订单，加分布式锁校验优惠券仍为锁定态后自动回滚库存并释放券状态，写入订单流水表并发送 Kafka MQ 通知卡包恢复可用",
    knownEntities: entities.map((e) => ({ type: e.type, name: e.name })),
  }).spec;

  const subP0_2: Feature = {
    id: "demo_feat_rollback",
    projectId,
    parentId: req1Id,
    level: "sub_requirement",
    priority: "P0",
    reqCode: "P0-2",
    releaseId: "demo_rel_140",
    title: "下单核销与超时未支付自动回滚",
    status: "in_progress",
    spec: p0_2Spec,
    updatedAt: DEMO_BASELINE + 3 * 24 * 3_600_000,
  };

  const p1_1Spec = synthesizeSpecFromNaturalLanguage({
    titleHint: "卡包即将过期消息触达",
    prompt:
      "每小时定时扫描 24 小时内即将过期的用户优惠券，做幂等防重去重后发送 Kafka MQ 驱动客户端推送提醒",
    knownEntities: entities.map((e) => ({ type: e.type, name: e.name })),
  }).spec;

  const subP1_1: Feature = {
    id: "demo_feat_expire_notify",
    projectId,
    parentId: req1Id,
    level: "sub_requirement",
    priority: "P1",
    reqCode: "P1-1",
    releaseId: "demo_rel_140",
    title: "卡包即将过期消息触达",
    status: "modeling",
    spec: p1_1Spec,
    updatedAt: DEMO_BASELINE + 2 * 24 * 3_600_000,
  };

  const p1_2Spec = synthesizeSpecFromNaturalLanguage({
    titleHint: "设备指纹与黑产异常频控拦截",
    prompt:
      "在 API 网关入口校验登录态与设备指纹，对命中黑产规则与超频请求执行限流拦截返回 429，并写入风控审计表",
    knownEntities: entities.map((e) => ({ type: e.type, name: e.name })),
  }).spec;

  const req2: Feature = {
    id: req2Id,
    projectId,
    parentId: null,
    level: "requirement",
    priority: "P1",
    reqCode: "REQ-02",
    releaseId: "demo_rel_140",
    title: "大促防刷与风控网关",
    status: "modeling",
    spec: p1_2Spec,
    updatedAt: DEMO_BASELINE + 1 * 24 * 3_600_000,
  };

  const subP1_2: Feature = {
    id: "demo_feat_risk_device",
    projectId,
    parentId: req2Id,
    level: "sub_requirement",
    priority: "P1",
    reqCode: "P1-2",
    releaseId: "demo_rel_140",
    title: "设备指纹与黑产异常频控拦截",
    status: "modeling",
    spec: p1_2Spec,
    updatedAt: DEMO_BASELINE + 1 * 24 * 3_600_000,
  };

  return {
    projects,
    entities,
    releases,
    features: [req1, feature, subP0_2, subP1_1, req2, subP1_2],
    tasksByFeature: {
      [featureId]: snapDay4AllDone,
      [subP0_2.id]: [],
      [subP1_1.id]: [],
      [subP1_2.id]: [],
    },
    verificationsByFeature: {
      [featureId]: [ver1Pass, ver2Passed, ver3Passed, ver4Pending],
    },
    eventsByFeature: {
      [featureId]: events,
      [subP0_2.id]: [
        {
          id: "devt_p02_1",
          featureId: subP0_2.id,
          seq: 1,
          actorType: "human",
          actorName: "Alex",
          eventType: "SPEC_UPDATED",
          payload: { spec: p0_2Spec },
          tag: "Day 0 · P0-2 超时回滚 Spec 建模",
          createdAt: DEMO_BASELINE,
        },
      ],
    },
  };
}
