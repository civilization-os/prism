# Prism 前端 UI 与 Remotion 视频设计规范（Design Constitution）

> 本文档综合专业 UI/UX 设计体系、现代 Web 平台标准（WCAG 2.2 AA、无障碍交互、响应式容器查询）与动效设计宪法，结合 Prism 研发需求建模工作台的真实使用场景制定。后续所有页面改版、新增组件与 Remotion 分镜开发，均应以本规范为唯一设计准绳。

---

## 一、产品设计宪法（Design Constitution）

- **产品定位**：面向研发团队的高信息密度、MCP 原生需求蓝图、排期演化与验证中枢。
- **核心视觉命题（一句话）**：**克制的精密工程仪器感——用清晰的层级、语义色和结构化空间说话，绝不用花哨装饰填满空白。**
- **界面经济性铁律**：
  1. **禁止装饰性噪音**：不摆放无实际变化的装饰性坐标、假状态灯、无意义的重复徽章或空心玻璃卡片。
  2. **禁止信息文字伪装按钮**：每个看起来像按钮的元素必须有真实动作；纯状态展示统一用低调的语义 Badge。
  3. **禁止 Emoji 充当结构图标**：导航、工具栏、状态标识、操作按钮统一使用 `lucide-react` 矢量图标（统一 `1.75px` 线宽），避免跨系统字体渲染不一致；仅在内容叙事/Toast 中适度点缀。
  4. **单屏克制密度**：任何视图默认不超过 2 个视觉焦点区；辅助面板（右侧契约抽屉、证据抽屉、Spec 面板）在窄屏必须可折叠或浮层覆盖，绝不把主工作区挤碎。

---

## 二、色彩角色锁定（Palette Lock）

禁止在组件内写死零散十六进制颜色（Remotion 16:9 暗幕舞台除外，其使用独立锁定的 Video Token）。所有 Web UI 组件必须引用语义 CSS 变量，并同时保证**暗色与浅色双主题的 WCAG AA 对比度（正文 ≥ 4.5:1，大字/图标/边框 ≥ 3:1）**。

### 1. 界面层级（Google M3 五级明度阶梯 · Tonal Surface Elevation）
采用单一中性色族，遵循 **Google Material Design 3 表面明度分层 + Linear / Vercel Geist 极细微光边框**，通过明度阶梯而非生硬黑框/重阴影区分层级：

| M3 表面阶梯 | CSS 变量 | 暗色值 | 浅色值 | 使用场景 |
| :--- | :--- | :--- | :--- | :--- |
| Level 0 · 最深沉底 | `--surface-lowest` | `#090A0D` | `#EDEDE8` | 左侧需求目录树、沉底轨道 |
| Level 1 · 主画布 | `--surface-low` (`--bg-canvas`) | `#0E1014` | `#F6F6F3` | 主工作区画布背景 |
| Level 2 · 一级表面 | `--bg-surface` | `#15171D` | `#FFFFFF` | 顶部栏、主卡片、侧边抽屉（配 `inset 0 1px 0` 极细高光） |
| Level 3 · 交互微表面 | `--surface-high` (`--bg-subtle`) | `#1C1F27` | `#EFEFE9` | 表头、次级按钮、Hover 态、嵌套控件 |
| Level 4 · 顶层浮层 | `--surface-highest` | `#252934` | `#E5E5DE` | 选中高亮、下拉菜单、`Ctrl/Cmd+K` 全局命令面板 |

### 1.1 M3 强制成对色彩角色（Paired Container / On-Container Roles）
- `--primary-container` / `--on-primary-container`
- `--success-container` / `--on-success-container`
- `--warning-container` / `--on-warning-container`（彻底杜绝亮黄底配纯白字）
- `--danger-container` / `--on-danger-container`

### 2. 文字与语义色（Text & Semantic Tokens）
- **主文本** `--ink-primary`：正文、标题、核心指标（对比度 ≥ 10:1）。
- **次文本** `--ink-secondary`：辅助说明、表单标签、非激活 Tab（对比度 ≥ 4.5:1，严禁灰底浅灰字）。
- **弱文本** `--ink-muted`：时间戳、快捷键提示、次要元信息（严禁用于核心业务内容）。
- **5 个唯一允许的语义强调色**：
  - **钴蓝 `--accent-cobalt`**：主操作 CTA、当前激活态、同步调用、本需求改造归属。
  - **翠绿 `--accent-emerald`**：成功、验证通过、200 返回、正向流转。
  - **青绿 `--accent-teal`**：异步事件、Kafka/MQ 解耦、上游触发。
  - **琥珀 `--accent-amber`**：限流/锁/缓存/共享基础设施、性能 SLA、警告。
  - **深红 `--accent-crimson`**：拦截、错误码、故障回滚/补偿、危险删除操作。
