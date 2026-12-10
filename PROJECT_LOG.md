# Antigravity UI 项目日志
> 最后更新：2026-12-10 12:24 · 更新者：AGY · 架构：分区指纹（plog）

## 1. 概况（≤6 行）
- 阶段：已从 `scratch/agy-theme-cdp` 正式独立为 `~/Documents/Antigravity UI`，并托管至 GitHub 公开仓库 `laxino23/Antigravity-UI`。
- 核心能力：macOS 无侵入 CDP 主题注入、八区全端同步（含 `antigravity-pulse` Shadow DOM 与面板 iframe）、DOM 右键接管与汉化、自定义项目图标、液态模型选择器与恒定 RGB 火球推理滑块。
- 运行态：通过 macOS LaunchAgent（`com.antigravity.ui-theme-cdp`）常驻自启，旧 `scratch/agy-theme-cdp` 路径保留软链接兼容。

## 2. 分区（由 plog 自动维护）
<!-- zones:start -->
| 分区 | 摘要 | 最后核对 | 文件 |
|---|---|---|---|
| CDP 主题引擎与样式覆写 (`theme-engine`) | 已迁入 Documents/Antigravity UI，切换通用 LaunchAgent 标签与 install-launchd | 12-10 12:23 | [theme-engine.md](./project-log/theme-engine.md) |
| 融合资产与构建脚本 (`assets-build`) | 含融合 theme.css / renderer.js / 简体词典与姿态资产，可通过 agy-theme.sh build 重建 | 12-10 12:23 | [assets-build.md](./project-log/assets-build.md) |
<!-- zones:end -->

## 3. 跨区待办 P0（≤5 条）
- （暂无紧急阻塞项）

## 4. 索引
| 类别 | 路径 | 说明 |
|---|---|---|
| 日志工具 | ~/.gemini/config/scripts/plog.py | check/stamp/add/render |
| 运维脚本 | ./agy-theme.sh | start/stop/restart/status/set-theme/install-launchd |
| 定制规范 | ~/.agents/skills/agy-theme-customization/SKILL.md | 八区全端同步检查清单与验收 Runbook |
