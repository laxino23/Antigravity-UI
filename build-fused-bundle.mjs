#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKUP_ASSETS = path.join(__dirname, 'backup-pre-studio-fusion', 'assets');
const VENDOR_THEME = path.join(__dirname, 'vendor', 'antigravity-studio-kit', 'theme');
const OUT_ASSETS = path.join(__dirname, 'assets');
const I18N_OVERRIDES = path.join(__dirname, 'mac-i18n-overrides.json');
const ULTRAMAN_POSES_FILE = path.join(OUT_ASSETS, 'ultraman-poses.json');

function assert(cond, msg) {
  if (!cond) {
    console.error(`[build-fused-bundle] ASSERTION FAILED: ${msg}`);
    process.exit(1);
  }
}

function replaceExact(src, target, replacement, label) {
  const idx = src.indexOf(target);
  assert(idx !== -1, `Missing anchor for "${label}"`);
  assert(src.indexOf(target, idx + target.length) === -1, `Ambiguous (multiple matches) anchor for "${label}"`);
  return src.slice(0, idx) + replacement + src.slice(idx + target.length);
}

function buildThemeCss() {
  const backupCssPath = path.join(BACKUP_ASSETS, 'theme.css');
  assert(existsSync(backupCssPath), `Missing ${backupCssPath}`);
  const backupCss = readFileSync(backupCssPath, 'utf8').trim();

  const claudeCssPath = path.join(VENDOR_THEME, 'claude.css');
  const codexCssPath = path.join(VENDOR_THEME, 'codex.css');
  assert(existsSync(claudeCssPath), `Missing ${claudeCssPath}`);
  assert(existsSync(codexCssPath), `Missing ${codexCssPath}`);
  const claudeCss = readFileSync(claudeCssPath, 'utf8').trim();
  const codexCssRaw = readFileSync(codexCssPath, 'utf8');
  const codexCutMarker = '9. 模型选择液态毛玻璃弹窗';
  const codexCutIdx = codexCssRaw.indexOf(codexCutMarker);
  assert(codexCutIdx !== -1, 'Missing codex.css model-popover boundary');
  const codexBannerIdx = codexCssRaw.lastIndexOf('/*', codexCutIdx);
  const codexThemeOnlyCss = codexCssRaw.slice(0, codexBannerIdx !== -1 ? codexBannerIdx : codexCutIdx).trim();

  const studioModelPickerCss = `
/* ============================================================
   STUDIO LIQUID-GLASS MODEL PICKER & EFFORT-SCALED FMVP SLIDER
   (Layered cleanly onto Community Kit v3.0.0 Categorized Picker)
   ============================================================ */

/* 1. Semantic Model Color Tokens (Light & Dark High-Contrast) */
[data-agy-model-tone="deepseek"] { --agy-m-color: #2563eb; --agy-m-glow: rgba(37, 99, 235, 0.34); }
[data-agy-model-tone="neon"]     { --agy-m-color: #cf2647; --agy-m-glow: rgba(207, 38, 71, 0.36); }
[data-agy-model-tone="carbon"]   { --agy-m-color: #b46d1e; --agy-m-glow: rgba(180, 109, 30, 0.34); }
[data-agy-model-tone="argon"]    { --agy-m-color: #4f46e5; --agy-m-glow: rgba(79, 70, 229, 0.34); }
[data-agy-model-tone="hydrogen"] { --agy-m-color: #0e8aa3; --agy-m-glow: rgba(14, 138, 163, 0.34); }
[data-agy-model-tone="flash"]    { --agy-m-color: #d49400; --agy-m-glow: rgba(212, 148, 0, 0.34); }
[data-agy-model-tone="opus"]     { --agy-m-color: #cc4435; --agy-m-glow: rgba(204, 68, 53, 0.34); }
[data-agy-model-tone="sonnet"]   { --agy-m-color: #c75b45; --agy-m-glow: rgba(199, 91, 69, 0.32); }
[data-agy-model-tone="gpt"]      { --agy-m-color: #6366f1; --agy-m-glow: rgba(99, 102, 241, 0.32); }

html[data-agy-dark="1"] [data-agy-model-tone="deepseek"],
html.dark [data-agy-model-tone="deepseek"],
html body.theme-dark [data-agy-model-tone="deepseek"],
html[data-agy-theme="edgerunners"] [data-agy-model-tone="deepseek"] { --agy-m-color: #60a5fa; --agy-m-glow: rgba(96, 165, 250, 0.40); }
html[data-agy-dark="1"] [data-agy-model-tone="neon"],
html.dark [data-agy-model-tone="neon"],
html body.theme-dark [data-agy-model-tone="neon"],
html[data-agy-theme="edgerunners"] [data-agy-model-tone="neon"]     { --agy-m-color: #fb7185; --agy-m-glow: rgba(251, 113, 133, 0.42); }
html[data-agy-dark="1"] [data-agy-model-tone="carbon"],
html.dark [data-agy-model-tone="carbon"],
html body.theme-dark [data-agy-model-tone="carbon"],
html[data-agy-theme="edgerunners"] [data-agy-model-tone="carbon"]   { --agy-m-color: #f59e0b; --agy-m-glow: rgba(245, 158, 11, 0.40); }
html[data-agy-dark="1"] [data-agy-model-tone="argon"],
html.dark [data-agy-model-tone="argon"],
html body.theme-dark [data-agy-model-tone="argon"],
html[data-agy-theme="edgerunners"] [data-agy-model-tone="argon"]    { --agy-m-color: #818cf8; --agy-m-glow: rgba(129, 140, 248, 0.40); }
html[data-agy-dark="1"] [data-agy-model-tone="hydrogen"],
html.dark [data-agy-model-tone="hydrogen"],
html body.theme-dark [data-agy-model-tone="hydrogen"],
html[data-agy-theme="edgerunners"] [data-agy-model-tone="hydrogen"] { --agy-m-color: #22d3ee; --agy-m-glow: rgba(34, 211, 238, 0.40); }
html[data-agy-dark="1"] [data-agy-model-tone="flash"],
html.dark [data-agy-model-tone="flash"],
html body.theme-dark [data-agy-model-tone="flash"],
html[data-agy-theme="edgerunners"] [data-agy-model-tone="flash"]    { --agy-m-color: #fbbf24; --agy-m-glow: rgba(251, 191, 36, 0.40); }
html[data-agy-dark="1"] [data-agy-model-tone="opus"],
html.dark [data-agy-model-tone="opus"],
html body.theme-dark [data-agy-model-tone="opus"],
html[data-agy-theme="edgerunners"] [data-agy-model-tone="opus"]     { --agy-m-color: #f87171; --agy-m-glow: rgba(248, 113, 113, 0.40); }
html[data-agy-dark="1"] [data-agy-model-tone="sonnet"],
html.dark [data-agy-model-tone="sonnet"],
html body.theme-dark [data-agy-model-tone="sonnet"],
html[data-agy-theme="edgerunners"] [data-agy-model-tone="sonnet"]   { --agy-m-color: #fb923c; --agy-m-glow: rgba(251, 146, 60, 0.40); }
html[data-agy-dark="1"] [data-agy-model-tone="gpt"],
html.dark [data-agy-model-tone="gpt"],
html body.theme-dark [data-agy-model-tone="gpt"],
html[data-agy-theme="edgerunners"] [data-agy-model-tone="gpt"]      { --agy-m-color: #a5b4fc; --agy-m-glow: rgba(165, 180, 252, 0.38); }

/* 2. Liquid-Glass Model Picker Popover Container */
html #agy-model-picker {
  width: 364px !important;
  border-radius: 16px !important;
  overflow: visible !important;
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.90) 0%, rgba(244, 246, 252, 0.84) 100%) !important;
  backdrop-filter: blur(22px) saturate(175%) !important;
  -webkit-backdrop-filter: blur(22px) saturate(175%) !important;
  border: 1px solid rgba(255, 255, 255, 0.80) !important;
  box-shadow:
    0 14px 38px rgba(15, 23, 42, 0.14),
    0 3px 10px rgba(15, 23, 42, 0.06),
    inset 0 1px 0 rgba(255, 255, 255, 0.92),
    inset 0 0 0 0.5px rgba(15, 23, 42, 0.07) !important;
}
html[data-agy-dark="1"] #agy-model-picker,
html.dark #agy-model-picker,
html body.theme-dark #agy-model-picker,
html[data-agy-theme="edgerunners"] #agy-model-picker {
  background: linear-gradient(155deg, rgba(34, 35, 44, 0.90) 0%, rgba(20, 21, 28, 0.86) 100%) !important;
  border: 1px solid rgba(255, 255, 255, 0.13) !important;
  box-shadow:
    0 18px 46px rgba(0, 0, 0, 0.56),
    0 4px 12px rgba(0, 0, 0, 0.32),
    inset 0 1px 0 rgba(255, 255, 255, 0.10) !important;
}

html #agy-model-picker .amp-head {
  border-top-left-radius: 15px;
  border-top-right-radius: 15px;
  border-bottom-color: rgba(15, 23, 42, 0.07) !important;
}
html[data-agy-dark="1"] #agy-model-picker .amp-head,
html.dark #agy-model-picker .amp-head,
html body.theme-dark #agy-model-picker .amp-head,
html[data-agy-theme="edgerunners"] #agy-model-picker .amp-head {
  border-bottom-color: rgba(255, 255, 255, 0.08) !important;
}

html #agy-model-picker .amp-tabs {
  padding: 3px !important;
  border-radius: 999px !important;
  background: rgba(15, 23, 42, 0.07) !important;
  box-shadow: inset 0 1px 2px rgba(15, 23, 42, 0.08) !important;
}
html[data-agy-dark="1"] #agy-model-picker .amp-tabs,
html.dark #agy-model-picker .amp-tabs,
html body.theme-dark #agy-model-picker .amp-tabs,
html[data-agy-theme="edgerunners"] #agy-model-picker .amp-tabs {
  background: rgba(255, 255, 255, 0.06) !important;
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.36), inset 0 0 0 1px rgba(255, 255, 255, 0.06) !important;
}
html #agy-model-picker .amp-tab-glider {
  top: 3px !important;
  left: 3px !important;
  width: calc(50% - 3px) !important;
  height: calc(100% - 6px) !important;
  border-radius: 999px !important;
  background: linear-gradient(180deg, #8e6712 0%, #c99722 46%, #614208 100%) !important;
  border: 1px solid rgba(246, 211, 101, 0.56) !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 248, 214, 0.52),
    inset 0 -3px 6px rgba(42, 24, 2, 0.48),
    0 3px 10px rgba(232, 185, 49, 0.32) !important;
  overflow: hidden !important;
}
html #agy-model-picker .amp-tab-glider::after {
  content: "";
  position: absolute;
  left: 8px;
  right: 8px;
  top: 2px;
  height: 36%;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(255, 251, 232, 0.42) 0%, rgba(255, 251, 232, 0) 100%);
  pointer-events: none;
}
html[data-agy-dark="1"] #agy-model-picker .amp-tab-glider,
html.dark #agy-model-picker .amp-tab-glider,
html body.theme-dark #agy-model-picker .amp-tab-glider,
html[data-agy-theme="edgerunners"] #agy-model-picker .amp-tab-glider {
  background: linear-gradient(180deg, #8e6712 0%, #c99722 46%, #614208 100%) !important;
  border: 1px solid rgba(246, 211, 101, 0.58) !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 248, 214, 0.52),
    inset 0 -3px 6px rgba(42, 24, 2, 0.56),
    0 3px 12px rgba(232, 185, 49, 0.38) !important;
}
html #agy-model-picker .amp-tab {
  border-radius: 999px !important;
  padding: 5px 10px !important;
  transition: color 0.16s ease !important;
}
html #agy-model-picker .amp-tab.active {
  color: #fffdf5 !important;
  text-shadow: 0 1px 2px rgba(42, 24, 0, 0.52);
}
html #agy-model-picker .amp-raw-btn,
html #agy-model-picker #amp-raw-btn {
  display: none !important;
}

/* 3. Model Rows: Left Semantic Color Dot + Colored Tier Text + Soft Glass Active State */
html #agy-model-picker .amp-row {
  position: relative !important;
  padding: 6.5px 10px 6.5px 25px !important;
  border-radius: 9px !important;
  transition: background-color 0.11s ease, box-shadow 0.11s ease !important;
}
html #agy-model-picker .amp-row::before {
  content: "" !important;
  position: absolute !important;
  left: 10px !important;
  top: 50% !important;
  width: 7px !important;
  height: 7px !important;
  margin-top: -3.5px !important;
  border-radius: 50% !important;
  background: var(--agy-m-color, var(--gs-accent, #1a73e8)) !important;
  box-shadow: 0 0 0 1.5px rgba(255, 255, 255, 0.55), 0 0 7px var(--agy-m-glow, rgba(26, 115, 232, 0.34)) !important;
  pointer-events: none !important;
}
html[data-agy-dark="1"] #agy-model-picker .amp-row::before,
html.dark #agy-model-picker .amp-row::before,
html body.theme-dark #agy-model-picker .amp-row::before,
html[data-agy-theme="edgerunners"] #agy-model-picker .amp-row::before {
  box-shadow: 0 0 0 1.5px rgba(0, 0, 0, 0.35), 0 0 8px var(--agy-m-glow, rgba(138, 180, 248, 0.40)) !important;
}
html #agy-model-picker .amp-row:hover {
  background: rgba(15, 23, 42, 0.05) !important;
}
html[data-agy-dark="1"] #agy-model-picker .amp-row:hover,
html.dark #agy-model-picker .amp-row:hover,
html body.theme-dark #agy-model-picker .amp-row:hover,
html[data-agy-theme="edgerunners"] #agy-model-picker .amp-row:hover {
  background: rgba(255, 255, 255, 0.07) !important;
}
html #agy-model-picker .amp-row.active {
  background: rgba(212, 154, 22, 0.13) !important;
  color: var(--gs-ink, #1b1f24) !important;
  box-shadow: inset 0 0 0 1px rgba(212, 154, 22, 0.34) !important;
}
html[data-agy-dark="1"] #agy-model-picker .amp-row.active,
html.dark #agy-model-picker .amp-row.active,
html body.theme-dark #agy-model-picker .amp-row.active,
html[data-agy-theme="edgerunners"] #agy-model-picker .amp-row.active {
  background: rgba(232, 185, 49, 0.14) !important;
  color: #f8fafc !important;
  box-shadow: inset 0 0 0 1px rgba(232, 185, 49, 0.38) !important;
}
html #agy-model-picker .amp-eff-txt {
  color: var(--agy-m-color, var(--gs-accent, #1a73e8)) !important;
  font-weight: 600 !important;
}
html #agy-model-picker .amp-check {
  color: var(--agy-m-color, var(--gs-accent, #1a73e8)) !important;
}

/* 4. Gold Liquid Glossy Orchestrator Pill */
html #agy-model-picker .amp-row[data-agy-is-orch="1"],
html[data-agy-dark="1"] #agy-model-picker .amp-row[data-agy-is-orch="1"].active,
html.dark #agy-model-picker .amp-row[data-agy-is-orch="1"].active,
html body.theme-dark #agy-model-picker .amp-row[data-agy-is-orch="1"].active,
html[data-agy-theme="edgerunners"] #agy-model-picker .amp-row[data-agy-is-orch="1"].active {
  border-radius: 999px !important;
  min-height: 34px !important;
  margin: 3px 1px !important;
  padding: 6.5px 14px 6.5px 16px !important;
  background: linear-gradient(180deg, #8e6712 0%, #c99722 46%, #614208 100%) !important;
  border: 1px solid rgba(232, 185, 49, 0.64) !important;
  color: #fffdf5 !important;
  box-shadow:
    inset 0 1.5px 1px rgba(255, 246, 206, 0.50),
    inset 0 -2px 5px rgba(36, 20, 2, 0.56),
    0 4px 14px rgba(232, 185, 49, 0.32),
    0 1px 2px rgba(0, 0, 0, 0.24) !important;
  overflow: hidden !important;
  transition: filter 0.12s ease, transform 0.12s cubic-bezier(0.2, 0.8, 0.2, 1) !important;
}
html #agy-model-picker .amp-row[data-agy-is-orch="1"]::before {
  display: none !important;
}
html #agy-model-picker .amp-row[data-agy-is-orch="1"]::after {
  content: "" !important;
  position: absolute !important;
  left: 8px !important;
  right: 8px !important;
  top: 1.5px !important;
  height: 44% !important;
  border-radius: 999px !important;
  background: linear-gradient(180deg, rgba(255, 250, 224, 0.30) 0%, rgba(255, 250, 224, 0.02) 100%) !important;
  pointer-events: none !important;
}
html #agy-model-picker .amp-row[data-agy-is-orch="1"] *,
html #agy-model-picker .amp-row[data-agy-is-orch="1"] .amp-eff-txt,
html #agy-model-picker .amp-row[data-agy-is-orch="1"] .amp-check {
  color: #fffdf5 !important;
  text-shadow: 0 1px 2px rgba(42, 24, 0, 0.45);
}
html #agy-model-picker .amp-row[data-agy-is-orch="1"]:hover {
  filter: brightness(1.09) !important;
  transform: translate3d(0, -0.5px, 0) !important;
}
html #agy-model-picker .amp-row[data-agy-is-orch="1"].active,
html[data-agy-dark="1"] #agy-model-picker .amp-row[data-agy-is-orch="1"].active,
html.dark #agy-model-picker .amp-row[data-agy-is-orch="1"].active,
html body.theme-dark #agy-model-picker .amp-row[data-agy-is-orch="1"].active,
html[data-agy-theme="edgerunners"] #agy-model-picker .amp-row[data-agy-is-orch="1"].active {
  box-shadow:
    inset 0 1.5px 1px rgba(255, 248, 218, 0.58),
    inset 0 -2px 5px rgba(36, 20, 2, 0.60),
    0 0 0 1.5px rgba(246, 211, 101, 0.66),
    0 5px 18px rgba(232, 185, 49, 0.44) !important;
}

/* Sub-model pills inside Orchestrator view */
html #agy-model-picker .amp-sub-pill {
  position: relative !important;
  padding-left: 24px !important;
  border-radius: 9px !important;
  transition: background-color 0.11s ease, filter 0.12s ease !important;
}
html #agy-model-picker .amp-sub-pill::before {
  content: "" !important;
  position: absolute !important;
  left: 9px !important;
  top: 50% !important;
  width: 6.5px !important;
  height: 6.5px !important;
  margin-top: -3.25px !important;
  border-radius: 50% !important;
  background: var(--agy-m-color, var(--gs-accent, #1a73e8)) !important;
  box-shadow: 0 0 6px var(--agy-m-glow, rgba(26, 115, 232, 0.34)) !important;
}
html #agy-model-picker .amp-sub-pill.active,
html[data-agy-dark="1"] #agy-model-picker .amp-sub-pill.active,
html.dark #agy-model-picker .amp-sub-pill.active,
html body.theme-dark #agy-model-picker .amp-sub-pill.active,
html[data-agy-theme="edgerunners"] #agy-model-picker .amp-sub-pill.active {
  position: relative !important;
  overflow: hidden !important;
  border-radius: 999px !important;
  padding-left: 14px !important;
  background: linear-gradient(180deg, #8e6712 0%, #c99722 46%, #614208 100%) !important;
  border-color: rgba(232, 185, 49, 0.64) !important;
  color: #fffdf5 !important;
  text-shadow: 0 1px 2px rgba(42, 24, 0, 0.45);
  box-shadow:
    inset 0 1.5px 1px rgba(255, 246, 206, 0.48),
    inset 0 -2px 4px rgba(36, 20, 2, 0.50),
    0 3px 12px rgba(232, 185, 49, 0.34) !important;
}
html #agy-model-picker .amp-sub-pill.active::before {
  display: none !important;
}
html #agy-model-picker .amp-sub-pill.active::after {
  content: "" !important;
  position: absolute !important;
  left: 8px !important;
  right: 8px !important;
  top: 1.5px !important;
  height: 42% !important;
  border-radius: 999px !important;
  background: linear-gradient(180deg, rgba(255, 250, 224, 0.28) 0%, rgba(255, 250, 224, 0.02) 100%) !important;
  pointer-events: none !important;
}

/* Composer Trigger Semantic Accent (All Composers: main, BTW, side panes, etc.) */
html .agy-model-trigger[data-agy-model-tone] {
  color: var(--agy-m-color, inherit) !important;
  font-weight: 500 !important;
}
html .agy-model-trigger[data-agy-mfamily="orch"]::before {
  background: #E8B931 !important;
  box-shadow: 0 0 6px rgba(232, 185, 49, 0.55) !important;
}
html .agy-model-trigger[data-agy-mfamily="orch"],
html .agy-model-trigger[data-agy-mfamily="orch"][data-agy-compact="1"][data-agy-short-label]::after {
  color: #b47e0b !important;
}
html[data-agy-dark="1"] .agy-model-trigger[data-agy-mfamily="orch"],
html.dark .agy-model-trigger[data-agy-mfamily="orch"],
html body.theme-dark .agy-model-trigger[data-agy-mfamily="orch"],
html[data-agy-theme="edgerunners"] .agy-model-trigger[data-agy-mfamily="orch"],
html[data-agy-dark="1"] .agy-model-trigger[data-agy-mfamily="orch"][data-agy-compact="1"][data-agy-short-label]::after,
html.dark .agy-model-trigger[data-agy-mfamily="orch"][data-agy-compact="1"][data-agy-short-label]::after,
html body.theme-dark .agy-model-trigger[data-agy-mfamily="orch"][data-agy-compact="1"][data-agy-short-label]::after,
html[data-agy-theme="edgerunners"] .agy-model-trigger[data-agy-mfamily="orch"][data-agy-compact="1"][data-agy-short-label]::after {
  color: #f0c64a !important;
}

/* Narrow Composer Compact Model Trigger (Pure CSS display swap, React DOM untouched) */
html .agy-model-trigger[data-agy-compact="1"][data-agy-short-label] {
  font-size: 0 !important;
  gap: 4px !important;
  padding: 0 6px !important;
  flex-shrink: 0 !important;
  min-width: 0 !important;
}
html .agy-model-trigger[data-agy-compact="1"][data-agy-short-label]::before {
  order: 0 !important;
}
html .agy-model-trigger[data-agy-compact="1"][data-agy-short-label] :not(svg):not(:has(svg)):not(svg *) {
  display: none !important;
}
html .agy-model-trigger[data-agy-compact="1"][data-agy-short-label]::after {
  content: attr(data-agy-short-label) !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  letter-spacing: 0.03em !important;
  line-height: 1 !important;
  white-space: nowrap !important;
  order: 1 !important;
  color: var(--agy-m-color, inherit) !important;
}
html .agy-model-trigger[data-agy-compact="1"][data-agy-short-label] > svg,
html .agy-model-trigger[data-agy-compact="1"][data-agy-short-label] > :has(svg) {
  order: 2 !important;
  flex-shrink: 0 !important;
}

/* Base UI Portal & Positioner Stealth during 0-frame Model Picker Capture */
html[data-agy-mp-capturing="1"] [data-base-ui-portal] > *,
html[data-agy-mp-capturing="1"] [data-base-ui-positioner] {
  opacity: 0 !important;
  pointer-events: none !important;
  box-shadow: none !important;
  transition: none !important;
  animation: none !important;
}

/* Composer Top-Left Live Local Git + Remote GitHub Dock */
#agy-git-dock {
  position: fixed;
  z-index: 26;
  display: none;
  align-items: center;
  gap: 6px;
  max-width: calc(100vw - 24px);
  pointer-events: auto;
}
#agy-git-dock .agb-sep {
  width: 1px;
  height: 11px;
  background: var(--gs-line, rgba(255, 255, 255, 0.18));
  opacity: 0.72;
  flex-shrink: 0;
}
#agy-git-branch-pill,
#agy-gh-pill {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 20px;
  padding: 0 8px;
  min-width: 0;
  max-width: 56%;
  border-radius: 999px;
  background: var(--gs-glass, rgba(24, 24, 28, 0.72));
  border: 1px solid var(--gs-line, rgba(255, 255, 255, 0.14));
  color: var(--gs-ink-2, rgba(255, 255, 255, 0.78));
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  user-select: none;
  backdrop-filter: blur(12px) saturate(1.25);
  -webkit-backdrop-filter: blur(12px) saturate(1.25);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.14);
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease, transform 0.12s ease;
}
#agy-git-branch-pill:hover,
#agy-gh-pill:hover {
  background: var(--gs-side-elev, rgba(38, 38, 44, 0.90));
  border-color: var(--gs-accent, rgba(126, 156, 216, 0.52));
  color: var(--gs-ink, #fff);
  transform: translateY(-0.5px);
}
#agy-git-branch-pill .agb-dot,
#agy-gh-pill .agb-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  background: #94a3b8;
}
#agy-git-branch-pill .agb-ico,
#agy-gh-pill .agb-ico {
  width: 11px;
  height: 11px;
  flex-shrink: 0;
  opacity: 0.88;
}
#agy-git-branch-pill .agb-name,
#agy-gh-pill .agb-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
#agy-git-branch-pill .agb-tag,
#agy-gh-pill .agh-tag {
  font-size: 9.5px;
  font-weight: 700;
  padding: 1px 4px;
  border-radius: 4px;
  letter-spacing: 0.02em;
  flex-shrink: 0;
  background: rgba(148, 163, 184, 0.16);
}
#agy-git-branch-pill .agb-dirty {
  font-size: 10px;
  font-weight: 700;
  color: #f59e0b;
  flex-shrink: 0;
}
#agy-git-branch-pill[data-git-kind="main"] {
  border-color: rgba(16, 185, 129, 0.34);
}
#agy-git-branch-pill[data-git-kind="main"] .agb-dot {
  background: #10b981;
  box-shadow: 0 0 6px rgba(16, 185, 129, 0.55);
}
#agy-git-branch-pill[data-git-kind="main"] .agb-tag {
  color: #10b981;
  background: rgba(16, 185, 129, 0.14);
}
#agy-git-branch-pill[data-git-kind="branch"] {
  border-color: color-mix(in srgb, var(--gs-accent, #f59e0b) 48%, transparent);
  color: var(--gs-ink, #fff);
}
#agy-git-branch-pill[data-git-kind="branch"] .agb-dot {
  background: #f59e0b;
  box-shadow: 0 0 6px rgba(245, 158, 11, 0.55);
}
#agy-git-branch-pill[data-git-kind="branch"] .agb-tag {
  color: #f59e0b;
  background: rgba(245, 158, 11, 0.16);
}
#agy-git-branch-pill .agb-chev,
#agy-gh-pill .agb-chev {
  width: 10px;
  height: 10px;
  flex-shrink: 0;
  opacity: 0.72;
  transition: transform 0.14s ease;
}
#agy-git-branch-pill[data-git-open="1"] .agb-chev,
#agy-gh-pill[data-gh-open="1"] .agb-chev {
  transform: rotate(180deg);
}
#agy-git-branch-pill[data-git-kind="nogit"] {
  background: rgba(120, 124, 134, 0.16);
  border-color: rgba(148, 163, 184, 0.28);
  color: rgba(168, 174, 186, 0.92);
  cursor: pointer;
}
#agy-git-branch-pill[data-git-kind="nogit"]:hover {
  background: rgba(120, 124, 134, 0.26);
  border-color: var(--gs-accent, rgba(126, 156, 216, 0.52));
  color: var(--gs-ink, #fff);
}
#agy-git-branch-pill[data-git-kind="nogit"] .agb-dot {
  background: #8b92a1;
}
#agy-git-branch-pill[data-git-kind="nogit"] .agb-tag {
  color: #9ca3af;
  background: rgba(148, 163, 184, 0.16);
}

/* Distinct GitHub Remote Pill (Indigo-Sky linked / Cool-Grey unlinked) */
#agy-gh-pill[data-gh-kind="linked"] {
  border-color: rgba(129, 140, 248, 0.36);
  color: var(--gs-ink, #f4f4f6);
}
#agy-gh-pill[data-gh-kind="linked"]:hover {
  border-color: rgba(129, 140, 248, 0.72);
}
#agy-gh-pill[data-gh-kind="linked"] .agb-dot {
  background: #818cf8;
  box-shadow: 0 0 6px rgba(129, 140, 248, 0.58);
}
#agy-gh-pill[data-gh-kind="linked"] .agh-tag {
  color: #a5b4fc;
  background: rgba(129, 140, 248, 0.18);
}
#agy-gh-pill .agh-sync {
  font-size: 10px;
  font-weight: 700;
  flex-shrink: 0;
}
#agy-gh-pill .agh-sync.up { color: #34d399; }
#agy-gh-pill .agh-sync.down { color: #fb7185; }
#agy-gh-pill[data-gh-kind="none"] {
  background: rgba(110, 118, 134, 0.15);
  border-color: rgba(148, 163, 184, 0.26);
  color: rgba(164, 172, 188, 0.88);
}
#agy-gh-pill[data-gh-kind="none"]:hover {
  background: rgba(129, 140, 248, 0.16);
  border-color: rgba(129, 140, 248, 0.56);
  color: var(--gs-ink, #fff);
}
#agy-gh-pill[data-gh-kind="none"] .agb-dot {
  background: #7c8598;
}
#agy-gh-pill[data-gh-kind="none"] .agh-tag {
  color: #9ca3af;
  background: rgba(148, 163, 184, 0.16);
}

#agy-gh-popover {
  position: fixed;
  z-index: 2147483000;
  width: 276px;
  max-width: calc(100vw - 20px);
  display: none;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border-radius: 14px;
  background: var(--gs-pop-bg, rgba(24, 24, 28, 0.92));
  border: 1px solid rgba(129, 140, 248, 0.32);
  color: var(--gs-ink, #f4f4f6);
  backdrop-filter: blur(22px) saturate(1.35);
  -webkit-backdrop-filter: blur(22px) saturate(1.35);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.36);
  font-size: 12px;
}
#agy-gh-popover.open {
  display: flex;
}
#agy-gh-popover .agp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 2px 4px 5px;
  border-bottom: 1px solid var(--gs-line, rgba(255, 255, 255, 0.10));
}
#agy-gh-popover .agp-title {
  font-size: 11px;
  font-weight: 700;
  color: #a5b4fc;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
#agy-gh-popover .agp-sync-pill {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(129, 140, 248, 0.16);
  color: #c7d2fe;
  flex-shrink: 0;
}
#agy-gh-popover .agp-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
#agy-gh-popover .agp-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 7px 9px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--gs-ink, #f4f4f6);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}
#agy-gh-popover .agp-row:hover {
  background: rgba(129, 140, 248, 0.12);
  border-color: rgba(129, 140, 248, 0.28);
}

/* Interactive Git Branch Selector Popover */
#agy-git-popover {
  position: fixed;
  z-index: 2147483000;
  width: 276px;
  max-width: calc(100vw - 20px);
  display: none;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border-radius: 14px;
  background: var(--gs-pop-bg, rgba(24, 24, 28, 0.92));
  border: 1px solid var(--gs-line, rgba(255, 255, 255, 0.14));
  color: var(--gs-ink, #f4f4f6);
  backdrop-filter: blur(22px) saturate(1.35);
  -webkit-backdrop-filter: blur(22px) saturate(1.35);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.36);
  font-size: 12px;
}
#agy-git-popover.open {
  display: flex;
}
#agy-git-popover .agp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 2px 4px 4px;
  border-bottom: 1px solid var(--gs-line, rgba(255, 255, 255, 0.10));
}
#agy-git-popover .agp-title {
  font-size: 11px;
  font-weight: 700;
  color: var(--gs-ink-2, rgba(255, 255, 255, 0.72));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
#agy-git-popover .agp-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
#agy-git-popover .agp-mini-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 22px;
  padding: 0 6px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--gs-ink-2, rgba(255, 255, 255, 0.72));
  font-size: 11px;
  cursor: pointer;
}
#agy-git-popover .agp-mini-btn:hover {
  background: var(--gs-side-hover, rgba(255, 255, 255, 0.08));
  color: var(--gs-ink, #fff);
}
#agy-git-popover .agp-list {
  max-height: 210px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
#agy-git-popover .agp-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--gs-ink, #f4f4f6);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}
#agy-git-popover .agp-row:hover {
  background: var(--gs-side-hover, rgba(255, 255, 255, 0.08));
}
#agy-git-popover .agp-row.active {
  background: var(--gs-row-selected, rgba(91, 143, 214, 0.16));
  border-color: var(--gs-row-selected-border, rgba(91, 143, 214, 0.36));
  font-weight: 600;
}
#agy-git-popover .agp-row:disabled {
  opacity: 0.55;
  cursor: wait;
}
#agy-git-popover .agp-row-l {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 1;
}
#agy-git-popover .agp-row-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  background: #f59e0b;
}
#agy-git-popover .agp-row[data-is-main="1"] .agp-row-dot {
  background: #10b981;
}
#agy-git-popover .agp-row-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
#agy-git-popover .agp-row-r {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}
#agy-git-popover .agp-badge {
  font-size: 9.5px;
  font-weight: 700;
  padding: 1px 4px;
  border-radius: 4px;
  background: rgba(148, 163, 184, 0.18);
  color: var(--gs-ink-2, rgba(255, 255, 255, 0.72));
}
#agy-git-popover .agp-row[data-is-main="1"] .agp-badge {
  color: #10b981;
  background: rgba(16, 185, 129, 0.14);
}
#agy-git-popover .agp-check {
  color: var(--gs-accent, #5B8FD6);
  font-weight: 700;
  width: 12px;
  text-align: center;
}
#agy-git-popover .agp-status {
  display: none;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 8px;
  border-radius: 8px;
  font-size: 11px;
  line-height: 1.35;
  background: rgba(148, 163, 184, 0.12);
}
#agy-git-popover .agp-status.show {
  display: flex;
}
#agy-git-popover .agp-status[data-kind="ok"] {
  color: #10b981;
  background: rgba(16, 185, 129, 0.12);
}
#agy-git-popover .agp-status[data-kind="err"] {
  color: #f87171;
  background: rgba(248, 113, 113, 0.14);
}
#agy-git-popover .agp-agent-btn {
  flex-shrink: 0;
  padding: 2px 7px;
  border-radius: 6px;
  border: 1px solid rgba(248, 113, 113, 0.45);
  background: rgba(248, 113, 113, 0.18);
  color: inherit;
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
}
#agy-git-popover .agp-create {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--gs-line, rgba(255, 255, 255, 0.10));
}
#agy-git-popover .agp-input {
  flex: 1;
  min-width: 0;
  height: 26px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid var(--gs-line, rgba(255, 255, 255, 0.14));
  background: rgba(128, 128, 128, 0.10);
  color: var(--gs-ink, #f4f4f6);
  font-size: 11.5px;
  outline: none;
}
#agy-git-popover .agp-input:focus {
  border-color: var(--gs-accent, #5B8FD6);
}
#agy-git-popover .agp-create-btn {
  height: 26px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid color-mix(in srgb, var(--gs-accent, #5B8FD6) 45%, transparent);
  background: color-mix(in srgb, var(--gs-accent, #5B8FD6) 18%, transparent);
  color: var(--gs-ink, #fff);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
}
#agy-git-popover .agp-create-btn:hover {
  background: color-mix(in srgb, var(--gs-accent, #5B8FD6) 30%, transparent);
}

/* 5. Bottom Effort-Scaled FMVP Flowing Slider */
html #agy-model-picker .amp-effort-box {
  padding: 10px 14px 12px !important;
  border-top: 1px solid rgba(15, 23, 42, 0.07) !important;
  border-bottom-left-radius: 15px !important;
  border-bottom-right-radius: 15px !important;
  background: transparent !important;
  overflow: visible !important;
}
html[data-agy-dark="1"] #agy-model-picker .amp-effort-box,
html.dark #agy-model-picker .amp-effort-box,
html body.theme-dark #agy-model-picker .amp-effort-box,
html[data-agy-theme="edgerunners"] #agy-model-picker .amp-effort-box {
  border-top-color: rgba(255, 255, 255, 0.08) !important;
}

.amp-re-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}
.amp-re-title {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--gs-ink, #1b1f24);
}
html[data-agy-dark="1"] .amp-re-title,
html.dark .amp-re-title,
html body.theme-dark .amp-re-title,
html[data-agy-theme="edgerunners"] .amp-re-title {
  color: #f1f5f9;
}
.amp-re-live-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
  background: radial-gradient(circle at 35% 35%, #fffbeb 0%, #f6d365 55%, #d97706 100%);
  box-shadow: 0 0 8px rgba(246, 211, 101, 0.80), 0 0 14px rgba(232, 185, 49, 0.48);
}
.amp-re-title > span:not(.amp-re-model-chip) {
  white-space: nowrap;
  flex-shrink: 0;
}
.amp-re-model-chip {
  min-width: 0;
  flex: 1 1 auto;
  font-size: 11px;
  font-weight: 500;
  color: var(--gs-ink-3, #64748b);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.amp-re-right {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.amp-re-val {
  font-size: 12.5px;
  font-weight: 800;
  letter-spacing: 0.02em;
  background: linear-gradient(90deg, #9a6708 0%, #d4961a 52%, #f59e0b 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent !important;
  white-space: nowrap;
  margin-right: 2px;
}
html[data-agy-dark="1"] .amp-re-val,
html.dark .amp-re-val,
html body.theme-dark .amp-re-val,
html[data-agy-theme="edgerunners"] .amp-re-val {
  background: linear-gradient(90deg, #f59e0b 0%, #f6d365 52%, #fff3c4 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent !important;
}
.amp-re-mini-btn {
  width: 20px;
  height: 20px;
  border: none;
  background: transparent;
  color: var(--gs-ink-3, #7c8798);
  border-radius: 6px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  opacity: 0.75;
  transition: opacity 0.12s ease, background-color 0.12s ease, color 0.12s ease;
}
.amp-re-mini-btn:hover {
  opacity: 1;
  background: rgba(232, 185, 49, 0.16);
  color: var(--gs-ink, #1b1f24);
}
html[data-agy-dark="1"] .amp-re-mini-btn:hover,
html.dark .amp-re-mini-btn:hover,
html body.theme-dark .amp-re-mini-btn:hover,
html[data-agy-theme="edgerunners"] .amp-re-mini-btn:hover {
  color: #f8fafc;
}

.amp-re-stage {
  position: relative;
  width: 100%;
  height: 22px;
  overflow: visible;
  margin-bottom: 8px;
}
.amp-re-track {
  position: relative;
  width: 100%;
  height: 22px;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(15, 23, 42, 0.14) 0%, rgba(15, 23, 42, 0.08) 100%);
  box-shadow:
    inset 0 1.5px 4px rgba(15, 23, 42, 0.24),
    0 1px 0 rgba(255, 255, 255, 0.72);
  cursor: pointer;
  touch-action: none;
  outline: none;
  z-index: 2;
}
html[data-agy-dark="1"] .amp-re-track,
html.dark .amp-re-track,
html body.theme-dark .amp-re-track,
html[data-agy-theme="edgerunners"] .amp-re-track {
  background: linear-gradient(180deg, rgba(12, 11, 9, 0.78) 0%, rgba(30, 26, 18, 0.56) 100%);
  box-shadow:
    inset 0 2px 5px rgba(0, 0, 0, 0.64),
    0 1px 0 rgba(232, 185, 49, 0.20);
}

@keyframes amp-re-shimmer {
  0%   { background-position: 0% 50%; }
  100% { background-position: 200% 50%; }
}

.amp-re-fill {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: calc(22px + (100% - 22px) * var(--amp-r, 0.5));
  border-radius: 999px;
  background: linear-gradient(
    90deg,
    #3d2805 0%,
    #78500a 28%,
    #c48e1a 58%,
    #e8b931 80%,
    #fde68a 94%,
    #fffbeb 100%
  );
  box-shadow:
    inset 0 1.5px 1.5px rgba(255, 251, 232, 0.50),
    inset 0 -2px 5px rgba(28, 16, 2, 0.58),
    0 0 14px rgba(232, 185, 49, 0.42),
    0 0 20px rgba(253, 224, 71, 0.26);
  transition: width 0.15s cubic-bezier(0.2, 0.85, 0.22, 1);
  pointer-events: none;
  overflow: hidden;
}
.amp-re-fill::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(
    105deg,
    transparent 20%,
    rgba(255, 251, 235, 0.22) 38%,
    rgba(253, 224, 71, 0.42) 50%,
    rgba(245, 158, 11, 0.24) 62%,
    transparent 80%
  );
  background-size: 200% 100%;
  animation: amp-re-shimmer var(--amp-fx-dur, 2.2s) linear infinite;
  pointer-events: none;
}
.amp-re-fill::after {
  content: "";
  position: absolute;
  left: 8px;
  right: 8px;
  top: 2px;
  height: 44%;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(255, 252, 235, 0.40) 0%, rgba(254, 243, 199, 0.04) 100%);
  pointer-events: none;
}
.amp-re-track.dragging .amp-re-fill,
.amp-re-track.dragging .amp-re-thumb {
  transition: none !important;
}

.amp-re-fx-canvas {
  position: absolute;
  left: -10px;
  top: -18px;
  width: calc(100% + 20px);
  height: calc(100% + 36px);
  pointer-events: none;
  z-index: 4;
}

.amp-re-thumb {
  position: absolute;
  top: 1px;
  left: calc(11px + (100% - 22px) * var(--amp-r, 0.5));
  width: 20px;
  height: 20px;
  margin-left: -10px;
  border-radius: 50%;
  background: radial-gradient(circle at 32% 30%, #ffffff 0%, #fffbeb 42%, #fde047 76%, #d97706 100%);
  border: 1.5px solid rgba(255, 252, 235, 0.98);
  box-shadow:
    0 0 0 2px rgba(246, 211, 101, 0.42),
    0 0 12px rgba(253, 224, 71, 0.78),
    0 0 22px rgba(232, 185, 49, 0.58),
    0 2px 8px rgba(15, 23, 42, 0.36),
    inset 0 1px 2px rgba(255, 255, 255, 1);
  pointer-events: none;
  z-index: 5;
  transition: left 0.15s cubic-bezier(0.2, 0.85, 0.22, 1), transform 0.12s ease, box-shadow 0.16s ease;
}
.amp-re-track[data-effort-tier="high"] .amp-re-thumb {
  box-shadow:
    0 0 0 2.5px rgba(246, 211, 101, 0.52),
    0 0 16px rgba(253, 224, 71, 0.88),
    0 0 26px rgba(232, 185, 49, 0.68),
    inset 0 1px 2px rgba(255, 255, 255, 1);
}
.amp-re-track[data-effort-tier="xhigh"] .amp-re-thumb,
.amp-re-track:hover .amp-re-thumb,
.amp-re-track.dragging .amp-re-thumb {
  transform: scale(1.10);
  box-shadow:
    0 0 0 3px rgba(246, 211, 101, 0.58),
    0 0 20px rgba(253, 224, 71, 0.94),
    0 0 30px rgba(232, 185, 49, 0.78),
    0 0 36px rgba(217, 119, 6, 0.56),
    inset 0 1px 2px rgba(255, 255, 255, 1);
}

.amp-re-ticks {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 0 2px;
}
.amp-re-tick {
  border: none;
  background: transparent;
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 500;
  color: var(--gs-ink-3, #64748b);
  cursor: pointer;
  transition: color 0.11s ease, background-color 0.11s ease, box-shadow 0.12s ease;
}
.amp-re-tick:hover {
  color: var(--gs-ink, #1b1f24);
  background: rgba(232, 185, 49, 0.14);
}
html[data-agy-dark="1"] .amp-re-tick:hover,
html.dark .amp-re-tick:hover,
html body.theme-dark .amp-re-tick:hover,
html[data-agy-theme="edgerunners"] .amp-re-tick:hover {
  color: #f8fafc;
  background: rgba(232, 185, 49, 0.16);
}
.amp-re-tick.active {
  color: #a16c08;
  font-weight: 800;
  background: linear-gradient(90deg, rgba(232, 185, 49, 0.16), rgba(245, 158, 11, 0.14));
}
html[data-agy-dark="1"] .amp-re-tick.active,
html.dark .amp-re-tick.active,
html body.theme-dark .amp-re-tick.active,
html[data-agy-theme="edgerunners"] .amp-re-tick.active {
  color: #f6d365;
  background: linear-gradient(90deg, rgba(217, 119, 6, 0.22), rgba(232, 185, 49, 0.26), rgba(253, 224, 71, 0.20));
  box-shadow: 0 0 10px rgba(232, 185, 49, 0.24);
}

html[data-agy-motion="off"] .amp-re-fill::before {
  animation: none !important;
}
@media (prefers-reduced-motion: reduce) {
  .amp-re-fill::before {
    animation: none !important;
  }
}

/* ============================================================
   THEME-COHESIVE CONTEXT MENUS, SIDEBAR & ULTRAMAN PLUSHIE
   ============================================================ */

/* 6. Theme-Matched Liquid-Glass Radix Context & Dropdown Menus */
html:not([data-agy-theme="off"]) [role="menu"],
html:not([data-agy-theme="off"]) [role="listbox"],
html:not([data-agy-theme="off"]) [data-radix-menu-content],
html:not([data-agy-theme="off"]) [data-radix-select-content],
html:not([data-agy-theme="off"]) div[class*="dropdown-content"] {
  background: color-mix(in srgb, var(--gs-pop-bg, #ffffff) 90%, transparent) !important;
  background-color: color-mix(in srgb, var(--gs-pop-bg, #ffffff) 90%, transparent) !important;
  backdrop-filter: blur(20px) saturate(165%) !important;
  -webkit-backdrop-filter: blur(20px) saturate(165%) !important;
  border: 1px solid var(--gs-line, rgba(128, 128, 128, 0.24)) !important;
  border-radius: var(--gs-radius-card, 12px) !important;
  box-shadow:
    var(--gs-shadow-pop, 0 14px 36px rgba(0, 0, 0, 0.28)),
    inset 0 1px 0 rgba(255, 255, 255, 0.10) !important;
  color: var(--gs-ink, #1f1f1f) !important;
}
html:not([data-agy-theme="off"]) [role="menu"] [role="menuitem"],
html:not([data-agy-theme="off"]) [role="menu"] [role="menuitemradio"],
html:not([data-agy-theme="off"]) [role="menu"] [role="menuitemcheckbox"],
html:not([data-agy-theme="off"]) [role="listbox"] [role="option"] {
  color: var(--gs-ink, #1f1f1f) !important;
  border-radius: var(--gs-radius-row, 6px) !important;
  transition: background-color 0.11s ease, color 0.11s ease !important;
}
html:not([data-agy-theme="off"]) [role="menu"] [role="menuitem"] svg,
html:not([data-agy-theme="off"]) [role="menu"] [role="menuitemradio"] svg {
  color: var(--gs-ink-2, currentColor) !important;
  opacity: 0.88;
}
html:not([data-agy-theme="off"]) [role="menu"] [role="menuitem"]:hover,
html:not([data-agy-theme="off"]) [role="menu"] [role="menuitem"][data-highlighted],
html:not([data-agy-theme="off"]) [role="menu"] [role="menuitemradio"]:hover,
html:not([data-agy-theme="off"]) [role="menu"] [role="menuitemradio"][data-highlighted],
html:not([data-agy-theme="off"]) [role="listbox"] [role="option"]:hover,
html:not([data-agy-theme="off"]) [role="listbox"] [role="option"][data-highlighted] {
  background: var(--gs-side-hover, rgba(128, 128, 128, 0.12)) !important;
  color: var(--gs-ink, #1f1f1f) !important;
}
html:not([data-agy-theme="off"]) [role="menu"] [role="menuitem"][class*="destructive"]:hover,
html:not([data-agy-theme="off"]) [role="menu"] [role="menuitem"][class*="destructive"][data-highlighted] {
  background: rgba(239, 68, 68, 0.14) !important;
  color: #f87171 !important;
}
html:not([data-agy-theme="off"]) [role="menu"] [role="separator"],
html:not([data-agy-theme="off"]) [data-radix-menu-content] [role="separator"] {
  background: var(--gs-line-soft, rgba(128, 128, 128, 0.18)) !important;
}

/* 7. Theme-Cohesive Left Sidebar (Fix cold blue-slate leakage across all themes) */
html:not([data-agy-theme="off"]) div[role="navigation"].bg-sidebar,
html:not([data-agy-theme="off"]) div[role="navigation"][aria-label="Sidebar"] {
  --foreground: var(--gs-ink) !important;
  --color-foreground: var(--gs-ink) !important;
  --muted-foreground: var(--gs-ink-2) !important;
  --color-muted-foreground: var(--gs-ink-2) !important;
  --secondary-foreground: var(--gs-ink-2) !important;
  --sidebar-foreground: var(--gs-ink) !important;
  --sidebar-border: var(--gs-side-border) !important;
  --sidebar-accent: var(--gs-side-hover) !important;
  --sidebar-accent-foreground: var(--gs-ink) !important;
  color: var(--gs-ink) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="sidebar-nav-item-antigravity-pulse"],
html:not([data-agy-theme="off"]) div[role="navigation"] .ag-pulse-sidebar-nav-item {
  color: var(--gs-ink-2) !important;
  border-radius: var(--gs-radius-row, 6px) !important;
  transition: background-color 0.12s ease, color 0.12s ease !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="sidebar-nav-item-antigravity-pulse"]:hover,
html:not([data-agy-theme="off"]) div[role="navigation"] .ag-pulse-sidebar-nav-item:hover {
  background: var(--gs-side-hover) !important;
  color: var(--gs-ink) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="sidebar-navigation-items"] a,
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="sidebar-navigation-items"] button:not([data-testid="new-conversation-button"]),
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="plugin-sidebar-mcp-app-item"] {
  color: var(--gs-ink-2) !important;
  border-radius: var(--gs-radius-row, 6px) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="sidebar-navigation-items"] a:hover,
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="sidebar-navigation-items"] button:not([data-testid="new-conversation-button"]):hover,
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="plugin-sidebar-mcp-app-item"]:hover {
  background: var(--gs-side-hover) !important;
  color: var(--gs-ink) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="new-conversation-button"] {
  background: var(--gs-side-elev) !important;
  border: 1px solid var(--gs-line) !important;
  color: var(--gs-ink) !important;
  border-radius: var(--gs-radius-btn, 8px) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="new-conversation-button"]:hover {
  border-color: color-mix(in srgb, var(--gs-accent) 55%, var(--gs-line)) !important;
  background: color-mix(in srgb, var(--gs-accent) 10%, var(--gs-side-elev)) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="conversation-row-sidebar"] {
  border-radius: var(--gs-radius-row, 6px) !important;
  color: var(--gs-ink-2) !important;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="conversation-row-sidebar"]:hover {
  background: var(--gs-side-hover) !important;
  color: var(--gs-ink) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="settings-button"] {
  color: var(--gs-ink-2) !important;
  border-radius: var(--gs-radius-row, 6px) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="settings-button"]:hover {
  color: var(--gs-ink) !important;
  background: var(--gs-side-hover) !important;
}

/* 8. Big-Head Ultraman Plushie Walking & Specium Beam Animations */
html #hakimi-muse-stage {
  transform: translateX(calc(-50% + var(--hakimi-shift-x, 0px) + var(--muse-patrol-x, 0px))) !important;
}
@keyframes agy-plush-waddle {
  0%, 100% { transform: translateY(0) rotate(-2.5deg) scale(1, 1); }
  50%      { transform: translateY(-3.5px) rotate(2.5deg) scale(0.98, 1.03); }
}
@keyframes agy-plush-waddle-flip {
  0%, 100% { transform: scaleX(-1) translateY(0) rotate(-2.5deg) scale(1, 1); }
  50%      { transform: scaleX(-1) translateY(-3.5px) rotate(2.5deg) scale(0.98, 1.03); }
}
@keyframes agy-plush-hop {
  0%   { transform: translateY(0) scale(1, 1); }
  30%  { transform: translateY(-12px) scale(0.96, 1.06); }
  65%  { transform: translateY(1px) scale(1.05, 0.94); }
  100% { transform: translateY(0) scale(1, 1); }
}
#hakimi-muse-img {
  filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.26));
  transform-origin: center bottom;
}
#hakimi-muse-img.plush-flip {
  transform: scaleX(-1);
}
#hakimi-muse-img.plush-walking {
  animation: agy-plush-waddle 0.44s ease-in-out infinite;
}
#hakimi-muse-img.plush-walking.plush-flip {
  animation: agy-plush-waddle-flip 0.44s ease-in-out infinite;
}
#hakimi-muse-img.plush-hop {
  animation: agy-plush-hop 0.56s cubic-bezier(0.22, 1, 0.36, 1);
}
html[data-agy-motion="off"] #hakimi-muse-img.plush-walking,
html[data-agy-motion="off"] #hakimi-muse-img.plush-hop {
  animation: none !important;
}
.agy-cc-upload-btn {
  margin-left: 8px;
  border: 1px solid rgba(128, 128, 148, 0.28);
  background: rgba(128, 128, 148, 0.12);
  color: inherit;
  border-radius: 7px;
  padding: 4px 10px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.12s ease;
}
.agy-cc-upload-btn:hover {
  background: rgba(128, 128, 148, 0.22);
}
`;

  const sidebarHarmonyCss = `
/* ============================================================
   SIDEBAR HARMONY, UNIFIED HIGHLIGHT TOKENS, HERO BUTTONS & HOVER CARD
   ============================================================ */

/* 1. Unified Sidebar Highlight Tokens & Cohesive Radii */
html:not([data-agy-theme="off"]) {
  --agy-sb-hl: var(--gs-accent);
  --agy-sb-hl-ink: var(--gs-accent-strong, var(--gs-accent));
  --agy-sb-hl-hover: color-mix(in srgb, var(--agy-sb-hl) 10%, transparent);
  --agy-sb-hl-sel: color-mix(in srgb, var(--agy-sb-hl) 16%, var(--gs-side-elev));
}
html[data-agy-theme="bauhaus"] {
  --gs-radius: 12px;
  --gs-radius-card: 11px;
  --gs-radius-btn: 10px;
  --gs-radius-row: 8px;
  --agy-sb-hl: #1E56A0;
  --agy-sb-hl-ink: #16407A;
  --agy-sb-hl-hover: rgba(30, 86, 160, 0.08);
  --agy-sb-hl-sel: rgba(30, 86, 160, 0.13);
}
html[data-agy-theme="bauhaus"][data-agy-dark="1"],
html[data-agy-theme="bauhaus"].dark,
html[data-agy-theme="bauhaus"][data-theme="dark"],
html[data-agy-theme="bauhaus"] body.theme-dark {
  --agy-sb-hl: #E8B931;
  --agy-sb-hl-ink: #F6D365;
  --agy-sb-hl-hover: rgba(232, 185, 49, 0.09);
  --agy-sb-hl-sel: rgba(232, 185, 49, 0.16);
  --gs-side-border: rgba(244, 241, 234, 0.10);
  --gs-side-sep: rgba(244, 241, 234, 0.09);
}

/* 2. Sidebar Contour & Section Hierarchy */
html:not([data-agy-theme="off"]) div[role="navigation"].bg-sidebar,
html:not([data-agy-theme="off"]) div[role="navigation"][aria-label="Sidebar"] {
  border-right: 1px solid var(--gs-side-border) !important;
  box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.02) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [class*="group/section-header"] {
  border-top: 1px solid var(--gs-side-sep) !important;
  margin-top: 8px !important;
  padding-top: 10px !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="project-header"] {
  border-radius: var(--gs-radius-row, 8px) !important;
  padding-top: 4px !important;
  padding-bottom: 4px !important;
  transition: background-color 0.14s ease, color 0.14s ease !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="project-header"]:hover {
  background: var(--agy-sb-hl-hover) !important;
  color: var(--gs-ink) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="project-header"]:hover svg {
  color: var(--agy-sb-hl) !important;
}

/* 3. Unified Selected & Hover Conversation Rows (Zero Yellow/Blue Clash + Fix .agy-row-actions Patch) */
html:not([data-agy-theme="off"]) div[role="navigation"] :is(div[data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"]) {
  position: relative !important;
  border: none !important;
  border-radius: var(--gs-radius-row, 8px) !important;
  margin: 2px 6px !important;
  padding: 6px 10px !important;
  transition: background-color 0.14s ease, box-shadow 0.14s ease, color 0.14s ease !important;
  --row-bg: var(--gs-side) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] :is(div[data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"]):hover:not([data-selected="true"]):not([aria-current="page"]):not([data-active="true"]):not(.bg-sidebar-secondary):not(.bg-sidebar-accent) {
  background: color-mix(in srgb, var(--agy-sb-hl) 10%, var(--gs-side-elev)) !important;
  box-shadow:
    inset 2px 0 0 color-mix(in srgb, var(--agy-sb-hl) 62%, transparent),
    inset 0 0 0 1px color-mix(in srgb, var(--agy-sb-hl) 24%, transparent) !important;
  --row-bg: color-mix(in srgb, var(--agy-sb-hl) 10%, var(--gs-side-elev)) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] :is(div[data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"]):hover:not([data-selected="true"]):not([aria-current="page"]):not([data-active="true"]):not(.bg-sidebar-secondary):not(.bg-sidebar-accent) span,
html:not([data-agy-theme="off"]) div[role="navigation"] :is(div[data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"]):hover:not([data-selected="true"]):not([aria-current="page"]):not([data-active="true"]):not(.bg-sidebar-secondary):not(.bg-sidebar-accent) a {
  color: color-mix(in srgb, var(--agy-sb-hl-ink) 78%, var(--gs-ink)) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] :is(div[data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"]):is([data-selected="true"], [aria-current="page"], [data-active="true"], .bg-sidebar-secondary, .bg-sidebar-accent) {
  border: none !important;
  background: linear-gradient(90deg, var(--agy-sb-hl-sel) 0%, color-mix(in srgb, var(--agy-sb-hl) 8%, var(--gs-side-elev)) 100%) !important;
  box-shadow:
    inset 3px 0 0 var(--agy-sb-hl),
    inset 0 0 0 1px color-mix(in srgb, var(--agy-sb-hl) 48%, transparent),
    0 2px 10px color-mix(in srgb, var(--agy-sb-hl) 12%, transparent) !important;
  --row-bg: color-mix(in srgb, var(--agy-sb-hl) 13%, var(--gs-side-elev)) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] :is(div[data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"]):is([data-selected="true"], [aria-current="page"], [data-active="true"], .bg-sidebar-secondary, .bg-sidebar-accent) span,
html:not([data-agy-theme="off"]) div[role="navigation"] :is(div[data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"]):is([data-selected="true"], [aria-current="page"], [data-active="true"], .bg-sidebar-secondary, .bg-sidebar-accent) a {
  color: var(--agy-sb-hl-ink) !important;
  font-weight: 600 !important;
}
html:not([data-agy-theme="off"]) body[data-agy-theme] :is(.agy-sidebar-row, [data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"]) .agy-row-actions,
html:not([data-agy-theme="off"]) div[role="navigation"] :is(.agy-sidebar-row, [data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"]) .agy-row-actions {
  background: none !important;
  background-color: transparent !important;
  border-radius: 0 var(--gs-radius-row, 8px) var(--gs-radius-row, 8px) 0 !important;
}
html:not([data-agy-theme="off"]) body[data-agy-theme] :is(.agy-sidebar-row, [data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"]) .agy-row-actions::before,
html:not([data-agy-theme="off"]) div[role="navigation"] :is(.agy-sidebar-row, [data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"]) .agy-row-actions::before {
  background: linear-gradient(to right, transparent 0%, var(--row-bg) 36%, var(--row-bg) 100%) !important;
  border-radius: 0 var(--gs-radius-row, 8px) var(--gs-radius-row, 8px) 0 !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] :is(div[data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"]) .agy-row-actions button {
  border-radius: 6px !important;
  color: var(--gs-ink-2) !important;
  transition: background-color 0.12s ease, color 0.12s ease !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] :is(div[data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"]) .agy-row-actions button:hover {
  background: var(--agy-sb-hl-hover) !important;
  color: var(--agy-sb-hl-ink) !important;
}

/* 4. Right-Side Hover Preview Card (Base UI [data-base-ui-portal] + Project Hover Card) */
html:not([data-agy-theme="off"]) [data-base-ui-portal] [data-hover-card-popup],
html:not([data-agy-theme="off"]) [data-radix-popper-content-wrapper] > div[data-side]:not([role="menu"]):not([role="listbox"]):not(.agy-native-model-stealth):not(#agy-model-picker):not(#agy-git-popover),
html:not([data-agy-theme="off"]) [data-base-ui-portal] [role="tooltip"],
html:not([data-agy-theme="off"]) [role="tooltip"],
html:not([data-agy-theme="off"]) [data-radix-tooltip-content],
html:not([data-agy-theme="off"]) .compact-tooltip,
#agy-project-hover-card {
  position: relative !important;
  --background: var(--gs-pop-bg) !important;
  --popover: var(--gs-pop-bg) !important;
  --card: var(--gs-pop-bg) !important;
  background: linear-gradient(165deg, color-mix(in srgb, var(--gs-side-elev) 92%, var(--agy-ui-accent, var(--agy-sb-hl)) 8%) 0%, color-mix(in srgb, var(--gs-pop-bg) 96%, transparent) 100%) !important;
  background-color: var(--gs-pop-bg) !important;
  border: 1px solid color-mix(in srgb, var(--agy-ui-accent, var(--agy-sb-hl)) 38%, var(--gs-side-border)) !important;
  border-radius: 12px !important;
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.08) !important;
  backdrop-filter: blur(22px) saturate(1.42) !important;
  -webkit-backdrop-filter: blur(22px) saturate(1.42) !important;
  color: var(--gs-ink) !important;
  overflow: hidden !important;
}
html:not([data-agy-theme="off"]) [data-base-ui-portal] [data-hover-card-popup]::before,
html:not([data-agy-theme="off"]) [data-base-ui-portal] [role="tooltip"]::before,
html:not([data-agy-theme="off"]) .compact-tooltip::before,
#agy-project-hover-card::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2.5px;
  background: linear-gradient(90deg, var(--agy-ui-accent, var(--agy-sb-hl)) 0%, color-mix(in srgb, var(--agy-ui-accent, var(--agy-sb-hl)) 35%, transparent) 100%);
  pointer-events: none;
}
html[data-agy-theme="bauhaus"] [data-base-ui-portal] [data-hover-card-popup]::before,
html[data-agy-theme="bauhaus"] [data-base-ui-portal] [role="tooltip"]::before,
html[data-agy-theme="bauhaus"] .compact-tooltip::before,
html[data-agy-theme="bauhaus"] #agy-project-hover-card::before {
  background: linear-gradient(90deg, #E5533F 0 26%, #E8B931 26% 64%, #5B8FD6 64% 100%) !important;
}
html:not([data-agy-theme="off"]) [data-base-ui-portal] [data-hover-card-popup] > div {
  padding: 12px 14px !important;
}
html:not([data-agy-theme="off"]) [data-base-ui-portal] [data-hover-card-popup] .text-foreground {
  color: var(--gs-ink) !important;
  font-weight: 600 !important;
  letter-spacing: -0.01em;
}
html:not([data-agy-theme="off"]) [data-base-ui-portal] [data-hover-card-popup] .text-muted-foreground {
  color: var(--gs-ink-2) !important;
}
html:not([data-agy-theme="off"]) [data-base-ui-portal] [data-hover-card-popup] svg {
  color: var(--agy-ui-accent, var(--agy-sb-hl)) !important;
  opacity: 0.92;
}
html:not([data-agy-theme="off"]) [data-base-ui-portal] > div[data-side="right"]:has([data-hover-card-popup]),
html:not([data-agy-theme="off"]) [data-radix-popper-content-wrapper] > div[data-side="right"]:not([role="menu"]):not([role="listbox"]):not(.agy-native-model-stealth):not(#agy-model-picker):not(#agy-git-popover) {
  margin-left: 8px !important;
}

/* 5. Hero "+ 新建对话" Button & Sleek Sidebar Action Buttons */
html:not([data-agy-theme="off"]) div[role="navigation"] a[data-testid="new-conversation-button"] {
  position: relative !important;
  overflow: hidden !important;
  border-radius: 10px !important;
  height: 38px !important;
  padding-left: 13px !important;
  --tw-ring-shadow: 0 0 #0000 !important;
  --tw-ring-offset-shadow: 0 0 #0000 !important;
  background: linear-gradient(180deg, color-mix(in srgb, var(--gs-side-elev) 92%, #ffffff 8%) 0%, var(--gs-side-elev) 100%) !important;
  border: 1px solid color-mix(in srgb, var(--agy-sb-hl) 38%, var(--gs-line)) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.10), 0 3px 10px rgba(0, 0, 0, 0.24) !important;
  color: var(--gs-ink) !important;
  font-weight: 600 !important;
  transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease, box-shadow 0.14s ease, color 0.14s ease !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] a[data-testid="new-conversation-button"]::after {
  content: "" !important;
  position: absolute !important;
  left: 0 !important;
  top: 5px !important;
  bottom: 5px !important;
  width: 3px !important;
  border-radius: 0 3px 3px 0 !important;
  background: var(--agy-sb-hl) !important;
  pointer-events: none !important;
}
html[data-agy-theme="bauhaus"] div[role="navigation"] a[data-testid="new-conversation-button"]::after {
  background: linear-gradient(180deg, #E5533F 0 33%, #E8B931 33% 67%, #5B8FD6 67% 100%) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] a[data-testid="new-conversation-button"] svg {
  color: var(--agy-sb-hl) !important;
  transition: transform 0.16s ease, filter 0.16s ease !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] a[data-testid="new-conversation-button"]:hover {
  transform: translateY(-1px) !important;
  border-color: color-mix(in srgb, var(--agy-sb-hl) 76%, transparent) !important;
  background: linear-gradient(180deg, color-mix(in srgb, var(--agy-sb-hl) 16%, var(--gs-side-elev)) 0%, color-mix(in srgb, var(--agy-sb-hl) 8%, var(--gs-side-elev)) 100%) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 6px 18px color-mix(in srgb, var(--agy-sb-hl) 20%, transparent) !important;
  color: var(--gs-ink) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] a[data-testid="new-conversation-button"]:hover svg {
  transform: rotate(90deg) scale(1.08) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] a[data-testid="new-conversation-button"]:active {
  transform: translateY(0) scale(0.99) !important;
}

/* Sidebar Navigation Rows & Mini Icon Buttons */
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="automations-button"],
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="plugins-button"],
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="sidebar-nav-item-antigravity-pulse"],
html:not([data-agy-theme="off"]) div[role="navigation"] .ag-pulse-sidebar-nav-item,
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="plugin-sidebar-mcp-app-item"],
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="settings-button"] {
  border-radius: var(--gs-radius-row, 8px) !important;
  border: 1px solid transparent !important;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease, transform 0.12s ease !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="automations-button"]:hover,
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="plugins-button"]:hover,
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="sidebar-nav-item-antigravity-pulse"]:hover,
html:not([data-agy-theme="off"]) div[role="navigation"] .ag-pulse-sidebar-nav-item:hover,
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="plugin-sidebar-mcp-app-item"]:hover,
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="settings-button"]:hover {
  background: var(--agy-sb-hl-hover) !important;
  border-color: color-mix(in srgb, var(--agy-sb-hl) 26%, transparent) !important;
  color: var(--agy-sb-hl-ink) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="automations-button"]:hover svg,
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="plugins-button"]:hover svg,
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="sidebar-nav-item-antigravity-pulse"]:hover svg,
html:not([data-agy-theme="off"]) div[role="navigation"] .ag-pulse-sidebar-nav-item:hover svg,
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="settings-button"]:hover svg {
  color: var(--agy-sb-hl) !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="sidebar-add-project-button"],
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="customize-sidebar-button"],
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="plugins-nav-more-button"],
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="plugin-sidebar-more-button"] {
  border-radius: 7px !important;
  transition: background-color 0.12s ease, color 0.12s ease !important;
}
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="sidebar-add-project-button"]:hover,
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="customize-sidebar-button"]:hover,
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="plugins-nav-more-button"]:hover,
html:not([data-agy-theme="off"]) div[role="navigation"] [data-testid="plugin-sidebar-more-button"]:hover {
  background: var(--agy-sb-hl-hover) !important;
  color: var(--agy-sb-hl-ink) !important;
}
`;

  const studioTokensBridgeCss = `
/* ============================================================
   STUDIO KIT THEME BRIDGE (Claude + Codex) + EDGERUNNERS SB TOKENS
   ============================================================ */
html[data-agy-theme="claude"] {
  --gs-pop-bg: var(--paper-elev);
  --gs-radius: 12px;
  --gs-radius-card: 12px;
  --gs-radius-btn: 9px;
  --gs-radius-row: 8px;
  --agy-sb-hl: #C96442;
  --agy-sb-hl-ink: #9A3F21;
  --agy-sb-hl-hover: rgba(201, 100, 66, 0.10);
  --agy-sb-hl-sel: rgba(201, 100, 66, 0.15);
}
html[data-agy-theme="claude"][data-agy-dark="1"],
html[data-agy-theme="claude"].dark,
html[data-agy-theme="claude"] body.theme-dark {
  --gs-pop-bg: #26231F;
  --agy-sb-hl: #E08261;
  --agy-sb-hl-ink: #F3AE95;
  --agy-sb-hl-hover: rgba(224, 130, 97, 0.13);
  --agy-sb-hl-sel: rgba(224, 130, 97, 0.20);
}
html[data-agy-theme="codex"] {
  --gs-pop-bg: #FFFFFF;
  --gs-radius: 11px;
  --gs-radius-card: 11px;
  --gs-radius-btn: 9px;
  --gs-radius-row: 8px;
  --agy-sb-hl: #111113;
  --agy-sb-hl-ink: #09090B;
  --agy-sb-hl-hover: rgba(17, 17, 19, 0.065);
  --agy-sb-hl-sel: rgba(17, 17, 19, 0.10);
}
html[data-agy-theme="codex"][data-agy-dark="1"],
html[data-agy-theme="codex"].dark,
html[data-agy-theme="codex"] body.theme-dark {
  --gs-pop-bg: #1B1B20;
  --agy-sb-hl: #E4E4E7;
  --agy-sb-hl-ink: #FFFFFF;
  --agy-sb-hl-hover: rgba(255, 255, 255, 0.075);
  --agy-sb-hl-sel: rgba(255, 255, 255, 0.12);
}
html[data-agy-theme="edgerunners"] {
  --gs-bg: #0B0B12;
  --gs-bg-2: #12121B;
  --gs-side: #09090F;
  --gs-side-elev: #15151F;
  --gs-pop-bg: #15151F;
  --gs-ink: #EDEDF5;
  --gs-ink-2: #A6A8BA;
  --gs-ink-3: #7A7D92;
  --gs-line: rgba(242, 244, 0, 0.22);
  --gs-side-border: rgba(242, 244, 0, 0.18);
  --gs-side-hover: rgba(242, 244, 0, 0.08);
  --gs-row-selected: rgba(242, 244, 0, 0.14);
  --gs-accent: #F2F400;
  --agy-sb-hl: #F2F400;
  --agy-sb-hl-ink: #F7F878;
  --agy-sb-hl-hover: rgba(242, 244, 0, 0.09);
  --agy-sb-hl-sel: rgba(242, 244, 0, 0.16);
}
html[data-agy-theme="edgerunners"][data-er-variant="nighttime"] {
  --gs-line: rgba(255, 47, 176, 0.26);
  --gs-side-border: rgba(255, 47, 176, 0.20);
  --gs-side-hover: rgba(255, 47, 176, 0.09);
  --gs-row-selected: rgba(255, 47, 176, 0.16);
  --gs-accent: #FF2FB0;
  --agy-sb-hl: #FF2FB0;
  --agy-sb-hl-ink: #FF8CD4;
  --agy-sb-hl-hover: rgba(255, 47, 176, 0.10);
  --agy-sb-hl-sel: rgba(255, 47, 176, 0.18);
}
`;

  const dialogAndOverlayHarmonyCss = `
/* ============================================================
   DIALOGS, SETTINGS, FASTPICK, CONTROL CENTER & PROJECT HOVER
   ============================================================ */

/* 1. FastPick / Project Picker (New Conversation Selector) */
html:not([data-agy-theme="off"]) [data-testid="fastpick"],
html:not([data-agy-theme="off"]) .agy-fastpick,
html:not([data-agy-theme="off"]) .quick-input-widget {
  position: relative !important;
  background: color-mix(in srgb, var(--gs-pop-bg) 96%, transparent) !important;
  border: 1px solid color-mix(in srgb, var(--agy-ui-accent) 34%, var(--gs-side-border)) !important;
  border-radius: 14px !important;
  box-shadow: 0 24px 56px rgba(0, 0, 0, 0.54), inset 0 1px 0 rgba(255, 255, 255, 0.07) !important;
  overflow: hidden !important;
}
html[data-agy-theme="bauhaus"] [data-testid="fastpick"]::before,
html[data-agy-theme="bauhaus"] .agy-fastpick::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2.5px;
  background: linear-gradient(90deg, #D93829 0 28%, #E8B931 28% 60%, #1E56A0 60% 100%);
  pointer-events: none;
  z-index: 2;
}
html:not([data-agy-theme="off"]) [data-testid="fastpick"] input {
  color: var(--gs-ink) !important;
}
html:not([data-agy-theme="off"]) [data-testid="fastpick"] [data-highlighted],
html:not([data-agy-theme="off"]) [data-testid="fastpick"] [role="option"]:hover,
html:not([data-agy-theme="off"]) [data-testid="fastpick"] [data-testid^="fastpick-item-"]:not([data-testid="fastpick-item-outside-of-project"]):hover {
  background: color-mix(in srgb, var(--agy-ui-accent) 14%, var(--gs-side-elev)) !important;
  color: var(--gs-ink) !important;
  box-shadow: inset 2.5px 0 0 var(--agy-ui-accent) !important;
}
html:not([data-agy-theme="off"]) [data-testid="fastpick"] [data-highlighted] svg,
html:not([data-agy-theme="off"]) [data-testid="fastpick"] [data-testid^="fastpick-item-"]:hover svg {
  color: var(--agy-ui-accent) !important;
}

/* 2. Settings Modal & Native Dialogs / AlertDialogs */
html:not([data-agy-theme="off"]) [role="dialog"]:not(#agy-cc-modal),
html:not([data-agy-theme="off"]) [role="alertdialog"],
html:not([data-agy-theme="off"]) .settings-modal-container {
  --primary: var(--agy-ui-accent) !important;
  --color-primary: var(--agy-ui-accent) !important;
  --primary-foreground: var(--agy-ui-accent-fg, #ffffff) !important;
  --ring: var(--agy-ui-accent) !important;
  --link: var(--agy-ui-accent) !important;
  background-color: var(--gs-bg-2, var(--gs-pop-bg)) !important;
  color: var(--gs-ink) !important;
  border-color: color-mix(in srgb, var(--agy-ui-accent) 26%, var(--gs-side-border)) !important;
}
html[data-agy-theme="bauhaus"] [role="dialog"]:not(#agy-cc-modal):not([data-testid="fastpick"])::before,
html[data-agy-theme="bauhaus"] .settings-modal-container::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2.5px;
  background: linear-gradient(90deg, #D93829 0 28%, #E8B931 28% 60%, #1E56A0 60% 100%);
  pointer-events: none;
  z-index: 4;
}
html:not([data-agy-theme="off"]) [role="dialog"]:not(#agy-cc-modal) a,
html:not([data-agy-theme="off"]) [role="dialog"]:not(#agy-cc-modal) button.text-link,
html:not([data-agy-theme="off"]) .settings-modal-container a {
  color: var(--agy-ui-accent) !important;
}
html:not([data-agy-theme="off"]) [role="dialog"]:not(#agy-cc-modal) input[type="range"],
html:not([data-agy-theme="off"]) .settings-modal-container input[type="range"] {
  accent-color: var(--agy-ui-accent) !important;
}
html:not([data-agy-theme="off"]) [role="dialog"]:not(#agy-cc-modal) [role="slider"],
html:not([data-agy-theme="off"]) [role="dialog"]:not(#agy-cc-modal) [data-slot="slider-thumb"],
html:not([data-agy-theme="off"]) [role="dialog"]:not(#agy-cc-modal) [data-slot="slider-range"],
html:not([data-agy-theme="off"]) [role="dialog"]:not(#agy-cc-modal) [data-base-ui-slider-indicator] {
  background-color: var(--agy-ui-accent) !important;
}
html:not([data-agy-theme="off"]) [role="dialog"]:not(#agy-cc-modal) [role="switch"][aria-checked="true"],
html:not([data-agy-theme="off"]) [role="dialog"]:not(#agy-cc-modal) button[data-checked] {
  background-color: var(--agy-ui-accent) !important;
  border-color: var(--agy-ui-accent) !important;
}
html:not([data-agy-theme="off"]) [role="dialog"]:not(#agy-cc-modal) [data-slot="toggle-group"] > button[data-pressed],
html:not([data-agy-theme="off"]) [role="dialog"]:not(#agy-cc-modal) [data-slot="toggle-group"] > button[aria-pressed="true"],
html:not([data-agy-theme="off"]) [role="dialog"]:not(#agy-cc-modal) [role="radio"][aria-checked="true"] {
  background: color-mix(in srgb, var(--agy-ui-accent) 20%, var(--gs-side-elev)) !important;
  border-color: color-mix(in srgb, var(--agy-ui-accent) 62%, transparent) !important;
  color: var(--agy-sb-hl-ink, var(--agy-ui-accent)) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08) !important;
}
html:not([data-agy-theme="off"]) [role="dialog"]:not(#agy-cc-modal) :is(.border-primary, [data-selected="true"], [aria-pressed="true"], [aria-current="page"]) {
  border-color: color-mix(in srgb, var(--agy-ui-accent) 72%, transparent) !important;
  background-color: color-mix(in srgb, var(--agy-ui-accent) 13%, var(--gs-side-elev)) !important;
}
html:not([data-agy-theme="off"]) [role="dialog"]:not(#agy-cc-modal) :is(.border-primary, [data-selected="true"], [aria-pressed="true"]) svg {
  color: var(--agy-ui-accent) !important;
}

/* 3. Base UI Dropdown Menus / Listboxes / Aux Popovers */
html:not([data-agy-theme="off"]) [data-base-ui-portal] :is([role="menu"], [role="listbox"], .agy-overlay):not(#agy-model-picker):not([data-agy-stealth-menu]):not([data-hover-card-popup]) {
  background: color-mix(in srgb, var(--gs-pop-bg) 96%, transparent) !important;
  border-color: color-mix(in srgb, var(--agy-ui-accent) 24%, var(--gs-side-border)) !important;
  color: var(--gs-ink) !important;
}
html:not([data-agy-theme="off"]) [data-base-ui-portal] :is([role="menuitem"], [role="option"]):is(:hover, [data-highlighted]) {
  background: color-mix(in srgb, var(--agy-ui-accent) 15%, var(--gs-side-elev)) !important;
  color: var(--gs-ink) !important;
}

/* 4. Right Overview Side Panel Harmony */
html:not([data-agy-theme="off"]) [data-side-panel-docked="true"],
html:not([data-agy-theme="off"]) aside[aria-label] {
  border-color: var(--gs-side-border) !important;
}

/* 5. Control Center (#agy-cc-modal) Unified Theme Tokens & New Custom UI Controls */
html:not([data-agy-theme="off"]) #agy-cc-backdrop {
  --cc-accent: var(--agy-ui-accent, var(--gs-accent)) !important;
}
html:not([data-agy-theme="off"]) #agy-cc-modal {
  position: relative !important;
  overflow: hidden !important;
  border-color: color-mix(in srgb, var(--agy-ui-accent) 34%, var(--gs-side-border)) !important;
}
html[data-agy-theme="bauhaus"] #agy-cc-modal::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2.5px;
  background: linear-gradient(90deg, #D93829 0 28%, #E8B931 28% 60%, #1E56A0 60% 100%);
  pointer-events: none;
  z-index: 6;
}
html:not([data-agy-theme="off"]) #agy-cc-modal .agy-cc-nav.active,
html:not([data-agy-theme="off"]) #agy-cc-modal .agy-cc-nav.active svg {
  color: var(--agy-ui-accent-fg, #ffffff) !important;
}
html:not([data-agy-theme="off"]) #agy-cc-modal .agy-cc-nav.active {
  background: var(--agy-ui-accent) !important;
}
html:not([data-agy-theme="off"]) #agy-cc-modal .agy-cc-sw[aria-checked="true"] {
  background: var(--agy-ui-accent) !important;
}
html:not([data-agy-theme="off"]) #agy-cc-modal .agy-cc-btn.primary {
  background: var(--agy-ui-accent) !important;
  color: var(--agy-ui-accent-fg, #ffffff) !important;
}
#agy-cc-cyber-var-btn {
  display: none;
  border-color: color-mix(in srgb, var(--agy-ui-accent) 44%, rgba(128, 128, 128, 0.28));
}
html[data-agy-theme="edgerunners"] #agy-cc-cyber-var-btn {
  display: inline-flex;
}
.agy-cc-studio-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 6px;
}
.agy-cc-studio-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 12px;
  border-radius: 9px;
  border: 1px solid rgba(128, 128, 128, 0.22);
  background: rgba(128, 128, 128, 0.08);
  color: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.14s ease, border-color 0.14s ease, background-color 0.14s ease;
}
.agy-cc-studio-chip:hover {
  background: rgba(128, 128, 128, 0.15);
  transform: translateY(-1px);
}
.agy-cc-studio-chip.active {
  border-color: var(--agy-ui-accent, var(--gs-accent)) !important;
  background: color-mix(in srgb, var(--agy-ui-accent, var(--gs-accent)) 18%, transparent) !important;
  color: var(--agy-sb-hl-ink, var(--agy-ui-accent)) !important;
}
.agy-cc-studio-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.22);
}

/* 6. Concise Project Hover Detail Card */
#agy-project-hover-card {
  position: fixed !important;
  z-index: 7100;
  width: 274px;
  padding: 12px 14px 11px;
  display: none;
  pointer-events: none;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif;
  animation: agy-phc-in 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
@keyframes agy-phc-in {
  from { opacity: 0; transform: translateX(-5px) scale(0.985); }
  to   { opacity: 1; transform: translateX(0) scale(1); }
}
.agy-phc-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.agy-phc-head svg {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  color: var(--agy-ui-accent, var(--agy-sb-hl)) !important;
}
.agy-phc-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--gs-ink, #f4f1ea);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.agy-phc-path {
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--gs-ink-2, #b9b4a8);
  background: color-mix(in srgb, var(--gs-side-elev, #1f1f1d) 70%, transparent);
  border: 1px solid color-mix(in srgb, var(--gs-line, #36342f) 80%, transparent);
  border-radius: 7px;
  padding: 4px 8px;
  margin-bottom: 8px;
  word-break: break-all;
  line-height: 1.38;
}
.agy-phc-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--gs-ink-2, #b9b4a8);
}
.agy-phc-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--agy-ui-accent, var(--agy-sb-hl)) 12%, var(--gs-side-elev, #1f1f1d));
  border: 1px solid color-mix(in srgb, var(--agy-ui-accent, var(--agy-sb-hl)) 30%, transparent);
  color: var(--gs-ink, #f4f1ea);
  font-weight: 500;
  white-space: nowrap;
}
.agy-phc-pill.muted {
  background: rgba(128, 128, 128, 0.11);
  border-color: rgba(128, 128, 128, 0.22);
  color: var(--gs-ink-3, #8c877c);
}

/* 7. Fused UI Custom Toggle Overrides */
html[data-agy-hide-git-dock="1"] #agy-git-dock,
html[data-agy-hide-git-dock="1"] #agy-git-popover,
html[data-agy-hide-git-dock="1"] #agy-gh-popover {
  display: none !important;
}
html[data-agy-disable-short-model="1"] .agy-model-trigger[data-agy-compact="1"] {
  font-size: inherit !important;
  gap: inherit !important;
  padding: inherit !important;
}
html[data-agy-disable-short-model="1"] .agy-model-trigger[data-agy-compact="1"] * {
  display: revert !important;
}
html[data-agy-disable-short-model="1"] .agy-model-trigger[data-agy-compact="1"]::after {
  content: none !important;
}
`;

  const combined = [
    backupCss,
    claudeCss,
    codexThemeOnlyCss,
    studioTokensBridgeCss.trim(),
    studioModelPickerCss.trim(),
    sidebarHarmonyCss.trim(),
    dialogAndOverlayHarmonyCss.trim(),
  ].join('\n\n') + '\n';
  const outPath = path.join(OUT_ASSETS, 'theme.css');
  writeFileSync(outPath, combined, 'utf8');
  console.log(`[build-fused-bundle] theme.css -> ${(combined.length / 1024).toFixed(1)} KB`);
}