- **对比度铁律**：
  - **禁止在亮黄/亮蓝实心底上写纯白正文**（如 `+ 插入临时任务` 的黄底白字、空工作区大块亮蓝卡片）；实心强调按钮必须配经过验证的 `on-color`（深底配白字或亮底配深字），大面积卡片优先用 **表面底色 + 1.5px 强调边框 + 顶部/左侧色带** 表达主次。
  - **绝不单靠颜色传达状态**（WCAG 1.4.1）：激活态必须配下划线/左侧指示条，错误/成功态必须配图标或明确文字标签。

---

## 三、字体排版与间距韵律（Typography & Spacing）

### 1. 字体策略
- **界面无衬线**：`"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`
- **工程等宽字**：`"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace` — 专用于 API 路径、错误码、Redis Key、表名、版本号、时间戳、帧号。
- **数字对齐**：所有倒计时、耗时、进度、库存计数、帧数必须加 `.tabular-nums`（`font-variant-numeric: tabular-nums`），防止数字跳动造成水平抖动。

### 2. 字号阶梯（禁止正文字号 < 12px）
| 层级 | 字号 | 字重 | 行高 | 场景 |
| :--- | :--- | :--- | :--- | :--- |
| 页面/空态主标题 | `20px–24px` (`text-xl`/`2xl`) | `700` | `1.3` | 欢迎页、拆解看板标题 |
| 区块标题 | `14px–16px` (`text-sm`/`base`) | `600–700` | `1.4` | 弹窗标题、抽屉主标题 |
| 正文与控件 | `12px–13px` (`text-xs`–`13px`) | `400–500` | `1.5` | 导航、按钮、表格内容、说明文案 |
| 紧凑标签 / 元数据 | `11px` (`text-[11px]`) | `500–600` | `1.3` | Badge、Code Pill、表头（避免滥用 `9px/10px` 不可读极小字） |

### 3. 4/8px 间距韵律与防溢出规则
- 统一使用 `4 / 8 / 12 / 16 / 24px`（Tailwind `gap-1 / 2 / 3 / 4 / 6`、`p-2 / 3 / 4 / 6`），避免零散像素微调。
- **胶囊与工具栏防折行规范**：
  - 按钮、Tab、Chip 内部一律使用 `whitespace-nowrap shrink-0`，严禁出现 `分步演/示`、`业务目/标`、`编辑需/求` 这类中文两字断行。
  - 标签集合容器优先 `overflow-x-auto` 单行横滚（用于 Tablist）或 `flex-wrap gap-2`（用于多标签云），长文本内部采用 `min-w-0 truncate` 并补齐 `title` 悬停查看全称。
  - 长标识符（如 `COUPON_RATE_LIMITED`、`report_verification_result`）在窄列中应独立成行展示，严禁 `break-all` 硬截成 4 行碎片。

---

## 四、布局、响应式与无障碍硬规（Layout & A11y）

### 1. 断点与多栏降级策略（重点覆盖 `972px` / `1280px` / `1440px`）
| 视口宽度 | 左侧需求目录 | 主工作区 | 右侧详情/证据/Spec 抽屉 |
| :--- | :--- | :--- | :--- |
| `< 1024px` | 默认可一键收起 | 占满主宽度，不挤压 | 改为右侧浮层覆盖（`absolute inset-y-0 right-0 z-20 shadow-2xl`），默认收起 |
| `1024px–1279px` | 保持 `220px` 宽 | 自适应 | 默认收起，展开时浮层覆盖不挤压画布 |
| `≥ 1280px` | 保持 `240px` 宽 | 充裕展开 | 与主工作区并排展示（`380px–430px`） |

- **吸顶表头与滚动容器铁律**：需要使用 `position: sticky` 的表头/泳道列头，其父容器绝不能设 `overflow: hidden`（会破坏 sticky）；应使用外层 `overflow-auto` + 内层无裁剪。
- **浮层避让**：Toast 通知固定在右下角（`bottom-5 right-5`），绝不放在顶部居中遮挡子模式切换条。

### 2. 无障碍与语义 HTML（A11y Gate）
- **严禁嵌套交互控件**：绝不允许 `<button>` 里套删除 `<button>`（如卡片点击与删除按钮必须设为兄弟节点，或由外层容器 + 独立点击区构成）。
- **无盲图标原则**：所有图标按钮必须提供 `aria-label` 与 `title`；有可见文字旁边的装饰图标一律加 `aria-hidden="true"`。
- **主导航与 Tab 区分**：
  - 顶部主视图切换使用 `<nav aria-label="主功能导航">` + `aria-current="page"` + 底部形状下划线指示器；
  - 面板内子视图切换使用 `role="tablist"` + `role="tab"` + `aria-selected`。
