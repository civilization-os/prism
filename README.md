<div align="center">

# Prism

**面向开发团队的动态化、MCP 原生需求建模、多米诺排期演化与验证回流中枢**

[![Release](https://img.shields.io/github/v/release/civilization-os/prism?style=flat-square&color=1d4ed8)](https://github.com/civilization-os/prism/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/civilization-os/prism/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/civilization-os/prism/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6?style=flat-square)](https://www.typescriptlang.org/)
[![MCP](https://img.shields.io/badge/MCP-Native%2029%20Tools-059669?style=flat-square)](https://modelcontextprotocol.io/)
[![Platform](https://img.shields.io/badge/Windows-x64%20NSIS%20Installer-0078d4?style=flat-square)](https://github.com/civilization-os/prism/releases/latest)
[![License](https://img.shields.io/github/license/civilization-os/prism?style=flat-square)](./LICENSE)

[核心特性](#-核心特性) · [架构设计](#-架构设计) · [桌面安装](#-安装与快速开始) · [MCP 接入](#-mcp-接入指南) · [本地开发](#-本地开发与打包) · [发版流程](#-cicd-与发版流程)

</div>

---

## 产品定位与边界

Prism 专注研发团队内部从**需求拆解 → 业务流与动画演示 → 排期演化 → 自动化验证**的核心链路，用**业务优先的动态数据流与分段 Remotion 动画槽位**替代静态 PRD，用**可回放的依赖排期甘特图**替代覆盖式静态排期，并通过 **UI 与 MCP 100% 能力对齐**实现人机无缝协作。

| 维度 | Prism 专注解决 | 明确不做（Non-Goals） |
| :--- | :--- | :--- |
| **需求建模** | `项目 → 主需求 (REQ) → P 级子需求 (P0–P3)` 分层拆解、上下游数据流、业务约束与 Remotion 动画槽位 | 上游商业需求池、跨部门多级审批流 |
| **排期计划** | DAG 依赖排期、CPM 关键路径、临时插单自动顺延、试排预览与变更历史回放 | 覆盖式静态甘特图、工时考勤/绩效核算 |
| **任务与验证** | 验证点定义、外部 Agent 证据回流槽、失败自动回流修复任务与版本封板门禁 | 内置测试执行/视频渲染引擎（执行与渲染交给外部 MCP Agent） |
| **协作方式** | 本地优先（SQLite 单文件零配置）、Web/桌面 UI 与标准 MCP Tool 1:1 能力对等 | 下游客户验收门户、绑定特定大模型或 Agent 框架 |

---

## 核心特性

### 1. 研发级多层级需求目录
* 完整建模 **`项目 (PRJ) → 主需求 (REQ) → 拆解子需求 (P0/P1/P2/P3) → 执行任务 (Task) → 验证点 (Verification)`**。
* 左侧可折叠需求目录支持项目切换、主需求展开/收起、快捷拆解，以及全链路**原地二次确认删除**（主需求删除自动级联清理子需求）；点击主需求进入**拆解看板**，支持一行自然语言快速拆解子需求。

### 2. 业务流：Remotion 16:9 教学视频工作室 · 工程蓝图 · 需求体检
围绕研发最关心的核心信息组织视图：**16:9 电影级分镜演示、多泳道周边交互、数据血缘、完整接口/存储/MQ 契约、实体状态机与 8 维工程就绪度体检**。
* **Remotion 教学视频工作室（`@remotion/player` + `@remotion/transitions`）**：
  * 内置 **7 种锁定视觉规范的声明式分镜原语**（`surge_conflict`、`gate_filter`、`atomic_pipeline`、`dual_track_recovery`、`outcome_scorecard`、`state_machine`、`data_lineage`），自动结合 `@remotion/transitions` 弹簧淡入/滑动转场渲染 1920×1080 @ 30fps 教学视频；
  * 支持 **「暗夜影院 / 浅色幕布（Paper Keynote）」** 一键切换、**Web Audio 克制微音效引擎**（带静音记忆）、**右侧分镜微调抽屉**（实时调整标题/字幕/时长/排序并写回需求）、以及**一键导出**（Chromium 区域裁剪录制 `.webm` 视频、逐幕评审讲解稿 `.md` 与 Remotion 分镜 `.json`）；仍通过右上角 `⋯` 菜单完整兼容外部 MP4 / URL 挂载（后端提供 `HTTP 206` Range 流式拖动）。
* **工程蓝图与 8 维需求就绪度体检（Spec Audit + ADR）**：
  * 按参与方划分系统泳道（本需求改造 / 上游 / 外部依赖 / 共享基础设施），清晰标示同步调用、同步返回、异步 MQ 事件与异常补偿回滚路径；
  * 内置确定性 **8 维需求工程就绪度体检引擎**（入口入参、主链路、约束与错误码、异常回滚、下游落点、不变量与不做边界、多场景验收、待拍板问题清零），点击蓝图顶栏「就绪度 %」徽章展开体检清单，一键「去补全 →」直达完整结构化表单；
  * 支持 **待拍板问题与架构决策记录（Open Questions & ADR）**，支持**从蓝图场景一键批量派生 Given/When/Then 验证点**，并可一键复制含就绪度评分、ADR 与验收用例的完整工程 Spec。
* **shadcn/ui × Google M3 极简桌面级工作台**：
  * 遵循 [UI_DESIGN_SYSTEM.md](./docs/UI_DESIGN_SYSTEM.md) 五级表面明度阶梯，全面采用 **Radix UI Primitives**（`Dialog` / `Sheet` / `Select` / `DropdownMenu` / `Tabs` / `Tooltip`）、**`react-resizable-panels` 可拖拽分栏**（左侧目录、蓝图契约检查器、验证证据抽屉均支持自由拖拽缩放）与 **Sonner 堆叠通知**，全站零原生 `<select>` 与原生模态弹窗；支持 `Ctrl/Cmd + K` 全局命令面板与 Remotion 引擎懒加载分包。

### 3. 图生任务与契约先行解耦
* 一键从业务流节点生成 DAG 研发任务，自动继承上下游前置依赖。
* 开启**契约先行**自动生成前置接口契约 / Mock 轻节点，完成后前后端任务自动分叉并行；任意任务支持一键跳回业务流上下文定位与原地二次确认删除。

### 4. 排期计划与变更历史回放
* 纯函数 CPM 关键路径算法 + 人员日负载热力条 + 联调缓冲。
* **试排预览 & 临时插单**：横向拖拽任务条实时联动下游顺延并提示发版影响；支持向任意负责人时间轨**插入临时任务**，自动切分挤压重叠任务并级联更新下游。
* **变更回放**：基于 `timeline_events` 事件溯源（Event Sourcing），完整回放从初始基线到交付期间的所有调整、插单与修复过程，顶部流图状态同步点亮。

### 5. 任务与验证、版本门禁与 IM 通知
* **Agent 证据槽**：外部 Agent（如 `browser-use`、`computer-use`、`ssh-mcp`）执行完毕后通过 MCP 回传状态与执行证据（截图、响应 JSON、终端日志、耗时），失败时可自动派生修复任务写回排期。
* **版本门禁（Release Gate）**：实时汇总版本下任务进度与验证通过率，未就绪版本强制封板提供二次告警确认，封板后冻结不可变审计快照。
* **实体字典 & IM Webhook**：统一维护服务/仓库/环境/数据表名并自动联想补全；支持飞书、钉钉、企业微信、Slack 与通用 JSON Webhook 事件推送。

### 6. 零污染示例项目模式
* 正式 SQLite 数据库默认**零预置脏数据**，开箱即干净工作区。
* 随时可在空工作区或「设置」中打开纯内存**示例项目**，零写入体验完整多层级需求拆解、业务流、5 章节交互动画演示、排期回放与验证闭环。

---

## 架构设计

UI 与 MCP 共享 `@prism/core` 统一 Command 层，确保人工操作与外部 Agent 调用行为完全一致，并通过 WebSocket 实时同步到所有已连接界面。

```mermaid
flowchart LR
  UI["Web / Electron Desktop UI\n(React 19 · 业务流 · Remotion 分段播放器 · 排期甘特)"]
  Agent["External AI Agents\n(Remotion Agent / Cursor / Claude / browser-use / ssh-mcp)"]

  subgraph Server["apps/server (Hono + WebSocket)"]
    REST["REST API & HTTP 206 Media (/api/*)"]
    WS["WebSocket Hub (/ws)"]
    HTTPMCP["Streamable HTTP MCP (/mcp)"]
  end

  StdioMCP["packages/mcp (stdio)"]
  Core["packages/core\n(Zod Schema · CPM Scheduler · Event Projector · Commands)"]
  DB[("packages/db\nDrizzle ORM + SQLite")]
  Webhook["IM Webhook Dispatcher\n(Feishu / DingTalk / WeCom / Slack)"]

  UI <-->|HTTP & Live WS| REST
  UI <--> WS
  Agent -->|Streamable HTTP| HTTPMCP
  Agent -->|stdio| StdioMCP

  REST --> Core
  HTTPMCP --> Core
  StdioMCP --> Core

  Core --> DB
  Core -.->|Realtime Broadcast| WS
  Core -.->|Key Events| Webhook
```

### Monorepo 目录结构

| 包路径 | 包名 | 职责说明 |
| :--- | :--- | :--- |
| `packages/core` | `@prism/core` | 无框架依赖的领域核心：Zod Schema（含 Remotion 演示与章节）、DAG/CPM 排期纯函数、Event Sourcing 重放器、自然语言合成器与统一 Command 层 |
| `packages/db` | `@prism/db` | Drizzle ORM Schema、SQLite（`better-sqlite3`）客户端、幂等增量迁移与 Repository 实现 |
| `packages/mcp` | `@prism/mcp` | 官方 `@modelcontextprotocol/sdk` MCP Server，将 Command 层 1:1 暴露为 29 个标准 Tools（支持 `stdio` 与 Streamable HTTP） |
| `apps/server` | `@prism/server` | Hono HTTP API、HTTP 206 本地视频流/上传接口、WebSocket 广播中心、Streamable HTTP `/mcp` 挂载、OpenAI 兼容 LLM 适配与 Webhook 分发器 |
| `apps/web` | `@prism/web` | React 19 + Vite + Tailwind CSS v4 + shadcn/ui (Radix UI / Resizable / Sonner) + Zustand + Framer Motion + Remotion Player/Transitions + React Flow/ELK 前端应用 |
| `apps/desktop` | `@prism/desktop` | 无边框现代 Electron 35 桌面壳（托盘常驻、开机自启）与标准 Windows x64 NSIS Modern UI 2 安装程序脚本 |

---

## 安装与快速开始

### 方式一：Windows 桌面端安装（推荐）

前往 [GitHub Releases](https://github.com/civilization-os/prism/releases/latest) 下载最新的 `Prism-Setup-<version>-x64.exe` 及 `SHA256SUMS.txt`：

* **免环境依赖**：内置 Electron 35、Prism 服务端与原生 Windows x64 SQLite，目标机器无需安装 Node.js。
* **标准 NSIS 安装向导**：支持简体中文/英文、自定义安装目录、桌面/开始菜单快捷方式、开机自启（保持本地 `http://127.0.0.1:3456/mcp` 常驻）与标准卸载。
* **安全覆盖升级**：安装与卸载前自动检测并停止运行中的 `Prism.exe`（含托盘驻留进程），保留 `%APPDATA%\Prism\prism.db` 本地数据并自动执行幂等表结构迁移。

### 方式二：源码启动（Web + Server）

**环境要求**：Node.js `>= 20.0.0`、`pnpm`（推荐使用 Corepack 启用 `pnpm@12`）。

```bash
# 1. 安装依赖
pnpm install

# 2. 全量构建并运行单元测试
pnpm build
pnpm test

# 3. 并行启动后端 (:3456，含 /api、/ws、/mcp) 与前端开发服务器 (:5173)
pnpm dev
```

---

## MCP 接入指南

### 1. Streamable HTTP（推荐，支持与桌面端/浏览器实时联动）

启动 Prism 桌面客户端或 `pnpm dev` 后，在支持 MCP 的客户端（Cursor、Claude Code、Codex 等）中配置：

```json
{
  "mcpServers": {
    "prism": {
      "url": "http://127.0.0.1:3456/mcp"
    }
  }
}
```

### 2. 本地 `stdio` 直连

```json
{
  "mcpServers": {
    "prism": {
      "command": "pnpm",
      "args": ["--filter", "@prism/mcp", "start"],
      "env": {
        "PRISM_DB_PATH": "/absolute/path/to/prism.db"
      }
    }
  }
}
```

### 3. 已注册 MCP Tools（共 29 个，与 UI 1:1 对齐）

| 领域 | MCP Tools |
| :--- | :--- |
| **项目、需求与动画演示** | `list_projects`, `upsert_project`, `delete_project`, `list_features`, `get_feature_detail`, `upsert_feature_spec`, `delete_feature`, `generate_feature_spec`, `attach_feature_demo` |
| **任务与排期计划** | `derive_tasks_from_graph`, `upsert_task`, `delete_task`, `get_schedule`, `commit_schedule`, `insert_adhoc_task`, `get_timeline_events` |
| **验证点与证据回流** | `list_verifications`, `upsert_verification`, `report_verification_result` |
| **版本门禁与实体字典** | `list_entities`, `upsert_entity`, `delete_entity`, `list_releases`, `upsert_release`, `freeze_release`, `list_release_gates` |
| **IM Webhook 通知** | `list_webhooks`, `upsert_webhook`, `delete_webhook` |

---

## 环境变量配置

| 变量名 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `PORT` | `3456` | Prism HTTP API / WebSocket / MCP 服务端口 |
| `HOST` | `0.0.0.0`（桌面端 `127.0.0.1`） | 服务监听地址 |
| `PRISM_DB_PATH` | `./data/prism.db`（桌面端 `%APPDATA%\Prism\prism.db`） | SQLite 数据库文件路径 |
| `PRISM_WEB_DIST` | 未设置 | 可选，指定后端托管的静态前端构建目录 |
| `PRISM_LLM_API_KEY` | 未设置 | 可选，配置后自然语言生成 6 维 Spec 将调用 OpenAI 兼容模型；未配置时自动使用本地结构化合成引擎 |
| `PRISM_LLM_BASE_URL` | `https://api.openai.com/v1` | 可选，OpenAI 兼容 API Base URL |
| `PRISM_LLM_MODEL` | `gpt-4o-mini` | 可选，LLM 模型名称 |
| `PRISM_VERSION` | `package.json` 版本号 | 打包 Windows 安装包时注入的版本号 |

---

## 本地开发与打包

### 常用命令

| 命令 | 说明 |
| :--- | :--- |
| `pnpm dev` | 并行启动 `@prism/server`（3456）与 `@prism/web`（5173） |
| `pnpm build` | 按依赖顺序构建核心包、服务端与前端产物 |
| `pnpm typecheck` | 全仓库 TypeScript 严格类型检查（含 `@prism/desktop`） |
| `pnpm test` | 运行全部 5 个包的 Vitest 单元测试套件 |
| `pnpm build:win` | 构建完整 Windows x64 安装程序（需系统已安装 `makensis` / NSIS 3.x 与 `python3`） |

### 打包标准 Windows 安装程序

```bash
# Ubuntu / Debian 首次安装 NSIS 编译器
sudo apt-get update && sudo apt-get install -y nsis

# 生成 apps/desktop/release/Prism-Setup-<version>-x64.exe 与 SHA256SUMS.txt
PRISM_VERSION=0.2.0 pnpm build:win
```

打包脚本会自动下载校验与 Electron ABI 匹配的官方 Windows x64 `better_sqlite3.node` PE32+ 原生模块，并执行二进制审计确保产物内零 Linux ELF 混入。

---

## CI/CD 与发版流程

* **持续集成（[`.github/workflows/ci.yml`](./.github/workflows/ci.yml)）**：每次推送 `main` 或提交 PR 时自动执行 `pnpm build`、`pnpm typecheck`、`pnpm test` 与桌面端预检打包。
* **标签自动发版（[`.github/workflows/release.yml`](./.github/workflows/release.yml)）**：推送语义化版本标签（`v*`）后自动编译 `Prism-Setup-<ver>-x64.exe`、`SHA256SUMS.txt` 并发布到 GitHub Releases：

```bash
git tag -a v0.2.0 -m "Prism v0.2.0"
git push origin v0.2.0
```

---

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