function buildRendererJs() {
  const backupRendererPath = path.join(BACKUP_ASSETS, 'renderer.js');
  assert(existsSync(backupRendererPath), `Missing ${backupRendererPath}`);
  assert(existsSync(ULTRAMAN_POSES_FILE), `Missing ${ULTRAMAN_POSES_FILE}`);
  let js = readFileSync(backupRendererPath, 'utf8');
  const ultramanPosesJson = readFileSync(ULTRAMAN_POSES_FILE, 'utf8').trim();

  // 0. Embed ULTRAMAN_POSES & avatar helpers right after const AGY_THEMES = {};
  js = replaceExact(
    js,
    'const VALID_THEME_IDS = new Set([...DIAL_THEMES.map((x) => x.id), \'off\']);',
    `const STUDIO_THEMES = [
  { id: 'claude', short: '暖纸', label: 'Claude', dot: '#D97757', say: 'Studio Kit · Claude 暖纸书房' },
  { id: 'codex',  short: '极简', label: 'Codex',  dot: '#8E9299', say: 'Studio Kit · Codex 极简工作台' }
];
const VALID_THEME_IDS = new Set([...DIAL_THEMES.map((x) => x.id), ...STUDIO_THEMES.map((x) => x.id), 'off']);`,
    'studio_valid_theme_ids'
  );

  js = replaceExact(
    js,
    `    const item = DIAL_THEMES.find((x) => x.id === normalized);
    const meta = item
      ? { dot: item.dot, label: item.label }
      : { dot: '#8e9299', label: 'Default' };`,
    `    const item = DIAL_THEMES.find((x) => x.id === normalized) || STUDIO_THEMES.find((x) => x.id === normalized);
    const meta = item
      ? { dot: item.dot, label: item.label }
      : { dot: '#8e9299', label: 'Default' };`,
    'studio_apply_theme_btn'
  );

  js = replaceExact(
    js,
    `'<div style="display:flex;gap:8px;margin-top:2px">' +
                  '<button type="button" class="agy-cc-btn" id="agy-dial-reset">↺ 恢复原生默认</button>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="agy-cc-group">' +`,
    `'<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:2px">' +
                  '<button type="button" class="agy-cc-btn" id="agy-dial-reset">↺ 恢复原生默认</button>' +
                  '<button type="button" class="agy-cc-btn" id="agy-cc-cyber-var-btn" title="在 CYBER 日巡（黄青）与夜巡（粉紫）间切换">⚡ 切换夜巡配色</button>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="agy-cc-group" style="padding:10px 14px">' +
              '<div class="agy-cc-rl"><span class="agy-cc-rt">Studio Kit 扩展皮肤（开源整合）</span><span class="agy-cc-rs">来自 Studio Kit 的两套经典工作台配色，与弹窗/侧栏/仪表盘完整联动</span></div>' +
              '<div class="agy-cc-studio-chips">' +
                STUDIO_THEMES.map((t) => '<button type="button" class="agy-cc-studio-chip" data-studio-theme="' + t.id + '" title="' + escHtml(t.say) + '"><span class="agy-cc-studio-dot" style="background:' + t.dot + '"></span><span>' + escHtml(t.say.replace('Studio Kit · ', '')) + '</span></button>').join('') +
              '</div>' +
            '</div>' +
            '<div class="agy-cc-group" id="agy-cc-fused-ui-group">' +
              '<div class="agy-cc-row">' +
                '<div class="agy-cc-rl"><span class="agy-cc-rt">Git & GitHub 悬浮胶囊</span><span class="agy-cc-rs">在输入框上方显示本地分支与远程 GitHub 状态</span></div>' +
                '<button type="button" class="agy-cc-sw" role="switch" aria-checked="true" data-fused-pref="gitDock"></button>' +
              '</div>' +
              '<div class="agy-cc-row">' +
                '<div class="agy-cc-rl"><span class="agy-cc-rt">窄屏模型双字母缩写</span><span class="agy-cc-rs">侧栏缩窄或窗口较窄时显示 Or-Ne-Hi 等紧凑缩写</span></div>' +
                '<button type="button" class="agy-cc-sw" role="switch" aria-checked="true" data-fused-pref="shortModel"></button>' +
              '</div>' +
              '<div class="agy-cc-row">' +
                '<div class="agy-cc-rl"><span class="agy-cc-rt">项目悬停详情浮窗</span><span class="agy-cc-rs">鼠标悬停左侧项目文件夹时显示路径、大小与文件数</span></div>' +
                '<button type="button" class="agy-cc-sw" role="switch" aria-checked="true" data-fused-pref="projectHover"></button>' +
              '</div>' +
            '</div>' +
            '<div class="agy-cc-group">' +`,
    'studio_cc_controls_markup'
  );

  js = replaceExact(
    js,
    `  resetBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    playDialTick();
    dialActiveIdx = -1;
    paintDialInfo(-1);
    applyThemeMode('off');
  });

  bd.__syncFromTheme = () => {
    const cur = readThemeMode();
    const idx = DIAL_THEMES.findIndex((x) => x.id === cur);
    if (idx >= 0) {
      dialActiveIdx = -1;
      setDialAngle(-idx * step, false, true);
      paintDialInfo(idx);
    } else {
      dialActiveIdx = -1;
      paintDialInfo(-1);
    }
    syncControlsUI();
    renderControlCenterUpdateTab();
  };`,
    `  const cyberVarBtn = bd.querySelector('#agy-cc-cyber-var-btn');
  const studioChips = Array.from(bd.querySelectorAll('.agy-cc-studio-chip[data-studio-theme]'));
  const fusedSwitches = Array.from(bd.querySelectorAll('.agy-cc-sw[data-fused-pref]'));

  function syncCyberBtnLabel() {
    if (!cyberVarBtn) return;
    let curVar = 'daybreak';
    try {
      if (window.__agyEdgerunners && typeof window.__agyEdgerunners.current === 'function') {
        curVar = window.__agyEdgerunners.current();
      } else {
        curVar = document.documentElement.getAttribute('data-er-variant') || 'daybreak';
      }
    } catch (_) {}
    cyberVarBtn.textContent = curVar === 'nighttime' ? '⚡ 切换日巡黄青' : '⚡ 切换夜巡粉紫';
  }

  function syncStudioAndFusedUi() {
    const cur = readThemeMode();
    studioChips.forEach((chip) => {
      chip.classList.toggle('active', chip.getAttribute('data-studio-theme') === cur);
    });
    const studioMeta = STUDIO_THEMES.find((x) => x.id === cur);
    if (studioMeta) {
      if (hubName) hubName.textContent = studioMeta.short;
      if (curNameEl) curNameEl.textContent = studioMeta.say;
    }
    syncCyberBtnLabel();
    if (typeof window.__agyGetFusedUiPrefs === 'function') {
      const fp = window.__agyGetFusedUiPrefs();
      fusedSwitches.forEach((sw) => {
        const k = sw.getAttribute('data-fused-pref');
        sw.setAttribute('aria-checked', fp[k] !== false ? 'true' : 'false');
      });
    }
  }

  if (cyberVarBtn) {
    cyberVarBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      playDialTick();
      if (readThemeMode() !== 'edgerunners') applyThemeMode('edgerunners');
      try {
        const curVar = (window.__agyEdgerunners && typeof window.__agyEdgerunners.current === 'function')
          ? window.__agyEdgerunners.current()
          : (document.documentElement.getAttribute('data-er-variant') || 'daybreak');
        const nextVar = curVar === 'nighttime' ? 'daybreak' : 'nighttime';
        if (window.__agyEdgerunners && typeof window.__agyEdgerunners.variant === 'function') {
          window.__agyEdgerunners.variant(nextVar);
        } else {
          document.documentElement.setAttribute('data-er-variant', nextVar);
        }
      } catch (_) {}
      syncCyberBtnLabel();
    });
  }

  studioChips.forEach((chip) => {
    chip.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetTheme = chip.getAttribute('data-studio-theme');
      if (!targetTheme) return;
      playDialTick();
      dialActiveIdx = -1;
      paintDialInfo(-1);
      applyThemeMode(targetTheme);
      syncStudioAndFusedUi();
    });
  });

  fusedSwitches.forEach((sw) => {
    sw.addEventListener('click', (e) => {
      e.stopPropagation();
      const k = sw.getAttribute('data-fused-pref');
      if (!k || typeof window.__agySetFusedUiPref !== 'function') return;
      playDialTick();
      const curVal = sw.getAttribute('aria-checked') !== 'false';
      window.__agySetFusedUiPref(k, !curVal);
      syncStudioAndFusedUi();
    });
  });

  resetBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    playDialTick();
    dialActiveIdx = -1;
    paintDialInfo(-1);
    applyThemeMode('off');
    syncStudioAndFusedUi();
  });

  bd.__syncFromTheme = () => {
    const cur = readThemeMode();
    const idx = DIAL_THEMES.findIndex((x) => x.id === cur);
    if (idx >= 0) {
      dialActiveIdx = -1;
      setDialAngle(-idx * step, false, true);
      paintDialInfo(idx);
    } else {
      dialActiveIdx = -1;
      paintDialInfo(-1);
    }
    syncStudioAndFusedUi();
    syncControlsUI();
    renderControlCenterUpdateTab();
  };`,
    'studio_cc_controls_handlers'
  );

  js = replaceExact(
    js,
    'const AGY_THEMES = {};',
    `const AGY_THEMES = {};
const ULTRAMAN_POSES = ${ultramanPosesJson};
const MUSE_AVATAR_STORE = 'agy-muse-avatar:v1';
const MUSE_CUSTOM_IMG_STORE = 'agy-muse-custom-img:v1';`,
    'embed_ultraman_poses'
  );

  // 1. Add museAvatar to KIT_PREFS_DEFAULTS (default museMode: 'off')
  js = replaceExact(
    js,
    `  museMode: 'static',     // 'off' | 'static' (7-frame 4-outfit) | 'dynamic' (native high-fps Animated WebP)
  musePosition: 'composer', // 'composer' | 'top' (circular top-center badge)`,
    `  museMode: 'off',        // 'off' | 'static' (multi-pose) | 'dynamic'
  museAvatar: 'ultraman', // 'ultraman' | 'hakimi' | 'custom'
  musePosition: 'composer', // 'composer' | 'top' (circular top-center badge)`,
    'kit_prefs_defaults_avatar'
  );

  // 2. Add avatar speech lines & helpers right at Part 3
  js = replaceExact(
    js,
    `const IDLE_LINES = ['在呢，随时吩咐', '今天想推进哪件事？', '我在桌边守着啦', '有活随时叫我'];
const WRITE_LINES = ['嘘，正在伏案构思…', '刷刷记笔记中', '马上理出头绪啦'];
const LAPTOP_LINES = ['键盘都要敲火星子啦', '正在调工具跑任务…', '代码与命令飞速处理中'];
const DONE_LINES = ['办妥啦！', '搞定收工～', '全部给你弄好啦'];
const SLEEPY_LINES = ['趴桌眯一小会儿…', '叫我就立马醒', '呼噜…轻轻待机中'];`,
    `const IDLE_LINES = ['在呢，随时吩咐', '今天想推进哪件事？', '我在桌边守着啦', '有活随时叫我'];
const WRITE_LINES = ['嘘，正在伏案构思…', '刷刷记笔记中', '马上理出头绪啦'];
const LAPTOP_LINES = ['键盘都要敲火星子啦', '正在调工具跑任务…', '代码与命令飞速处理中'];
const DONE_LINES = ['办妥啦！', '搞定收工～', '全部给你弄好啦'];
const SLEEPY_LINES = ['趴桌眯一小会儿…', '叫我就立马醒', '呼噜…轻轻待机中'];

const ULTRA_IDLE_LINES = ['大头奥特曼巡逻中！✨', '光之能量满格，随时出发！', '胸口计时器亮晶晶～', '今天也要保护代码宇宙！'];
const ULTRA_WORK_LINES = ['斯派修姆算力充能中…⚡', '奥特巡航全速推进中！', '正在全力支援主任务！'];
const ULTRA_DONE_LINES = ['斯派修姆光线发射成功！✨', '怪兽 Bug 已消灭！', '任务圆满通关～'];
const ULTRA_SLEEP_LINES = ['能量节约模式，打个小盹…', '轻轻眯一会儿，有事叫我～'];

let musePatrolState = {
  x: 0,
  dir: 1,
  walking: false,
  walkStep: false,
  pauseUntil: 0,
  lastStepMs: 0,
  lastTickMs: 0,
  rafId: 0,
  hopTimer: 0,
};

function getMuseAvatar() {
  const v = (kitPrefs && kitPrefs.museAvatar) || '';
  if (v === 'hakimi' || v === 'custom' || v === 'ultraman') return v;
  try {
    const ls = localStorage.getItem(MUSE_AVATAR_STORE);
    if (ls === 'hakimi' || ls === 'custom' || ls === 'ultraman') return ls;
  } catch (_) {}
  return 'ultraman';
}

function getCustomAvatarUrl() {
  try { return localStorage.getItem(MUSE_CUSTOM_IMG_STORE) || ''; } catch (_) { return ''; }
}

function getActivePoses() {
  const av = getMuseAvatar();
  if (av === 'custom') {
    const c = getCustomAvatarUrl();
    if (c) return { idle: c, laptop1: c, laptop2: c, write1: c, write2: c, done: c, sleepy: c };
    return ULTRAMAN_POSES || POSES;
  }
  if (av === 'hakimi') return POSES;
  return ULTRAMAN_POSES || POSES;
}

function syncMuseAvatarMeta() {
  const av = getMuseAvatar();
  const mini = document.getElementById('hakimi-muse-mini');
  if (mini) {
    const lbl = av === 'ultraman' ? '奥特曼' : (av === 'custom' ? '桌宠' : '哈基米');
    mini.innerHTML = '<span style="color:var(--gs-accent,#1a73e8)">✦</span><span>' + lbl + '</span>';
  }
  if (imgEl) {
    imgEl.alt = av === 'ultraman' ? '大头奥特曼' : (av === 'custom' ? '自选桌宠' : '哈基米');
  }
}

function openCustomAvatarPicker(onDone) {
  let inp = document.getElementById('agy-muse-avatar-file-input');
  if (!inp) {
    inp = document.createElement('input');
    inp.id = 'agy-muse-avatar-file-input';
    inp.type = 'file';
    inp.accept = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml';
    inp.style.display = 'none';
    document.body.appendChild(inp);
  }
  inp.onchange = () => {
    const file = inp.files && inp.files[0];
    inp.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (!rawUrl) return;
      const finishSave = (finalUrl) => {
        try { localStorage.setItem(MUSE_CUSTOM_IMG_STORE, finalUrl); } catch (_) {}
        try { localStorage.setItem(MUSE_AVATAR_STORE, 'custom'); } catch (_) {}
        saveKitPrefs({ museAvatar: 'custom', museMode: kitPrefs.museMode === 'off' ? 'static' : kitPrefs.museMode });
        syncMuseAvatarMeta();
        applyPoseFrame();
        if (typeof onDone === 'function') onDone();
        say('已换上你的自选桌宠形象 ✨', 2000);
      };
      if (file.type === 'image/gif' || file.type === 'image/svg+xml' || rawUrl.length < 220000) {
        finishSave(rawUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxSide = 260;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const cw = Math.max(1, Math.round((img.width || 200) * scale));
        const ch = Math.max(1, Math.round((img.height || 200) * scale));
        const c = document.createElement('canvas');
        c.width = cw;
        c.height = ch;
        const g = c.getContext('2d');
        if (g) {
          g.drawImage(img, 0, 0, cw, ch);
          finishSave(c.toDataURL('image/png'));
        } else {
          finishSave(rawUrl);
        }
      };
      img.onerror = () => finishSave(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };
  inp.click();
}`,
    'ultraman_lines_and_helpers'
  );

  // 3. Patch applyPoseFrame & restartMuseAnimLoop + add multi-pose patrol engine
  js = replaceExact(
    js,
    `function applyPoseFrame() {
  if (!imgEl || !POSES) return;
  imgEl.style.transform = '';
  if (kitPrefs.museMode === 'dynamic') {
    preloadDynamicFrames();
    const animName =
      currentMode === 'laptop' ? 'type' :
      currentMode === 'write' ? 'think' :
      currentMode === 'done' ? 'done' : 'idle';
    const dynSrc = DYNAMIC_CACHE[animName] || '';
    const fallbackKey =
      currentMode === 'laptop' ? (animToggle ? 'laptop2' : 'laptop1') :
      currentMode === 'write' ? (animToggle ? 'write2' : 'write1') :
      currentMode === 'done' ? 'done' :
      currentMode === 'sleepy' ? 'sleepy' : 'idle';
    const src = dynSrc || POSES[fallbackKey] || POSES.idle;
    if (src && imgEl.src !== src) imgEl.src = src;
    imgEl.classList.toggle('pose-idle', currentMode === 'idle');
    return;
  }

  let key = 'idle';
  if (currentMode === 'laptop') {
    key = animToggle ? 'laptop2' : 'laptop1';
  } else if (currentMode === 'write') {
    key = animToggle ? 'write2' : 'write1';
  } else if (currentMode === 'done') {
    key = 'done';
  } else if (currentMode === 'sleepy') {
    key = 'sleepy';
  }
  const curTheme = window.__agyCurrentTheme || readThemeMode();
  const themedSrc = kitPrefs.museMode === 'static' && OUTFIT_CACHE[curTheme] && OUTFIT_CACHE[curTheme][key];
  const src = themedSrc || POSES[key] || POSES.idle;
  if (src && imgEl.src !== src) {
    imgEl.src = src;
  }
  imgEl.classList.toggle('pose-idle', currentMode === 'idle');
}`,
    `function applyPoseFrame() {
  if (!imgEl) return;
  const av = getMuseAvatar();
  const activePoses = getActivePoses();
  if (!activePoses) return;
  imgEl.style.transform = '';

  const isWalkingNow = Boolean(
    musePatrolState.walking &&
    kitPrefs.museMode !== 'off' &&
    kitPrefs.musePosition === 'composer' &&
    currentMode !== 'done' &&
    currentMode !== 'sleepy'
  );
  imgEl.classList.toggle('plush-walking', isWalkingNow);
  imgEl.classList.toggle('plush-flip', isWalkingNow && musePatrolState.dir < 0);

  if (av === 'hakimi' && kitPrefs.museMode === 'dynamic') {
    preloadDynamicFrames();
    const animName =
      currentMode === 'laptop' ? 'type' :
      currentMode === 'write' ? 'think' :
      currentMode === 'done' ? 'done' : 'idle';
    const dynSrc = DYNAMIC_CACHE[animName] || '';
    const fallbackKey =
      currentMode === 'laptop' ? (animToggle ? 'laptop2' : 'laptop1') :
      currentMode === 'write' ? (animToggle ? 'write2' : 'write1') :
      currentMode === 'done' ? 'done' :
      currentMode === 'sleepy' ? 'sleepy' : 'idle';
    const src = dynSrc || activePoses[fallbackKey] || activePoses.idle;
    if (src && imgEl.src !== src) imgEl.src = src;
    imgEl.classList.toggle('pose-idle', currentMode === 'idle' && !isWalkingNow);
    return;
  }

  let key = 'idle';
  if (currentMode === 'done') {
    key = 'done';
  } else if (currentMode === 'sleepy') {
    key = 'sleepy';
  } else if (isWalkingNow) {
    key = musePatrolState.walkStep ? 'laptop2' : 'laptop1';
  } else if (currentMode === 'laptop') {
    key = animToggle ? 'laptop2' : 'laptop1';
  } else if (currentMode === 'write') {
    key = animToggle ? 'write2' : 'write1';
  }

  const curTheme = window.__agyCurrentTheme || readThemeMode();
  const themedSrc = av === 'hakimi' && kitPrefs.museMode === 'static' && OUTFIT_CACHE[curTheme] && OUTFIT_CACHE[curTheme][key];
  const src = themedSrc || activePoses[key] || activePoses.idle;
  if (src && imgEl.src !== src) {
    imgEl.src = src;
  }
  imgEl.classList.toggle('pose-idle', currentMode === 'idle' && !isWalkingNow);
}

function stopMusePatrolLoop() {
  if (musePatrolState.rafId) {
    window.cancelAnimationFrame(musePatrolState.rafId);
    musePatrolState.rafId = 0;
  }
  musePatrolState.walking = false;
  if (stageEl) stageEl.style.setProperty('--muse-patrol-x', '0px');
  if (imgEl) imgEl.classList.remove('plush-walking', 'plush-flip');
}

function startMusePatrolLoop() {
  if (musePatrolState.rafId) return;
  const tickPatrol = (now) => {
    musePatrolState.rafId = 0;
    if (!stageEl || !stageEl.isConnected) return;

    const motionOff = document.documentElement.getAttribute('data-agy-motion') === 'off';
    const composer = document.querySelector('.surface-composer');
    const cr = composer ? composer.getBoundingClientRect() : null;
    const canPatrol = Boolean(
      !document.hidden &&
      !motionOff &&
      kitPrefs.museMode !== 'off' &&
      kitPrefs.musePosition === 'composer' &&
      !stageEl.classList.contains('collapsed') &&
      !stageEl.classList.contains('pet-detached') &&
      !stageEl.classList.contains('yield-hidden') &&
      currentMode !== 'done' &&
      currentMode !== 'sleepy' &&
      cr &&
      cr.width >= 300
    );

    if (!canPatrol) {
      if (musePatrolState.walking || musePatrolState.x !== 0) {
        musePatrolState.walking = false;
        if (currentMode === 'done' || currentMode === 'sleepy' || kitPrefs.musePosition !== 'composer') {
          musePatrolState.x = 0;
          stageEl.style.setProperty('--muse-patrol-x', '0px');
        }
        applyPoseFrame();
      }
      musePatrolState.lastTickMs = now;
      musePatrolState.rafId = window.requestAnimationFrame(tickPatrol);
      return;
    }

    const dt = musePatrolState.lastTickMs ? Math.min(0.05, Math.max(0.004, (now - musePatrolState.lastTickMs) / 1000)) : 0.016;
    musePatrolState.lastTickMs = now;

    const maxSpan = Math.max(48, Math.min(180, (cr.width - 140) * 0.42));
    if (now < musePatrolState.pauseUntil) {
      if (musePatrolState.walking) {
        musePatrolState.walking = false;
        applyPoseFrame();
      }
    } else {
      const wasWalking = musePatrolState.walking;
      musePatrolState.walking = true;
      const speedPx = (currentMode === 'laptop' || currentMode === 'write') ? 46 : 28;
      musePatrolState.x += musePatrolState.dir * speedPx * dt;

      if (musePatrolState.x >= maxSpan) {
        musePatrolState.x = maxSpan;
        musePatrolState.dir = -1;
        musePatrolState.pauseUntil = now + 2200 + Math.random() * 2000;
      } else if (musePatrolState.x <= -maxSpan) {
        musePatrolState.x = -maxSpan;
        musePatrolState.dir = 1;
        musePatrolState.pauseUntil = now + 2200 + Math.random() * 2000;
      } else if (Math.random() < 0.0025) {
        musePatrolState.pauseUntil = now + 1800 + Math.random() * 1800;
      }

      stageEl.style.setProperty('--muse-patrol-x', Math.round(musePatrolState.x) + 'px');
      const stepPeriod = (currentMode === 'laptop' || currentMode === 'write') ? 210 : 280;
      if (!wasWalking || now - musePatrolState.lastStepMs >= stepPeriod) {
        musePatrolState.lastStepMs = now;
        musePatrolState.walkStep = !musePatrolState.walkStep;
        applyPoseFrame();
      }
    }
    musePatrolState.rafId = window.requestAnimationFrame(tickPatrol);
  };
  musePatrolState.lastTickMs = 0;
  musePatrolState.rafId = window.requestAnimationFrame(tickPatrol);
}`,
    'applyPoseFrame_and_patrol'
  );

  // 4. Trigger plush-hop on Specium Beam done state & update speech pool for Ultraman
  js = replaceExact(
    js,
    `function setMuseMode(nextMode, statusLabel) {
  if (currentMode !== nextMode) {
    currentMode = nextMode;
    animToggle = false;
    restartMuseAnimLoop();`,
    `function setMuseMode(nextMode, statusLabel) {
  if (currentMode !== nextMode) {
    currentMode = nextMode;
    animToggle = false;
    if (nextMode === 'done' && imgEl) {
      imgEl.classList.remove('plush-hop');
      void imgEl.offsetWidth;
      imgEl.classList.add('plush-hop');
      window.clearTimeout(musePatrolState.hopTimer);
      musePatrolState.hopTimer = window.setTimeout(() => imgEl && imgEl.classList.remove('plush-hop'), 620);
    }
    restartMuseAnimLoop();`,
    'setMuseMode_hop'
  );

  js = replaceExact(
    js,
    `    const pool = currentMode === 'laptop' ? LAPTOP_LINES
      : currentMode === 'write' ? WRITE_LINES
      : currentMode === 'done' ? DONE_LINES
      : currentMode === 'sleepy' ? SLEEPY_LINES
      : IDLE_LINES;`,
    `    const isUltra = getMuseAvatar() === 'ultraman';
    const pool = isUltra
      ? (currentMode === 'laptop' || currentMode === 'write' ? ULTRA_WORK_LINES
          : currentMode === 'done' ? ULTRA_DONE_LINES
          : currentMode === 'sleepy' ? ULTRA_SLEEP_LINES
          : ULTRA_IDLE_LINES)
      : (currentMode === 'laptop' ? LAPTOP_LINES
          : currentMode === 'write' ? WRITE_LINES
          : currentMode === 'done' ? DONE_LINES
          : currentMode === 'sleepy' ? SLEEPY_LINES
          : IDLE_LINES);`,
    'speakWithMuse_ultraman'
  );

  // Start patrol loop when mountMuseHakimi creates or mounts stage
  js = replaceExact(
    js,
    `  imgEl.src = POSES.idle;
  imgEl.title = '左键对话 · 双击打盹 · 右键折叠为迷你徽标';`,
    `  imgEl.src = (getActivePoses() && getActivePoses().idle) || POSES.idle;
  imgEl.title = '左键对话 · 双击打盹 · 右键折叠为迷你徽标';`,
    'mountMuseHakimi_initial_src'
  );

  js = replaceExact(
    js,
    `  mini.innerHTML = '<span style="color:var(--gs-accent,#1a73e8)">✦</span><span>哈基米</span>';`,
    `  const _avInit = getMuseAvatar();
  mini.innerHTML = '<span style="color:var(--gs-accent,#1a73e8)">✦</span><span>' + (_avInit === 'ultraman' ? '奥特曼' : (_avInit === 'custom' ? '桌宠' : '哈基米')) + '</span>';`,
    'mountMuseHakimi_mini_label'
  );

  js = replaceExact(
    js,
    `  if (typeof bindMusePetDrag === 'function') {
    bindMusePetDrag(imgEl);
  }`,
    `  if (typeof bindMusePetDrag === 'function') {
    bindMusePetDrag(imgEl);
  }
  syncMuseAvatarMeta();
  startMusePatrolLoop();`,
    'mountMuseHakimi_start_patrol'
  );

  // 5. Add 桌宠形象 switcher & preview update in #agy-cc-modal
  js = replaceExact(
    js,
    `              '<div class="agy-cc-rl" style="margin-bottom:9px"><span class="agy-cc-rt">桌边小人模式（氖基米）</span><span class="agy-cc-rs">静态换装随主题自动换装；动态基米启用原版补帧动画（摇头眨眼 / 托腮思考 / 敲电脑 / Wink 比耶）</span></div>' +
              '<div class="agy-cc-seg full" data-seg="museMode">' +
                '<button type="button" data-val="off">无哈基米</button>' +
                '<button type="button" data-val="static">静态换装</button>' +
                '<button type="button" data-val="dynamic">动态基米</button>' +
              '</div>' +
              '<div class="agy-cc-row" style="margin-top:10px;padding:8px 0 0;border-top:1px solid var(--cc-line,rgba(128,128,148,0.14))">' +
                '<div class="agy-cc-rl"><span class="agy-cc-rt">哈基米停靠位置</span><span class="agy-cc-rs">顶部圆框仿 Muse 悬停徽章，完全不挡公式与回底部按钮</span></div>' +
                '<div class="agy-cc-seg" data-seg="musePosition">' +
                  '<button type="button" data-val="composer">对话框</button>' +
                  '<button type="button" data-val="top">顶部圆框</button>' +
                '</div>' +
              '</div>' +`,
    `              '<div class="agy-cc-rl" style="margin-bottom:9px"><span class="agy-cc-rt">桌边巡逻小人模式</span><span class="agy-cc-rs">开启后在输入框上方多姿态巡逻走动，完成时触发招牌胜利动作</span></div>' +
              '<div class="agy-cc-seg full" data-seg="museMode">' +
                '<button type="button" data-val="off">隐藏</button>' +
                '<button type="button" data-val="static">多姿态巡逻</button>' +
                '<button type="button" data-val="dynamic">动态补帧</button>' +
              '</div>' +
              '<div class="agy-cc-row" style="margin-top:10px;padding:8px 0 0;border-top:1px solid var(--cc-line,rgba(128,128,148,0.14));flex-direction:column;align-items:stretch;gap:8px">' +
                '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px">' +
                  '<div class="agy-cc-rl"><span class="agy-cc-rt">桌宠形象选择</span><span class="agy-cc-rs">默认「大头奥特曼」毛绒公仔，也可切回哈基米或上传本地图片/GIF</span></div>' +
                  '<button type="button" class="agy-cc-upload-btn" id="agy-cc-upload-avatar">上传图片</button>' +
                '</div>' +
                '<div class="agy-cc-seg full" data-seg="museAvatar">' +
                  '<button type="button" data-val="ultraman">大头奥特曼</button>' +
                  '<button type="button" data-val="hakimi">哈基米</button>' +
                  '<button type="button" data-val="custom">自选图片</button>' +
                '</div>' +
              '</div>' +
              '<div class="agy-cc-row" style="margin-top:10px;padding:8px 0 0;border-top:1px solid var(--cc-line,rgba(128,128,148,0.14))">' +
                '<div class="agy-cc-rl"><span class="agy-cc-rt">桌宠停靠位置</span><span class="agy-cc-rs">对话框上方支持左右走动巡逻；顶部圆框为悬停徽章</span></div>' +
                '<div class="agy-cc-seg" data-seg="musePosition">' +
                  '<button type="button" data-val="composer">对话框</button>' +
                  '<button type="button" data-val="top">顶部圆框</button>' +
                '</div>' +
              '</div>' +`,
    'cc_modal_avatar_ui'
  );

  // Update preview logic in syncControlsUI to show Ultraman / Hakimi / Custom preview accurately
  js = replaceExact(
    js,
    `      const modeMap = { off: '无哈基米', static: '静态换装', dynamic: '动态基米' };
      const posMap = { composer: '对话框上方', top: '顶部圆框（不挡公式）' };
      prevBox.classList.toggle('is-top', kitPrefs.musePosition === 'top');
      prevTitle.textContent = '实时预览 · ' + (modeMap[kitPrefs.museMode] || '静态换装');
      prevSub.textContent = kitPrefs.museMode === 'off'
        ? '已隐藏桌边哈基米（切换即时生效，无需关闭设置）'
        : ('当前位置：' + (posMap[kitPrefs.musePosition] || '对话框上方') + '（切换即时生效）');
      if (kitPrefs.museMode === 'off') {
        prevImg.style.display = 'none';
        prevOff.style.display = '';
      } else {
        const curTheme = window.__agyCurrentTheme || readThemeMode();
        const dynSrc = (typeof DYNAMIC_CACHE !== 'undefined' && DYNAMIC_CACHE && DYNAMIC_CACHE.idle) ? DYNAMIC_CACHE.idle : null;
        const staticSrc = (OUTFIT_CACHE[curTheme] && OUTFIT_CACHE[curTheme].idle) || (POSES && POSES.idle) || '';
        const src = (kitPrefs.museMode === 'dynamic' && dynSrc) ? dynSrc : staticSrc;
        if (src) prevImg.src = src;
        prevImg.style.display = '';
        prevOff.style.display = 'none';
      }`,
    `      const av = getMuseAvatar();
      const avMap = { ultraman: '大头奥特曼', hakimi: '哈基米', custom: '自选图片' };
      const modeMap = { off: '已隐藏', static: '多姿态巡逻', dynamic: '动态补帧' };
      const posMap = { composer: '对话框上方', top: '顶部圆框（不挡公式）' };
      prevBox.classList.toggle('is-top', kitPrefs.musePosition === 'top');
      prevTitle.textContent = '实时预览 · ' + (avMap[av] || '大头奥特曼') + '（' + (modeMap[kitPrefs.museMode] || '多姿态巡逻') + '）';
      prevSub.textContent = kitPrefs.museMode === 'off'
        ? '已隐藏桌边小人（切换即时生效，无需关闭设置）'
        : ('当前位置：' + (posMap[kitPrefs.musePosition] || '对话框上方') + '（切换即时生效）');
      if (kitPrefs.museMode === 'off') {
        prevImg.style.display = 'none';
        prevOff.style.display = '';
      } else {
        const curTheme = window.__agyCurrentTheme || readThemeMode();
        const activePoses = getActivePoses();
        const dynSrc = av === 'hakimi' && (typeof DYNAMIC_CACHE !== 'undefined' && DYNAMIC_CACHE && DYNAMIC_CACHE.idle) ? DYNAMIC_CACHE.idle : null;
        const staticSrc = (av === 'hakimi' && OUTFIT_CACHE[curTheme] && OUTFIT_CACHE[curTheme].idle) || (activePoses && activePoses.idle) || '';
        const src = (av === 'hakimi' && kitPrefs.museMode === 'dynamic' && dynSrc) ? dynSrc : staticSrc;
        if (src) prevImg.src = src;
        prevImg.style.display = '';
        prevOff.style.display = 'none';
      }`,
    'syncControlsUI_preview'
  );

  // Wire avatar upload button & custom-image auto-pick when clicking museAvatar=custom
  js = replaceExact(
    js,
    `  bd.querySelectorAll('.agy-cc-seg[data-seg] button[data-val]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const seg = btn.closest('.agy-cc-seg');
      const k = seg.getAttribute('data-seg');
      const v = btn.getAttribute('data-val');
      const patch = {};
      patch[k] = v;
      saveKitPrefs(patch);
      playDialTick();
      syncControlsUI();
    });
  });`,
    `  bd.querySelectorAll('.agy-cc-seg[data-seg] button[data-val]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const seg = btn.closest('.agy-cc-seg');
      const k = seg.getAttribute('data-seg');
      const v = btn.getAttribute('data-val');
      if (k === 'museAvatar') {
        if (v === 'custom' && !getCustomAvatarUrl()) {
          openCustomAvatarPicker(() => syncControlsUI());
          return;
        }
        try { localStorage.setItem(MUSE_AVATAR_STORE, v); } catch (_) {}
      }
      const patch = {};
      patch[k] = v;
      saveKitPrefs(patch);
      if (k === 'museAvatar') {
        syncMuseAvatarMeta();
        applyPoseFrame();
        startMusePatrolLoop();
      }
      playDialTick();
      syncControlsUI();
    });
  });
  const uploadAvBtn = bd.querySelector('#agy-cc-upload-avatar');
  if (uploadAvBtn) {
    uploadAvBtn.addEventListener('click', () => {
      openCustomAvatarPicker(() => syncControlsUI());
    });
  }`,
    'cc_seg_avatar_handler'
  );

  // 6. Upgrade Model Picker (Liquid-Glass + Semantic Colors + Gold Orch Pill + Effort-Scaled FMVP Slider + All Composers)
  js = replaceExact(
    js,
    `.agy-model-trigger[data-agy-mfamily="orch"]::before { background: #8839ef !important; }

/* 0-frame stealth: hide newly mounted native menu/submenu BEFORE first paint */
html[data-agy-mp-capturing="1"] [data-radix-popper-content-wrapper],`,
    `.agy-model-trigger[data-agy-mfamily="orch"]::before { background: #E8B931 !important; }

/* 0-frame stealth: hide newly mounted native menu/submenu BEFORE first paint */
html[data-agy-mp-capturing="1"] [data-base-ui-portal] > *,
html[data-agy-mp-capturing="1"] [data-base-ui-positioner],
html[data-agy-mp-capturing="1"] [data-radix-popper-content-wrapper],`,
    'custom_ui_css_orch_gold_and_baseui_stealth'
  );

  js = replaceExact(
    js,
    `const MODEL_NAME_RX = /\\b(Gemini|Claude|GPT|Orchestrator|Opus|Sonnet|Flash|Neon|Carbon|Argon|Hydrogen)\\b/i;
const EFFORT_TAIL_RX = /^(.*?)\\s+(Minimal|Low|Medium|High|X-?High|Ex\\s*High|Extra\\s*High|Max)\\s*$/i;
const EFFORT_WORD_RX = /^(Minimal|Low|Medium|High|X-?High|Ex\\s*High|Extra\\s*High|Max)$/i;

const MP_EFFORT_STORE = 'agy-mp-effort-cache:v3';`,
    `const MODEL_NAME_RX = /(?:\\b(?:Gemini|Claude|GPT|Orchestrator|Opus|Sonnet|Haiku|Flash|Neon|Carbon|Argon|Hydrogen|DeepSeek)\\b|调度模型|编排器|调度器)/i;
const EFFORT_TAIL_RX = /^(.*?)\\s+(Minimal|Low|Medium|High|X-?High|Ex\\s*High|Extra\\s*High|Max)\\s*$/i;
const EFFORT_WORD_RX = /^(Minimal|Low|Medium|High|X-?High|Ex\\s*High|Extra\\s*High|Max)$/i;

const MP_EFFORT_STORE = 'agy-mp-effort-cache:v5';`,
    'model_name_rx_and_cache'
  );

  js = replaceExact(
    js,
    `let mpState = {
  open: false,
  tab: 'gemini',
  items: [],
  usageEl: null,
  nativeRoot: null,
  focusedName: '',`,
    `let mpState = {
  open: false,
  tab: 'gemini',
  items: [],
  usageEl: null,
  nativeRoot: null,
  activeTrigger: null,
  focusedName: '',`,
    'mpState_active_trigger'
  );

  js = replaceExact(
    js,
    `function detectModelFamily(name) {
  const s = String(name || '');
  if (/^Orchestrator\\b/i.test(s)) return 'orch';
  if (/\\bClaude\\b|Opus|Sonnet/i.test(s)) return 'claude';
  if (/\\bGPT\\b|\\bo[134]\\b/i.test(s)) return 'gpt';
  return 'gemini';
}`,
    `function detectModelFamily(name) {
  const s = String(name || '').trim();
  if (/^(?:Orchestrator\\b|调度模型|编排器|调度器)/i.test(s)) return 'orch';
  if (/\\bClaude\\b|Opus|Sonnet/i.test(s)) return 'claude';
  if (/\\bGPT\\b|\\bo[134]\\b/i.test(s)) return 'gpt';
  return 'gemini';
}

function detectModelTone(name) {
  const s = String(name || '');
  if (/deepseek/i.test(s)) return 'deepseek';
  if (/neon/i.test(s)) return 'neon';
  if (/carbon/i.test(s)) return 'carbon';
  if (/argon/i.test(s)) return 'argon';
  if (/hydrogen/i.test(s)) return 'hydrogen';
  if (/flash/i.test(s)) return 'flash';
  if (/opus/i.test(s)) return 'opus';
  if (/sonnet|haiku/i.test(s)) return 'sonnet';
  if (/gpt|\\bo[134]\\b/i.test(s)) return 'gpt';
  if (/claude/i.test(s)) return 'sonnet';
  return 'neon';
}

const MP_LAST_ORCH_SUB_STORE = 'agy-mp-last-orch-sub:v1';

function toTitle2(word) {
  const w = String(word || '').replace(/[^A-Za-z]/g, '');
  if (!w) return '';
  if (w.length === 1) return w.toUpperCase();
  return w.slice(0, 1).toUpperCase() + w.slice(1, 2).toLowerCase();
}

function extractEffortCode(raw) {
  const s = String(raw || '');
  if (/\\b(?:Extra\\s*High|Ex\\s*High|X-?High)\\b|超高|极高/i.test(s)) return 'Ex';
  if (/\\bMax(?:imum)?\\b|极限/i.test(s)) return 'Ma';
  if (/\\bHigh\\b|高/i.test(s)) return 'Hi';
  if (/\\b(?:Medium|Med)\\b|中/i.test(s)) return 'Me';
  if (/\\bLow\\b|低/i.test(s)) return 'Lo';
  if (/\\b(?:Minimal|Min)\\b|极低/i.test(s)) return 'Mi';
  return '';
}

function extractModelCode(raw) {
  const s = String(raw || '');
  if (/neon/i.test(s)) return 'Ne';
  if (/carbon/i.test(s)) return 'Ca';
  if (/hydrogen/i.test(s)) return 'Hy';
  if (/argon/i.test(s)) return 'Ar';
  if (/opus/i.test(s)) return 'Op';
  if (/sonnet/i.test(s)) return 'So';
  if (/haiku/i.test(s)) return 'Ha';
  if (/flash/i.test(s)) return 'Fl';
  if (/deepseek/i.test(s)) return 'De';
  if (/\\bGPT\\b|\\bo[134]\\b/i.test(s)) return 'Gp';
  if (/\\bPro\\b/i.test(s)) return 'Pr';
  const cleaned = s
    .replace(/\\b(?:Orchestrator|Gemini|Claude|Extra\\s*High|Ex\\s*High|X-?High|High|Medium|Med|Low|Minimal|Min|Max(?:imum)?|New)\\b|调度模型|编排器|调度器|超高|极高|极限|极低|新/gi, ' ')
    .replace(/[0-9._()（）-]+/g, ' ')
    .trim();
  const m = cleaned.match(/[A-Za-z]{2,}/);
  return m ? toTitle2(m[0]) : '';
}

function formatCompactModelLabel(rawText) {
  const s = String(rawText || '').replace(/\\s+/g, ' ').trim();
  if (!s) return '';
  const isOrch = detectModelFamily(s) === 'orch';
  const prefix = isOrch ? 'Or' : 'Na';
  let modelCode = extractModelCode(s);
  let effortCode = extractEffortCode(s);
  if (isOrch && (!modelCode || !effortCode)) {
    let fallbackSub = '';
    try {
      const orchIt = Array.isArray(mpState?.items) ? mpState.items.find((x) => x.family === 'orch') : null;
      if (orchIt && orchIt.subLabel) fallbackSub = orchIt.subLabel;
    } catch (_) {}
    if (!fallbackSub) {
      try { fallbackSub = localStorage.getItem(MP_LAST_ORCH_SUB_STORE) || ''; } catch (_) {}
    }
    if (fallbackSub) {
      const fbModel = extractModelCode(fallbackSub);
      const fbEffort = extractEffortCode(fallbackSub);
      if (!modelCode && fbModel) modelCode = fbModel;
      if (!effortCode && fbEffort && (!modelCode || !fbModel || modelCode === fbModel)) {
        effortCode = fbEffort;
      }
    }
  }
  return [prefix, modelCode, effortCode].filter(Boolean).join('-') || prefix;
}

function findComposerContainerForTrigger(btn) {
  if (!btn || !(btn instanceof Element)) return null;
  const direct =
    btn.closest('.surface-composer') ||
    btn.closest('[data-testid="agent-input-box"]') ||
    btn.closest('.rounded-composer');
  if (direct) return direct;
  let cur = btn.parentElement;
  for (let depth = 0; cur && depth < 8; depth++) {
    if (
      cur === document.body ||
      cur === document.documentElement ||
      cur.tagName === 'MAIN' ||
      cur.getAttribute('role') === 'main' ||
      cur.matches('[data-testid="conversation-view"], [data-testid="side-question-conversation"]')
    ) {
      break;
    }
    if (cur.querySelector('[contenteditable="true"], textarea')) return cur;
    cur = cur.parentElement;
  }
  return btn.closest('form') || btn.parentElement;
}

function isModelTriggerCandidate(el) {
  if (!el || el.nodeType !== 1) return false;
  if (el.id === 'agy-codex-ctx-btn') return false;
  if (el.closest('#agy-model-picker, [role="menu"], [role="listbox"], #agy-cc-modal, #agy-git-dock, #agy-git-popover, #agy-gh-popover, [data-ag-pulse-bar]')) {
    return false;
  }
  const tid = el.getAttribute('data-testid') || '';
  if (/project|permission|voice|mic|send|stop|cancel/i.test(tid)) return false;
  if (el.matches('[data-testid="model-selector-trigger"], [data-model-label]')) return true;
  if (!el.matches('button, [role="button"], [role="combobox"]')) return false;
  const txt = (el.textContent || '').replace(/\\s+/g, ' ').trim();
  if (txt.length < 3 || txt.length > 64 || !MODEL_NAME_RX.test(txt)) return false;
  if (el.matches('button[aria-label^="Select model"], button[aria-label*="选择模型"], button[role="combobox"][aria-haspopup]')) {
    return true;
  }
  return !!findComposerContainerForTrigger(el);
}

function findAllModelTriggers(scopeRoot) {
  const root = scopeRoot || document;
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const out = [];
  const seen = new Set();
  const pushIfValid = (el) => {
    if (!el || seen.has(el) || !isModelTriggerCandidate(el)) return;
    seen.add(el);
    out.push(el);
  };

  root.querySelectorAll(
    '[data-testid="model-selector-trigger"], [data-model-label], button[role="combobox"][aria-haspopup], button[aria-label^="Select model"], button[aria-label*="选择模型"]'
  ).forEach(pushIfValid);

  const composers = [];
  if (scopeRoot && scopeRoot instanceof Element && scopeRoot.matches('.surface-composer, [data-testid="agent-input-box"], .rounded-composer')) {
    composers.push(scopeRoot);
  }
  root.querySelectorAll('.surface-composer, [data-testid="agent-input-box"], .rounded-composer').forEach((c) => {
    composers.push(c);
  });
  for (let i = 0; i < composers.length; i++) {
    composers[i].querySelectorAll('button, [role="button"]').forEach(pushIfValid);
  }
  return out;
}

function findModelTriggerFromTarget(target) {
  if (!(target instanceof Element)) return null;
  if (target.closest('#agy-model-picker, [role="menu"], [role="listbox"], #agy-cc-modal, #agy-git-dock, #agy-git-popover, #agy-gh-popover, [data-ag-pulse-bar]')) {
    return null;
  }
  const explicit = target.closest('[data-testid="model-selector-trigger"], [data-model-label]');
  if (explicit && isModelTriggerCandidate(explicit)) return explicit;
  const btn = target.closest('button, [role="button"], [role="combobox"]');
  if (btn && isModelTriggerCandidate(btn)) return btn;
  return null;
}

function getActiveModelTrigger() {
  if (mpState.activeTrigger && mpState.activeTrigger.isConnected) {
    return mpState.activeTrigger;
  }
  return findAllModelTriggers()[0] || findModelTriggerInComposer();
}

function syncModelTriggerCompact(btn, composer) {
  if (!btn || !btn.isConnected) return;
  const rawText = (btn.textContent || '').replace(/\\s+/g, ' ').trim();
  const fam = detectModelFamily(rawText);
  if (btn.getAttribute('data-agy-mfamily') !== fam) {
    btn.setAttribute('data-agy-mfamily', fam);
  }
  const tone = detectModelTone(rawText);
  if (btn.getAttribute('data-agy-model-tone') !== tone) {
    btn.setAttribute('data-agy-model-tone', tone);
  }
  const shortLbl = formatCompactModelLabel(rawText);
  if (shortLbl && btn.getAttribute('data-agy-short-label') !== shortLbl) {
    btn.setAttribute('data-agy-short-label', shortLbl);
  }
  const composerEl = composer || findComposerContainerForTrigger(btn);
  const cw = composerEl ? composerEl.getBoundingClientRect().width : window.innerWidth;
  const thresh = Math.max(360, Math.min(540, 225 + rawText.length * 7.2));
  const wasCompact = btn.getAttribute('data-agy-compact') === '1';

  let isTruncated = false;
  if (!wasCompact) {
    if (btn.scrollWidth > btn.clientWidth + 1) {
      isTruncated = true;
    } else {
      const innerEls = btn.querySelectorAll('*');
      for (let i = 0; i < innerEls.length; i++) {
        const el = innerEls[i];
        if (el.tagName === 'SVG' || (el.closest && el.closest('svg'))) continue;
        if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) {
          isTruncated = true;
          break;
        }
      }
    }
  }

  let shouldCompact = wasCompact;
  if (!wasCompact) {
    if ((cw > 0 && cw < thresh) || isTruncated) {
      shouldCompact = true;
      btn.__agyCompactReleaseW = Math.max(thresh, cw) + 24;
    }
  } else {
    const releaseW = Math.max(btn.__agyCompactReleaseW || (thresh + 24), thresh + 16);
    if (cw >= releaseW || (btn.__agyCompactLastRawLen && rawText.length + 6 < btn.__agyCompactLastRawLen && cw >= thresh + 20)) {
      shouldCompact = false;
    }
  }
  btn.__agyCompactLastRawLen = rawText.length;

  if (shouldCompact && shortLbl) {
    if (btn.getAttribute('data-agy-compact') !== '1') {
      if (!btn.hasAttribute('data-agy-prev-title')) {
        btn.setAttribute('data-agy-prev-title', btn.getAttribute('title') || '');
      }
      btn.setAttribute('data-agy-compact', '1');
    }
    if (rawText && btn.getAttribute('title') !== rawText) {
      btn.setAttribute('title', rawText);
    }
  } else if (wasCompact) {
    btn.removeAttribute('data-agy-compact');
    if (btn.hasAttribute('data-agy-prev-title')) {
      const prev = btn.getAttribute('data-agy-prev-title');
      btn.removeAttribute('data-agy-prev-title');
      if (prev) btn.setAttribute('title', prev);
      else btn.removeAttribute('title');
    }
  }
}`,
    'detectModelTone'
  );

  js = replaceExact(
    js,
    `function findModelTriggerInComposer(composer) {
  const root = composer || document.querySelector('.surface-composer');
  if (!root) return null;
  const explicit =
    root.querySelector('[data-testid="model-selector-trigger"]') ||
    root.querySelector('[data-model-label]');
  if (explicit) return explicit;
  const buttons = root.querySelectorAll('button, [role="button"]');
  for (let i = 0; i < buttons.length; i++) {
    const b = buttons[i];
    if (b.id === 'agy-codex-ctx-btn') continue;
    const tid = b.getAttribute('data-testid') || '';
    if (/project|permission|voice|mic/i.test(tid)) continue;
    const txt = (b.textContent || '').replace(/\\s+/g, ' ').trim();
    if (txt.length >= 3 && txt.length <= 64 && MODEL_NAME_RX.test(txt)) {
      return b;
    }
  }
  return null;
}`,
    `function findModelTriggerInComposer(composer) {
  if (composer) {
    const hits = findAllModelTriggers(composer);
    return hits[0] || null;
  }
  if (mpState.activeTrigger && mpState.activeTrigger.isConnected) {
    return mpState.activeTrigger;
  }
  const mainComp = document.querySelector('.surface-composer');
  if (mainComp) {
    const mainHits = findAllModelTriggers(mainComp);
    if (mainHits[0]) return mainHits[0];
  }
  return findAllModelTriggers(document)[0] || null;
}`,
    'findModelTriggerInComposer_multi'
  );

  js = replaceExact(
    js,
    `function isMainAppShell(el) {
  if (!el || el === document.body || el === document.documentElement) return true;
  if (el.id === 'root' || el.id === 'app') return true;
  if (el.querySelector && el.querySelector('.surface-composer, [data-testid="title-menu-bar"], [data-testid="app-logo-menu-trigger"], [role="navigation"], main')) return true;
  const r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
  if (r && (r.width > 560 || r.height > Math.max(680, window.innerHeight * 0.88))) return true;
  return false;
}

function isModelPopupContainer(el) {
  if (!el || el.nodeType !== 1) return false;
  if (el.id === 'agy-model-picker' || el.closest('#agy-model-picker, .surface-composer, [role="navigation"]')) return false;
  if (isMainAppShell(el)) return false;
  const txt = getSpacedText(el);
  if (txt.length < 18 || txt.length > 3000) return false;
  const rows = getModelClickableRows(el);
  let hits = 0;
  for (let i = 0; i < rows.length; i++) {
    if (MODEL_NAME_RX.test(getSpacedText(rows[i]))) hits++;
  }
  return hits >= 2;
}

function getStealthTargetRoot(el) {
  if (!el) return null;
  const popper = el.closest('[data-radix-popper-content-wrapper], [data-floating-ui-portal]');
  if (popper && popper !== document.body && !isMainAppShell(popper)) return popper;
  let cur = el;
  while (cur.parentElement && cur.parentElement !== document.body && !isMainAppShell(cur.parentElement)) {
    cur = cur.parentElement;
  }
  return cur;
}`,
    `function isMainAppShell(el) {
  if (!el || el === document.body || el === document.documentElement) return true;
  if (el.id === 'root' || el.id === 'app') return true;
  if (el.querySelector && el.querySelector('.surface-composer, [data-testid="agent-input-box"], [data-testid="title-menu-bar"], [data-testid="app-logo-menu-trigger"], [role="navigation"], main')) return true;
  const r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
  if (r && (r.width > 560 || r.height > Math.max(680, window.innerHeight * 0.88))) return true;
  return false;
}

function isModelPopupContainer(el) {
  if (!el || el.nodeType !== 1) return false;
  if (el.id === 'agy-model-picker' || el.closest('#agy-model-picker, .surface-composer, [data-testid="agent-input-box"], [role="navigation"]')) return false;
  if (isMainAppShell(el)) return false;
  const rc = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
  if (rc && (rc.width < 80 || rc.height < 40)) return false;
  const txt = getSpacedText(el);
  if (txt.length < 18 || txt.length > 3000) return false;
  const rows = getModelClickableRows(el);
  let hits = 0;
  for (let i = 0; i < rows.length; i++) {
    if (MODEL_NAME_RX.test(getSpacedText(rows[i]))) hits++;
  }
  return hits >= 2;
}

function getStealthTargetRoot(el) {
  if (!el) return null;
  const popper = el.closest('[data-radix-popper-content-wrapper], [data-floating-ui-portal], [data-base-ui-portal], [data-base-ui-positioner]');
  if (popper && popper !== document.body && !isMainAppShell(popper)) return popper;
  let cur = el;
  while (cur.parentElement && cur.parentElement !== document.body && !isMainAppShell(cur.parentElement)) {
    cur = cur.parentElement;
  }
  return cur;
}`,
    'model_popup_and_stealth_baseui'
  );

  js = replaceExact(
    js,
    `function findNativeModelRoot() {
  const candidates = document.querySelectorAll(
    '[data-radix-popper-content-wrapper], [role="menu"], [role="listbox"], [data-radix-menu-content], [role="dialog"], [data-floating-ui-portal], body > div'
  );`,
    `function findNativeModelRoot() {
  const candidates = document.querySelectorAll(
    '[data-radix-popper-content-wrapper], [role="menu"], [role="listbox"], [data-radix-menu-content], [role="dialog"], [data-floating-ui-portal], [data-base-ui-portal] > div, [data-base-ui-positioner], body > div'
  );`,
    'findNativeModelRoot_baseui'
  );

  js = replaceExact(
    js,
    `    // Strip badge tokens cleanly while preserving separate span boundaries!
    const coreParts = parts.filter(
      (p) => !/^(New|Leaving\\s*Soon|即将下线|即将停用|Notice|Hint|提示)$/i.test(p)
    );
    if (!coreParts.length) continue;

    let baseName = coreParts[0];
    let effortLabel = '';
    let subLabel = '';
    let hasSubmenu = false;
    const fam = detectModelFamily(baseName);

    if (fam === 'orch') {
      baseName = 'Orchestrator';
      subLabel = coreParts.slice(1).join(' ').trim();
      if (!subLabel) {
        subLabel = coreParts[0].replace(/^Orchestrator\\s*/i, '').trim();
      }
      hasSubmenu = true;`,
    `    // Strip badge tokens cleanly (English & Chinese) while preserving separate span boundaries!
    const coreParts = parts
      .map((p) => p.replace(/\\s+(?:New|新|新品)$/i, '').trim())
      .filter((p) => p && !/^(New|新|新品|Leaving\\s*Soon|即将下线|即将停用|Notice|Hint|提示)$/i.test(p));
    if (!coreParts.length) continue;

    let baseName = coreParts[0];
    let effortLabel = '';
    let subLabel = '';
    let hasSubmenu = false;
    const fam = detectModelFamily(baseName);

    if (fam === 'orch') {
      baseName = 'Orchestrator';
      subLabel = coreParts.slice(1).join(' ').trim();
      if (!subLabel) {
        subLabel = coreParts[0].replace(/^(?:Orchestrator|调度模型|编排器|调度器)\\s*/i, '').trim();
      }
      hasSubmenu = true;
      if (subLabel) {
        try { localStorage.setItem(MP_LAST_ORCH_SUB_STORE, subLabel); } catch (_) {}
      }`,
    'parse_native_model_orch_and_badges'
  );

  js = replaceExact(
    js,
    `    const isSelected =
      el.getAttribute('aria-checked') === 'true' ||
      el.getAttribute('data-state') === 'checked' ||
      !!el.querySelector('svg.lucide-check') ||
      (trigClean && trigClean.toLowerCase().startsWith(baseName.toLowerCase()));`,
    `    const isSelected =
      el.getAttribute('aria-checked') === 'true' ||
      el.getAttribute('data-state') === 'checked' ||
      !!el.querySelector('svg.lucide-check') ||
      (trigClean && (
        trigClean.toLowerCase().startsWith(baseName.toLowerCase()) ||
        (fam === 'orch' && /^(?:Orchestrator\\b|调度模型|编排器|调度器)/i.test(trigClean))
      ));`,
    'parse_native_model_is_selected_orch'
  );

  js = replaceExact(
    js,
    `      const parts = collectLeafTexts(el).filter(
        (pt) => !/^[✓✔>›ⓘ•·]$/.test(pt) && !/^(New|Leaving\\s*Soon|即将下线|即将停用|Notice|Hint|提示)$/i.test(pt)
      );`,
    `      const parts = collectLeafTexts(el)
        .map((pt) => pt.replace(/\\s+(?:New|新|新品)$/i, '').trim())
        .filter((pt) => pt && !/^[✓✔>›ⓘ•·]$/.test(pt) && !/^(New|新|新品|Leaving\\s*Soon|即将下线|即将停用|Notice|Hint|提示)$/i.test(pt));`,
    'submenu_strip_cn_new_badge'
  );

  js = replaceExact(
    js,
    `  const isOrch = row.family === 'orch' || /^Orchestrator\\b/i.test(modelBaseName);`,
    `  const isOrch = row.family === 'orch' || /^(?:Orchestrator\\b|调度模型|编排器|调度器)/i.test(modelBaseName);`,
    'open_submenu_orch_alias'
  );

  js = replaceExact(
    js,
    `function renderModelRowHtml(item) {
  const isFocused = item.baseName.toLowerCase() === (mpState.focusedName || '').toLowerCase();
  const rightTxt = item.subLabel || item.effortLabel || '';
  return (
    '<button type="button" class="amp-row' + (isFocused ? ' active' : '') + (item.isLeaving ? ' leaving' : '') + '" data-model="' + escHtml(item.baseName) + '">' +
      '<span class="amp-name">' + escHtml(item.baseName) + '</span>' +
      '<span class="amp-row-r">' +
        (rightTxt ? '<span class="amp-eff-txt">' + escHtml(rightTxt) + '</span>' : '') +
        '<span class="amp-check">' + (item.isSelected ? '✓' : '') + '</span>' +
      '</span>' +
    '</button>'
  );
}`,
    `function renderModelRowHtml(item) {
  const isFocused = item.baseName.toLowerCase() === (mpState.focusedName || '').toLowerCase();
  const rightTxt = item.subLabel || item.effortLabel || '';
  const tone = detectModelTone(item.baseName + ' ' + rightTxt);
  const isOrch = item.family === 'orch' || /orchestrator|调度模型|编排器|调度器/i.test(item.baseName);
  return (
    '<button type="button" class="amp-row' + (isFocused ? ' active' : '') + (item.isLeaving ? ' leaving' : '') + '" data-model="' + escHtml(item.baseName) + '" data-agy-model-tone="' + tone + '"' + (isOrch ? ' data-agy-is-orch="1"' : '') + '>' +
      '<span class="amp-name">' + escHtml(item.baseName) + '</span>' +
      '<span class="amp-row-r">' +
        (rightTxt ? '<span class="amp-eff-txt">' + escHtml(rightTxt) + '</span>' : '') +
        '<span class="amp-check">' + (item.isSelected ? '✓' : '') + '</span>' +
      '</span>' +
    '</button>'
  );
}`,
    'renderModelRowHtml'
  );

  js = replaceExact(
    js,
    `          return '<button type="button" class="amp-sub-pill' + (isCur ? ' active' : '') + '" data-sub-lbl="' + escHtml(o.label) + '" data-sub-base="' + escHtml(sp.base) + '"><span>' + escHtml(sp.base) + '</span><span style="opacity:0.78;font-size:11px">' + escHtml(showEff) + (isCur ? ' ✓' : '') + '</span></button>';`,
    `          return '<button type="button" class="amp-sub-pill' + (isCur ? ' active' : '') + '" data-agy-model-tone="' + detectModelTone(sp.base) + '" data-sub-lbl="' + escHtml(o.label) + '" data-sub-base="' + escHtml(sp.base) + '"><span>' + escHtml(sp.base) + '</span><span style="opacity:0.78;font-size:11px">' + escHtml(showEff) + (isCur ? ' ✓' : '') + '</span></button>';`,
    'sub_pill_tone'
  );

  js = replaceExact(
    js,
    `    if (it.isSelected && nextEffortOrSub) {
      if (isOrchSub || it.family === 'orch') it.subLabel = nextEffortOrSub;
      else it.effortLabel = nextEffortOrSub;
    }`,
    `    if (it.isSelected && nextEffortOrSub) {
      if (isOrchSub || it.family === 'orch') {
        it.subLabel = nextEffortOrSub;
        try { localStorage.setItem(MP_LAST_ORCH_SUB_STORE, nextEffortOrSub); } catch (_) {}
      } else {
        it.effortLabel = nextEffortOrSub;
      }
    }`,
    'persist_orch_sub_label'
  );

  js = replaceExact(
    js,
    `function loadPersistedEffortCache() {
  const out = Object.create(null);
  try {
    const raw = localStorage.getItem(MP_EFFORT_STORE);
    if (!raw) return out;
    const obj = JSON.parse(raw);
    if (obj && typeof obj === 'object') {
      Object.keys(obj).forEach((k) => {
        if (Array.isArray(obj[k]) && obj[k].length >= 2) {
          out[k] = obj[k];
        }
      });
    }
  } catch (_) {}
  return out;
}`,
    `function loadPersistedEffortCache() {
  const out = Object.create(null);
  try {
    try { localStorage.removeItem('agy-mp-effort-cache:v4'); } catch (_) {}
    const raw = localStorage.getItem(MP_EFFORT_STORE);
    if (!raw) return out;
    const obj = JSON.parse(raw);
    if (obj && typeof obj === 'object') {
      Object.keys(obj).forEach((k) => {
        const arr = obj[k];
        if (!Array.isArray(arr) || arr.length < 2) return;
        const isOrchKey = !k.includes('::') && /^(?:Orchestrator\\b|调度模型|编排器|调度器)/i.test(k);
        const valid = isOrchKey
          ? arr.every((o) => o && typeof o.label === 'string' && MODEL_NAME_RX.test(o.label) && !/^(?:Orchestrator\\b|调度模型|编排器|调度器)/i.test(o.label))
          : arr.every((o) => o && typeof o.label === 'string' && (EFFORT_WORD_RX.test(o.label) || MODEL_NAME_RX.test(o.label)));
        if (valid) out[k] = arr;
      });
    }
  } catch (_) {}
  return out;
}`,
    'loadPersistedEffortCache_validate_orch'
  );

  js = replaceExact(
    js,
    `  const pools = document.querySelectorAll(
    '[role="menu"], [data-radix-menu-content], [role="listbox"], [data-radix-popper-content-wrapper], [data-floating-ui-portal] > div, body > div'
  );`,
    `  const pools = document.querySelectorAll(
    '[role="menu"], [data-radix-menu-content], [role="listbox"], [data-radix-popper-content-wrapper], [data-floating-ui-portal] > div, [data-base-ui-portal] > div, [data-base-ui-positioner], body > div'
  );`,
    'findVisibleSubmenuOptions_baseui'
  );

  js = replaceExact(
    js,
    `    if (isMainAppShell(p)) continue;`,
    `    if (isMainAppShell(p)) continue;
    if (
      p.id === 'agy-project-hover-card' ||
      p.id === 'agy-project-icon-popover' ||
      p.id === 'agy-cc-modal' ||
      p.matches('[data-hover-card-popup], [data-testid="context-menu-popup"], [data-testid="fastpick"], [data-testid="conversation-list-sidebar"], [role="navigation"]') ||
      p.closest('[data-hover-card-popup], #agy-project-hover-card, #agy-project-icon-popover, #agy-cc-modal, [data-testid="context-menu-popup"], [data-testid="fastpick"], [data-testid="conversation-list-sidebar"], [role="navigation"]')
    ) continue;`,
    'findVisibleSubmenuOptions_exclude_non_menus'
  );

  js = replaceExact(
    js,
    `        return dr.height >= 18 && dr.height <= 64 && (isOrch || EFFORT_WORD_RX.test(t) || (!effortOnly && MODEL_NAME_RX.test(t)));`,
    `        return dr.height >= 18 && dr.height <= 64 && (isOrch ? MODEL_NAME_RX.test(t) : (EFFORT_WORD_RX.test(t) || (!effortOnly && MODEL_NAME_RX.test(t))));`,
    'findVisibleSubmenuOptions_orch_fallback_filter'
  );

  js = replaceExact(
    js,
    `      if (effortOnly) {
        if (!isEff) continue;
      } else if (!isOrch && !isEff && !isMod) {
        continue;
      }`,
    `      if (effortOnly) {
        if (!isEff) continue;
      } else if (isOrch) {
        if (!isMod || /^(?:Orchestrator\\b|调度模型|编排器|调度器)/i.test(lbl)) continue;
      } else if (!isEff && !isMod) {
        continue;
      }`,
    'findVisibleSubmenuOptions_orch_strict_model_name'
  );

  js = replaceExact(
    js,
    `    } else if (opts.length >= 2 && (isOrch || looksEffort || opts.every((o) => o.isEffort || MODEL_NAME_RX.test(o.label)))) {
      markStealth(p);
      return { root: p, opts, isEffort: isOrch ? false : (opts.every((o) => o.isEffort) || looksEffort) };
    }`,
    `    } else if (isOrch) {
      if (opts.length >= 2 && opts.every((o) => MODEL_NAME_RX.test(o.label) && !/^(?:Orchestrator\\b|调度模型|编排器|调度器)/i.test(o.label))) {
        markStealth(p);
        return { root: p, opts, isEffort: false };
      }
    } else if (opts.length >= 2 && (looksEffort || opts.every((o) => o.isEffort || MODEL_NAME_RX.test(o.label)))) {
      markStealth(p);
      return { root: p, opts, isEffort: opts.every((o) => o.isEffort) || looksEffort };
    }`,
    'findVisibleSubmenuOptions_orch_return_guard'
  );

  js = replaceExact(
    js,
    `  if (root) {
    markStealth(root);
    mpState.nativeRoot = root;
    return root;
  }
  const trig = findModelTriggerInComposer();
  if (!trig) return null;`,
    `  if (root) {
    markStealth(root);
    mpState.nativeRoot = root;
    return root;
  }
  const trig = getActiveModelTrigger();
  if (!trig) return null;`,
    'ensureStealthNativeMenuOpen_active_trigger'
  );

  js = replaceExact(
    js,
    `function positionModelPicker(anchorBtn) {
  const pop = document.getElementById('agy-model-picker');
  const btn = anchorBtn || findModelTriggerInComposer();
  if (!pop || !btn || !pop.classList.contains('open')) return;
  const r = btn.getBoundingClientRect();
  const w = pop.offsetWidth || 320;
  const h = pop.offsetHeight || 390;
  const left = Math.max(10, Math.min(window.innerWidth - w - 10, r.left));
  let top = r.top - h - 8;
  if (top < 12) top = Math.max(10, window.innerHeight - h - 12);
  pop.style.left = Math.round(left) + 'px';
  pop.style.top = Math.round(top) + 'px';
}`,
    `function positionModelPicker(anchorBtn) {
  const pop = document.getElementById('agy-model-picker');
  const btn = anchorBtn || getActiveModelTrigger();
  if (!pop || !btn || !pop.classList.contains('open')) return;
  const r = btn.getBoundingClientRect();
  const w = pop.offsetWidth || 364;
  const h = pop.offsetHeight || 390;
  const left = Math.max(10, Math.min(window.innerWidth - w - 10, r.left));
  pop.style.left = Math.round(left) + 'px';
  if (r.top - h - 8 >= 12) {
    pop.style.top = 'auto';
    pop.style.bottom = Math.round(window.innerHeight - r.top + 8) + 'px';
  } else if (r.bottom + 8 + h <= window.innerHeight - 10) {
    pop.style.bottom = 'auto';
    pop.style.top = Math.round(r.bottom + 8) + 'px';
  } else {
    pop.style.bottom = 'auto';
    pop.style.top = Math.round(Math.max(10, window.innerHeight - h - 12)) + 'px';
  }
}`,
    'positionModelPicker_active_trigger'
  );

  js = replaceExact(
    js,
    `    if (!hadNative) {
      const trig = findModelTriggerInComposer();
      if (trig) dispatchRadixClick(trig);
    }`,
    `    if (!hadNative) {
      const trig = getActiveModelTrigger();
      if (trig) dispatchRadixClick(trig);
    }`,
    'raw_btn_active_trigger'
  );

  js = replaceExact(
    js,
    `      if (e.target instanceof Element && e.target.closest('#agy-model-picker, .agy-model-trigger')) return;`,
    `      if (e.target instanceof Element && (e.target.closest('#agy-model-picker, .agy-model-trigger, [data-testid="model-selector-trigger"], [data-model-label]') || findModelTriggerFromTarget(e.target))) return;`,
    'outside_click_guard_all_triggers'
  );

  js = replaceExact(
    js,
    `function attachModelPickerFromRoot(menuRoot, anchorBtn) {
  if (!menuRoot) return false;
  markStealth(menuRoot);
  const parsed = parseNativeModelMenu(menuRoot, anchorBtn ? anchorBtn.textContent : '');
  if (!parsed.items.length) return false;

  stopCaptureWatch();
  mpState.nativeRoot = menuRoot;
  mpState.items = parsed.items;
  mpState.usageEl = parsed.usageEl;
  const sel = parsed.items.find((x) => x.isSelected) || parsed.items[0];
  mpState.focusedName = sel.baseName;
  mpState.tab = sel.tab;
  mpState.open = true;

  const pop = ensureModelPickerPop();
  renderModelPickerBody();
  pop.classList.add('open');
  positionModelPicker(anchorBtn);

  // Immediately probe real thinking effort levels (incl. XHigh / Ex High) in stealth!
  void probeModelOptionsLive(sel.baseName);
  return true;
}

function armZeroFrameModelCapture(anchorBtn) {
  if (Date.now() < mpState.rawBypassUntil) return;
  stopCaptureWatch();
  // Stealth BEFORE native menu mounts = absolute 0-frame flicker!
  document.documentElement.setAttribute('data-agy-mp-capturing', '1');

  const obs = new MutationObserver(() => {
    const root = findNativeModelRoot();
    if (root) {
      attachModelPickerFromRoot(root, anchorBtn);
    }
  });
  obs.observe(document.body, { childList: true, subtree: true });
  mpState.captureObs = obs;
  mpState.captureTimer = window.setTimeout(() => {
    // Safety valve: if native menu did not open within 450ms, never stay stuck hiding popovers
    const root = findNativeModelRoot();
    if (!root || !attachModelPickerFromRoot(root, anchorBtn)) {
      stopCaptureWatch();
    }
  }, 450);
}

function enhanceModelTriggerButton(composer) {
  const btn = findModelTriggerInComposer(composer);
  if (!btn) return null;
  if (!btn.classList.contains('agy-model-trigger')) {
    btn.classList.add('agy-model-trigger');
  }
  const fam = detectModelFamily(btn.textContent || '');
  if (btn.getAttribute('data-agy-mfamily') !== fam) {
    btn.setAttribute('data-agy-mfamily', fam);
  }
  if (!btn.__agyModelBound) {
    btn.__agyModelBound = true;
    btn.addEventListener('pointerdown', (e) => {
      if (!kitPrefs.modelPicker || e.button !== 0 || Date.now() < mpState.rawBypassUntil) return;
      if (mpState.open) {
        closeModelPicker(true);
        return;
      }
      armZeroFrameModelCapture(btn);
    }, true);
    btn.addEventListener('click', () => {
      if (!kitPrefs.modelPicker || Date.now() < mpState.rawBypassUntil || mpState.open) return;
      const root = findNativeModelRoot();
      if (root) attachModelPickerFromRoot(root, btn);
    }, true);
  }
  return btn;
}`,
    `function attachModelPickerFromRoot(menuRoot, anchorBtn) {
  if (!menuRoot) return false;
  markStealth(menuRoot);
  const resolvedAnchor = (anchorBtn && anchorBtn.isConnected) ? anchorBtn : getActiveModelTrigger();
  if (resolvedAnchor) mpState.activeTrigger = resolvedAnchor;
  const parsed = parseNativeModelMenu(menuRoot, resolvedAnchor ? resolvedAnchor.textContent : '');
  if (!parsed.items.length) return false;

  stopCaptureWatch();
  mpState.nativeRoot = menuRoot;
  mpState.items = parsed.items;
  mpState.usageEl = parsed.usageEl;
  const sel = parsed.items.find((x) => x.isSelected) || parsed.items[0];
  mpState.focusedName = sel.baseName;
  mpState.tab = sel.tab;
  mpState.open = true;

  const pop = ensureModelPickerPop();
  renderModelPickerBody();
  pop.classList.add('open');
  positionModelPicker(resolvedAnchor);

  // Immediately probe real thinking effort levels (incl. XHigh / Ex High) in stealth!
  void probeModelOptionsLive(sel.baseName);
  return true;
}

function armZeroFrameModelCapture(anchorBtn) {
  if (Date.now() < mpState.rawBypassUntil) return;
  const resolvedAnchor = (anchorBtn && anchorBtn.isConnected) ? anchorBtn : getActiveModelTrigger();
  if (resolvedAnchor) mpState.activeTrigger = resolvedAnchor;
  stopCaptureWatch();
  // Stealth BEFORE native menu mounts = absolute 0-frame flicker!
  document.documentElement.setAttribute('data-agy-mp-capturing', '1');

  const obs = new MutationObserver(() => {
    const root = findNativeModelRoot();
    if (root) {
      attachModelPickerFromRoot(root, resolvedAnchor);
    }
  });
  obs.observe(document.body, { childList: true, subtree: true });
  mpState.captureObs = obs;
  mpState.captureTimer = window.setTimeout(() => {
    // Safety valve: if native menu did not open within 450ms, never stay stuck hiding popovers
    const root = findNativeModelRoot();
    if (!root || !attachModelPickerFromRoot(root, resolvedAnchor)) {
      stopCaptureWatch();
    }
  }, 450);
}

function ensureModelPickerDelegation() {
  if (window.__AGY_MP_DELEGATED_BOUND__) return;
  window.__AGY_MP_DELEGATED_BOUND__ = true;
  document.addEventListener('pointerdown', (e) => {
    if (!kitPrefs.modelPicker || e.button !== 0 || Date.now() < mpState.rawBypassUntil) return;
    const btn = findModelTriggerFromTarget(e.target);
    if (!btn) return;
    enhanceSingleModelTrigger(btn);
    if (mpState.open && mpState.activeTrigger === btn) {
      closeModelPicker(true);
      return;
    }
    if (mpState.open && mpState.activeTrigger !== btn) {
      closeModelPicker(true);
    }
    armZeroFrameModelCapture(btn);
  }, true);
  document.addEventListener('click', (e) => {
    if (!kitPrefs.modelPicker || Date.now() < mpState.rawBypassUntil || mpState.open) return;
    const btn = findModelTriggerFromTarget(e.target);
    if (!btn) return;
    enhanceSingleModelTrigger(btn);
    const root = findNativeModelRoot();
    if (root) attachModelPickerFromRoot(root, btn);
  }, true);
}

function enhanceSingleModelTrigger(btn, composerOverride) {
  if (!btn || !btn.isConnected) return null;
  if (!btn.classList.contains('agy-model-trigger')) {
    btn.classList.add('agy-model-trigger');
  }
  const composerEl = composerOverride || findComposerContainerForTrigger(btn);
  syncModelTriggerCompact(btn, composerEl);
  if (composerEl && !composerEl.__agyModelResizeObs && typeof ResizeObserver === 'function') {
    let rafResize = 0;
    composerEl.__agyModelResizeObs = new ResizeObserver(() => {
      if (rafResize) return;
      rafResize = window.requestAnimationFrame(() => {
        rafResize = 0;
        const liveBtns = findAllModelTriggers(composerEl);
        for (let i = 0; i < liveBtns.length; i++) {
          syncModelTriggerCompact(liveBtns[i], composerEl);
        }
      });
    });
    composerEl.__agyModelResizeObs.observe(composerEl);
  }
  if (!btn.__agyModelTextObs && typeof MutationObserver === 'function') {
    let rafMut = 0;
    btn.__agyModelTextObs = new MutationObserver(() => {
      if (rafMut) return;
      rafMut = window.requestAnimationFrame(() => {
        rafMut = 0;
        syncModelTriggerCompact(btn, findComposerContainerForTrigger(btn));
      });
    });
    btn.__agyModelTextObs.observe(btn, { childList: true, characterData: true, subtree: true });
  }
  return btn;
}

function enhanceAllModelTriggers() {
  ensureModelPickerDelegation();
  const triggers = findAllModelTriggers(document);
  for (let i = 0; i < triggers.length; i++) {
    enhanceSingleModelTrigger(triggers[i]);
  }
  return triggers;
}

function enhanceModelTriggerButton(composer) {
  ensureModelPickerDelegation();
  if (composer) {
    const scoped = findAllModelTriggers(composer);
    for (let i = 0; i < scoped.length; i++) {
      enhanceSingleModelTrigger(scoped[i], composer);
    }
  }
  const all = enhanceAllModelTriggers();
  if (composer) {
    return findAllModelTriggers(composer)[0] || all[0] || null;
  }
  return all[0] || null;
}`,
    'enhanceModelTriggerButton_multi'
  );

  js = replaceExact(
    js,
    `    const needsRing = !document.getElementById('agy-codex-ctx-btn') && !!composer;
    const needsTheme = !document.getElementById('agy-inline-theme-btn') && !!findTopbarMountHost();
    if (needsRing || needsTheme) mountCodexRingAndTopTheme();
    else if (composer) enhanceModelTriggerButton(composer);`,
    `    const needsRing = !document.getElementById('agy-codex-ctx-btn') && !!composer;
    const needsTheme = !document.getElementById('agy-inline-theme-btn') && !!findTopbarMountHost();
    if (needsRing || needsTheme) mountCodexRingAndTopTheme();
    enhanceAllModelTriggers();`,
    'refreshFromHost_all_triggers'
  );

  js = replaceExact(
    js,
    `      applyOptimisticSelection(orchName, subBase + ' ' + match3.label, true);
      window.setTimeout(() => enhanceModelTriggerButton(), 50);`,
    `      applyOptimisticSelection(orchName, subBase + ' ' + match3.label, true);
      window.setTimeout(() => enhanceAllModelTriggers(), 50);`,
    'post_orch3_refresh_all_triggers'
  );

  js = replaceExact(
    js,
    `      if (mpState.items.some((x) => x.baseName.toLowerCase() === modelBaseName.toLowerCase() && x.family === 'orch')) {
        renderModelPickerBody();
      }
      window.setTimeout(() => enhanceModelTriggerButton(), 50);`,
    `      if (mpState.items.some((x) => x.baseName.toLowerCase() === modelBaseName.toLowerCase() && x.family === 'orch')) {
        renderModelPickerBody();
      }
      window.setTimeout(() => enhanceAllModelTriggers(), 50);`,
    'post_sub2_refresh_all_triggers'
  );

  js = replaceExact(
    js,
    `    window.setTimeout(() => enhanceModelTriggerButton(), 60);`,
    `    window.setTimeout(() => enhanceAllModelTriggers(), 60);`,
    'post_model_refresh_all_triggers'
  );

  const oldMountStart = js.indexOf('function mountCodexEffortSlider(');
  const oldMountEnd = js.indexOf('function renderEffortArea(');
  assert(oldMountStart !== -1 && oldMountEnd > oldMountStart, 'Missing mountCodexEffortSlider bounds');

  const newMountCode = `function resolveEffortMotionProfile(label, ratio) {
  const s = String(label || '').trim();
  if (/^(?:off|none|关闭|minimal|min|极低)$/i.test(s)) {
    return { tier: 'minimal', speedMul: 0.35, ampMul: 0.55, petalProb: 0.01, slashProb: 0.00, shimmerDur: '5.6s' };
  }
  if (/^(?:low|低)$/i.test(s)) {
    return { tier: 'low', speedMul: 0.62, ampMul: 0.72, petalProb: 0.03, slashProb: 0.00, shimmerDur: '3.6s' };
  }
  if (/^(?:medium|med|中)$/i.test(s)) {
    return { tier: 'medium', speedMul: 1.15, ampMul: 1.00, petalProb: 0.08, slashProb: 0.01, shimmerDur: '2.2s' };
  }
  if (/^(?:high|高)$/i.test(s)) {
    return { tier: 'high', speedMul: 2.20, ampMul: 1.32, petalProb: 0.18, slashProb: 0.04, shimmerDur: '1.25s' };
  }
  if (/^(?:x-?high|ex\\s*high|extra\\s*high|max|maximum|ultra|超高|极高|极限)$/i.test(s)) {
    return { tier: 'xhigh', speedMul: 3.80, ampMul: 1.65, petalProb: 0.34, slashProb: 0.10, shimmerDur: '0.72s' };
  }
  if (ratio <= 0.15) return { tier: 'low', speedMul: 0.62, ampMul: 0.72, petalProb: 0.03, slashProb: 0, shimmerDur: '3.6s' };
  if (ratio <= 0.55) return { tier: 'medium', speedMul: 1.15, ampMul: 1.00, petalProb: 0.08, slashProb: 0.01, shimmerDur: '2.2s' };
  if (ratio <= 0.85) return { tier: 'high', speedMul: 2.20, ampMul: 1.32, petalProb: 0.18, slashProb: 0.04, shimmerDur: '1.25s' };
  return { tier: 'xhigh', speedMul: 3.80, ampMul: 1.65, petalProb: 0.34, slashProb: 0.10, shimmerDur: '0.72s' };
}

function attachEffortFmvpTrailFX(box, track, canvas, getTargetState) {
  if (!canvas || (canvas.__agyFxAttached && canvas.__agyRgbFxV1)) return;
  canvas.__agyFxAttached = true;
  canvas.__agyRgbFxV1 = true;

  const NODE_COUNT = 22;
  const nodes = [];
  const petals = [];
  const slashes = [];
  const rings = [];
  let thumbX = 0;
  let lastThumbX = 0;
  let smoothVx = 0;
  let initialized = false;
  let rafId = 0;
  let lastTs = 0;
  let idleWave = 0;
  let windDir = -1;
  let curSpeedMul = 1.15;
  let curAmpMul = 1.0;

  const padX = 10;
  const padY = 18;

  const PETAL_COLORS = [
    'rgba(255, 42, 109, 0.96)',
    'rgba(255, 138, 0, 0.95)',
    'rgba(255, 230, 0, 0.94)',
    'rgba(57, 255, 20, 0.94)',
    'rgba(0, 240, 255, 0.95)',
    'rgba(91, 108, 255, 0.94)',
    'rgba(217, 70, 239, 0.95)'
  ];

  const isMotionReduced = () => {
    if (document.documentElement.getAttribute('data-agy-motion') === 'off') return true;
    try { return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) { return false; }
  };

  const spawnPetal = (x, y, vxBase, burst, spdMul) => {
    if (petals.length > 72) petals.shift();
    const ang = (Math.random() - 0.5) * (burst ? Math.PI * 2 : 1.25);
    const sMul = Math.max(0.45, Math.min(2.4, spdMul || 1));
    const spd = (burst ? (1.6 + Math.random() * 4.4) : (0.7 + Math.random() * 2.2)) * (0.65 + sMul * 0.35);
    petals.push({
      x: x + (Math.random() - 0.5) * 8,
      y: y + (Math.random() - 0.5) * 10,
      vx: burst ? Math.cos(ang) * spd : (vxBase * 0.35 + windDir * (0.9 + Math.random() * 1.9) * (0.6 + sMul * 0.4)),
      vy: burst ? Math.sin(ang) * spd : ((Math.random() - 0.5) * 1.45),
      size: (burst ? 4.2 : 3.2) + Math.random() * 4.2,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.19 * (0.7 + sMul * 0.35),
      alpha: 0.95,
      decay: burst ? 0.022 : 0.026,
      color: PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)]
    });
  };

  const spawnSlash = (x, y, dir, spdMul) => {
    if (slashes.length > 22) slashes.shift();
    const sMul = Math.max(0.6, Math.min(2.5, spdMul || 1));
    slashes.push({
      x: x,
      y: y + (Math.random() - 0.5) * 12,
      vx: dir * (3.2 + Math.random() * 3.8) * (0.65 + sMul * 0.35),
      len: 14 + Math.random() * 22,
      alpha: 0.92,
      hue: 'hsl(' + Math.round((idleWave * 46 + Math.random() * 360) % 360) + ', 100%, 66%)'
    });
  };

  box.__agyFxBurst = () => {
    if (isMotionReduced()) return;
    const st = getTargetState();
    const tw = track.clientWidth || 220;
    const tx = padX + 11 + st.ratio * Math.max(1, tw - 22);
    const midY = padY + (track.clientHeight || 22) * 0.5;
    rings.push({ x: tx, y: midY, r: 7, maxR: 40, alpha: 0.95 });
    for (let i = 0; i < 16; i++) spawnPetal(tx, midY, 0, true, curSpeedMul);
    for (let i = 0; i < 6; i++) spawnSlash(tx, midY, i % 2 === 0 ? -1 : 1, curSpeedMul);
  };

  const renderRibbonBand = (ctx, pts, halfWidths, gradStops, shadowCol, shadowBlur) => {
    if (pts.length < 3) return;
    const upper = [];
    const lower = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d;
      const ny = dx / d;
      const hw = halfWidths[i];
      upper.push({ x: p.x + nx * hw, y: p.y + ny * hw });
      lower.push({ x: p.x - nx * hw, y: p.y - ny * hw });
    }
    ctx.save();
    if (shadowBlur > 0) {
      ctx.shadowColor = shadowCol;
      ctx.shadowBlur = shadowBlur;
    }
    const g = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y);
    for (let i = 0; i < gradStops.length; i++) g.addColorStop(gradStops[i][0], gradStops[i][1]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(upper[0].x, upper[0].y);
    for (let i = 1; i < upper.length; i++) {
      const prev = upper[i - 1];
      const cur = upper[i];
      ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + cur.x) * 0.5, (prev.y + cur.y) * 0.5);
    }
    const tail = pts[pts.length - 1];
    const preTail = pts[pts.length - 3];
    ctx.lineTo(tail.x + (tail.x - preTail.x) * 0.25, upper[upper.length - 1].y - 1.4);
    ctx.lineTo(tail.x - (tail.x - preTail.x) * 0.22, tail.y);
    ctx.lineTo(tail.x + (tail.x - preTail.x) * 0.25, lower[lower.length - 1].y + 1.4);
    for (let i = lower.length - 1; i >= 1; i--) {
      const cur = lower[i];
      const prev = lower[i - 1];
      ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + prev.x) * 0.5, (cur.y + prev.y) * 0.5);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const tick = (ts) => {
    rafId = 0;
    if (!box.isConnected || !canvas.isConnected || !track.isConnected) return;
    const picker = box.closest('#agy-model-picker');
    if (document.hidden || (picker && !picker.classList.contains('open'))) {
      lastTs = 0;
      return;
    }

    const dt = lastTs ? Math.min(0.05, Math.max(0.004, (ts - lastTs) / 1000)) : 0.016;
    lastTs = ts;

    const tw = track.clientWidth || 220;
    const th = track.clientHeight || 22;
    const cw = tw + padX * 2;
    const ch = th + padY * 2;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (isMotionReduced()) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      rafId = window.requestAnimationFrame(tick);
      return;
    }

    const st = getTargetState();
    const prof = st.profile || resolveEffortMotionProfile('', st.ratio);
    const blend = Math.min(1, dt * 6.5);
    curSpeedMul += (prof.speedMul - curSpeedMul) * blend;
    curAmpMul += (prof.ampMul - curAmpMul) * blend;

    idleWave += dt * 5.8 * curSpeedMul;

    const targetX = padX + 11 + st.ratio * Math.max(1, tw - 22);
    const midY = padY + th * 0.5;

    if (!initialized) {
      initialized = true;
      thumbX = targetX;
      lastThumbX = targetX;
      nodes.length = 0;
      for (let i = 0; i < NODE_COUNT; i++) {
        nodes.push({ x: thumbX - i * 4.5, y: midY });
      }
    }

    const lerpRate = st.dragging ? 0.52 : 0.26;
    thumbX += (targetX - thumbX) * lerpRate;
    const rawVx = (thumbX - lastThumbX) / Math.max(0.008, dt);
    lastThumbX = thumbX;
    smoothVx = smoothVx * 0.78 + rawVx * 0.22;

    const speed = Math.abs(smoothVx);
    if (speed > 26) {
      windDir = smoothVx > 0 ? -1 : 1;
    } else {
      windDir = st.ratio < 0.14 ? 1 : -1;
    }

    const motionEnergy = (0.34 + st.ratio * 0.52 + (speed / 280) * 0.85 + (st.dragging ? 0.28 : 0)) * curAmpMul;
    const energy = Math.min(2.15, motionEnergy);
    const segLen = 3.2 + energy * 2.8;
    const flutterAmp = 2.0 + energy * 4.4;

    nodes[0].x = thumbX;
    nodes[0].y = midY;
    for (let i = 1; i < NODE_COUNT; i++) {
      const prev = nodes[i - 1];
      const cur = nodes[i];
      const frac = i / (NODE_COUNT - 1);
      const desiredX = prev.x + windDir * segLen;
      const clothWave =
        Math.sin(idleWave * (1 + energy * 0.18) - i * 0.52) * flutterAmp * Math.pow(frac, 0.82) +
        Math.cos(idleWave * 1.75 - i * 0.86) * (flutterAmp * 0.34) * frac;
      const liftBias = -Math.sin(frac * Math.PI) * (2.1 + energy * 1.9);
      const desiredY = midY + clothWave + liftBias;
      const follow = 0.44 - frac * 0.16;
      cur.x += (desiredX - cur.x) * follow;
      cur.y += (desiredY - cur.y) * follow;
    }

    if (speed > 35 || (st.dragging && Math.random() < 0.42)) {
      spawnPetal(thumbX, midY, -smoothVx * 0.014, false, curSpeedMul);
      if (speed > 130 && Math.random() < 0.55) spawnSlash(thumbX, midY, windDir, curSpeedMul);
    } else {
      if (Math.random() < prof.petalProb) {
        const idx = 2 + Math.floor(Math.random() * 12);
        spawnPetal(nodes[idx].x, nodes[idx].y, 0, false, curSpeedMul);
      }
      if (prof.slashProb > 0 && Math.random() < prof.slashProb) {
        const idx = 2 + Math.floor(Math.random() * 8);
        spawnSlash(nodes[idx].x, nodes[idx].y, windDir, curSpeedMul);
      }
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const huePhase = (idleWave * 46) % 360;
    const hStop = (offset, light, alpha) => 'hsla(' + Math.round((huePhase + offset) % 360) + ', 100%, ' + light + '%, ' + alpha + ')';

    const auraWidths = nodes.map((_, i) => {
      const f = i / (NODE_COUNT - 1);
      return (1 - f * 0.72) * (5.6 + energy * 3.8);
    });
    renderRibbonBand(
      ctx,
      nodes,
      auraWidths,
      [
        [0.00, 'rgba(255, 255, 255, 0.78)'],
        [0.15, hStop(0, 62, 0.72)],
        [0.32, hStop(55, 60, 0.66)],
        [0.50, hStop(125, 58, 0.58)],
        [0.68, hStop(195, 60, 0.48)],
        [0.84, hStop(265, 62, 0.32)],
        [1.00, hStop(320, 60, 0.00)]
      ],
      hStop(180, 60, 0.72),
      13
    );

    const mainWidths = nodes.map((_, i) => {
      const f = i / (NODE_COUNT - 1);
      const belly = Math.sin(Math.min(1, f * 1.15) * Math.PI);
      return Math.max(0.8, (2.9 + belly * 4.1) * (0.72 + energy * 0.28) * (1 - f * 0.42));
    });
    renderRibbonBand(
      ctx,
      nodes,
      mainWidths,
      [
        [0.00, 'rgba(255, 255, 255, 0.98)'],
        [0.14, hStop(0, 64, 0.96)],
        [0.32, hStop(55, 60, 0.94)],
        [0.50, hStop(125, 58, 0.92)],
        [0.68, hStop(195, 62, 0.88)],
        [0.84, hStop(270, 64, 0.60)],
        [1.00, hStop(325, 62, 0.00)]
      ],
      hStop(60, 64, 0.78),
      9
    );

    const subNodes = nodes.map((n, i) => {
      const f = i / (NODE_COUNT - 1);
      return {
        x: n.x + windDir * (f * 6),
        y: n.y - (2.0 + Math.sin(idleWave * 1.4 - i * 0.62) * (3.2 * curAmpMul * f))
      };
    });
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(subNodes[0].x, subNodes[0].y);
    for (let i = 1; i < subNodes.length; i++) {
      ctx.lineTo(subNodes[i].x, subNodes[i].y);
    }
    const sg = ctx.createLinearGradient(subNodes[0].x, subNodes[0].y, subNodes[subNodes.length - 1].x, subNodes[subNodes.length - 1].y);
    sg.addColorStop(0.0, 'rgba(255, 255, 255, 0.98)');
    sg.addColorStop(0.25, hStop(60, 72, 0.92));
    sg.addColorStop(0.55, hStop(175, 66, 0.82));
    sg.addColorStop(0.82, hStop(285, 66, 0.56));
    sg.addColorStop(1.0, 'rgba(0, 240, 255, 0)');
    ctx.strokeStyle = sg;
    ctx.lineWidth = 1.65;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    const orbR = 12 + energy * 4;
    ctx.save();
    const og = ctx.createRadialGradient(thumbX, midY, 1, thumbX, midY, orbR);
    og.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
    og.addColorStop(0.45, hStop(0, 66, 0.55));
    og.addColorStop(1.0, hStop(140, 60, 0.00));
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(thumbX, midY, orbR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    for (let i = slashes.length - 1; i >= 0; i--) {
      const sl = slashes[i];
      sl.x += sl.vx;
      sl.alpha -= 0.055;
      if (sl.alpha <= 0.02) { slashes.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = sl.alpha;
      const lg = ctx.createLinearGradient(sl.x, sl.y, sl.x - sl.vx * 4.5, sl.y);
      lg.addColorStop(0, '#ffffff');
      lg.addColorStop(0.45, sl.hue);
      lg.addColorStop(1, 'rgba(0, 240, 255, 0)');
      ctx.strokeStyle = lg;
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sl.x, sl.y);
      ctx.lineTo(sl.x - Math.sign(sl.vx) * sl.len, sl.y);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = petals.length - 1; i >= 0; i--) {
      const p = petals[i];
      p.x += p.vx;
      p.y += p.vy + Math.sin(idleWave + p.rot) * 0.25;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.rot += p.vrot;
      p.alpha -= p.decay;
      if (p.alpha <= 0.02) { petals.splice(i, 1); continue; }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(0, -p.size * 0.65);
      ctx.bezierCurveTo(p.size * 0.55, -p.size * 0.25, p.size * 0.45, p.size * 0.45, 0, p.size * 0.68);
      ctx.bezierCurveTo(-p.size * 0.45, p.size * 0.45, -p.size * 0.55, -p.size * 0.25, 0, -p.size * 0.65);
      ctx.fill();
      ctx.restore();
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const rg = rings[i];
      rg.r += (rg.maxR - rg.r) * 0.22;
      rg.alpha -= 0.055;
      if (rg.alpha <= 0.02) { rings.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = rg.alpha;
      ctx.strokeStyle = hStop(20, 65, 0.92);
      ctx.lineWidth = 2.4 * rg.alpha;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = hStop(165, 65, 0.80);
      ctx.lineWidth = 1.4 * rg.alpha;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    rafId = window.requestAnimationFrame(tick);
  };

  rafId = window.requestAnimationFrame(tick);
  box.__agyStartFx = () => {
    if (!rafId && box.isConnected && canvas.isConnected && track.isConnected) {
      lastTs = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  };
  box.__agyStopFx = () => {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };
}

function normEffortKeyForSlider(raw) {
  const s = String(raw || '').trim().toLowerCase().replace(/[\\s_-]+/g, '');
  if (s === 'minimal' || s === 'min' || s === 'off' || s === 'none' || s === '极低' || s === '极简') return 'minimal';
  if (s === 'low' || s === '低') return 'low';
  if (s === 'medium' || s === 'med' || s === '中') return 'medium';
  if (s === 'high' || s === '高') return 'high';
  if (s === 'xhigh' || s === 'exhigh' || s === 'extrahigh' || s === 'ultra' || s === '超高' || s === '极高') return 'xhigh';
  if (s === 'max' || s === 'maximum' || s === '极限') return 'max';
  return s;
}

function findBestSliderEffortIdx(arr, curEffRaw) {
  const len = Array.isArray(arr) ? arr.length : 0;
  if (!len) return 0;
  const order = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
  const want = normEffortKeyForSlider(curEffRaw);
  if (want) {
    const exact = arr.findIndex((o) => normEffortKeyForSlider(o && o.label) === want);
    if (exact >= 0) return exact;
    const wantRank = order.indexOf(want);
    if (wantRank >= 0) {
      let best = 0;
      let bestDist = 99;
      for (let i = 0; i < len; i++) {
        const rk = order.indexOf(normEffortKeyForSlider(arr[i] && arr[i].label));
        const d = rk >= 0 ? Math.abs(rk - wantRank) : 99;
        if (d < bestDist) { bestDist = d; best = i; }
      }
      return best;
    }
  }
  const med = arr.findIndex((o) => normEffortKeyForSlider(o && o.label) === 'medium');
  return med >= 0 ? med : Math.floor(len / 2);
}

function mountCodexEffortSlider(container, cached, curEffRaw, titleText, onCommit) {
  const initIdx = findBestSliderEffortIdx(cached, curEffRaw);
  const initN = cached.length;
  const initRatio = initN > 1 ? initIdx / (initN - 1) : 1;
  const initLabel = cached[initIdx] ? cached[initIdx].label : 'Medium';
  const initProf = resolveEffortMotionProfile(initLabel, initRatio);

  if (
    container.dataset.ampSliderMounted === '1' &&
    typeof container.__agyUpdateSlider === 'function' &&
    container.querySelector(':scope > .amp-re-stage > #amp-re-fx-canvas')
  ) {
    container.__agyUpdateSlider(cached, curEffRaw, titleText, onCommit);
    if (typeof container.__agyStartFx === 'function') container.__agyStartFx();
    return;
  }

  if (typeof container.__agyStopFx === 'function') {
    container.__agyStopFx();
  }
  container.dataset.ampSliderMounted = '1';

  const buildTicksMarkup = (arr, activeIdx) =>
    arr.map((o, i) => (
      '<button type="button" class="amp-re-tick' + (i === activeIdx ? ' active' : '') + '" data-eff-idx="' + i + '" data-eff-lbl="' + escHtml(o.label) + '">' + escHtml(shortEffortLabel(o.label)) + '</button>'
    )).join('');

  const initTicksSig = cached.map((o) => normEffortKeyForSlider(o.label)).join('|');

  container.innerHTML =
    '<div class="amp-re-head">' +
      '<div class="amp-re-title">' +
        '<span class="amp-re-live-dot"></span>' +
        '<span>思考深度</span>' +
        '<span class="amp-re-model-chip">' + escHtml(titleText) + '</span>' +
      '</div>' +
      '<div class="amp-re-right">' +
        '<span class="amp-re-val" id="amp-cx-big" data-eff-lbl="' + escHtml(initLabel) + '">' + escHtml(shortEffortLabel(initLabel)) + '</span>' +
        '<button type="button" class="amp-re-mini-btn" id="amp-cx-bolt" data-tip="满血思考 (最高档)" title="满血思考 (最高档)">' + AMP_BOLT_ICO + '</button>' +
        '<button type="button" class="amp-re-mini-btn" id="amp-cx-reset" data-tip="重置均衡 (Med)" title="重置均衡 (Med)">' + AMP_RESET_ICO + '</button>' +
      '</div>' +
    '</div>' +
    '<div class="amp-re-stage">' +
      '<div class="amp-re-track" id="amp-cx-track" data-effort-tier="' + initProf.tier + '" style="--amp-r:' + initRatio.toFixed(4) + ';--amp-fx-dur:' + initProf.shimmerDur + '">' +
        '<div class="amp-re-fill"></div>' +
        '<div class="amp-re-thumb"></div>' +
      '</div>' +
      '<canvas class="amp-re-fx-canvas" id="amp-re-fx-canvas"></canvas>' +
    '</div>' +
    '<div class="amp-re-ticks" data-ticks-sig="' + escHtml(initTicksSig) + '">' + buildTicksMarkup(cached, initIdx) + '</div>';

  const track = container.querySelector('#amp-cx-track');
  const chipEl = container.querySelector('.amp-re-model-chip');
  const bigEl = container.querySelector('#amp-cx-big');
  const canvas = container.querySelector('#amp-re-fx-canvas');
  const ticksWrap = container.querySelector('.amp-re-ticks');
  let tickBtns = Array.from(container.querySelectorAll('.amp-re-tick'));

  let liveCached = cached;
  let n = liveCached.length;
  let activeOnCommit = onCommit;
  let sliding = false;
  let lastIdx = initIdx;
  let liveRatio = initRatio;
  let liveProfile = initProf;
  let cachedRect = null;
  let rafId = 0;
  let pendingR = initRatio;
  let pendingIdx = initIdx;

  function ratioFromX(clientX) {
    const rc = cachedRect || track.getBoundingClientRect();
    const usable = Math.max(1, rc.width - 22);
    return Math.max(0, Math.min(1, (clientX - rc.left - 11) / usable));
  }

  const boltBtn = container.querySelector('#amp-cx-bolt');
  const resetBtn = container.querySelector('#amp-cx-reset');
  const getMedIdxVal = () => {
    const mi = liveCached.findIndex((o) => normEffortKeyForSlider(o.label) === 'medium');
    return mi >= 0 ? mi : Math.floor(n / 2);
  };

  function syncMiniBtnStates(idx) {
    const isMax = n > 1 && idx >= n - 1;
    const isMed = idx === getMedIdxVal();
    if (boltBtn) {
      boltBtn.classList.toggle('is-active', isMax);
      const tip = isMax ? '关闭满血 (回最低档)' : '满血思考 (最高档)';
      boltBtn.setAttribute('data-tip', tip);
      boltBtn.setAttribute('title', tip);
    }
    if (resetBtn) {
      resetBtn.classList.toggle('is-active', isMed);
      const rTip = isMed ? '当前为均衡档 (Med)' : '重置均衡 (Med)';
      resetBtn.setAttribute('data-tip', rTip);
      resetBtn.setAttribute('title', rTip);
    }
  }
  syncMiniBtnStates(initIdx);

  function paintTrack(r, idx, forceText) {
    liveRatio = r;
    const lbl = (liveCached[idx] && liveCached[idx].label) || '';
    const prof = resolveEffortMotionProfile(lbl, r);
    liveProfile = prof;
    track.style.setProperty('--amp-r', r.toFixed(4));
    track.style.setProperty('--amp-fx-dur', prof.shimmerDur);
    if (track.getAttribute('data-effort-tier') !== prof.tier) {
      track.setAttribute('data-effort-tier', prof.tier);
    }
    if (forceText || idx !== lastIdx) {
      tickBtns.forEach((b, i) => b.classList.toggle('active', i === idx));
      if (bigEl && liveCached[idx]) {
        bigEl.textContent = shortEffortLabel(liveCached[idx].label);
        bigEl.setAttribute('data-eff-lbl', liveCached[idx].label);
      }
      syncMiniBtnStates(idx);
    }
  }

  container.__agyUpdateSlider = (nextCached, nextCurEffRaw, nextTitleText, nextCommit) => {
    if (Array.isArray(nextCached) && nextCached.length >= 2) {
      liveCached = nextCached;
      n = liveCached.length;
      activeOnCommit = nextCommit || activeOnCommit;
      const nextIdx = findBestSliderEffortIdx(liveCached, nextCurEffRaw);
      const nextR = n > 1 ? nextIdx / (n - 1) : 1;
      if (chipEl && typeof nextTitleText === 'string' && chipEl.textContent !== nextTitleText) {
        chipEl.textContent = nextTitleText;
      }
      const nextSig = liveCached.map((o) => normEffortKeyForSlider(o.label)).join('|');
      if (ticksWrap && ticksWrap.getAttribute('data-ticks-sig') !== nextSig) {
        ticksWrap.setAttribute('data-ticks-sig', nextSig);
        ticksWrap.innerHTML = buildTicksMarkup(liveCached, nextIdx);
        tickBtns = Array.from(ticksWrap.querySelectorAll('.amp-re-tick'));
      }
      if (!sliding) {
        paintTrack(nextR, nextIdx, true);
        lastIdx = nextIdx;
      }
      return;
    }
    // Legacy 3-arg fallback
    activeOnCommit = nextCurEffRaw ? nextTitleText : activeOnCommit;
  };

  function commitIdx(idx) {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    const clampedIdx = Math.max(0, Math.min(n - 1, idx));
    const snapR = n > 1 ? clampedIdx / (n - 1) : 1;
    paintTrack(snapR, clampedIdx, true);
    lastIdx = clampedIdx;
    if (typeof container.__agyFxBurst === 'function') container.__agyFxBurst();
    const chosen = liveCached[clampedIdx];
    if (chosen && typeof activeOnCommit === 'function') {
      playDialTick();
      activeOnCommit(chosen.label);
    }
  }

  attachEffortFmvpTrailFX(container, track, canvas, () => ({
    ratio: liveRatio,
    dragging: sliding,
    profile: liveProfile
  }));

  track.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    sliding = true;
    cachedRect = track.getBoundingClientRect();
    track.classList.add('dragging');
    try { track.setPointerCapture(e.pointerId); } catch (_) {}
    const r = ratioFromX(e.clientX);
    const idx = Math.round(r * (n - 1));
    paintTrack(r, idx, true);
    lastIdx = idx;
  });
  track.addEventListener('pointermove', (e) => {
    if (!sliding) return;
    pendingR = ratioFromX(e.clientX);
    pendingIdx = Math.round(pendingR * (n - 1));
    if (!rafId) {
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        if (!sliding) return;
        const changed = pendingIdx !== lastIdx;
        paintTrack(pendingR, pendingIdx, changed);
        if (changed) {
          lastIdx = pendingIdx;
          playDialTick();
        }
      });
    }
  });
  track.addEventListener('pointerup', (e) => {
    if (!sliding) return;
    sliding = false;
    track.classList.remove('dragging');
    try { track.releasePointerCapture(e.pointerId); } catch (_) {}
    const idx = Math.round(ratioFromX(e.clientX) * (n - 1));
    cachedRect = null;
    commitIdx(idx);
  });

  if (ticksWrap) {
    ticksWrap.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest('.amp-re-tick') : null;
      if (!btn) return;
      e.stopPropagation();
      const idx = Number.parseInt(btn.getAttribute('data-eff-idx') || '', 10);
      if (Number.isFinite(idx)) commitIdx(idx);
    });
  }

  if (boltBtn) {
    boltBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetIdx = (n > 1 && lastIdx < n - 1) ? (n - 1) : 0;
      commitIdx(targetIdx);
    });
  }
  if (resetBtn) {
    resetBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      commitIdx(getMedIdxVal());
    });
  }
}

`;

  js = js.slice(0, oldMountStart) + newMountCode + js.slice(oldMountEnd);

  // 6.5 Orchestrator Right-Side Flyout Submenu (prevents bottom layout jump)
  js = replaceExact(
    js,
    `        '<span class="amp-check">' + (item.isSelected ? '✓' : '') + '</span>' +
      '</span>' +
    '</button>'`,
    `        '<span class="amp-check">' + (item.isSelected ? '✓' : '') + '</span>' +
        (isOrch ? '<span class="amp-orch-chev" aria-hidden="true">›</span>' : '') +
      '</span>' +
    '</button>'`,
    'renderModelRowHtml_orch_chev'
  );

  js = replaceExact(
    js,
    `    if (!p || p.id === 'agy-model-picker' || p.closest('#agy-model-picker')) continue;`,
    `    if (!p || p.id === 'agy-model-picker' || p.id === 'agy-orch-flyout' || p.closest('#agy-model-picker, #agy-orch-flyout')) continue;`,
    'findVisibleSubmenuOptions_exclude_flyout'
  );

  js = replaceExact(
    js,
    `  if (el.id === 'agy-model-picker' || el.closest('#agy-model-picker, .surface-composer, [data-testid="agent-input-box"], [role="navigation"]')) return false;`,
    `  if (el.id === 'agy-model-picker' || el.id === 'agy-orch-flyout' || el.closest('#agy-model-picker, #agy-orch-flyout, .surface-composer, [data-testid="agent-input-box"], [role="navigation"]')) return false;`,
    'findNativeModelRoot_exclude_flyout'
  );

  js = replaceExact(
    js,
    `      if (e.target instanceof Element && (e.target.closest('#agy-model-picker, .agy-model-trigger, [data-testid="model-selector-trigger"], [data-model-label]') || findModelTriggerFromTarget(e.target))) return;`,
    `      if (e.target instanceof Element && (e.target.closest('#agy-model-picker, #agy-orch-flyout, .agy-model-trigger, [data-testid="model-selector-trigger"], [data-model-label]') || findModelTriggerFromTarget(e.target))) return;`,
    'global_pointerdown_exclude_flyout'
  );

  js = replaceExact(
    js,
    `function closeModelPicker(dismissNative) {
  stopCaptureWatch();
  mpState.open = false;
  const pop = document.getElementById('agy-model-picker');
  if (pop) pop.classList.remove('open');`,
    `let agyOrchFlyoutCloseTimer = 0;

function clearOrchFlyoutCloseTimer() {
  if (agyOrchFlyoutCloseTimer) {
    window.clearTimeout(agyOrchFlyoutCloseTimer);
    agyOrchFlyoutCloseTimer = 0;
  }
}

function closeOrchFlyout() {
  clearOrchFlyoutCloseTimer();
  const fly = document.getElementById('agy-orch-flyout');
  if (fly) fly.classList.remove('open');
}

function scheduleOrchFlyoutClose(delayMs) {
  clearOrchFlyoutCloseTimer();
  agyOrchFlyoutCloseTimer = window.setTimeout(() => {
    agyOrchFlyoutCloseTimer = 0;
    closeOrchFlyout();
  }, delayMs || 180);
}

function ensureOrchFlyout() {
  let fly = document.getElementById('agy-orch-flyout');
  if (fly) return fly;
  fly = document.createElement('div');
  fly.id = 'agy-orch-flyout';
  fly.className = 'notranslate';
  document.body.appendChild(fly);
  fly.addEventListener('pointerdown', (e) => e.stopPropagation());
  fly.addEventListener('mousedown', (e) => e.stopPropagation());
  fly.addEventListener('mouseenter', () => clearOrchFlyoutCloseTimer());
  fly.addEventListener('mouseleave', () => scheduleOrchFlyoutClose(180));
  return fly;
}

function positionOrchFlyout(anchorRow) {
  const pop = document.getElementById('agy-model-picker');
  const fly = document.getElementById('agy-orch-flyout');
  if (!pop || !fly || !fly.classList.contains('open')) return;
  const pr = pop.getBoundingClientRect();
  const rr = anchorRow ? anchorRow.getBoundingClientRect() : pr;
  const fw = fly.offsetWidth || 260;
  const fh = fly.offsetHeight || 168;
  const gap = 8;
  let left = pr.right + gap;
  let side = 'right';
  if (left + fw > window.innerWidth - 10 && pr.left - fw - gap >= 10) {
    left = pr.left - fw - gap;
    side = 'left';
  } else {
    left = Math.max(10, Math.min(window.innerWidth - fw - 10, left));
  }
  let top = rr.top - 10;
  top = Math.max(10, Math.min(window.innerHeight - fh - 10, top));
  fly.setAttribute('data-side', side);
  fly.style.left = Math.round(left) + 'px';
  fly.style.top = Math.round(top) + 'px';
}

function openOrchFlyout(focused, anchorRow) {
  if (!focused || focused.family !== 'orch' || !mpState.open) {
    closeOrchFlyout();
    return;
  }
  clearOrchFlyoutCloseTimer();
  const fly = ensureOrchFlyout();
  const cached = mpState.effortCache[focused.baseName];
  if (!cached || cached.length < 2) {
    fly.innerHTML =
      '<div class="amp-fly-head">' + escHtml(focused.baseName) + ' 子模型</div>' +
      '<div class="amp-fly-loading">加载子模型中…</div>';
    fly.classList.add('open');
    positionOrchFlyout(anchorRow);
    void probeModelOptionsLive(focused.baseName);
    return;
  }

  const curParsed = splitModelAndEffort(focused.subLabel || '');
  const curSubBase = (mpState.orchSubBase || curParsed.base || splitModelAndEffort(cached[0].label).base).trim();
  const curSubEffort = (curSubBase.toLowerCase() === curParsed.base.toLowerCase() && curParsed.effort)
    ? curParsed.effort
    : (splitModelAndEffort((cached.find((o) => splitModelAndEffort(o.label).base.toLowerCase() === curSubBase.toLowerCase()) || cached[0]).label).effort || 'Medium');

  fly.innerHTML =
    '<div class="amp-fly-head">' + escHtml(focused.baseName) + ' 子模型</div>' +
    '<div class="amp-sub-pills">' +
      cached.map((o) => {
        const sp = splitModelAndEffort(o.label);
        const isCur = sp.base.toLowerCase() === curSubBase.toLowerCase();
        const showEff = isCur ? curSubEffort : sp.effort;
        return '<button type="button" class="amp-sub-pill' + (isCur ? ' active' : '') + '" data-agy-model-tone="' + detectModelTone(sp.base) + '" data-sub-lbl="' + escHtml(o.label) + '" data-sub-base="' + escHtml(sp.base) + '"><span>' + escHtml(sp.base) + '</span><span style="opacity:0.78;font-size:11px">' + escHtml(showEff) + (isCur ? ' ✓' : '') + '</span></button>';
      }).join('') +
    '</div>';

  fly.querySelectorAll('.amp-sub-pill').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const subBase = btn.getAttribute('data-sub-base') || '';
      const rawLbl = btn.getAttribute('data-sub-lbl') || '';
      mpState.orchSubBase = subBase;
      playDialTick();
      void triggerSubOptionSelection(focused.baseName, rawLbl).then(() => {
        const k = focused.baseName + '::' + subBase;
        if (!mpState.effortCache[k]) {
          window.setTimeout(() => {
            if (mpState.open && mpState.focusedName.toLowerCase() === focused.baseName.toLowerCase()) {
              void probeOrchSubEffortLive(focused.baseName, subBase);
            }
          }, 120);
        }
      });
    });
  });

  fly.classList.add('open');
  positionOrchFlyout(anchorRow);
}

function closeModelPicker(dismissNative) {
  stopCaptureWatch();
  closeOrchFlyout();
  mpState.open = false;
  const pop = document.getElementById('agy-model-picker');
  if (pop) pop.classList.remove('open');`,
    'orch_flyout_helpers_and_close'
  );

  js = replaceExact(
    js,
    `    box.innerHTML =
      '<div class="amp-cx-top" style="margin-bottom:6px">' +
        '<span></span>' +
        '<div class="amp-cx-center"><div class="amp-cx-model" style="margin-top:0">' + escHtml(focused.baseName) + ' 子模型</div></div>' +
        '<span></span>' +
      '</div>' +
      '<div class="amp-sub-pills">' +
        cached.map((o) => {
          const sp = splitModelAndEffort(o.label);
          const isCur = sp.base.toLowerCase() === curSubBase.toLowerCase();
          const showEff = isCur ? curSubEffort : sp.effort;
          return '<button type="button" class="amp-sub-pill' + (isCur ? ' active' : '') + '" data-agy-model-tone="' + detectModelTone(sp.base) + '" data-sub-lbl="' + escHtml(o.label) + '" data-sub-base="' + escHtml(sp.base) + '"><span>' + escHtml(sp.base) + '</span><span style="opacity:0.78;font-size:11px">' + escHtml(showEff) + (isCur ? ' ✓' : '') + '</span></button>';
        }).join('') +
      '</div>' +
      '<div id="amp-orch-effort-slot" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--gs-line,rgba(128,128,128,0.16))"></div>';

    box.querySelectorAll('.amp-sub-pill').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const subBase = btn.getAttribute('data-sub-base') || '';
        const rawLbl = btn.getAttribute('data-sub-lbl') || '';
        mpState.orchSubBase = subBase;
        playDialTick();
        void triggerSubOptionSelection(focused.baseName, rawLbl).then(() => {
          const k = focused.baseName + '::' + subBase;
          if (!mpState.effortCache[k]) {
            window.setTimeout(() => {
              if (mpState.open && mpState.focusedName.toLowerCase() === focused.baseName.toLowerCase()) {
                void probeOrchSubEffortLive(focused.baseName, subBase);
              }
            }, 120);
          }
        });
      });
    });

    const slot = box.querySelector('#amp-orch-effort-slot');`,
    `    box.dataset.ampOrchMode = '1';
    const slot = box;`,
    'renderEffortArea_remove_inline_sub_pills'
  );

  js = replaceExact(
    js,
    `  mountCodexEffortSlider(box, cached, focused.effortLabel, focused.baseName, (chosenEffort) => {`,
    `  box.dataset.ampOrchMode = '0';
  mountCodexEffortSlider(box, cached, focused.effortLabel, focused.baseName, (chosenEffort) => {`,
    'renderEffortArea_reset_orch_mode_flag'
  );

  js = replaceExact(
    js,
    `    listEl.querySelectorAll('.amp-row').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const name = btn.getAttribute('data-model');
        const target = mpState.items.find((x) => x.baseName === name);
        if (!target) return;
        playDialTick();
        void triggerModelSelection(target);
      });
    });`,
    `    listEl.querySelectorAll('.amp-row').forEach((btn) => {
      const name = btn.getAttribute('data-model');
      const target = mpState.items.find((x) => x.baseName === name);
      if (!target) return;
      if (target.family === 'orch') {
        btn.addEventListener('mouseenter', () => {
          clearOrchFlyoutCloseTimer();
          openOrchFlyout(target, btn);
        });
        btn.addEventListener('mouseleave', () => {
          scheduleOrchFlyoutClose(180);
        });
      }
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        playDialTick();
        if (target.family === 'orch') {
          void triggerModelSelection(target);
          openOrchFlyout(target, btn);
        } else {
          closeOrchFlyout();
          void triggerModelSelection(target);
        }
      });
    });`,
    'renderModelPickerBody_orch_flyout_hover_click'
  );

  js = replaceExact(
    js,
    `  const focused = mpState.items.find((x) => x.baseName.toLowerCase() === (mpState.focusedName || '').toLowerCase()) || mpState.items[0];
  renderEffortArea(pop, focused);
  if (mpState.open) positionModelPicker();`,
    `  const focused = mpState.items.find((x) => x.baseName.toLowerCase() === (mpState.focusedName || '').toLowerCase()) || mpState.items[0];
  renderEffortArea(pop, focused);
  if (mpState.open) {
    positionModelPicker();
    const fly = document.getElementById('agy-orch-flyout');
    if (fly && fly.classList.contains('open')) {
      if (focused && focused.family === 'orch' && mpState.tab === focused.tab) {
        const orchBtn = listEl ? listEl.querySelector('.amp-row[data-agy-is-orch="1"]') : null;
        openOrchFlyout(focused, orchBtn);
      } else {
        closeOrchFlyout();
      }
    }
  }`,
    'renderModelPickerBody_sync_open_flyout'
  );

  js = replaceExact(
    js,
    `      if (next && next !== mpState.tab) {
        mpState.tab = next;
        renderModelPickerBody();
      }`,
    `      if (next && next !== mpState.tab) {
        mpState.tab = next;
        closeOrchFlyout();
        renderModelPickerBody();
      }`,
    'tab_switch_close_flyout'
  );

  // 7. Expose __agyStudioModelPickerVersion = 6, __agyMuseAvatar, and Interactive Git Branch Badge/Popover
  js = replaceExact(
    js,
    `return 'AGY_MUSE_PULSE_OK';`,
    `let agyGitInfo = null;
let agyGitPopOpen = false;
let agyGhPopOpen = false;
let agyGitPendingCmdId = null;
let agyGitLastStatus = null;
window.__agyGitCmdQueue = window.__agyGitCmdQueue || [];

const AGY_GIT_ICO = '<svg class="agb-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></svg>';
const AGY_GH_ICO = '<svg class="agb-ico" viewBox="0 0 24 24" fill="currentColor"><path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.65 3.01 8.59 7.19 9.98.53.1.72-.23.72-.51v-1.8c-2.92.64-3.54-1.41-3.54-1.41-.48-1.22-1.17-1.54-1.17-1.54-.95-.65.07-.64.07-.64 1.06.07 1.61 1.09 1.61 1.09.94 1.61 2.47 1.15 3.07.88.09-.68.37-1.15.67-1.41-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.27-.47-1.33.1-2.78 0 0 .88-.28 2.89 1.08a10.04 10.04 0 0 1 5.26 0c2.01-1.36 2.89-1.08 2.89-1.08.57 1.45.21 2.51.1 2.78.67.73 1.08 1.67 1.08 2.82 0 4.03-2.46 4.92-4.8 5.18.38.33.72.97.72 1.96v2.9c0 .28.19.62.73.51A10.51 10.51 0 0 0 22.5 12C22.5 6.2 17.8 1.5 12 1.5z"/></svg>';
const AGY_GIT_CHEV = '<svg class="agb-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';

function getVisibleComposerEl() {
  const all = document.querySelectorAll('.surface-composer');
  for (let i = 0; i < all.length; i++) {
    const r = all[i].getBoundingClientRect();
    if (r.width > 80 && r.height > 20) return all[i];
  }
  return null;
}

function insertPromptIntoComposer(promptText) {
  if (!promptText) return false;
  const editor = typeof findLexicalComposerEditor === 'function'
    ? findLexicalComposerEditor()
    : document.querySelector('.surface-composer [data-lexical-editor="true"], .surface-composer [contenteditable="true"], .surface-composer textarea');
  if (editor) {
    try {
      const existing = (editor.tagName === 'TEXTAREA' ? editor.value : (editor.innerText || editor.textContent || '')).trim();
      const payload = existing ? ('\\n' + promptText) : promptText;
      if (editor.tagName === 'TEXTAREA') {
        const nextVal = existing ? (editor.value.replace(/\\s*$/, '') + '\\n' + promptText) : promptText;
        const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
        if (setter) setter.call(editor, nextVal);
        else editor.value = nextVal;
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        editor.focus();
        return true;
      }
      editor.focus();
      if (existing) {
        try {
          const sel = window.getSelection();
          if (sel) {
            const range = document.createRange();
            range.selectNodeContents(editor);
            range.collapse(false);
            sel.removeAllRanges();
            sel.addRange(range);
          }
        } catch (_) {}
      }
      if (typeof replaceComposerWithFullText === 'function' && replaceComposerWithFullText(editor, payload)) {
        return true;
      }
      if (typeof document.execCommand === 'function' && document.execCommand('insertText', false, payload)) {
        return true;
      }
    } catch (_) {}
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      void navigator.clipboard.writeText(promptText);
    }
  } catch (_) {}
  return false;
}

function buildInitGitPrompt(info) {
  if (info && info.repoPath) {
    const name = info.projectName || '当前项目';
    return '请帮我为当前项目「' + name + '」（' + info.repoPath + '）初始化 Git 仓库：先检查目录结构并生成合适的 .gitignore（排除依赖、构建产物、系统文件与敏感密钥），执行 git init 并将默认分支设为 main，核对 git status 后完成首次提交；如需要关联远程仓库请先向我确认。';
  }
  return '请帮我为当前工作目录初始化 Git 仓库：先向我确认目标项目路径，检查目录结构并生成合适的 .gitignore（排除依赖、构建产物、系统文件与敏感密钥），执行 git init 并将默认分支设为 main，核对 git status 后完成首次提交；如需要关联远程仓库请先向我确认。';
}

function suggestRepoSlug(info) {
  const raw = (info?.projectName || (info?.repoPath ? info.repoPath.split('/').pop() : '') || '').trim();
  const slug = raw.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return slug;
}

function buildCreateGithubRepoPrompt(info) {
  const slug = suggestRepoSlug(info);
  const slugHint = slug ? ('（建议仓库名：' + slug + '）') : '';
  if (info && info.repoPath && info.isGit) {
    const name = info.projectName || '当前项目';
    const br = info.branch || 'main';
    return '请帮我为当前项目「' + name + '」（' + info.repoPath + '）在 GitHub 建立新仓库并完成首次推送：1) 先向我确认 GitHub 仓库名称' + slugHint + '与可见性（Private / Public）；2) 检查并补齐清晰的 README.md（含项目简介、目录结构与使用/启动说明）和 .gitignore；3) 检查当前分支（' + br + '）与未提交改动并完成整理提交；4) 通过 gh CLI 或 git remote add origin 创建并关联 GitHub 仓库，完成首次 push 到远程并确认结果。';
  }
  if (info && info.repoPath) {
    const name = info.projectName || '当前项目';
    return '请帮我为当前项目「' + name + '」（' + info.repoPath + '）初始化 Git 并在 GitHub 建立新仓库完成首次推送：1) 先向我确认 GitHub 仓库名称' + slugHint + '与可见性（Private / Public）；2) 生成合适的 .gitignore 与清晰的 README.md（含项目简介、目录结构与使用/启动说明）；3) 执行 git init（默认分支设为 main）并完成首次提交；4) 在 GitHub 创建新仓库、关联 origin 并完成首次 push。';
  }
  return '请帮我为一个本地项目在 GitHub 建立新仓库并完成首次推送：1) 先向我确认目标项目路径、GitHub 仓库名称与可见性（Private / Public）；2) 检查项目结构并生成合适的 .gitignore 与清晰的 README.md（含项目简介、目录结构与启动说明）；3) 若尚未初始化 Git 则先执行 git init（默认分支 main）并完成首次提交；4) 在 GitHub 创建新仓库、关联 origin 并完成首次 push。';
}

function closeGitPopover() {
  agyGitPopOpen = false;
  const pop = document.getElementById('agy-git-popover');
  if (pop) pop.classList.remove('open');
  const pill = document.getElementById('agy-git-branch-pill');
  if (pill) pill.setAttribute('data-git-open', '0');
}

function closeGhPopover() {
  agyGhPopOpen = false;
  const pop = document.getElementById('agy-gh-popover');
  if (pop) pop.classList.remove('open');
  const pill = document.getElementById('agy-gh-pill');
  if (pill) pill.setAttribute('data-gh-open', '0');
}

function positionGitPopover() {
  const pop = document.getElementById('agy-git-popover');
  const pill = document.getElementById('agy-git-branch-pill');
  if (!pop || !pill || !agyGitPopOpen) return;
  const pr = pill.getBoundingClientRect();
  const pw = pop.offsetWidth || 276;
  const left = Math.max(8, Math.min(window.innerWidth - pw - 10, pr.left));
  const bottom = Math.max(12, Math.round(window.innerHeight - pr.top + 6));
  pop.style.left = Math.round(left) + 'px';
  pop.style.bottom = bottom + 'px';
  pop.style.top = 'auto';
}

function enqueueGitCmd(payload) {
  const id = 'g_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  const cmd = Object.assign({ id }, payload || {});
  agyGitPendingCmdId = id;
  agyGitLastStatus = {
    kind: 'info',
    text: payload.action === 'create'
      ? ('正在新建并切换到 ' + payload.branch + '…')
      : (payload.action === 'checkout' ? ('正在切换到 ' + payload.branch + '…') : '正在刷新分支列表…'),
  };
  window.__agyGitCmdQueue.push(cmd);
  renderGitPopover();
}

function renderGitPopover() {
  const pop = ensureGitPopoverEl();
  if (!agyGitPopOpen || !agyGitInfo || !agyGitInfo.visible || !agyGitInfo.isGit) {
    closeGitPopover();
    return;
  }
  const branches = Array.isArray(agyGitInfo.branches) && agyGitInfo.branches.length
    ? agyGitInfo.branches
    : (agyGitInfo.branch ? [agyGitInfo.branch] : []);
  const wtSet = new Set(Array.isArray(agyGitInfo.worktreeBranches) ? agyGitInfo.worktreeBranches : []);
  const busy = Boolean(agyGitPendingCmdId);

  const rowsHtml = branches.map((br) => {
    const isCur = br === agyGitInfo.branch;
    const isMain = /^(main|master)$/i.test(br);
    const inOtherWt = !isCur && wtSet.has(br);
    const tag = isMain ? 'MAIN' : (inOtherWt ? 'WT' : 'BR');
    return (
      '<button type="button" class="agp-row' + (isCur ? ' active' : '') + '" data-branch="' + escHtml(br) + '" data-is-main="' + (isMain ? '1' : '0') + '"' + (busy ? ' disabled' : '') + '>' +
        '<span class="agp-row-l"><span class="agp-row-dot"></span><span class="agp-row-name">' + escHtml(br) + '</span></span>' +
        '<span class="agp-row-r"><span class="agp-badge">' + tag + '</span><span class="agp-check">' + (isCur ? '✓' : '') + '</span></span>' +
      '</button>'
    );
  }).join('');

  const statusHtml = agyGitLastStatus && agyGitLastStatus.text
    ? '<div class="agp-status show" data-kind="' + escHtml(agyGitLastStatus.kind || 'info') + '"><span>' + escHtml(agyGitLastStatus.text) + '</span>' +
      (agyGitLastStatus.handoffBranch
        ? '<button type="button" class="agp-agent-btn" data-handoff-branch="' + escHtml(agyGitLastStatus.handoffBranch) + '">交给智能体</button>'
        : '') +
      '</div>'
    : '<div class="agp-status"></div>';

  pop.innerHTML =
    '<div class="agp-head">' +
      '<span class="agp-title">' + escHtml((agyGitInfo.projectName || 'Git') + ' · 切换分支') + '</span>' +
      '<span class="agp-actions">' +
        '<button type="button" class="agp-mini-btn" id="agp-copy-btn" title="复制当前分支名">复制</button>' +
        '<button type="button" class="agp-mini-btn" id="agp-refresh-btn" title="刷新本地分支"' + (busy ? ' disabled' : '') + '>刷新</button>' +
      '</span>' +
    '</div>' +
    '<div class="agp-list">' + rowsHtml + '</div>' +
    statusHtml +
    '<div class="agp-create">' +
      '<input type="text" class="agp-input" id="agp-new-branch" placeholder="新建分支名 (如 feat/ui)..."' + (busy ? ' disabled' : '') + ' />' +
      '<button type="button" class="agp-create-btn" id="agp-create-btn"' + (busy ? ' disabled' : '') + '>新建</button>' +
    '</div>';

  pop.querySelectorAll('.agp-row').forEach((row) => {
    row.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetBr = row.getAttribute('data-branch') || '';
      if (!targetBr || targetBr === agyGitInfo.branch || agyGitPendingCmdId) return;
      enqueueGitCmd({ action: 'checkout', repoPath: agyGitInfo.repoPath, branch: targetBr });
    });
  });

  const copyBtn = pop.querySelector('#agp-copy-btn');
  if (copyBtn) {
    copyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!agyGitInfo?.branch) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          void navigator.clipboard.writeText(agyGitInfo.branch).then(() => {
            copyBtn.textContent = '已复制';
            window.setTimeout(() => { if (copyBtn.isConnected) copyBtn.textContent = '复制'; }, 1000);
          });
        }
      } catch (_) {}
    });
  }

  const refreshBtn = pop.querySelector('#agp-refresh-btn');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (agyGitPendingCmdId) return;
      enqueueGitCmd({ action: 'refresh', repoPath: agyGitInfo.repoPath });
    });
  }

  const handoffBtn = pop.querySelector('.agp-agent-btn');
  if (handoffBtn) {
    handoffBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const br = handoffBtn.getAttribute('data-handoff-branch') || '';
      const p = '请帮我把仓库「' + (agyGitInfo.projectName || '') + '」（' + (agyGitInfo.repoPath || '') + '）切换到分支 ' + br + '（如果当前存在未提交改动冲突，先列出冲突文件并帮我妥善处理后再切换）。';
      insertPromptIntoComposer(p);
      closeGitPopover();
    });
  }

  const inp = pop.querySelector('#agp-new-branch');
  const createBtn = pop.querySelector('#agp-create-btn');
  const submitCreate = () => {
    const val = (inp?.value || '').trim();
    if (!val || agyGitPendingCmdId) return;
    enqueueGitCmd({ action: 'create', repoPath: agyGitInfo.repoPath, branch: val });
  };
  if (createBtn) {
    createBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      submitCreate();
    });
  }
  if (inp) {
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        submitCreate();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeGitPopover();
      }
    });
  }

  pop.classList.add('open');
  const pill = document.getElementById('agy-git-branch-pill');
  if (pill) pill.setAttribute('data-git-open', '1');
  positionGitPopover();
}

function ensureGitPopoverEl() {
  let pop = document.getElementById('agy-git-popover');
  if (!pop) {
    pop = document.createElement('div');
    pop.id = 'agy-git-popover';
    pop.className = 'notranslate';
    pop.addEventListener('pointerdown', (e) => e.stopPropagation());
    pop.addEventListener('mousedown', (e) => e.stopPropagation());
    document.body.appendChild(pop);
  }
  return pop;
}

window.__agyGitCmdResult = (res) => {
  if (!res || typeof res !== 'object') return;
  if (!agyGitPendingCmdId || res.id === agyGitPendingCmdId) {
    agyGitPendingCmdId = null;
  }
  if (res.gitInfo) {
    window.__agyUpdateGitBadge(res.gitInfo);
  }
  if (res.ok) {
    agyGitLastStatus = { kind: 'ok', text: res.message || '操作成功' };
    if (agyGitPopOpen) renderGitPopover();
    if (res.action === 'checkout' || res.action === 'create') {
      window.setTimeout(() => {
        if (!agyGitPendingCmdId && agyGitPopOpen) {
          agyGitLastStatus = null;
          closeGitPopover();
        }
      }, 650);
    }
  } else {
    agyGitLastStatus = {
      kind: 'err',
      text: res.message || '操作失败',
      handoffBranch: res.branch || '',
    };
    if (agyGitPopOpen) renderGitPopover();
  }
};

function positionGhPopover() {
  const pop = document.getElementById('agy-gh-popover');
  const pill = document.getElementById('agy-gh-pill');
  if (!pop || !pill || !agyGhPopOpen) return;
  const pr = pill.getBoundingClientRect();
  const pw = pop.offsetWidth || 276;
  const left = Math.max(8, Math.min(window.innerWidth - pw - 10, pr.left));
  const bottom = Math.max(12, Math.round(window.innerHeight - pr.top + 6));
  pop.style.left = Math.round(left) + 'px';
  pop.style.bottom = bottom + 'px';
  pop.style.top = 'auto';
}

function ensureGhPopoverEl() {
  let pop = document.getElementById('agy-gh-popover');
  if (!pop) {
    pop = document.createElement('div');
    pop.id = 'agy-gh-popover';
    pop.className = 'notranslate';
    pop.addEventListener('pointerdown', (e) => e.stopPropagation());
    pop.addEventListener('mousedown', (e) => e.stopPropagation());
    document.body.appendChild(pop);
  }
  return pop;
}

function renderGhPopover() {
  const pop = ensureGhPopoverEl();
  const gh = agyGitInfo?.github;
  if (!agyGhPopOpen || !agyGitInfo || !agyGitInfo.visible || !gh || !gh.hasRemote) {
    closeGhPopover();
    return;
  }
  let syncText = '已设远程';
  if (gh.hasUpstream) {
    if (gh.ahead === 0 && gh.behind === 0) syncText = '已同步';
    else syncText = (gh.ahead > 0 ? ('↑' + gh.ahead + ' ') : '') + (gh.behind > 0 ? ('↓' + gh.behind) : '');
  } else {
    syncText = '未设上游';
  }

  const prRow = (!agyGitInfo.isMain && agyGitInfo.branch)
    ? '<button type="button" class="agp-row" id="agp-gh-pr"><span>生成创建 PR 提示词</span><span style="opacity:0.6;font-size:11px">↗</span></button>'
    : '';

  pop.innerHTML =
    '<div class="agp-head">' +
      '<span class="agp-title">' + escHtml(gh.fullName || 'GitHub') + '</span>' +
      '<span class="agp-sync-pill">' + escHtml(syncText.trim()) + '</span>' +
    '</div>' +
    '<div class="agp-list">' +
      '<button type="button" class="agp-row" id="agp-gh-open"><span>在浏览器打开 GitHub 仓库</span><span style="opacity:0.6;font-size:11px">↗</span></button>' +
      '<button type="button" class="agp-row" id="agp-gh-copy"><span>复制仓库链接</span><span style="opacity:0.6;font-size:11px">⌘C</span></button>' +
      '<button type="button" class="agp-row" id="agp-gh-push"><span>生成提交并推送提示词</span><span style="opacity:0.6;font-size:11px">✦</span></button>' +
      prRow +
    '</div>';

  const openBtn = pop.querySelector('#agp-gh-open');
  if (openBtn) {
    openBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      enqueueGitCmd({ action: 'open-github', repoPath: agyGitInfo.repoPath });
      closeGhPopover();
    });
  }
  const copyBtn = pop.querySelector('#agp-gh-copy');
  if (copyBtn) {
    copyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      try {
        if (navigator.clipboard && navigator.clipboard.writeText && gh.webUrl) {
          void navigator.clipboard.writeText(gh.webUrl).then(() => {
            const lbl = copyBtn.querySelector('span');
            if (lbl) lbl.textContent = '已复制仓库链接 ✓';
            window.setTimeout(() => closeGhPopover(), 650);
          });
        }
      } catch (_) {}
    });
  }
  const pushBtn = pop.querySelector('#agp-gh-push');
  if (pushBtn) {
    pushBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const br = agyGitInfo.branch || 'main';
      const p = '请帮我检查仓库「' + (agyGitInfo.projectName || gh.repo) + '」（' + (agyGitInfo.repoPath || '') + '）在分支 ' + br + ' 的 git status 和变更内容，整理清晰的提交信息并推送到 GitHub 远程仓库 ' + gh.fullName + '。';
      insertPromptIntoComposer(p);
      closeGhPopover();
    });
  }
  const prBtn = pop.querySelector('#agp-gh-pr');
  if (prBtn) {
    prBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const p = '请帮我将仓库「' + (agyGitInfo.projectName || gh.repo) + '」当前分支 ' + agyGitInfo.branch + ' 推送到 GitHub（' + gh.fullName + '），并生成标题与变更摘要以创建 Pull Request。';
      insertPromptIntoComposer(p);
      closeGhPopover();
    });
  }

  pop.classList.add('open');
  const pill = document.getElementById('agy-gh-pill');
  if (pill) pill.setAttribute('data-gh-open', '1');
  positionGhPopover();
}

function ensureGitDockEl() {
  let dock = document.getElementById('agy-git-dock');
  if (!dock) {
    dock = document.createElement('div');
    dock.id = 'agy-git-dock';
    dock.className = 'notranslate';

    const gitPill = document.createElement('div');
    gitPill.id = 'agy-git-branch-pill';
    gitPill.className = 'notranslate';
    gitPill.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!agyGitInfo || !agyGitInfo.visible) return;
      closeGhPopover();
      if (!agyGitInfo.isGit) {
        insertPromptIntoComposer(buildInitGitPrompt(agyGitInfo));
        const nm = gitPill.querySelector('.agb-name');
        if (nm) {
          const prev = nm.textContent;
          nm.textContent = '已填入 Git 提示词';
          window.setTimeout(() => {
            if (nm.isConnected && agyGitInfo && !agyGitInfo.isGit) {
              nm.textContent = prev || '无 Git';
            }
          }, 1500);
        }
        return;
      }
      if (agyGitPopOpen) {
        closeGitPopover();
      } else {
        agyGitLastStatus = null;
        agyGitPopOpen = true;
        renderGitPopover();
      }
    });

    const sep = document.createElement('span');
    sep.className = 'agb-sep';

    const ghPill = document.createElement('div');
    ghPill.id = 'agy-gh-pill';
    ghPill.className = 'notranslate';
    ghPill.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!agyGitInfo || !agyGitInfo.visible) return;
      closeGitPopover();
      const gh = agyGitInfo.github;
      if (!gh || !gh.hasRemote) {
        insertPromptIntoComposer(buildCreateGithubRepoPrompt(agyGitInfo));
        const nm = ghPill.querySelector('.agb-name');
        if (nm) {
          const prev = nm.textContent;
          nm.textContent = '已填入建仓提示词';
          window.setTimeout(() => {
            if (nm.isConnected && (!agyGitInfo?.github || !agyGitInfo.github.hasRemote)) {
              nm.textContent = prev || '无 GitHub';
            }
          }, 1500);
        }
        return;
      }
      if (agyGhPopOpen) {
        closeGhPopover();
      } else {
        agyGhPopOpen = true;
        renderGhPopover();
      }
    });

    dock.appendChild(gitPill);
    dock.appendChild(sep);
    dock.appendChild(ghPill);
    document.body.appendChild(dock);
  }
  return dock;
}

function layoutGitBadge() {
  const dock = document.getElementById('agy-git-dock');
  if (!dock) return;
  if (!agyGitInfo || !agyGitInfo.visible) {
    dock.style.display = 'none';
    closeGitPopover();
    closeGhPopover();
    return;
  }
  const comp = getVisibleComposerEl();
  if (!comp) {
    dock.style.display = 'none';
    closeGitPopover();
    closeGhPopover();
    return;
  }
  if (!comp.__agyGitResizeObs && typeof ResizeObserver === 'function') {
    comp.__agyGitResizeObs = new ResizeObserver(() => layoutGitBadge());
    comp.__agyGitResizeObs.observe(comp);
    if (comp.parentElement) comp.__agyGitResizeObs.observe(comp.parentElement);
    const mainEl = comp.closest('main') || document.querySelector('main');
    if (mainEl) comp.__agyGitResizeObs.observe(mainEl);
    if (document.body) comp.__agyGitResizeObs.observe(document.body);
  }
  const rc = comp.getBoundingClientRect();
  dock.style.left = Math.max(8, Math.round(rc.left + 4)) + 'px';
  dock.style.top = Math.max(4, Math.round(rc.top - 25)) + 'px';
  dock.style.maxWidth = Math.max(140, Math.round(rc.width - 12)) + 'px';
  dock.style.display = 'inline-flex';

  const ghPill = document.getElementById('agy-gh-pill');
  const gh = agyGitInfo.github;
  if (ghPill && gh && gh.hasRemote) {
    const nm = ghPill.querySelector('.agb-name');
    if (nm) {
      const targetText = rc.width < 520 ? (gh.repo || gh.fullName) : (gh.fullName || gh.repo);
      if (nm.textContent !== targetText) nm.textContent = targetText;
    }
  }
  if (agyGitPopOpen) positionGitPopover();
  if (agyGhPopOpen) positionGhPopover();
}

window.__agyUpdateGitBadge = (info) => {
  agyGitInfo = info && typeof info === 'object' ? info : null;
  window.__agyGitBadgeSig = JSON.stringify(agyGitInfo);
  const dock = ensureGitDockEl();
  const el = document.getElementById('agy-git-branch-pill');
  const ghEl = document.getElementById('agy-gh-pill');
  if (!agyGitInfo || !agyGitInfo.visible) {
    dock.style.display = 'none';
    closeGitPopover();
    closeGhPopover();
    return;
  }
  if (el) {
    if (agyGitInfo.isGit && agyGitInfo.branch) {
      const kind = agyGitInfo.isMain ? 'main' : 'branch';
      el.setAttribute('data-git-kind', kind);
      const tagTxt = agyGitInfo.isWorktree ? 'WT' : (agyGitInfo.isMain ? 'MAIN' : 'BR');
      const dirtyHtml = agyGitInfo.dirtyCount > 0 ? '<span class="agb-dirty">•' + agyGitInfo.dirtyCount + '</span>' : '';
      el.innerHTML =
        '<span class="agb-dot"></span>' +
        AGY_GIT_ICO +
        '<span class="agb-tag">' + escHtml(tagTxt) + '</span>' +
        '<span class="agb-name">' + escHtml(agyGitInfo.branch) + '</span>' +
        dirtyHtml +
        AGY_GIT_CHEV;
      const kindDesc = agyGitInfo.isWorktree
        ? 'Worktree 分支'
        : (agyGitInfo.isMain ? '主分支 (main)' : '特性分支 (branch)');
      const dirtyDesc = agyGitInfo.dirtyCount > 0 ? (' · 未提交改动 ' + agyGitInfo.dirtyCount + ' 项') : '';
      el.setAttribute(
        'title',
        '本地 Git · ' +
        (agyGitInfo.projectName ? agyGitInfo.projectName + ' · ' : '') +
        kindDesc + ': ' + agyGitInfo.branch +
        dirtyDesc +
        (agyGitInfo.repoPath ? ' · ' + agyGitInfo.repoPath : '') +
        '（点击选择或新建分支）'
      );
      if (agyGitPopOpen) renderGitPopover();
    } else {
      closeGitPopover();
      el.setAttribute('data-git-kind', 'nogit');
      el.innerHTML =
        '<span class="agb-dot"></span>' +
        AGY_GIT_ICO +
        '<span class="agb-tag">NO GIT</span>' +
        '<span class="agb-name">无 Git</span>';
      el.setAttribute(
        'title',
        '本地 Git · ' +
        (agyGitInfo.projectName ? agyGitInfo.projectName + ' · ' : '') +
        '尚未初始化本地 Git（点击在输入框生成初始化 Git 提示词）' +
        (agyGitInfo.repoPath ? ' · ' + agyGitInfo.repoPath : '')
      );
    }
  }
  if (ghEl) {
    const gh = agyGitInfo.github;
    if (gh && gh.hasRemote && gh.fullName) {
      ghEl.setAttribute('data-gh-kind', 'linked');
      const syncHtml = gh.hasUpstream
        ? ((gh.ahead > 0 ? '<span class="agh-sync up">↑' + gh.ahead + '</span>' : '') +
           (gh.behind > 0 ? '<span class="agh-sync down">↓' + gh.behind + '</span>' : ''))
        : '';
      ghEl.innerHTML =
        '<span class="agb-dot"></span>' +
        AGY_GH_ICO +
        '<span class="agh-tag">GH</span>' +
        '<span class="agb-name">' + escHtml(gh.fullName) + '</span>' +
        syncHtml +
        AGY_GIT_CHEV;
      ghEl.setAttribute(
        'title',
        'GitHub 远程仓库 · ' + gh.fullName +
        (gh.hasUpstream ? (' · 上游对比 ↑' + gh.ahead + ' ↓' + gh.behind) : ' · 尚未设置上游追踪分支') +
        '（点击打开仓库 / 复制链接 / 生成推送提示词）'
      );
      if (agyGhPopOpen) renderGhPopover();
    } else {
      closeGhPopover();
      ghEl.setAttribute('data-gh-kind', 'none');
      ghEl.innerHTML =
        '<span class="agb-dot"></span>' +
        AGY_GH_ICO +
        '<span class="agh-tag">NO GH</span>' +
        '<span class="agb-name">无 GitHub</span>';
      ghEl.setAttribute(
        'title',
        'GitHub 远程仓库 · ' +
        (agyGitInfo.projectName ? agyGitInfo.projectName + ' · ' : '') +
        '尚未关联 GitHub 仓库（点击在输入框生成建仓、README 与首次推送提示词）'
      );
    }
  }
  layoutGitBadge();
};

if (!window.__AGY_GIT_BADGE_BOUND__) {
  window.__AGY_GIT_BADGE_BOUND__ = true;
  let gitRaf = 0;
  const scheduleGitLayout = () => {
    if (gitRaf) return;
    gitRaf = window.requestAnimationFrame(() => {
      gitRaf = 0;
      layoutGitBadge();
    });
  };
  window.addEventListener('resize', scheduleGitLayout, { passive: true });
  window.addEventListener('scroll', scheduleGitLayout, true);
  window.addEventListener('transitionend', scheduleGitLayout, true);
  if (typeof MutationObserver === 'function' && document.body) {
    const gitDomObs = new MutationObserver((muts) => {
      for (let i = 0; i < muts.length; i++) {
        const tgt = muts[i].target;
        if (tgt && tgt.id && String(tgt.id).startsWith('agy-')) continue;
        scheduleGitLayout();
        break;
      }
    });
    gitDomObs.observe(document.body, {
      attributes: true,
      subtree: true,
      attributeFilter: ['style', 'class', 'data-state', 'data-side-panel-docked', 'data-sidebar-closed']
    });
  }
  document.addEventListener('pointerdown', (e) => {
    if (!agyGitPopOpen && !agyGhPopOpen) return;
    if (e.target instanceof Element && e.target.closest('#agy-git-popover, #agy-gh-popover, #agy-git-dock')) return;
    closeGitPopover();
    closeGhPopover();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (agyGitPopOpen) closeGitPopover();
      if (agyGhPopOpen) closeGhPopover();
    }
  }, true);
}

/* --- Fused UI Prefs & Concise Project Hover Detail Card --- */
const FUSED_UI_PREFS_KEY = 'agy-fused-ui-prefs:v1';
function loadFusedUiPrefs() {
  const def = { gitDock: true, shortModel: true, projectHover: true };
  try {
    const raw = localStorage.getItem(FUSED_UI_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        gitDock: parsed.gitDock !== false,
        shortModel: parsed.shortModel !== false,
        projectHover: parsed.projectHover !== false
      };
    }
  } catch (_) {}
  return def;
}
function applyFusedUiPrefsToDom(prefs) {
  const h = document.documentElement;
  if (prefs.gitDock === false) h.setAttribute('data-agy-hide-git-dock', '1');
  else h.removeAttribute('data-agy-hide-git-dock');
  if (prefs.shortModel === false) h.setAttribute('data-agy-disable-short-model', '1');
  else h.removeAttribute('data-agy-disable-short-model');
  if (prefs.projectHover === false) {
    h.setAttribute('data-agy-disable-proj-hover', '1');
    const phc = document.getElementById('agy-project-hover-card');
    if (phc) phc.style.display = 'none';
  } else {
    h.removeAttribute('data-agy-disable-proj-hover');
  }
}
window.__agyGetFusedUiPrefs = loadFusedUiPrefs;
window.__agySetFusedUiPref = (key, val) => {
  const cur = loadFusedUiPrefs();
  cur[key] = Boolean(val);
  try { localStorage.setItem(FUSED_UI_PREFS_KEY, JSON.stringify(cur)); } catch (_) {}
  applyFusedUiPrefsToDom(cur);
  return cur;
};
applyFusedUiPrefsToDom(loadFusedUiPrefs());

window.__agyProjectsMeta = window.__agyProjectsMeta || {};
window.__agyProjectsMetaSig = window.__agyProjectsMetaSig || '';
window.__agyUpdateProjectsMeta = (metaMap) => {
  if (!metaMap || typeof metaMap !== 'object') return;
  window.__agyProjectsMeta = metaMap;
  window.__agyProjectsMetaSig = JSON.stringify(metaMap);
};

(function initProjectHoverDetailCard() {
  if (window.__AGY_PROJECT_HOVER_BOUND__) return;
  window.__AGY_PROJECT_HOVER_BOUND__ = true;

  let cardEl = null;
  let showTimer = 0;
  let hideTimer = 0;
  let activeHeader = null;

  function ensureCardEl() {
    if (cardEl && document.body.contains(cardEl)) return cardEl;
    cardEl = document.getElementById('agy-project-hover-card');
    if (!cardEl) {
      cardEl = document.createElement('div');
      cardEl.id = 'agy-project-hover-card';
      cardEl.className = 'notranslate';
      document.body.appendChild(cardEl);
    }
    return cardEl;
  }

  function hideCardImmediate() {
    if (showTimer) { clearTimeout(showTimer); showTimer = 0; }
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = 0; }
    activeHeader = null;
    if (cardEl) cardEl.style.display = 'none';
  }

  function scheduleHideCard() {
    if (showTimer) { clearTimeout(showTimer); showTimer = 0; }
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      hideTimer = 0;
      activeHeader = null;
      if (cardEl) cardEl.style.display = 'none';
    }, 120);
  }

  function extractProjectName(headerEl) {
    if (!headerEl) return '';
    const txt = (headerEl.innerText || headerEl.textContent || '').trim();
    const firstLine = txt.split('\\n').map((s) => s.trim()).filter(Boolean)[0] || '';
    return firstLine;
  }

  function showCardForHeader(headerEl) {
    if (!headerEl || !document.body.contains(headerEl)) return;
    if (document.documentElement.getAttribute('data-agy-disable-proj-hover') === '1') return;
    if (document.documentElement.getAttribute('data-agy-theme') === 'off') return;
    const name = extractProjectName(headerEl);
    if (!name) return;
    const map = window.__agyProjectsMeta || {};
    const meta = map[name] || Object.values(map).find((m) => m && m.name && m.name.toLowerCase() === name.toLowerCase());
    if (!meta) return;

    const card = ensureCardEl();
    const folderIco = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
    const gitPill = meta.isGit && meta.gitBranch
      ? '<span class="agy-phc-pill">' + escHtml(meta.gitBranch) + '</span>'
      : '<span class="agy-phc-pill muted">无 Git</span>';
    const ghPill = meta.ghRepo
      ? '<span class="agy-phc-pill">GH · ' + escHtml(meta.ghRepo) + '</span>'
      : '';

    card.innerHTML =
      '<div class="agy-phc-head">' + folderIco + '<span class="agy-phc-name">' + escHtml(meta.name || name) + '</span></div>' +
      '<div class="agy-phc-path">' + escHtml(meta.displayPath || '') + '</div>' +
      '<div class="agy-phc-meta">' +
        '<span class="agy-phc-pill">' + escHtml(meta.sizeLabel || '-') + '</span>' +
        '<span class="agy-phc-pill">' + escHtml(meta.fileCountLabel || '-') + '</span>' +
        gitPill +
        ghPill +
      '</div>';

    card.style.visibility = 'hidden';
    card.style.display = 'block';

    const r = headerEl.getBoundingClientRect();
    const navEl = headerEl.closest('div[role="navigation"]');
    const navRect = navEl ? navEl.getBoundingClientRect() : r;
    const ch = card.offsetHeight || 110;
    const cw = card.offsetWidth || 274;
    const left = Math.min(window.innerWidth - cw - 12, Math.max(navRect.right + 10, r.right + 10));
    const top = Math.min(window.innerHeight - ch - 12, Math.max(12, r.top - 4));
    card.style.left = Math.round(left) + 'px';
    card.style.top = Math.round(top) + 'px';
    card.style.visibility = 'visible';
  }

  document.addEventListener('pointerover', (e) => {
    if (!(e.target instanceof Element)) return;
    if (document.documentElement.getAttribute('data-agy-disable-proj-hover') === '1') return;
    const nav = e.target.closest('div[role="navigation"]');
    if (!nav) return;
    const header = e.target.closest('[data-testid="project-header"]');
    if (!header) return;
    if (activeHeader === header && cardEl && cardEl.style.display === 'block') {
      if (hideTimer) { clearTimeout(hideTimer); hideTimer = 0; }
      return;
    }
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = 0; }
    if (showTimer) { clearTimeout(showTimer); showTimer = 0; }
    activeHeader = header;
    showTimer = setTimeout(() => {
      showTimer = 0;
      if (activeHeader === header && header.matches(':hover')) {
        showCardForHeader(header);
      }
    }, 280);
  }, true);

  document.addEventListener('pointerout', (e) => {
    if (!activeHeader) return;
    const rel = e.relatedTarget;
    if (rel instanceof Element && activeHeader.contains(rel)) return;
    scheduleHideCard();
  }, true);

  document.addEventListener('pointerdown', hideCardImmediate, true);
  document.addEventListener('scroll', hideCardImmediate, true);
  window.addEventListener('blur', hideCardImmediate);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideCardImmediate();
  }, true);
})();

window.__agyMpBridge = {
  syncSelection(modelBaseName, nextEffortOrSub, isOrchSub, orchSubBase) {
    if (!modelBaseName) return;
    mpState.focusedName = modelBaseName;
    if (orchSubBase) mpState.orchSubBase = orchSubBase;
    applyOptimisticSelection(modelBaseName, nextEffortOrSub, Boolean(isOrchSub));
    window.setTimeout(() => enhanceAllModelTriggers(), 24);
  },
  setTab(nextTab) {
    if (nextTab === 'gemini' || nextTab === 'other') mpState.tab = nextTab;
  },
};
window.__agyStudioModelPickerVersion = 12;
window.__agyMuseAvatar = getMuseAvatar;
return 'AGY_V3_STUDIO_ULTRAMAN_OK';`,
    'studio_picker_version_flag'
  );

  // Syntax verification inside outer IIFE signature used by agy-theme-cdp.mjs
  try {
    new Function('AGY_PHRASES', 'AGY_TELEMETRY_PORT', 'AGY_PET_BRIDGE', 'AGY_SAVED_PREFS', js);
  } catch (err) {
    console.error('[build-fused-bundle] Syntax check failed on built renderer.js:', err);
    process.exit(1);
  }

  const outPath = path.join(OUT_ASSETS, 'renderer.js');
  writeFileSync(outPath, js, 'utf8');
  console.log(`[build-fused-bundle] renderer.js -> ${(js.length / 1024).toFixed(1)} KB (syntax OK)`);
}

