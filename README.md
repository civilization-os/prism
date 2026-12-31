# Prism

面向开发团队自用的**动态化、MCP 原生**需求建模、多米诺排期演化与验证证据回流中枢。

## 核心能力（Phase 1 ～ Phase 3 全部落地）

1. **6 维结构化 Spec + 类 Remotion 实时流图动画引擎**
   - 支持**自然语言一键生成 6 维 Spec**（配置 `PRISM_LLM_API_KEY` 自动调用 OpenAI 兼容大模型，未配置时零延迟走本地结构化合成引擎）、结构化表单录入或直接粘贴 MCP/AI JSON。
   - ELK 自动排版、播放/暂停（`Space`）、单步推进（`←`/`→`）、镜头自动 `fitView` 聚焦、活的数据胶囊悬停/点击展开 JSON Payload Diff，以及点击「约束安检门」实时切换异常兜底流。
2. **图生任务与契约先行解耦**
   - 一键从流图节点派生 DAG 执行任务，开启「契约先行」自动生成前置接口契约/Mock 节点，使前后端任务自动分叉并行。
3. **多米诺演化甘特图 + 15 秒延时摄影回放**
   - 纯函数 CPM 关键路径算法 + 人员日负载热力条 + 联调缓冲槽。
   - 支持 60fps What-If 沙盒拖拽试排与提交关键帧；支持**突发插单块（Ad-hoc Interrupt）**物理切分并挤压下游依赖。
   - 基于 `timeline_events` Event Sourcing 实现 15 秒演化延时摄影回放，上方功能流图同步点亮节点状态。
4. **测试验证闭环与外部 Agent 证据槽**
   - 外部 Agent 通过 MCP 回传状态与执行证据（截图、响应 JSON、终端日志、耗时），验证失败支持自动派生修复任务或突发插单块写入甘特图。
5. **轻量版本门禁 + 全局实体字典 + IM Webhook 通知**
   - 版本门禁实时汇总任务完成度、验证通过率与阻塞项，封板冻结不可变快照并支持审计查看。
   - 全局实体字典在编辑 Spec 与验证点时自动联想补全。
   - 支持飞书 / 钉钉 / 企业微信 / Slack / 通用 JSON Webhook，自动监听「验证全绿 / 验证失败 / 阻塞解除 / 临时插单延期 / 版本封板」事件并保留投递日志。
6. **UI 与 MCP 100% 能力对齐 + 零污染交互式教程沙盒**
   - 所有读写均走 `@prism/core` 统一 Command 层，同时暴露 REST API（`/api/*` + WebSocket `/ws`）与 MCP Server（`stdio` + Streamable HTTP `/mcp`）。
   - 正式 SQLite 数据库保持零预置脏数据；随时可在「设置」中开启纯内存「交互式教程沙盒」。

## 快速开发启动

```bash
pnpm install
pnpm build
pnpm test

# 并行启动后端服务 (:3456, 含 /api, /ws, /mcp) 与前端开发服务器 (:5173)
pnpm dev
```

## 构建标准 Windows 安装程序（NSIS `.exe` 向导）

```bash
pnpm build:win
```

输出产物：`apps/desktop/release/Prism-Setup-0.1.0-x64.exe`
- 标准 Windows **NSIS Modern UI 2 (Unicode)** 向导安装程序（支持简体中文 / 英文语言选择、欢迎页品牌横幅、许可协议、自定义安装目录、组件勾选桌面/开始菜单/开机自启、LZMA 整体高压缩、控制面板「应用和功能」注册及标准卸载程序）。
- 内嵌完整 Electron 35 + Prism 服务端 + 原生 Windows x64 SQLite（数据存储于 `%APPDATA%\Prism\prism.db`）+ 系统托盘常驻与本地 `http://127.0.0.1:3456/mcp` 端点，目标 Windows 机器无需预装 Node.js。

## MCP 接入方式

### 1. Streamable HTTP（推荐，支持浏览器/桌面端实时 WebSocket 同步）
```json
{
  "mcpServers": {
    "prism": {
      "url": "http://localhost:3456/mcp"
    }
  }
}
```

### 2. 本地 stdio 直连
```json
{
  "mcpServers": {
    "prism": {
      "command": "pnpm",
      "args": ["--filter", "@prism/mcp", "start"],
      "env": {
        "PRISM_DB_PATH": "./data/prism.db"
      }
    }
  }
}
```
