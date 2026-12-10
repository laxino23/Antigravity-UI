# Antigravity UI

<p align="center">
  <strong>Non-invasive macOS UI theme engine, Git/GitHub &amp; Prompts quick-dock, frosted model picker with RGB fireball effort slider, and <code>antigravity-pulse</code> color-sync daemon for Antigravity IDE.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Platform-macOS-black?style=flat-square&logo=apple" alt="macOS" />
  <img src="https://img.shields.io/badge/Injection-Non--Invasive%20CDP-39FF14?style=flat-square" alt="Non-Invasive CDP" />
  <img src="https://img.shields.io/badge/Node.js-%3E%3D18-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Themes-Bauhaus%20%7C%20Nebula%20%7C%20Kanagawa%20%2B%205-E8B931?style=flat-square" alt="Themes" />
</p>

通过 macOS 本地 CDP（`DevToolsActivePort`）无侵入实时注入，**绝不修改 `/Applications/Antigravity.app` 应用包，也不修改 `antigravity-pulse` 插件源码**；支持热重载与一键无损还原。

---

## Showcase / 核心界面预览

### 1. 输入框顶部 Git / GitHub 状态栏 & `PROMPTS` 提示词一键生成面板

输入框正上方集成极简双胶囊栏：左侧实时显示当前工作区 **Git 分支与 GitHub 快捷入口**，右侧点击 **`PROMPTS`** 即可展开高频指令菜单（内置 `HANDOFF 交接`、`CLEAN 去噪开新执行`、`/btw 分支侧聊` 以及「推进与规划 / 质检与收尾 / 排障与止损 / 快捷操作」四大分组），点击直接生成并填入规范提示词。

<p align="center">
  <img src="docs/screenshots/01-composer-git-prompts.png" width="760" alt="Composer Git/GitHub Bar & Prompts Quick Generator" />
</p>

---

### 2. 液态毛玻璃模型选择器 & 恒定 RGB 七彩火球推理滑块