function buildI18nDict() {
  const studioDictPath = path.join(VENDOR_THEME, 'localization_dict.json');
  const backupDictPath = path.join(BACKUP_ASSETS, 'localization_dict.json');
  assert(existsSync(studioDictPath), `Missing ${studioDictPath}`);
  assert(existsSync(backupDictPath), `Missing ${backupDictPath}`);

  const overrides = existsSync(I18N_OVERRIDES) ? JSON.parse(readFileSync(I18N_OVERRIDES, 'utf8')) : [];
  const studioDict = JSON.parse(readFileSync(studioDictPath, 'utf8'));
  const backupDict = JSON.parse(readFileSync(backupDictPath, 'utf8'));

  const blockedKeys = new Set(['Orchestrator', 'New']);
  const seen = new Set();
  const merged = [];
  for (const list of [overrides, studioDict, backupDict]) {
    if (!Array.isArray(list)) continue;
    for (const pair of list) {
      if (!Array.isArray(pair) || pair.length < 2) continue;
      const src = String(pair[0] || '');
      const dst = String(pair[1] || '');
      if (!src || !dst || blockedKeys.has(src) || seen.has(src)) continue;
      seen.add(src);
      merged.push([src, dst]);
    }
  }

  const outPath = path.join(OUT_ASSETS, 'localization_dict.json');
  writeFileSync(outPath, JSON.stringify(merged), 'utf8');
  console.log(`[build-fused-bundle] localization_dict.json -> ${merged.length} entries`);
}

buildThemeCss();
buildRendererJs();
buildI18nDict();
console.log('[build-fused-bundle] ALL DONE');