- **数据表语义化**：契约表、错误码映射表、存储字段表必须使用语义化 `<table> / <thead> / <tbody> / <th>`，外包带 `role="region" tabindex="0"` 的可横滚容器。
- **表单下拉框统一品牌化（Customizable Select）**：全站 `<select>` 严禁裸露操作系统默认的直角黑框下拉菜单；通过 `@supports (appearance: base-select)` + `::picker(select)` + `option::checkmark` + `@starting-style` 统一赋予 M3 表面、圆角阴影、`--primary-container` 选中态与右对齐语义勾选，并在旧浏览器自动优雅降级。
- **键盘与减弱动效**：所有弹层支持 `Esc` 关闭、焦点可见（`:focus-visible` 轮廓对比度 ≥ 3:1）；全程尊重 `prefers-reduced-motion: reduce`。

---

## 五、动效分层与 Remotion 教学视频统一规范

### 1. Web UI 动效四级体系
1. **Feedback（反馈层，100–160ms）**：Hover、按压微缩、边框高亮、复制成功勾选。严禁动画修改 `width/height/padding` 造成布局抖动，只动 `transform` / `opacity` / `color`。
2. **Structural（结构层，180–260ms）**：抽屉展开收起、弹窗 `<dialog>` 入场/退场、Tab 切换。退场速度应略快于入场。
3. **Signature（招牌层）**：仅保留 1–2 个高辨识度场景（如 Remotion 教学视频舞台、甘特图多米诺联动推演），不在无关卡片上堆砌浮动/发光特效。
4. **Ambient（环境层）**：仅用于视频背景柔和聚光灯，离开视口或开启减弱动效时立即静止。

### 2. Remotion 教学视频风格统一铁律（Storyboard DSL）
为保证全团队所有需求与外部 AI Agent 生成的教学视频风格 **100% 统一**：
- **禁止自由生成 JSX/CSS**：AI 与 MCP 工具只能输出符合 `StoryboardSchema` 的结构化剧本 JSON，由 Prism 内置的统一 Remotion 分镜积木渲染。
- **锁定 5 个通用电影分镜积木（Scene Primitives）**：
  1. `surge_conflict`（冲突抛出：触发源 → 粒子洪流 → 巨型指标牌警报 → 防护盾升起）
  2. `gate_filter`（边缘双闸门：违规弹飞 vs 合法/幂等复用）
  3. `atomic_pipeline`（单线程/原子管道：并发排队 → 4 步指令 → 巨型翻牌与归零/冲突锁死）
  4. `dual_track_recovery`（上下双轨对照：上轨正常落库与异步推送 vs 下轨超时/失败爆红与逆向补偿回滚）
  5. `outcome_scorecard`（全景收束：4 张弹簧终态卡片 + 4 项压测/SLA 核心指标成绩单）
- **字数与留白硬约束**：每幕主标题 ≤ 26 字，底部电影主字幕 ≤ 48 字，单卡要点 ≤ 22 字，保证 1920×1080 缩放至任意预览窗口都像电影字幕一样清晰舒展。

---

## 六、当前 Prism 界面可立即推进的 UI 精修清单（Roadmap）

对照上述规范，后续可按以下批次持续升级 Prism 前端：

1. **第一批（已完成）**：工程蓝图多泳道工作台、顶部导航标签与下划线指示器、Toast 右下角避让、官方 `@remotion/player` 16:9 教学视频与统一分镜积木。
2. **第二批（建议下一轮推进）**：
   - 修复「拆解看板」卡片嵌套 `<button>` 问题；
   - 「任务与验证」右侧证据抽屉和「全景流图」右侧 Spec 面板改为 `<1280px` 自动收起/浮层，消除中屏挤压；
   - 修正「排期计划」`+ 插入临时任务` 黄底白字低对比度按钮、回放第 1 帧空态文案与关键帧底部裁切；
   - 升级空工作区「体验示例项目」卡片（以深色质感表面 + 钴蓝边框/柔和光晕替代高饱和大面积纯蓝块）。
3. **第三批（工程与性能）**：
   - `App.tsx` 四个主 Tab + `tutorialFixture` + `@remotion/player` 改为 `React.lazy` 按需懒加载，配合 Vite `manualChunks` 将首屏包体压至 `< 500 KB`；
   - 拆分 `RemotionSpecStudio.tsx`、`RemotionDemoPlayer.tsx` 与 `usePrismStore.ts` 超大单文件。