融合 [cool-boy2024/antigravity-studio-kit](https://github.com/cool-boy2024/antigravity-studio-kit) 的液态毛玻璃质感：常规模型、调度模型（`Orchestrator`）与轨道随当前主题自动变色，而**思考深度前端火球与 120Hz 粒子拖尾恒定保持 RGB 七彩流光**，速度与特效强度随 `Low / Med / High / Ex High` 实时变化。

<p align="center">
  <img src="docs/screenshots/02-model-picker-rgb-slider.png" width="760" alt="Frosted Model Picker & RGB Fireball Effort Slider" />
</p>

---

### 3. 三套精调主题对比（三色走马灯外框 × 仪表盘全端同步）

每套主题均采用「**主题强调色 × 过渡桥梁色 × 画布同色系发光**」三色循环外框，并同步覆盖输入框、右侧语音/发送按钮、`PROMPTS` 胶囊、`antigravity-pulse` 内联仪表盘与所有 Shadow DOM 浮窗：

| 主题 | 视觉风格 | 实拍效果 |
| --- | --- | --- |
| **`bauhaus`（包豪斯）** | 黑灰炭画布 + 黄金强调色 `#E8B931` + 红黄蓝三原色流光 | <img src="docs/screenshots/04-theme-bauhaus.png" width="520" alt="Bauhaus Gold Theme" /> |
| **`nebula`（星云紫）** | 深紫画布 + 荧光绿 `#39FF14` × 青蓝 `#38E8FF` × 星云紫 `#A855F7` | <img src="docs/screenshots/05-theme-nebula.png" width="520" alt="Nebula Neon Green Theme" /> |
| **`kanagawa`（神奈川）** | 浮世绘深蓝青画布 + 珊瑚橙 `#FFA066` × 浪青 `#7FB4CA` | <img src="docs/screenshots/06-theme-kanagawa.png" width="520" alt="Kanagawa Coral Orange Theme" /> |

---

### 4. `antigravity-pulse` GitHub 风格用量热力图 & 侧边栏 Hero 卡片

左侧边栏升级为双 `38px` 主题渐变 Hero 卡片（`+ 新建对话` / `自动化任务` 含动态数量角标），插件区置顶并无损停靠 `agy 仪表盘`；点击仪表盘内联条即可展开与当前主题完全同步的 **GitHub 风格年度 Token 活跃热力图**。

<table>
  <tr>
    <td align="center" width="66%">
      <img src="docs/screenshots/03-pulse-usage-heatmap.png" alt="Agy Pulse GitHub-Style Token Usage Heatmap" />
      <br /><sub><strong>GitHub 风格年度 Token 用量热力图（随主题自适应金/绿/橙边框）</strong></sub>
    </td>
    <td align="center" width="34%">
      <img src="docs/screenshots/07-sidebar-hero-and-icons.png" alt="Sidebar Dual Hero Cards & Docked Plugins" />
      <br /><sub><strong>侧边栏双 Hero 卡片 + 置顶停靠插件区</strong></sub>
    </td>
  </tr>
</table>

---

## AI Quick Prompts / 给 AI 的一键提示词（复制即用）

如果你正在使用 **Antigravity**（或其他 Coding Agent），直接展开下面任意一个提示词，复制粘贴进对话框即可让 AI 自动帮你完成安装、调色或扩展 `PROMPTS` 模板：

<details>
<summary><strong>🚀 提示词 1：一键克隆安装、配置 macOS 开机自启并切换主题</strong>（点击展开）</summary>

```text
请帮我安装并启用 https://github.com/laxino23/Antigravity-UI ：
1. 将仓库克隆到 ~/Documents/Antigravity UI；
2. 执行 ./agy-theme.sh install-launchd 安装 macOS LaunchAgent 开机自启并启动守护进程；
3. 切换到 bauhaus 主题（也可以换成 nebula 或 kanagawa），等待 3 秒后运行 ./agy-theme.sh status 验证 bridgeVersion、hasBridgeCss 和 pulseShadowThemeInjected 全部为 true；
4. 严禁修改 /Applications/Antigravity.app 或 antigravity-pulse 插件源码。
```

</details>

<details>
<summary><strong>🎨 提示词 2：定制一套自己的专属主题配色（八区全端同步 + 三色走马灯）</strong>（点击展开）</summary>

```text
请基于 ~/Documents/Antigravity UI/mac-pulse-bridge.css 为我定制一套新的暗色主题（主画布色：#____，主体强调色：#____，过渡色：#____）：
1. 同步覆盖画布、侧边栏 Hero 卡片与全量 Icon、body.theme-dark 的 --primary 桥接、输入框三色循环走马灯外框、右侧发送/语音按钮、DOM 右键菜单以及 antigravity-pulse Shadow DOM 浮窗；
2. 模型选择器选中项随新主题同步，但推理深度滑块前端火球与后端粒子拖尾必须保持恒定 RGB 七彩，不可改回单色；
3. 改完后运行 ./agy-theme.sh restart 与 ./agy-theme.sh status 验证生效。
```

</details>

<details>
<summary><strong>⚡ 提示词 3：在输入框上方 PROMPTS 面板里新增我的专属快捷指令</strong>（点击展开）</summary>

```text
请在 ~/Documents/Antigravity UI/agy-theme-cdp.mjs 的快捷指令面板（#agy-quick-dock / PROMPTS）里新增以下快捷提示词按钮：
- 分类：[例如：推进与规划 / 质检与收尾]
- 名称：[例如：发布前全检]
- 点击填入内容：[写上你想一键生成的完整提示词]
修改完成后递增 BRIDGE_VERSION，运行 node --check agy-theme-cdp.mjs 校验语法，并执行 ./agy-theme.sh restart 热更新生效。
```

</details>

---

## Quick Start / 手动命令速查

### 环境要求
- macOS + Node.js (`>= 18`)
- Antigravity IDE（本地 CDP `DevToolsActivePort` 开启）

```bash
# 1. 克隆仓库
git clone https://github.com/laxino23/Antigravity-UI.git "$HOME/Documents/Antigravity UI"
cd "$HOME/Documents/Antigravity UI"

# 2. 一键安装 macOS LaunchAgent 开机自启并启动守护进程
./agy-theme.sh install-launchd

# 3. 查看运行状态与实时 DOM 验收探针
./agy-theme.sh status

# 4. 切换主题（bauhaus / nebula / kanagawa / google / edgerunners / claude / codex / off）
./agy-theme.sh set-theme nebula

# 5. 修改样式或脚本后热重启同步
./agy-theme.sh restart

# 6. 停止守护并立即无损还原原生界面
./agy-theme.sh restore

# 7. 卸载 LaunchAgent 开机自启
./agy-theme.sh uninstall-launchd
```

---

## Project Structure / 目录结构

```text
Antigravity UI/
├── agy-theme-cdp.mjs            # CDP 实时注入守护进程、PROMPTS 面板、DOM 右键与 Shadow DOM 同步引擎
├── mac-pulse-bridge.css         # 主题配色与全端八区组件样式覆盖主阵地（末端覆写层）
├── agy-theme.sh                 # CLI 运维脚本（start/stop/restart/status/set-theme/install-launchd）
├── build-fused-bundle.mjs       # 融合资产构建脚本（生成 assets/）
├── build-ultraman-poses.mjs     # 角色姿态资产生成脚本
├── mac-i18n-overrides.json      # 简体中文界面与右键菜单汉化覆盖词典
├── assets/                      # 运行时静态资源（theme.css / renderer.js / localization_dict.json / 姿态资产）
├── backup-pre-studio-fusion/    # 构建基础资产（供 build-fused-bundle.mjs 使用）
└── docs/screenshots/            # README 高清实拍预览图
```

---

## Credits / 致谢

- Community Kit v3.0.0 base theme architecture
- [cool-boy2024/antigravity-studio-kit](https://github.com/cool-boy2024/antigravity-studio-kit) for the frosted-glass model picker & effort slider visual inspiration
