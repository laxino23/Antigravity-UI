# Antigravity UI — Agent Instructions

## 项目概述
- 本项目为 macOS 版 Antigravity IDE 的无侵入 CDP 主题注入与界面增强引擎（原工作区 `~/.gemini/antigravity/scratch/agy-theme-cdp`，现已迁入 `~/Documents/Antigravity UI` 并设为唯一源码库）。
- **绝对禁区**：永不修改 `/Applications/Antigravity.app` 与 `~/.gemini/config/plugins/antigravity-pulse/` 源码。

## 核心入口
- `mac-pulse-bridge.css`：主题配色与全端组件覆写主阵地。
- `agy-theme-cdp.mjs`：CDP 守护进程、Shadow DOM 同步、DOM 右键菜单接管与实时验收探针（修改内联逻辑须递增 `BRIDGE_VERSION`）。
- `agy-theme.sh`：运维入口（`restart` / `status` / `set-theme` / `build` / `install-launchd` / `restore`）。
- 详细八区全端同步规范与验收清单见全局技能 `agy-theme-customization`。

## 项目日志与待办（先读）
- 盘点或接手前先读 [`PROJECT_LOG.md`](./PROJECT_LOG.md)；细查某方向只读对应 `project-log/<zone>.md`，非必要不扫全仓。
- 每次完成工作、阶段进展或被要求盘点/查状态时：先 `plog.py check` 相关分区 → 无变化按分区日志回复 → 有变化只重盘该区并 `stamp`，再回复。
- 并行子任务不写日志，由主会话验收后统一写。
