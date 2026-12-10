# Antigravity UI

Non-invasive macOS UI theme engine, sidebar/context-menu enhancer, model-picker & RGB effort-slider renderer, and `antigravity-pulse` dashboard color-sync daemon for **Antigravity IDE**.

通过 macOS 本地 CDP（`DevToolsActivePort`）无侵入注入，**不修改 `/Applications/Antigravity.app` 应用包，也不修改 `antigravity-pulse` 插件源码**；随时可一键热更新或无损还原。

---

## Highlights / 核心特性

- **多套精调亮暗双模主题**：
  - `bauhaus`（包豪斯）：黑灰炭画布 + 暗色黄金强调色 `#E8B931` / 亮色 `#1E56A0`
  - `nebula`（星云紫）：深紫画布 + 荧光绿 `#39FF14` 强调色 +「荧光绿 × 青蓝 × 星云紫」三色流光走马灯外框
  - `kanagawa`（神奈川）：浮世绘深蓝青画布 + 珊瑚橙 `#FFA066` 强调色 +「珊瑚橙 × 浪青 × 浮世绘蓝」波浪渐变
  - 另含 `google`、`edgerunners`、`claude`、`codex` 与 `off` 原生模式
- **全端八区主题同步**：
  - 画布、侧边栏、浮窗层级统一变量桥接，同步 `antigravity-pulse` 内联条、所有 Shadow DOM 悬停浮窗与侧边栏面板 iframe
  - 侧边栏顶部双 Hero 卡片（`+ 新建对话` / `自动化任务` 含动态数量角标与按压微动效），插件区置顶并无损停靠 `agy 仪表盘` 与插件管理入口
  - 支持项目右键菜单「更改项目图标…」自定义上传 PNG/JPG/WebP/GIF/SVG、12 款彩色徽章或 Emoji（持久化在 `localStorage`）
- **DOM 级右键菜单接管 & 简体中文补齐**：
  - 原型级接管项目/对话右键菜单为 Chromium Base UI DOM 弹窗，随主题自适应毛玻璃与强调色，替换统一线宽单色 `Reveal in Finder` 图标，完整汉化一二级菜单并去重英文置顶项
- **液态毛玻璃模型选择器 & 恒定 RGB 七彩火球推理滑块**：
  - 融合 [cool-boy2024/antigravity-studio-kit](https://github.com/cool-boy2024/antigravity-studio-kit) 的液态毛玻璃模型选择器，选中项与轨道随当前主题联动
  - 推理深度滑块前端火球与 120Hz 粒子流光拖尾恒定保持 RGB 七彩特效，速度与粒子强度随 `Minimal / Low / Medium / High / XHigh` 动态变化

---

## Project Structure / 目录结构

```text
Antigravity UI/
├── agy-theme-cdp.mjs            # CDP 实时注入守护进程与 DOM/Shadow DOM 同步引擎
├── mac-pulse-bridge.css         # 主题配色与组件样式覆盖主阵地（末端覆写层）
├── agy-theme.sh                 # CLI 运维脚本（start/stop/restart/status/set-theme/install-launchd）
├── build-fused-bundle.mjs       # 融合资产构建脚本（生成 assets/）
├── build-ultraman-poses.mjs     # 角色姿态资产生成脚本
├── mac-i18n-overrides.json      # 简体中文界面与右键菜单汉化覆盖词典
├── assets/                      # 运行时静态资源（theme.css / renderer.js / localization_dict.json / 姿态资产）
└── backup-pre-studio-fusion/    # 构建基础资产（供 build-fused-bundle.mjs 使用）
```

---

## Quick Start / 快速开始

### Prerequisites / 环境要求
- macOS + Node.js (`>= 18`)
- Antigravity IDE running with local CDP (`DevToolsActivePort`)

### Commands / 常用命令

```bash
# 1. 一键安装 macOS LaunchAgent 开机自启并立即启动守护进程
./agy-theme.sh install-launchd

# 2. 查看守护状态与实时 DOM 验收探针
./agy-theme.sh status

# 3. 切换主题（bauhaus / nebula / kanagawa / google / edgerunners / claude / codex / off）
./agy-theme.sh set-theme bauhaus

# 4. 修改样式或脚本后热重启同步
./agy-theme.sh restart

# 5. 显式刷新当前 Antigravity 页面样式
./agy-theme.sh reload

# 6. 从上游拉取 antigravity-studio-kit 并重新构建融合资产
./agy-theme.sh update-assets

# 7. 停止守护并立即无损还原原生界面
./agy-theme.sh restore

# 8. 卸载 LaunchAgent 开机自启
./agy-theme.sh uninstall-launchd
```

---

## Customization Notes / 二次开发说明

- 日常调色、按钮/菜单/侧边栏选择器覆写请直接修改 `mac-pulse-bridge.css`，然后运行 `./agy-theme.sh restart` 即可热生效。
- 若修改了 `agy-theme-cdp.mjs` 中的内联注入逻辑或 Shadow DOM CSS，请先递增其中的 `BRIDGE_VERSION`，再运行 `node --check agy-theme-cdp.mjs && ./agy-theme.sh restart`。

---

## Credits / 致谢

- Community Kit v3.0.0 base theme architecture
- [cool-boy2024/antigravity-studio-kit](https://github.com/cool-boy2024/antigravity-studio-kit) for the frosted-glass model picker & effort slider visual inspiration
