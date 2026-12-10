#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, unlinkSync, statSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.join(__dirname, 'assets');
const STATE_FILE = path.join(__dirname, 'state.json');
const PID_FILE = path.join(__dirname, 'agy-theme-cdp.pid');
const USER_THEME_FILE = path.join(__dirname, 'user-theme.json');
const BRIDGE_CSS_FILE = path.join(__dirname, 'mac-pulse-bridge.css');
const I18N_OVERRIDES_FILE = path.join(__dirname, 'mac-i18n-overrides.json');
const DEVTOOLS_PORT_FILE = path.join(os.homedir(), 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort');
const PROJECTS_DIR = path.join(os.homedir(), '.gemini', 'config', 'projects');

const VALID_THEMES = new Set(['google', 'nebula', 'kanagawa', 'bauhaus', 'edgerunners', 'claude', 'codex', 'off']);
const POLL_TARGETS_MS = 2500;
const POLL_THEME_MS = 1000;
const CDP_TIMEOUT_MS = 20000;
const BRIDGE_VERSION = 43;

function shortHash(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

const VALID_ER_VARIANTS = new Set(['daybreak', 'nighttime']);
let lastSavedUserThemeKey = '';

function loadSavedUserTheme() {
  if (!existsSync(USER_THEME_FILE)) return null;
  try {
    const data = JSON.parse(readFileSync(USER_THEME_FILE, 'utf8'));
    const theme = typeof data?.theme === 'string' && VALID_THEMES.has(data.theme) ? data.theme : null;
    const erVariant = typeof data?.erVariant === 'string' && VALID_ER_VARIANTS.has(data.erVariant) ? data.erVariant : '';
    return theme ? { theme, erVariant } : null;
  } catch {
    return null;
  }
}

function saveUserTheme(theme, erVariant = '') {
  if (!theme || !VALID_THEMES.has(theme)) return;
  const normVariant = VALID_ER_VARIANTS.has(erVariant) ? erVariant : '';
  const key = `${theme}|${normVariant}`;
  if (key === lastSavedUserThemeKey && existsSync(USER_THEME_FILE)) return;
  try {
    writeFileSync(USER_THEME_FILE, JSON.stringify({ theme, erVariant: normVariant, updatedAt: new Date().toISOString() }, null, 2) + '\n');
    lastSavedUserThemeKey = key;
  } catch {}
}

const projectMetaCache = new Map();
const gitInfoCache = new Map();
const GIT_CACHE_TTL_MS = 4000;

function resolveProjectFolder(projectId) {
  if (!projectId || !/^[a-z0-9-]+$/i.test(projectId)) return null;
  const jsonPath = path.join(PROJECTS_DIR, `${projectId}.json`);
  if (!existsSync(jsonPath)) return null;
  try {
    const st = statSync(jsonPath);
    const cached = projectMetaCache.get(projectId);
    if (cached && cached.mtimeMs === st.mtimeMs) return cached.value;
    const data = JSON.parse(readFileSync(jsonPath, 'utf8'));
    const resources = Array.isArray(data?.projectResources?.resources) ? data.projectResources.resources : [];
    let folderPath = '';
    for (const r of resources) {
      const uri = r?.gitFolder?.folderUri || r?.folder?.folderUri || r?.folderUri || '';
      if (typeof uri === 'string' && uri.startsWith('file://')) {
        try {
          folderPath = decodeURIComponent(new URL(uri).pathname);
          break;
        } catch {}
      }
    }
    const value = { projectName: String(data?.name || projectId), folderPath };
    projectMetaCache.set(projectId, { mtimeMs: st.mtimeMs, value });
    return value;
  } catch {
    return null;
  }
}

function getGitHeadMtimeMs(dirPath) {
  try {
    const dotGit = path.join(dirPath, '.git');
    if (!existsSync(dotGit)) return '-1';
    const st = statSync(dotGit);
    if (st.isDirectory()) {
      const headFile = path.join(dotGit, 'HEAD');
      const cfgFile = path.join(dotGit, 'config');
      const headM = existsSync(headFile) ? statSync(headFile).mtimeMs : st.mtimeMs;
      const cfgM = existsSync(cfgFile) ? statSync(cfgFile).mtimeMs : 0;
      return `${headM}:${cfgM}`;
    }
    return String(st.mtimeMs);
  } catch {
    return '-1';
  }
}

export function parseGithubRemoteUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return null;
  let m = s.match(/^(?:https?:\/\/|ssh:\/\/git@)github\.com[:/]([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/i);
  if (!m) {
    m = s.match(/^git@github\.com:([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/i);
  }
  if (!m) return null;
  const owner = m[1];
  const repo = m[2];
  return {
    owner,
    repo,
    fullName: `${owner}/${repo}`,
    webUrl: `https://github.com/${owner}/${repo}`,
  };
}

function emptyGithubInfo() {
  return {
    hasRemote: false,
    remoteName: '',
    owner: '',
    repo: '',
    fullName: '',
    webUrl: '',
    hasUpstream: false,
    ahead: 0,
    behind: 0,
  };
}

function readGithubRemoteInfo(targetDir) {
  const out = emptyGithubInfo();
  try {
    const remRaw = execFileSync('git', ['-C', targetDir, 'remote', '-v'], {
      encoding: 'utf8',
      timeout: 1500,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const candidates = [];
    for (const line of remRaw.split(/\r?\n/)) {
      const m = line.trim().match(/^(\S+)\s+(\S+)\s+\((fetch|push)\)$/);
      if (!m) continue;
      const parsed = parseGithubRemoteUrl(m[2]);
      if (parsed) {
        candidates.push({ remoteName: m[1], kind: m[3], ...parsed });
      }
    }
    if (!candidates.length) return out;
    const chosen =
      candidates.find((c) => c.remoteName === 'origin' && c.kind === 'push') ||
      candidates.find((c) => c.remoteName === 'origin') ||
      candidates[0];
    Object.assign(out, {
      hasRemote: true,
      remoteName: chosen.remoteName,
      owner: chosen.owner,
      repo: chosen.repo,
      fullName: chosen.fullName,
      webUrl: chosen.webUrl,
    });
    try {
      const cntRaw = execFileSync('git', ['-C', targetDir, 'rev-list', '--left-right', '--count', '@{u}...HEAD'], {
        encoding: 'utf8',
        timeout: 1500,
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      const parts = cntRaw.split(/\s+/);
      if (parts.length >= 2) {
        out.hasUpstream = true;
        out.behind = Number.parseInt(parts[0], 10) || 0;
        out.ahead = Number.parseInt(parts[1], 10) || 0;
      }
    } catch {}
    return out;
  } catch {
    return out;
  }
}

function readGitInfoForFolder(folderPath, projectName, convId = '') {
  if (!folderPath || !existsSync(folderPath)) {
    return { visible: false };
  }
  const cacheKey = `${folderPath}::${convId || ''}`;
  const headMtime = getGitHeadMtimeMs(folderPath);
  const now = Date.now();
  const cached = gitInfoCache.get(cacheKey);
  if (cached && now - cached.ts < GIT_CACHE_TTL_MS && cached.headMtime === headMtime) {
    return cached.value;
  }

  let value;
  try {
    let targetDir = folderPath;
    let isWorktree = false;
    const worktreeBranches = [];
    let wtList = [];
    try {
      const wtOut = execFileSync('git', ['-C', folderPath, 'worktree', 'list', '--porcelain'], {
        encoding: 'utf8',
        timeout: 1500,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      let curWt = null;
      for (const line of wtOut.split(/\r?\n/)) {
        if (line.startsWith('worktree ')) {
          if (curWt) wtList.push(curWt);
          curWt = { path: line.slice(9).trim(), branch: '' };
        } else if (line.startsWith('branch ') && curWt) {
          curWt.branch = line.slice(7).trim().replace(/^refs\/heads\//, '');
        }
      }
      if (curWt) wtList.push(curWt);
    } catch {}

    if (convId && wtList.length) {
      const matched = wtList.find((w) => w.path && w.path !== folderPath && w.path.includes(convId) && existsSync(w.path));
      if (matched) {
        targetDir = matched.path;
        isWorktree = true;
      }
    }
    for (const w of wtList) {
      if (w.path !== targetDir && w.branch) worktreeBranches.push(w.branch);
    }

    let branch = execFileSync('git', ['-C', targetDir, 'rev-parse', '--abbrev-ref', 'HEAD'], {
      encoding: 'utf8',
      timeout: 1500,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    let detached = false;
    if (branch === 'HEAD') {
      detached = true;
      const sha = execFileSync('git', ['-C', targetDir, 'rev-parse', '--short', 'HEAD'], {
        encoding: 'utf8',
        timeout: 1500,
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      branch = sha ? `@${sha}` : 'HEAD';
    }
    let branches = [];
    try {
      const brOut = execFileSync('git', ['-C', targetDir, 'for-each-ref', '--sort=-committerdate', '--format=%(refname:short)', 'refs/heads'], {
        encoding: 'utf8',
        timeout: 1500,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      branches = brOut.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).slice(0, 40);
    } catch {}
    if (branch && !detached && !branches.includes(branch)) branches.unshift(branch);

    let dirtyCount = 0;
    try {
      const stOut = execFileSync('git', ['-C', targetDir, 'status', '--porcelain'], {
        encoding: 'utf8',
        timeout: 1500,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      if (stOut) {
        dirtyCount = stOut.split(/\r?\n/).filter(Boolean).length;
      }
    } catch {}

    const github = readGithubRemoteInfo(targetDir);

    value = {
      visible: true,
      isGit: true,
      projectName,
      repoPath: targetDir,
      branch,
      branches,
      worktreeBranches,
      isMain: /^(main|master)$/i.test(branch),
      detached,
      dirtyCount,
      isWorktree,
      github,
    };
  } catch {
    value = {
      visible: true,
      isGit: false,
      projectName,
      repoPath: folderPath,
      branch: '',
      branches: [],
      github: emptyGithubInfo(),
    };
  }

  gitInfoCache.set(cacheKey, { ts: now, headMtime, value });
  return value;
}

export function resolveGitInfoForHref(href) {
  const noGitDefault = {
    visible: true,
    isGit: false,
    outsideProject: true,
    projectName: '',
    repoPath: '',
    branch: '',
    branches: [],
    github: emptyGithubInfo(),
  };
  if (!href) return noGitDefault;
  try {
    const u = new URL(href);
    const projectId = u.searchParams.get('project') || '';
    if (!projectId || projectId === 'outside-of-project') {
      return noGitDefault;
    }
    const meta = resolveProjectFolder(projectId);
    if (!meta) return { ...noGitDefault, outsideProject: false };
    if (!meta.folderPath) {
      return {
        visible: true,
        isGit: false,
        outsideProject: false,
        projectName: meta.projectName || '',
        repoPath: '',
        branch: '',
        branches: [],
        github: emptyGithubInfo(),
      };
    }
    const m = u.pathname.match(/\/c\/([a-z0-9-]+)/i);
    const convId = m ? m[1] : '';
    return readGitInfoForFolder(meta.folderPath, meta.projectName, convId);
  } catch {
    return noGitDefault;
  }
}

function invalidateGitCacheForPath(repoPath) {
  for (const k of gitInfoCache.keys()) {
    if (!repoPath || k.startsWith(repoPath)) gitInfoCache.delete(k);
  }
}

function isValidBranchName(name) {
  if (typeof name !== 'string') return false;
  const s = name.trim();
  if (!s || s.length > 120) return false;
  if (!/^[A-Za-z0-9._/-]+$/.test(s)) return false;
  if (s.startsWith('-') || s.startsWith('/') || s.endsWith('/') || s.endsWith('.lock') || s.endsWith('.')) return false;
  if (s.includes('..') || s.includes('@{') || s.includes('//')) return false;
  return true;
}

function compactGitErr(err) {
  const raw = String(err?.stderr || err?.message || 'Git 操作失败');
  const lines = raw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  return lines.slice(0, 2).join(' ') || 'Git 操作失败';
}

export function executeGitCommand(cmd, activeHref) {
  const id = cmd?.id || '';
  const action = cmd?.action || '';
  const activeInfo = resolveGitInfoForHref(activeHref);
  if (!activeInfo || !activeInfo.isGit || !activeInfo.repoPath) {
    return { id, action, ok: false, message: '当前会话未绑定有效的 Git 仓库', gitInfo: activeInfo };
  }
  const repoPath = activeInfo.repoPath;
  if (cmd?.repoPath && cmd.repoPath !== repoPath) {
    return { id, action, ok: false, message: '仓库路径与当前会话不匹配，已刷新', gitInfo: activeInfo };
  }

  if (action === 'refresh') {
    invalidateGitCacheForPath(repoPath);
    const fresh = resolveGitInfoForHref(activeHref);
    return { id, action, ok: true, message: '状态已刷新', gitInfo: fresh };
  }

  if (action === 'open-github') {
    const webUrl = activeInfo?.github?.webUrl || '';
    if (!activeInfo?.github?.hasRemote || !/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(webUrl)) {
      return { id, action, ok: false, message: '当前仓库未关联有效的 GitHub 远程地址', gitInfo: activeInfo };
    }
    try {
      execFileSync('open', [webUrl], { timeout: 2000, stdio: 'ignore' });
      return { id, action, ok: true, message: '已在浏览器打开 GitHub', gitInfo: activeInfo };
    } catch (err) {
      return { id, action, ok: false, message: compactGitErr(err), gitInfo: activeInfo };
    }
  }

  const branch = String(cmd?.branch || '').trim();
  if (!isValidBranchName(branch)) {
    return { id, action, branch, repoPath, ok: false, message: '分支名不合法：' + branch, gitInfo: activeInfo };
  }

  if (action === 'checkout') {
    try {
      const exists = execFileSync('git', ['-C', repoPath, 'show-ref', '--verify', '--quiet', `refs/heads/${branch}`], {
        timeout: 1500,
        stdio: ['ignore', 'ignore', 'ignore'],
      });
      void exists;
    } catch {
      return { id, action, branch, repoPath, ok: false, message: `本地不存在分支 ${branch}`, gitInfo: activeInfo };
    }
    try {
      execFileSync('git', ['-C', repoPath, 'switch', branch], {
        encoding: 'utf8',
        timeout: 4000,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      invalidateGitCacheForPath(repoPath);
      const fresh = resolveGitInfoForHref(activeHref);
      return { id, action, branch, repoPath, ok: true, message: `已切换到 ${branch}`, gitInfo: fresh };
    } catch (err) {
      return { id, action, branch, repoPath, ok: false, message: compactGitErr(err), gitInfo: activeInfo };
    }
  }

  if (action === 'create') {
    try {
      execFileSync('git', ['-C', repoPath, 'check-ref-format', '--branch', branch], {
        encoding: 'utf8',
        timeout: 1500,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      execFileSync('git', ['-C', repoPath, 'switch', '-c', branch], {
        encoding: 'utf8',
        timeout: 4000,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      invalidateGitCacheForPath(repoPath);
      const fresh = resolveGitInfoForHref(activeHref);
      return { id, action, branch, repoPath, ok: true, message: `已新建并切换到 ${branch}`, gitInfo: fresh };
    } catch (err) {
      return { id, action, branch, repoPath, ok: false, message: compactGitErr(err), gitInfo: activeInfo };
    }
  }

  return { id, action, branch, repoPath, ok: false, message: '不支持的 Git 操作', gitInfo: activeInfo };
}

const projectsHoverCache = { ts: 0, value: null };
const PROJECTS_HOVER_TTL_MS = 60000;
const SKIP_WALK_DIRS = new Set([
  '.git', 'node_modules', '.next', '.nuxt', 'dist', 'target',
  '__pycache__', '.venv', 'venv', '.cache', '.turbo', 'build',
]);

function formatHomePath(absPath) {
  const home = os.homedir();
  if (absPath === home) return '~';
  if (absPath.startsWith(`${home}/`)) return `~/${absPath.slice(home.length + 1)}`;
  return absPath;
}

function formatBytesLabel(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function countProjectFilesBounded(rootDir) {
  let count = 0;
  let bytes = 0;
  let truncated = false;
  const maxDepth = 5;
  const maxFiles = 8000;

  function walk(dir, depth) {
    if (truncated || depth > maxDepth) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (truncated) break;
      const name = ent.name;
      if (ent.isDirectory()) {
        if (SKIP_WALK_DIRS.has(name)) continue;
        walk(path.join(dir, name), depth + 1);
      } else if (ent.isFile()) {
        count++;
        try {
          bytes += statSync(path.join(dir, name)).size;
        } catch {}
        if (count >= maxFiles) {
          truncated = true;
          break;
        }
      }
    }
  }

  walk(rootDir, 0);
  return { count, bytes, truncated };
}

function measureFolderDiskBytes(folderPath) {
  try {
    const out = execFileSync('du', ['-sk', folderPath], {
      encoding: 'utf8',
      timeout: 1200,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    const kb = Number.parseInt(out.split(/\s+/)[0], 10);
    if (Number.isFinite(kb) && kb >= 0) return kb * 1024;
  } catch {}
  return -1;
}

export function collectProjectsHoverMeta() {
  const now = Date.now();
  if (projectsHoverCache.value && now - projectsHoverCache.ts < PROJECTS_HOVER_TTL_MS) {
    return projectsHoverCache.value;
  }
  const map = {};
  if (!existsSync(PROJECTS_DIR)) return map;
  let files = [];
  try {
    files = readdirSync(PROJECTS_DIR).filter((f) => f.endsWith('.json'));
  } catch {
    return map;
  }
  for (const file of files) {
    const projectId = file.slice(0, -5);
    const resolved = resolveProjectFolder(projectId);
    if (!resolved || !resolved.projectName) continue;
    const { projectName, folderPath } = resolved;
    if (!folderPath || !existsSync(folderPath)) continue;

    const walked = countProjectFilesBounded(folderPath);
    const duBytes = measureFolderDiskBytes(folderPath);
    const totalBytes = duBytes >= 0 ? duBytes : walked.bytes;
    const fileCountLabel = `${walked.count}${walked.truncated ? '+' : ''} 文件`;
    const sizeLabel = formatBytesLabel(totalBytes);

    let isGit = false;
    let gitBranch = '';
    let ghRepo = '';
    try {
      gitBranch = execFileSync('git', ['-C', folderPath, 'rev-parse', '--abbrev-ref', 'HEAD'], {
        encoding: 'utf8',
        timeout: 900,
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      if (gitBranch) {
        isGit = true;
        const gh = readGithubRemoteInfo(folderPath);
        if (gh?.hasRemote && gh.fullName) ghRepo = gh.repo || gh.fullName;
      }
    } catch {}

    map[projectName] = {
      name: projectName,
      displayPath: formatHomePath(folderPath),
      sizeLabel,
      fileCountLabel,
      isGit,
      gitBranch,
      ghRepo,
    };
  }
  projectsHoverCache.ts = now;
  projectsHoverCache.value = map;
  return map;
}

function loadBundle() {
  const themeCss = readFileSync(path.join(ASSETS_DIR, 'theme.css'), 'utf8');
  const rendererJs = readFileSync(path.join(ASSETS_DIR, 'renderer.js'), 'utf8');
  const basePhrases = JSON.parse(readFileSync(path.join(ASSETS_DIR, 'localization_dict.json'), 'utf8'));
  const i18nFixes = existsSync(I18N_OVERRIDES_FILE)
    ? JSON.parse(readFileSync(I18N_OVERRIDES_FILE, 'utf8'))
    : [];
  const bridgeCss = readFileSync(BRIDGE_CSS_FILE, 'utf8');
  const mergedPhrases = [...i18nFixes, ...basePhrases];
  return {
    themeCss,
    themeCssHash: shortHash(themeCss),
    rendererJs,
    phrasesRaw: JSON.stringify(mergedPhrases),
    i18nFixes,
    bridgeCss,
    bridgeCssHash: shortHash(bridgeCss),
  };
}

function readDevToolsPort() {
  if (!existsSync(DEVTOOLS_PORT_FILE)) return null;
  const raw = readFileSync(DEVTOOLS_PORT_FILE, 'utf8').trim();
  const port = Number(raw.split(/\r?\n/)[0]);
  return Number.isInteger(port) && port > 0 && port <= 65535 ? port : null;
}

function httpGetJson(port, urlPath) {
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: '127.0.0.1', port, path: urlPath, timeout: 2500 }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode} on ${urlPath}`));
          return;
        }
        try {
          resolve(JSON.parse(body));
        } catch (err) {
          reject(err);
        }
      });
    });
    req.on('timeout', () => { req.destroy(new Error(`Timeout on ${urlPath}`)); });
    req.on('error', reject);
  });
}

function isAntigravityMainPage(t) {
  return Boolean(
    t &&
    t.type === 'page' &&
    typeof t.url === 'string' &&
    /^https:\/\/(127\.0\.0\.1|localhost):\d+\//.test(t.url) &&
    typeof t.webSocketDebuggerUrl === 'string'
  );
}

function isPulsePanelIframe(t) {
  return Boolean(
    t &&
    t.type === 'iframe' &&
    typeof t.url === 'string' &&
    t.url.startsWith('plugin://antigravity-pulse--panel-') &&
    typeof t.webSocketDebuggerUrl === 'string'
  );
}

class CdpClient {
  constructor(wsUrl, timeoutMs = CDP_TIMEOUT_MS) {
    this.wsUrl = wsUrl;
    this.timeoutMs = timeoutMs;
    this.nextId = 0;
    this.pending = new Map();
    this.ws = null;
  }

  async open() {
    this.ws = new WebSocket(this.wsUrl);
    this.ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (!msg.id) return;
        const item = this.pending.get(msg.id);
        if (!item) return;
        this.pending.delete(msg.id);
        clearTimeout(item.timer);
        if (msg.error) {
          item.reject(new Error(msg.error.message || `CDP error ${msg.error.code}`));
        } else {
          item.resolve(msg.result || {});
        }
      } catch {
        // Ignore unrelated events
      }
    });
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('CDP open timeout')), 5000);
      this.ws.addEventListener('open', () => { clearTimeout(t); resolve(); }, { once: true });
      this.ws.addEventListener('error', () => { clearTimeout(t); reject(new Error('CDP open error')); }, { once: true });
    });
    return this;
  }

  send(method, params = {}) {
    if (!this.ws || this.ws.readyState !== 1) {
      return Promise.reject(new Error('CDP WebSocket not open'));
    }
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout on ${method}`));
      }, this.timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      const desc = res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Evaluation exception';
      throw new Error(desc);
    }
    return res.result ? res.result.value : undefined;
  }

  close() {
    for (const item of this.pending.values()) {
      clearTimeout(item.timer);
      item.reject(new Error('CDP closed'));
    }
    this.pending.clear();
    try { this.ws?.close(); } catch {}
  }
}

async function withCdp(wsUrl, fn) {
  const client = await new CdpClient(wsUrl).open();
  try {
    return await fn(client);
  } finally {
    client.close();
  }
}

function buildPreHookScript(i18nFixes = []) {
  return `(() => {
    const BRIDGE_VERSION = ${BRIDGE_VERSION};
    if (window.__agyKitBridgeVersion === BRIDGE_VERSION) return;
    window.__agyKitBridgeCleanup?.();
    window.__agyKitBridgeVersion = BRIDGE_VERSION;

    const I18N_FIX_MAP = new Map(${JSON.stringify(i18nFixes)});
    const PULSE_SEL = '[data-ag-pulse-bar], [id^="ag-pulse-status-bar"], [data-ag-pulse-turn-footer], #usage-dashboard, #plugin-update-dialog';
    const PULSE_SHADOW_STYLE_ID = 'agy-kit-pulse-shadow-theme';
    const PULSE_SHADOW_CSS = \`
.card,
.comp-drilldown-popover,
.waterline-tip,
.language-guide,
.turn-popover,
.card-github-popover,
.year-menu {
  background:
    linear-gradient(var(--pulse-card), var(--pulse-card)) padding-box,
    linear-gradient(
      135deg,
      color-mix(in srgb, var(--pulse-accent) 82%, #ffffff) 0%,
      var(--pulse-accent) 42%,
      color-mix(in srgb, var(--pulse-accent) 76%, #000000) 74%,
      color-mix(in srgb, var(--pulse-accent) 82%, #ffffff) 100%
    ) border-box !important;
  border: 1.5px solid transparent !important;
  box-shadow:
    0 10px 28px rgba(0, 0, 0, 0.50),
    0 0 0 1px color-mix(in srgb, var(--pulse-accent) 18%, transparent),
    0 4px 20px -4px color-mix(in srgb, var(--pulse-accent) 32%, transparent) !important;
}
#usage-dashboard {
  background:
    linear-gradient(var(--pulse-background), var(--pulse-background)) padding-box,
    linear-gradient(
      135deg,
      color-mix(in srgb, var(--pulse-accent) 82%, #ffffff) 0%,
      var(--pulse-accent) 42%,
      color-mix(in srgb, var(--pulse-accent) 76%, #000000) 74%,
      color-mix(in srgb, var(--pulse-accent) 82%, #ffffff) 100%
    ) border-box !important;
  border: 1.5px solid transparent !important;
  box-shadow:
    0 14px 36px rgba(0, 0, 0, 0.54),
    0 0 0 1px color-mix(in srgb, var(--pulse-accent) 18%, transparent),
    0 4px 22px -4px color-mix(in srgb, var(--pulse-accent) 30%, transparent) !important;
}
:host([data-pulse-theme="light"]) .card,
:host([data-pulse-theme="light"]) .comp-drilldown-popover,
:host([data-pulse-theme="light"]) .waterline-tip,
:host([data-pulse-theme="light"]) .language-guide,
:host([data-pulse-theme="light"]) .turn-popover,
:host([data-pulse-theme="light"]) .card-github-popover,
:host([data-pulse-theme="light"]) .year-menu,
:host([data-pulse-theme="light"]) #usage-dashboard {
  box-shadow:
    0 8px 24px rgba(15, 23, 42, 0.14),
    0 0 0 1px color-mix(in srgb, var(--pulse-accent) 18%, transparent),
    0 4px 18px -4px color-mix(in srgb, var(--pulse-accent) 26%, transparent) !important;
}
.language-guide[data-side="above"]::after {
  border-right-color: var(--pulse-accent) !important;
  border-bottom-color: var(--pulse-accent) !important;
}
.language-guide[data-side="below"]::after {
  border-left-color: var(--pulse-accent) !important;
  border-top-color: var(--pulse-accent) !important;
}
\`;
    function syncPulseShadowTheme() {
      try {
        const theme = document.documentElement?.getAttribute('data-agy-theme') || 'off';
        document.querySelectorAll('[data-ag-pulse-bar], [id^="ag-pulse-status-bar"]').forEach((host) => {
          const sr = host.shadowRoot;
          if (!sr) return;
          let styleEl = sr.getElementById(PULSE_SHADOW_STYLE_ID);
          if (theme === 'off') {
            if (styleEl) styleEl.remove();
            return;
          }
          if (!styleEl) {
            styleEl = document.createElement('style');
            styleEl.id = PULSE_SHADOW_STYLE_ID;
            sr.appendChild(styleEl);
          }
          if (styleEl.textContent !== PULSE_SHADOW_CSS) {
            styleEl.textContent = PULSE_SHADOW_CSS;
          }
        });
      } catch {}
    }
    function markPulseNoTranslate() {
      try {
        document.querySelectorAll(PULSE_SEL).forEach((el) => {
          if (!el.classList.contains('notranslate')) el.classList.add('notranslate');
        });
      } catch {}
    }

    const ATTR_FIX_SEL = 'button[aria-label], button[title], [role="button"][aria-label], [role="button"][title]';
    const TEXT_FIX_SEL = '[data-testid="pinned-section-header"], [data-testid="load-older-messages-button"], [role="navigation"] [class*="section-header"], [data-testid="context-menu-popup"], [role="menu"]';
    function fixMacChromeI18n() {
      try {
        document.querySelectorAll(ATTR_FIX_SEL).forEach((el) => {
          if (el.closest('[data-ag-pulse-bar], [id^="ag-pulse-status-bar"]')) return;
          for (const attr of ['aria-label', 'title']) {
            const val = el.getAttribute(attr);
            if (!val) continue;
            const mapped = I18N_FIX_MAP.get(val.trim());
            if (mapped && mapped !== val) {
              el.setAttribute(attr, mapped);
            }
          }
        });
        document.querySelectorAll(TEXT_FIX_SEL).forEach((container) => {
          if (container.closest('.prose, .markdown-body, code, pre, [data-ag-pulse-bar], #agy-model-picker')) return;
          const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
          let n;
          while ((n = walker.nextNode())) {
            const raw = n.nodeValue;
            if (!raw) continue;
            const trimmed = raw.trim();
            const mapped = I18N_FIX_MAP.get(trimmed);
            if (mapped && mapped !== trimmed) {
              n.nodeValue = raw.replace(trimmed, mapped);
            }
          }
        });
        const themeBtn = document.getElementById('agy-inline-theme-btn');
        if (themeBtn) {
          const t = themeBtn.getAttribute('title') || '';
          if (t.includes('Ctrl+Alt+K') && !t.includes('⌘⌥K')) {
            themeBtn.setAttribute('title', t.replace('Ctrl+Alt+K', '⌘⌥K / Ctrl+Alt+K'));
          }
        }
        const swatches = document.querySelectorAll('#agy-cc-modal .agy-cc-swatches .agy-cc-swatch[data-swatch-idx="er"], #agy-cc-modal .agy-cc-swatches .agy-cc-swatch:not([data-swatch-idx])');
        swatches.forEach((sw) => {
          if (sw.style.display !== 'none') sw.style.display = 'none';
        });
      } catch {}
    }

    let savedBodyDataTheme = document.body ? document.body.getAttribute('data-theme') : null;
    let bodyThemeForced = false;
    function syncBodyThemeForPulse() {
      const h = document.documentElement;
      const b = document.body;
      if (!h || !b) return;
      const t = h.getAttribute('data-agy-theme');
      if (t === 'edgerunners') {
        if (!bodyThemeForced) {
          savedBodyDataTheme = b.getAttribute('data-theme');
          bodyThemeForced = true;
        }
        if (b.getAttribute('data-theme') !== 'dark') b.setAttribute('data-theme', 'dark');
      } else if (bodyThemeForced) {
        if (savedBodyDataTheme === null) b.removeAttribute('data-theme');
        else b.setAttribute('data-theme', savedBodyDataTheme);
        bodyThemeForced = false;
      }
    }

    function findCommandsService() {
      const roots = [
        document.getElementById('root'),
        document.querySelector('[data-testid="sidebar-toggle"]'),
        document.querySelector('[data-testid="new-conversation-button"]'),
        document.querySelector('[data-testid="sidebar-search-button"]'),
        document.querySelector('[data-testid="pane-titlebar-toolbar"]'),
        document.body?.firstElementChild,
      ].filter(Boolean);

      const seen = new Set();
      const queue = [];
      for (const el of roots) {
        for (const k of Object.keys(el)) {
          if (k.startsWith('__reactFiber$') || k.startsWith('__reactContainer$')) {
            queue.push(el[k]);
          }
        }
      }

      let steps = 0;
      while (queue.length > 0 && steps < 4000) {
        const node = queue.shift();
        steps++;
        if (!node || typeof node !== 'object' || seen.has(node)) continue;
        seen.add(node);

        if (typeof node.executeCommand === 'function' && typeof node.registerHandler === 'function') {
          return node;
        }

        const props = node.memoizedProps;
        if (props && typeof props === 'object') {
          const core = props.value?.core || props.core || props.value;
          if (core?.commandsService && typeof core.commandsService.executeCommand === 'function') {
            return core.commandsService;
          }
          if (core && typeof core.executeCommand === 'function' && typeof core.registerHandler === 'function') {
            return core;
          }
        }

        const state = node.memoizedState;
        if (state && typeof state === 'object') {
          const ms = state.memoizedState;
          if (ms && typeof ms === 'object') {
            if (ms.commandsService && typeof ms.commandsService.executeCommand === 'function') {
              return ms.commandsService;
            }
            if (ms.core?.commandsService && typeof ms.core.commandsService.executeCommand === 'function') {
              return ms.core.commandsService;
            }
          }
          if (state.next) queue.push(state.next);
        }

        if (node.child) queue.push(node.child);
        if (node.sibling) queue.push(node.sibling);
        if (node.return && steps < 400) queue.push(node.return);
      }
      return null;
    }

    function findProjectsStateProvider() {
      const roots = [
        document.getElementById('root'),
        document.querySelector('[data-testid="sidebar-toggle"]'),
        document.querySelector('[data-testid="new-conversation-button"]'),
        document.querySelector('[data-testid="sidebar-search-button"]'),
        document.querySelector('[data-testid="pane-titlebar-toolbar"]'),
        document.body?.firstElementChild,
      ].filter(Boolean);

      const seen = new Set();
      const queue = [];
      for (const el of roots) {
        for (const k of Object.keys(el)) {
          if (k.startsWith('__reactFiber$') || k.startsWith('__reactContainer$')) {
            queue.push(el[k]);
          }
        }
      }

      let steps = 0;
      while (queue.length > 0 && steps < 5000) {
        const node = queue.shift();
        steps++;
        if (!node || typeof node !== 'object' || seen.has(node)) continue;
        seen.add(node);

        const props = node.memoizedProps;
        const propCore = props && typeof props === 'object' ? (props.value?.core || props.core || props.value) : null;
        if (propCore?.projectManagementService?.projectsStateProvider) {
          return propCore.projectManagementService.projectsStateProvider;
        }

        const state = node.memoizedState;
        if (state && typeof state === 'object') {
          const ms = state.memoizedState;
          if (ms && typeof ms === 'object') {
            if (ms.projectManagementService?.projectsStateProvider) {
              return ms.projectManagementService.projectsStateProvider;
            }
            if (ms.core?.projectManagementService?.projectsStateProvider) {
              return ms.core.projectManagementService.projectsStateProvider;
            }
          }
          if (state.next) queue.push(state.next);
        }

        if (node.child) queue.push(node.child);
        if (node.sibling) queue.push(node.sibling);
        if (node.return && steps < 400) queue.push(node.return);
      }
      return null;
    }

    let patchedPsp = null;
    let origPspGetState = null;
    function patchProjectsStateOrder() {
      if (patchedPsp) return true;
      try {
        const psp = findProjectsStateProvider();
        if (!psp || typeof psp.getState !== 'function') return false;
        const rawOrig = psp.getState.__agyKitOrigGetState || psp.getState;
        let lastRaw = null;
        let lastReordered = null;
        function wrappedGetState() {
          const raw = rawOrig.call(psp);
          if (!Array.isArray(raw) || raw.length <= 1) return raw;
          if (raw === lastRaw) return lastReordered;
          const idx = raw.findIndex((entry) => entry?.project?.id === 'outside-of-project');
          if (idx === -1 || idx === raw.length - 1) {
            lastRaw = raw;
            lastReordered = raw;
            return raw;
          }
          const next = raw.slice();
          const [outside] = next.splice(idx, 1);
          next.push(outside);
          lastRaw = raw;
          lastReordered = next;
          return next;
        }
        wrappedGetState.__agyKitOrigGetState = rawOrig;
        psp.getState = wrappedGetState;
        patchedPsp = psp;
        origPspGetState = rawOrig;
        window.__agyKitOutsideProjectOrderPatched = true;
        window.__agyKitGetProjectsOrder = () => {
          try {
            return (patchedPsp?.getState?.() || []).map((e) => e?.project?.id).filter(Boolean);
          } catch {
            return null;
          }
        };
        return true;
      } catch {
        return false;
      }
    }

    function findFeatureConfigProvider() {
      const seeds = [
        document.querySelector('[data-testid="project-header"]'),
        document.querySelector('[data-testid="conversation-row-sidebar"]'),
        document.querySelector('[data-testid="new-conversation-button"]'),
        document.getElementById('root'),
      ].filter(Boolean);

      const isFeatureProvider = (val) => {
        if (!val || typeof val !== 'object' || typeof val.get !== 'function') return false;
        if (!(val.getCache instanceof Map)) return false;
        try {
          const cms = val.get('contextMenuSystem');
          return Boolean(cms && typeof cms === 'object' && 'useNativeMenu' in cms);
        } catch {
          return false;
        }
      };

      for (const el of seeds) {
        const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$') || k.startsWith('__reactContainer$'));
        if (!fk) continue;
        let fib = el[fk];
        for (let i = 0; i < 400 && fib; i++, fib = fib.return) {
          const pv = fib.memoizedProps?.value;
          if (isFeatureProvider(pv)) return pv;
        }
      }

      const rootEl = document.getElementById('root') || document.body?.firstElementChild;
      if (!rootEl) return null;
      const seen = new Set();
      const queue = [];
      for (const k of Object.keys(rootEl)) {
        if (k.startsWith('__reactFiber$') || k.startsWith('__reactContainer$')) {
          queue.push(rootEl[k]);
        }
      }
      let steps = 0;
      while (queue.length > 0 && steps < 5000) {
        const node = queue.shift();
        steps++;
        if (!node || typeof node !== 'object' || seen.has(node)) continue;
        seen.add(node);
        const pv = node.memoizedProps?.value;
        if (isFeatureProvider(pv)) return pv;
        if (node.child) queue.push(node.child);
        if (node.sibling) queue.push(node.sibling);
      }
      return null;
    }

    let patchedFeatureProto = null;
    let origProtoFeatureGet = null;
    const domCmsCache = new WeakMap();
    let lastDomCtxThemed = null;

    function forceRefreshContextMenuFibers(wantBaseUi) {
      const targets = document.querySelectorAll(
        '[data-testid="project-header"], [data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"], [data-testid="plugin-sidebar-sortable-item"]'
      );
      const visitedFibers = new Set();
      let refreshed = 0;
      for (const el of targets) {
        const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
        if (!fk) continue;
        let fib = el[fk];
        let knownMode = false;
        let isBaseUi = false;
        for (let i = 0; i < 25 && fib; i++, fib = fib.return) {
          const oc = fib.memoizedProps?.onContextMenu;
          if (!knownMode && oc) {
            const s = String(oc);
            if (s.includes('preventBaseUIHandler') || s.includes('baseUIHandlerPrevented')) {
              knownMode = true;
              isBaseUi = true;
            } else if (s.includes('currentTarget') || s.includes('trb(')) {
              knownMode = true;
              isBaseUi = false;
            }
          }
          if (typeof fib.type === 'function' && String(fib.type).includes('contextMenuSystem')) {
            if (visitedFibers.has(fib)) break;
            visitedFibers.add(fib);
            if (knownMode && isBaseUi === wantBaseUi) break;
            let h = fib.memoizedState;
            for (let idx = 0; idx < 15 && h; idx++, h = h.next) {
              if (Array.isArray(h.memoizedState) && h.memoizedState.length === 0 && typeof h.queue?.dispatch === 'function') {
                try {
                  h.queue.dispatch([]);
                  refreshed++;
                } catch {}
                break;
              }
            }
            break;
          }
        }
      }
      return refreshed;
    }

    function patchDomContextMenu() {
      const themed = (document.documentElement?.getAttribute('data-agy-theme') || 'off') !== 'off';
      if (!patchedFeatureProto) {
        try {
          const pv = findFeatureConfigProvider();
          if (!pv || typeof pv.get !== 'function') return false;
          const proto = Object.getPrototypeOf(pv);
          if (!proto || typeof proto.get !== 'function') return false;
          const rawGet = proto.get.__agyKitOrigFeatureGet || proto.get;
          function wrappedProtoGet(name) {
            const res = rawGet.call(this, name);
            if (
              name === 'contextMenuSystem' &&
              (document.documentElement?.getAttribute('data-agy-theme') || 'off') !== 'off' &&
              res && typeof res === 'object' && res.enabled && res.useNativeMenu
            ) {
              let mapped = domCmsCache.get(res);
              if (!mapped) {
                mapped = { ...res, useNativeMenu: false };
                domCmsCache.set(res, mapped);
              }
              return mapped;
            }
            return res;
          }
          wrappedProtoGet.__agyKitOrigFeatureGet = rawGet;
          proto.get = wrappedProtoGet;
          if (Object.prototype.hasOwnProperty.call(pv, 'get') && pv.get?.__agyKitOrigFeatureGet) {
            try { delete pv.get; } catch {}
          }
          patchedFeatureProto = proto;
          origProtoFeatureGet = rawGet;
          window.__agyKitDomContextMenuPatched = true;
        } catch {
          return false;
        }
      }
      if (lastDomCtxThemed !== themed) {
        lastDomCtxThemed = themed;
      }
      forceRefreshContextMenuFibers(themed);
      return true;
    }

    const DOCKED_PULSE_TID = 'agy-docked-pulse-plugin-item';
    const DOCKED_PLUGINS_MGR_TID = 'agy-docked-plugins-manager-btn';
    const DEFAULT_PULSE_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 8.5h2.7l1.8-4.5 2.5 8 1.9-4.8 1.3 1.3h2.8"></path></svg>';
    const DEFAULT_PLUGINS_MGR_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M160-520q-17 0-28.5-11.5T120-560v-240q0-17 11.5-28.5T160-840h240q17 0 28.5 11.5T440-800v240q0 17-11.5 28.5T400-520H160Zm0 400q-17 0-28.5-11.5T120-160v-240q0-17 11.5-28.5T160-440h240q17 0 28.5 11.5T440-400v240q0 17-11.5 28.5T400-120H160Zm400-400q-17 0-28.5-11.5T520-560v-240q0-17 11.5-28.5T560-840h240q17 0 28.5 11.5T840-800v240q0 17-11.5 28.5T800-520H560Zm0 400q-17 0-28.5-11.5T520-160v-240q0-17 11.5-28.5T560-440h240q17 0 28.5 11.5T840-400v240q0 17-11.5 28.5T800-120H560Z"></path></svg>';
    let pulseAttrObs = null;
    let observedOrigPulse = null;

    function syncDockedPulseState(orig, docked) {
      if (!orig || !docked) return;
      const labelEl = docked.querySelector('.agy-docked-pulse-label');
      const verEl = docked.querySelector('.agy-docked-pulse-ver');
      const nextLabel = orig.querySelector('.ag-pulse-sidebar-nav-label')?.textContent?.trim() || 'agy 仪表盘';
      const nextVer = orig.querySelector('.ag-pulse-sidebar-nav-ver')?.textContent?.trim() || '';
      if (labelEl && labelEl.textContent !== nextLabel) labelEl.textContent = nextLabel;
      if (verEl) {
        if (verEl.textContent !== nextVer) verEl.textContent = nextVer;
        const shouldHide = !nextVer;
        if (verEl.hidden !== shouldHide) verEl.hidden = shouldHide;
      }
      const nextActive = orig.getAttribute('data-active');
      if (nextActive) {
        if (docked.getAttribute('data-active') !== nextActive) docked.setAttribute('data-active', nextActive);
      } else if (docked.hasAttribute('data-active')) {
        docked.removeAttribute('data-active');
      }
      const nextCurrent = orig.getAttribute('aria-current');
      if (nextCurrent) {
        if (docked.getAttribute('aria-current') !== nextCurrent) docked.setAttribute('aria-current', nextCurrent);
      } else if (docked.hasAttribute('aria-current')) {
        docked.removeAttribute('aria-current');
      }
    }

    function syncDockedPluginsSection() {
      const html = document.documentElement;
      const themed = (html?.getAttribute('data-agy-theme') || 'off') !== 'off';
      if (!themed) {
        document.querySelectorAll(\`[data-testid="\${DOCKED_PULSE_TID}"], [data-testid="\${DOCKED_PLUGINS_MGR_TID}"]\`).forEach((el) => el.remove());
        try { pulseAttrObs?.disconnect(); } catch {}
        pulseAttrObs = null;
        observedOrigPulse = null;
        if (html?.hasAttribute('data-agy-pulse-docked')) html.removeAttribute('data-agy-pulse-docked');
        return;
      }

      const pluginsSection = document.querySelector('[data-testid="plugins-section"]');
      const pluginsHeader = pluginsSection?.querySelector('[data-testid="plugins-section-header"]');
      const topPluginsBtn = document.querySelector('a[data-testid="plugins-button"]');
      const origPulse = document.querySelector('[data-testid="sidebar-nav-item-antigravity-pulse"]');

      if (pluginsHeader && topPluginsBtn) {
        const actionsWrap = pluginsHeader.children[1];
        if (actionsWrap) {
          let mgrBtn = actionsWrap.querySelector(\`[data-testid="\${DOCKED_PLUGINS_MGR_TID}"]\`);
          if (!mgrBtn) {
            mgrBtn = document.createElement('button');
            mgrBtn.type = 'button';
            mgrBtn.className = 'agy-docked-plugins-mgr-btn';
            mgrBtn.setAttribute('data-testid', DOCKED_PLUGINS_MGR_TID);
            mgrBtn.setAttribute('aria-label', '插件管理');
            mgrBtn.setAttribute('title', '插件管理');
            const srcSvg = topPluginsBtn.querySelector('svg');
            if (srcSvg) {
              const cloned = srcSvg.cloneNode(true);
              cloned.setAttribute('width', '15');
              cloned.setAttribute('height', '15');
              mgrBtn.appendChild(cloned);
            } else {
              mgrBtn.innerHTML = DEFAULT_PLUGINS_MGR_SVG;
            }
            mgrBtn.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              document.querySelector('a[data-testid="plugins-button"]')?.click();
            });
            actionsWrap.appendChild(mgrBtn);
          }
        }
      } else {
        document.querySelectorAll(\`[data-testid="\${DOCKED_PLUGINS_MGR_TID}"]\`).forEach((el) => el.remove());
      }

      if (pluginsSection && pluginsHeader && origPulse) {
        let docked = pluginsSection.querySelector(\`[data-testid="\${DOCKED_PULSE_TID}"]\`);
        if (!docked) {
          docked = document.createElement('div');
          docked.className = 'agy-docked-pulse-item';
          docked.setAttribute('data-testid', DOCKED_PULSE_TID);
          docked.setAttribute('tabindex', '0');
          docked.setAttribute('translate', 'no');

          const iconWrap = document.createElement('span');
          iconWrap.className = 'agy-docked-pulse-icon';
          const origSvg = origPulse.querySelector('svg');
          if (origSvg) {
            const cloned = origSvg.cloneNode(true);
            cloned.removeAttribute('class');
            iconWrap.appendChild(cloned);
          } else {
            iconWrap.innerHTML = DEFAULT_PULSE_SVG;
          }

          const labelEl = document.createElement('span');
          labelEl.className = 'agy-docked-pulse-label';
          const verEl = document.createElement('span');
          verEl.className = 'agy-docked-pulse-ver';

          docked.appendChild(iconWrap);
          docked.appendChild(labelEl);
          docked.appendChild(verEl);

          const triggerOrigPulse = (e) => {
            e.preventDefault();
            e.stopPropagation();
            document.querySelector('[data-testid="sidebar-nav-item-antigravity-pulse"]')?.click();
          };
          docked.addEventListener('click', triggerOrigPulse);
          docked.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') triggerOrigPulse(e);
          });
        }
        if (docked.previousElementSibling !== pluginsHeader) {
          pluginsHeader.insertAdjacentElement('afterend', docked);
        }
        syncDockedPulseState(origPulse, docked);
        if (observedOrigPulse !== origPulse) {
          try { pulseAttrObs?.disconnect(); } catch {}
          pulseAttrObs = new MutationObserver(() => {
            const curOrig = document.querySelector('[data-testid="sidebar-nav-item-antigravity-pulse"]');
            const curDocked = document.querySelector(\`[data-testid="\${DOCKED_PULSE_TID}"]\`);
            if (curOrig && curDocked) syncDockedPulseState(curOrig, curDocked);
          });
          pulseAttrObs.observe(origPulse, {
            attributes: true,
            attributeFilter: ['data-active', 'aria-current'],
            childList: true,
            subtree: true,
            characterData: true,
          });
          observedOrigPulse = origPulse;
        }
        if (html.getAttribute('data-agy-pulse-docked') !== '1') {
          html.setAttribute('data-agy-pulse-docked', '1');
        }
      } else {
        if (html?.hasAttribute('data-agy-pulse-docked')) html.removeAttribute('data-agy-pulse-docked');
        try { pulseAttrObs?.disconnect(); } catch {}
        pulseAttrObs = null;
        observedOrigPulse = null;
        document.querySelectorAll(\`[data-testid="\${DOCKED_PULSE_TID}"]\`).forEach((el) => el.remove());
      }
    }

    const PROJECT_ICONS_STORAGE_KEY = 'agy-project-icons:v1';
    const PROJECT_ICON_POPOVER_ID = 'agy-project-icon-popover';
    const CHANGE_ICON_ITEM_TID = 'agy-change-project-icon-item';
    const CLEAN_FINDER_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" data-agy-clean-finder="1" class="agy-clean-finder-svg shrink-0"><path d="M13 19H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v3.5"/><path d="M16 17h6"/><path d="m19 14 3 3-3 3"/></svg>';
    const CHANGE_ICON_MENU_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="shrink-0"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-4.5-4.5a1.5 1.5 0 0 0-2.1 0L7 18"/></svg>';
    const DEFAULT_FOLDER_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M170-180q-29.15 0-50.08-20.92Q100-221.85 100-251v-458q0-29.15 20.92-50.08Q141.85-780 170-780h239.23l60 60H790q29.15 0 50.08 20.92Q860-678.15 860-649v398q0 29.15-20.92 50.08Q818.15-180 790-180H170Zm0-60h620q4.62 0 8.46-3.85 3.85-3.84 3.85-8.46v-398q0-4.62-3.85-8.46-3.84-3.85-8.46-3.85H444.15l-60-60H170q-4.62 0-8.46 3.85-3.85 3.84-3.85 8.46v458q0 4.62 3.85 8.46 3.84 3.85 8.46 3.85Z"/></svg>';
    const PROJECT_ICON_PRESETS = [
      { id: 'relay', label: '中继', bg: '#10B981', path: '<rect x="7" y="9" width="10" height="8" rx="2.5"/><path d="M12 6v3M9.5 13h.01M14.5 13h.01M5 13h2M17 13h2"/>' },
      { id: 'headphones', label: '听说', bg: '#8B5CF6', path: '<path d="M5 15v-3a7 7 0 0 1 14 0v3"/><rect x="4" y="14" width="3" height="5" rx="1.5"/><rect x="17" y="14" width="3" height="5" rx="1.5"/>' },
      { id: 'globe', label: '全球', bg: '#0EA5E9', path: '<circle cx="12" cy="12" r="7"/><path d="M5 12h14M12 5a10 10 0 0 1 0 14M12 5a10 10 0 0 0 0 14"/>' },
      { id: 'book', label: '题库', bg: '#F59E0B', path: '<path d="M6 6.5A2.5 2.5 0 0 1 8.5 4H18v15H8.5A2.5 2.5 0 0 0 6 21.5V6.5Z"/><path d="M6 17h12"/>' },
      { id: 'code', label: '代码', bg: '#3B82F6', path: '<path d="m9 8-4 4 4 4M15 8l4 4-4 4"/>' },
      { id: 'terminal', label: '终端', bg: '#14B8A6', path: '<path d="m6 9 4 3-4 3M12 15h6"/>' },
      { id: 'rocket', label: '启动', bg: '#EF4444', path: '<path d="M12 4c3.5 2.5 4.5 6.5 3.5 10l-3.5 3-3.5-3C7.5 10.5 8.5 6.5 12 4Z"/><path d="M12 17v3"/>' },
      { id: 'sparkles', label: '灵感', bg: '#EC4899', path: '<path d="M12 5l1.6 4.4L18 11l-4.4 1.6L12 17l-1.6-4.4L6 11l4.4-1.6L12 5Z"/>' },
      { id: 'bolt', label: '闪电', bg: '#EAB308', path: '<path d="M13 4 7 13h5l-1 7 6-9h-5l1-7Z"/>' },
      { id: 'layers', label: '架构', bg: '#6366F1', path: '<path d="m12 5 7 4-7 4-7-4 7-4Z"/><path d="m5 13 7 4 7-4"/>' },
      { id: 'grad', label: '学习', bg: '#22C55E', path: '<path d="m4 10 8-4 8 4-8 4-8-4Z"/><path d="M7 12v4c0 1.5 2.2 2.5 5 2.5s5-1 5-2.5v-4"/>' },
      { id: 'heart', label: '收藏', bg: '#F43F5E', path: '<path d="M12 19s-6.5-4.2-6.5-9A3.5 3.5 0 0 1 12 7.6 3.5 3.5 0 0 1 18.5 10c0 4.8-6.5 9-6.5 9Z"/>' },
    ];

    function buildPresetBadgeSvg(preset) {
      return '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" style="display:block;flex-shrink:0;">' +
        '<rect x="1" y="1" width="22" height="22" rx="6" fill="' + preset.bg + '"/>' +
        '<g fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + preset.path + '</g>' +
        '</svg>';
    }

    function loadProjectIcons() {
      try {
        const raw = localStorage.getItem(PROJECT_ICONS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
        }
        const legacy = localStorage.getItem('ag-pulse-custom-project-icons:v1');
        if (legacy) {
          const parsedLegacy = JSON.parse(legacy);
          if (parsedLegacy && typeof parsedLegacy === 'object' && !Array.isArray(parsedLegacy)) {
            localStorage.setItem(PROJECT_ICONS_STORAGE_KEY, JSON.stringify(parsedLegacy));
            return parsedLegacy;
          }
        }
      } catch {}
      return {};
    }

    function saveProjectIcons(map) {
      try {
        localStorage.setItem(PROJECT_ICONS_STORAGE_KEY, JSON.stringify(map || {}));
        return true;
      } catch {
        return false;
      }
    }

    let lastContextProject = null;
    function resolveProjectHeaderFromTarget(target) {
      if (!(target instanceof Element)) return null;
      const direct = target.closest('[data-testid="project-header"]');
      if (direct) return direct;
      const wrap = target.closest('[class*="group/header"], [data-testid="project-section"]');
      if (wrap) return wrap.querySelector('[data-testid="project-header"]');
      return null;
    }
    function recordProjectContextTarget(e) {
      const hdr = resolveProjectHeaderFromTarget(e.target);
      if (hdr) {
        const label = (hdr.getAttribute('data-project-label') || hdr.textContent || '').trim();
        if (label) {
          lastContextProject = { label, headerEl: hdr, ts: Date.now() };
        }
      }
    }
    document.addEventListener('contextmenu', recordProjectContextTarget, true);
    document.addEventListener('pointerdown', recordProjectContextTarget, true);

    function syncProjectCustomIcons() {
      const icons = loadProjectIcons();
      const headers = document.querySelectorAll('[data-testid="project-header"]');
      for (const hdr of headers) {
        const label = (hdr.getAttribute('data-project-label') || hdr.textContent || '').trim();
        const iconBox = hdr.querySelector('[data-testid="project-header-icon"]');
        if (!iconBox) continue;
        const entry = label ? icons[label] : null;
        if (!entry || !entry.type || !entry.value) {
          if (iconBox.hasAttribute('data-agy-has-custom-icon')) iconBox.removeAttribute('data-agy-has-custom-icon');
          iconBox.querySelector('.agy-custom-proj-icon')?.remove();
          continue;
        }
        const sig = String(entry.type) + ':' + String(entry.value).slice(0, 64) + ':' + String(entry.value).length;
        if (iconBox.getAttribute('data-agy-has-custom-icon') !== '1') {
          iconBox.setAttribute('data-agy-has-custom-icon', '1');
        }
        let customEl = iconBox.querySelector('.agy-custom-proj-icon');
        if (customEl && customEl.getAttribute('data-agy-custom-icon-sig') === sig) continue;
        if (!customEl) {
          customEl = document.createElement('span');
          customEl.className = 'agy-custom-proj-icon';
          iconBox.appendChild(customEl);
        }
        customEl.setAttribute('data-agy-custom-icon-sig', sig);
        customEl.innerHTML = '';
        if (entry.type === 'image') {
          const img = document.createElement('img');
          img.className = 'agy-custom-proj-icon-img';
          img.src = entry.value;
          img.alt = '';
          customEl.appendChild(img);
        } else if (entry.type === 'preset') {
          const preset = PROJECT_ICON_PRESETS.find((p) => p.id === entry.value) || PROJECT_ICON_PRESETS[0];
          customEl.innerHTML = buildPresetBadgeSvg(preset);
        } else if (entry.type === 'emoji') {
          const em = document.createElement('span');
          em.className = 'agy-custom-proj-icon-emoji';
          em.textContent = String(entry.value).slice(0, 4);
          customEl.appendChild(em);
        }
      }
    }

    let activePopoverCleanup = null;
    function closeProjectIconPopover() {
      try { activePopoverCleanup?.(); } catch {}
      activePopoverCleanup = null;
      document.getElementById(PROJECT_ICON_POPOVER_ID)?.remove();
    }

    function renderIconPreviewHtml(entry) {
      if (!entry || !entry.type || !entry.value) return DEFAULT_FOLDER_SVG;
      if (entry.type === 'image') {
        const safeSrc = String(entry.value).replace(/"/g, '&quot;');
        return '<img src="' + safeSrc + '" alt="" style="width:20px;height:20px;object-fit:cover;border-radius:5px;display:block;">';
      }
      if (entry.type === 'preset') {
        const preset = PROJECT_ICON_PRESETS.find((p) => p.id === entry.value) || PROJECT_ICON_PRESETS[0];
        return '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" style="display:block;"><rect x="1" y="1" width="22" height="22" rx="6" fill="' + preset.bg + '"/><g fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + preset.path + '</g></svg>';
      }
      const div = document.createElement('span');
      div.textContent = String(entry.value).slice(0, 4);
      return '<span style="font-size:16px;line-height:20px;">' + div.innerHTML + '</span>';
    }

    function openProjectIconPopover(projectLabel, anchorEl) {
      closeProjectIconPopover();
      if (!projectLabel) return;

      const pop = document.createElement('div');
      pop.id = PROJECT_ICON_POPOVER_ID;
      pop.setAttribute('data-agy-i18n-ignore', 'true');
      pop.setAttribute('translate', 'no');

      const icons = loadProjectIcons();
      const curEntry = icons[projectLabel] || null;

      pop.innerHTML =
        '<div class="agy-pip-head">' +
          '<span class="agy-pip-preview">' + renderIconPreviewHtml(curEntry) + '</span>' +
          '<div class="agy-pip-titles">' +
            '<div class="agy-pip-title">更改项目图标</div>' +
            '<div class="agy-pip-sub"></div>' +
          '</div>' +
          '<button type="button" class="agy-pip-close" aria-label="关闭">✕</button>' +
        '</div>' +
        '<div class="agy-pip-upload-row">' +
          '<button type="button" class="agy-pip-upload-btn">' + CHANGE_ICON_MENU_SVG + '<span>上传本地图片 / SVG</span></button>' +
          '<input type="file" class="agy-pip-file-input" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.png,.jpg,.jpeg,.webp,.gif,.svg" hidden>' +
        '</div>' +
        '<div class="agy-pip-presets-label">精选徽章</div>' +
        '<div class="agy-pip-presets"></div>' +
        '<div class="agy-pip-emoji-row">' +
          '<input type="text" class="agy-pip-emoji-input" maxlength="4" placeholder="输入 Emoji 或单字">' +
          '<button type="button" class="agy-pip-emoji-btn">应用</button>' +
        '</div>' +
        '<div class="agy-pip-foot">' +
          '<span class="agy-pip-status"></span>' +
          '<button type="button" class="agy-pip-reset-btn">恢复默认文件夹</button>' +
        '</div>';

      pop.querySelector('.agy-pip-sub').textContent = projectLabel;
      const previewEl = pop.querySelector('.agy-pip-preview');
      const statusEl = pop.querySelector('.agy-pip-status');
      const presetsGrid = pop.querySelector('.agy-pip-presets');
      const emojiInput = pop.querySelector('.agy-pip-emoji-input');
      const fileInput = pop.querySelector('.agy-pip-file-input');

      if (curEntry?.type === 'emoji') emojiInput.value = curEntry.value;

      function updatePresetActive(activeId) {
        presetsGrid.querySelectorAll('.agy-pip-preset').forEach((btn) => {
          btn.classList.toggle('is-active', btn.getAttribute('data-preset-id') === activeId);
        });
      }

      function applyEntry(entry, msg) {
        const nextMap = loadProjectIcons();
        if (!entry) {
          delete nextMap[projectLabel];
        } else {
          nextMap[projectLabel] = entry;
        }
        saveProjectIcons(nextMap);
        syncProjectCustomIcons();
        previewEl.innerHTML = renderIconPreviewHtml(entry);
        updatePresetActive(entry?.type === 'preset' ? entry.value : '');
        statusEl.textContent = msg || '已更新';
      }

      for (const preset of PROJECT_ICON_PRESETS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'agy-pip-preset' + (curEntry?.type === 'preset' && curEntry.value === preset.id ? ' is-active' : '');
        btn.setAttribute('data-preset-id', preset.id);
        btn.setAttribute('title', preset.label);
        btn.innerHTML = buildPresetBadgeSvg(preset);
        btn.addEventListener('click', () => applyEntry({ type: 'preset', value: preset.id }, '已应用「' + preset.label + '」'));
        presetsGrid.appendChild(btn);
      }

      pop.querySelector('.agy-pip-close').addEventListener('click', closeProjectIconPopover);
      pop.querySelector('.agy-pip-upload-btn').addEventListener('click', () => fileInput.click());

      fileInput.addEventListener('change', () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        const isSvg = file.type === 'image/svg+xml' || /\\.svg$/i.test(file.name);
        if (isSvg) {
          const reader = new FileReader();
          reader.onload = () => {
            try {
              const rawSvg = String(reader.result || '');
              const cleanSvg = rawSvg
                .replace(/<script[\\s\\S]*?<\\/script>/gi, '')
                .replace(/\\son\\w+\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s>]+)/gi, '')
                .replace(/javascript:/gi, '');
              const encoded = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(cleanSvg)));
              applyEntry({ type: 'image', value: encoded }, 'SVG 图标已应用');
            } catch {
              statusEl.textContent = 'SVG 解析失败';
            }
          };
          reader.readAsText(file);
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            try {
              const size = 96;
              const canvas = document.createElement('canvas');
              canvas.width = size;
              canvas.height = size;
              const ctx = canvas.getContext('2d');
              const minSide = Math.min(img.width, img.height) || 1;
              const sx = Math.max(0, (img.width - minSide) / 2);
              const sy = Math.max(0, (img.height - minSide) / 2);
              ctx.clearRect(0, 0, size, size);
              ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
              let dataUrl = canvas.toDataURL('image/png');
              if (dataUrl.length > 60000) dataUrl = canvas.toDataURL('image/webp', 0.88);
              applyEntry({ type: 'image', value: dataUrl }, '图片图标已应用');
            } catch {
              statusEl.textContent = '图片处理失败';
            }
          };
          img.onerror = () => { statusEl.textContent = '无法读取该图片'; };
          img.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
      });

      const applyEmoji = () => {
        const val = emojiInput.value.trim();
        if (!val) return;
        applyEntry({ type: 'emoji', value: val }, '字符图标已应用');
      };
      pop.querySelector('.agy-pip-emoji-btn').addEventListener('click', applyEmoji);
      emojiInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          applyEmoji();
        }
      });
      pop.querySelector('.agy-pip-reset-btn').addEventListener('click', () => {
        emojiInput.value = '';
        applyEntry(null, '已恢复默认图标');
      });

      document.body.appendChild(pop);

      const anchorRect = anchorEl?.isConnected ? anchorEl.getBoundingClientRect() : { right: 248, top: 240, bottom: 270 };
      const popRect = pop.getBoundingClientRect();
      const popW = popRect.width || 276;
      const popH = popRect.height || 310;
      const left = Math.min(Math.max(12, anchorRect.right + 10), Math.max(12, window.innerWidth - popW - 12));
      const top = Math.min(Math.max(12, anchorRect.top - 12), Math.max(12, window.innerHeight - popH - 12));
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';

      const onDocPointerDown = (ev) => {
        if (pop.contains(ev.target)) return;
        closeProjectIconPopover();
      };
      const onDocKeyDown = (ev) => {
        if (ev.key === 'Escape') closeProjectIconPopover();
      };
      const timer = setTimeout(() => {
        document.addEventListener('pointerdown', onDocPointerDown, true);
        document.addEventListener('keydown', onDocKeyDown, true);
      }, 0);
      activePopoverCleanup = () => {
        clearTimeout(timer);
        document.removeEventListener('pointerdown', onDocPointerDown, true);
        document.removeEventListener('keydown', onDocKeyDown, true);
      };
    }

    function enhanceContextMenus() {
      const themed = (document.documentElement?.getAttribute('data-agy-theme') || 'off') !== 'off';
      if (!themed) {
        document.querySelectorAll('.agy-clean-finder-svg, [data-testid="' + CHANGE_ICON_ITEM_TID + '"]').forEach((el) => el.remove());
        closeProjectIconPopover();
        return;
      }
      const menus = document.querySelectorAll('[data-testid="context-menu-popup"], [role="menu"]');
      for (const menu of menus) {
        const finderSvgs = menu.querySelectorAll('svg[aria-label="Finder"]');
        for (const fSvg of finderSvgs) {
          const wrap = fSvg.parentElement;
          if (wrap && !wrap.querySelector('.agy-clean-finder-svg')) {
            fSvg.insertAdjacentHTML('afterend', CLEAN_FINDER_SVG);
          }
        }
        const revealItem = menu.querySelector('[data-testid="group-header-reveal-item"]');
        const settingsItem = menu.querySelector('[data-testid="group-header-settings-item"]');
        const deleteItem = menu.querySelector('[data-testid="group-header-delete-item"]');
        if ((revealItem || settingsItem || deleteItem) && !menu.querySelector('[data-testid="' + CHANGE_ICON_ITEM_TID + '"]')) {
          const item = document.createElement('div');
          item.setAttribute('role', 'menuitem');
          item.setAttribute('tabindex', '-1');
          item.setAttribute('data-testid', CHANGE_ICON_ITEM_TID);
          item.className = 'agy-overlay-item w-full px-2 py-1 text-left text-compact cursor-pointer outline-none no-focus-ring transition-colors select-none flex items-center gap-1.5 rounded-md';
          item.innerHTML = '<span class="shrink-0 flex items-center">' + CHANGE_ICON_MENU_SVG + '</span><span>更改项目图标…</span>';
          const openPicker = (e) => {
            e.preventDefault();
            e.stopPropagation();
            const targetProj = lastContextProject?.headerEl?.isConnected
              ? lastContextProject
              : (() => {
                  const first = document.querySelector('[data-testid="project-header"]');
                  return first ? { label: (first.getAttribute('data-project-label') || first.textContent || '').trim(), headerEl: first } : null;
                })();
            const escEv = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true });
            (document.activeElement || document.body).dispatchEvent(escEv);
            window.dispatchEvent(escEv);
            if (targetProj?.label) {
              requestAnimationFrame(() => openProjectIconPopover(targetProj.label, targetProj.headerEl));
            }
          };
          item.addEventListener('click', openPicker);
          item.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') openPicker(e);
          });
          if (revealItem && revealItem.parentElement === menu) {
            menu.insertBefore(item, revealItem);
          } else if (settingsItem && settingsItem.parentElement === menu) {
            settingsItem.insertAdjacentElement('afterend', item);
          } else if (deleteItem && deleteItem.parentElement === menu) {
            menu.insertBefore(item, deleteItem);
          } else {
            menu.appendChild(item);
          }
        }
      }
    }

    const AUTO_BADGE_TID = 'agy-auto-count-badge';
    function syncAutomationsButtonBadge() {
      const themed = (document.documentElement?.getAttribute('data-agy-theme') || 'off') !== 'off';
      if (!themed) {
        document.querySelectorAll('[data-testid="' + AUTO_BADGE_TID + '"]').forEach((el) => el.remove());
        return;
      }
      const btn = document.querySelector('button[data-testid="automations-button"]');
      if (!btn) return;
      const sidecarCount = document.querySelectorAll('[data-testid="sidecar-workspace-overlay"]').length;
      const existing = btn.querySelector('[data-testid="' + AUTO_BADGE_TID + '"]');
      if (sidecarCount <= 0) {
        existing?.remove();
        return;
      }
      const nextText = String(sidecarCount);
      if (existing) {
        if (existing.textContent !== nextText) existing.textContent = nextText;
        return;
      }
      const badge = document.createElement('span');
      badge.className = 'agy-auto-count-badge';
      badge.setAttribute('data-testid', AUTO_BADGE_TID);
      badge.setAttribute('translate', 'no');
      badge.textContent = nextText;
      btn.appendChild(badge);
    }

    function triggerToggleAuxPane() {
      try {
        const svc = findCommandsService();
        if (svc && typeof svc.executeCommand === 'function') {
          svc.executeCommand('toggleAuxPane');
          return true;
        }
      } catch {}
      try {
        const target = document.activeElement && document.activeElement !== document.body
          ? document.activeElement
          : document.body;
        const ev = new KeyboardEvent('keydown', {
          key: 'b',
          code: 'KeyB',
          keyCode: 66,
          which: 66,
          metaKey: true,
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        });
        target?.dispatchEvent(ev);
        window.dispatchEvent(ev);
      } catch {}
      return false;
    }

    const EFFORT_FLOW_RATES = {
      default: { minimal: 0.5, low: 0.75, medium: 1.6, high: 3.2, xhigh: 5.6 },
      edgerunners: { minimal: 0.35, low: 0.5, medium: 1.0, high: 1.88, xhigh: 3.2 },
    };

    function resolveEffortTier(track, bigEl) {
      const raw = (bigEl?.getAttribute('data-eff-lbl') || bigEl?.textContent || '').trim();
      if (/^(minimal|min|极低)$/i.test(raw)) return 'minimal';
      if (/^(low|低)$/i.test(raw)) return 'low';
      if (/^(medium|med|中)$/i.test(raw)) return 'medium';
      if (/^(high|高)$/i.test(raw)) return 'high';
      if (/^(x-?high|ex\s*high|extra\s*high|max|ultra|超高|极高|极限)$/i.test(raw)) return 'xhigh';
      const r = Number.parseFloat(track.style.getPropertyValue('--amp-r'));
      if (Number.isFinite(r)) {
        const dots = track.querySelectorAll('.amp-cx-pill-dot').length;
        if (r <= 0.15) return 'low';
        if (r <= 0.55) return 'medium';
        if (r <= 0.85) return 'high';
        return dots >= 4 ? 'xhigh' : 'high';
      }
      return 'medium';
    }

    let effortRetryRaf = 0;
    function syncEffortFlowSpeed(allowRetry = true) {
      try {
        const theme = document.documentElement.getAttribute('data-agy-theme') || 'google';
        const table = theme === 'edgerunners' ? EFFORT_FLOW_RATES.edgerunners : EFFORT_FLOW_RATES.default;
        const tracks = document.querySelectorAll('#agy-model-picker .amp-cx-pill-track, .amp-effort-box .amp-cx-pill-track');
        let needRetry = false;
        tracks.forEach((track) => {
          const bigEl =
            track.previousElementSibling?.querySelector('.amp-cx-big') ||
            track.parentElement?.querySelector('.amp-cx-big');
          const tier = resolveEffortTier(track, bigEl);
          const rate = table[tier] ?? table.medium;
          if (track.getAttribute('data-agy-effort-tier') !== tier) {
            track.setAttribute('data-agy-effort-tier', tier);
          }
          const rateStr = String(rate);
          if (track.style.getPropertyValue('--agy-effort-rate') !== rateStr) {
            track.style.setProperty('--agy-effort-rate', rateStr);
          }
          const anims = typeof track.getAnimations === 'function'
            ? track.getAnimations({ subtree: true })
            : [];
          const sliderAnims = anims.filter(
            (a) => typeof a?.animationName === 'string' && a.animationName.startsWith('agy-slider-')
          );
          if (sliderAnims.length === 0) {
            needRetry = true;
            return;
          }
          for (const anim of sliderAnims) {
            if (anim.__agyTargetRate !== rate || Math.abs(anim.playbackRate - rate) > 0.01) {
              anim.__agyTargetRate = rate;
              if (typeof anim.updatePlaybackRate === 'function') {
                anim.updatePlaybackRate(rate);
              } else {
                anim.playbackRate = rate;
              }
            }
          }
        });
        if (
          needRetry &&
          allowRetry &&
          !effortRetryRaf &&
          document.documentElement.getAttribute('data-agy-motion') !== 'off'
        ) {
          effortRetryRaf = requestAnimationFrame(() => {
            effortRetryRaf = 0;
            syncEffortFlowSpeed(false);
          });
        }
      } catch {}
    }

    const MP_MODEL_EFFORTS_STORE = 'agy-mp-model-efforts:v1';
    const MP_EFFORT_CACHE_STORE = 'agy-mp-effort-cache:v5';
    const MP_LAST_ORCH_STORE = 'agy-mp-last-orch-sub:v1';
    const EFFORT_ORDER = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
    const EFFORT_UI_LABELS = {
      minimal: 'Minimal',
      low: 'Low',
      medium: 'Medium',
      high: 'High',
      xhigh: 'Extra High',
      max: 'Max',
    };
    const EFFORT_SHORT_LABELS = {
      minimal: 'Min',
      low: 'Low',
      medium: 'Med',
      high: 'High',
      xhigh: 'Ex High',
      max: 'Max',
    };

    function canonicalEffortKey(raw) {
      const s = String(raw || '').trim().toLowerCase().replace(/[\\s_-]+/g, '');
      if (s === 'minimal' || s === 'min' || s === 'off' || s === 'none' || s === '极低' || s === '极简') return 'minimal';
      if (s === 'low' || s === '低') return 'low';
      if (s === 'medium' || s === 'med' || s === '中') return 'medium';
      if (s === 'high' || s === '高') return 'high';
      if (s === 'xhigh' || s === 'exhigh' || s === 'extrahigh' || s === 'ultra' || s === '超高' || s === '极高') return 'xhigh';
      if (s === 'max' || s === 'maximum' || s === '极限') return 'max';
      return s;
    }

    function effortDisplayLabel(raw) {
      const k = canonicalEffortKey(raw);
      return EFFORT_UI_LABELS[k] || String(raw || '').trim();
    }

    function effortShortLabel(raw) {
      const k = canonicalEffortKey(raw);
      return EFFORT_SHORT_LABELS[k] || String(raw || '').trim();
    }

    function matchBestEffortIndex(tiers, desiredRaw) {
      if (!Array.isArray(tiers) || !tiers.length) return -1;
      const wantKey = canonicalEffortKey(desiredRaw);
      if (wantKey) {
        const exact = tiers.findIndex((t) => t.key === wantKey);
        if (exact >= 0) return exact;
        const wantRank = EFFORT_ORDER.indexOf(wantKey);
        if (wantRank >= 0) {
          let bestIdx = 0;
          let bestDist = Infinity;
          for (let i = 0; i < tiers.length; i++) {
            const r = EFFORT_ORDER.indexOf(tiers[i].key);
            const dist = r >= 0 ? Math.abs(r - wantRank) : 99;
            if (dist < bestDist) {
              bestDist = dist;
              bestIdx = i;
            }
          }
          return bestIdx;
        }
      }
      const medIdx = tiers.findIndex((t) => t.key === 'medium');
      return medIdx >= 0 ? medIdx : Math.floor(tiers.length / 2);
    }

    function parseHostModelOptionLabel(label) {
      const clean = String(label || '').replace(/\\s+/g, ' ').trim();
      const closeIdx = clean.lastIndexOf(')');
      const openIdx = closeIdx > 0 ? clean.lastIndexOf('(', closeIdx) : -1;
      if (openIdx > 0 && closeIdx === clean.length - 1) {
        const baseName = clean.slice(0, openIdx).trim();
        const inner = clean.slice(openIdx + 1, closeIdx).trim();
        const effKey = canonicalEffortKey(inner);
        if (EFFORT_UI_LABELS[effKey]) {
          return { baseName, baseLower: baseName.toLowerCase(), effortKey: effKey };
        }
        return { baseName, baseLower: baseName.toLowerCase(), effortKey: '', variantTag: inner };
      }
      return { baseName: clean, baseLower: clean.toLowerCase(), effortKey: '' };
    }

    function loadSavedModelEfforts() {
      try {
        const raw = localStorage.getItem(MP_MODEL_EFFORTS_STORE);
        const obj = raw ? JSON.parse(raw) : null;
        return obj && typeof obj === 'object' ? obj : {};
      } catch {
        return {};
      }
    }

    function saveModelEffortPref(key, val) {
      if (!key || !val) return;
      try {
        const cur = loadSavedModelEfforts();
        if (cur[key] === val) return;
        cur[key] = val;
        localStorage.setItem(MP_MODEL_EFFORTS_STORE, JSON.stringify(cur));
      } catch {}
    }

    function detectToneForPicker(name) {
      const s = String(name || '');
      if (/deepseek/i.test(s)) return 'deepseek';
      if (/neon/i.test(s)) return 'neon';
      if (/carbon/i.test(s)) return 'carbon';
      if (/argon/i.test(s)) return 'argon';
      if (/hydrogen/i.test(s)) return 'hydrogen';
      if (/flash/i.test(s)) return 'flash';
      if (/opus/i.test(s)) return 'opus';
      if (/sonnet|haiku|claude/i.test(s)) return 'sonnet';
      if (/gpt|\\bo[134]\\b/i.test(s)) return 'gpt';
      return 'neon';
    }

    function detectFamilyForPicker(name) {
      const s = String(name || '').trim();
      if (/^(?:Orchestrator\\b|调度模型|编排器|调度器)/i.test(s)) return 'orch';
      if (/\\bClaude\\b|Opus|Sonnet|Haiku/i.test(s)) return 'claude';
      if (/\\bGPT\\b|\\bo[134]\\b/i.test(s)) return 'gpt';
      return 'gemini';
    }

    function findBestModelSelectorHandle() {
      const picker = document.getElementById('agy-model-picker');
      const pRect = picker && picker.classList.contains('open') ? picker.getBoundingClientRect() : null;
      const triggers = Array.from(document.querySelectorAll('[data-testid="model-selector-trigger"], .agy-model-trigger'));
      let bestBtn = null;
      let bestScore = Infinity;
      for (const btn of triggers) {
        if (!btn.isConnected) continue;
        const r = btn.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        const score = pRect
          ? Math.hypot((r.left + r.width * 0.5) - (pRect.left + pRect.width * 0.5), (r.top + r.height * 0.5) - pRect.bottom)
          : 0;
        if (score < bestScore) {
          bestScore = score;
          bestBtn = btn;
        }
      }
      if (!bestBtn) bestBtn = triggers[0] || null;
      if (!bestBtn) return null;
      const fk = Object.keys(bestBtn).find((k) => k.startsWith('__reactFiber$'));
      let f = fk ? bestBtn[fk] : null;
      for (let i = 0; i < 64 && f; i++, f = f.return) {
        const childVal = f.child?.memoizedProps?.value;
        if (childVal && typeof childVal.setSelectedModel === 'function' && Array.isArray(childVal.modelOptions)) {
          return { ctx: childVal, triggerBtn: bestBtn };
        }
        const p = f.memoizedProps;
        if (p && typeof p.setSelectedModel === 'function' && Array.isArray(p.modelOptions)) {
          return { ctx: p, triggerBtn: bestBtn };
        }
      }
      return null;
    }

    function findBestModelSelectorCtx() {
      return findBestModelSelectorHandle()?.ctx || null;
    }

    let pendingHostOptimistic = null;

    function readHostModelCatalog(opts = {}) {
      const handle = findBestModelSelectorHandle();
      if (!handle || !handle.ctx) return null;
      const { ctx, triggerBtn } = handle;
      const modelsByLower = new Map();
      const orderedLowers = [];
      let hasOrchOption = false;

      for (const opt of ctx.modelOptions) {
        if (!opt || opt.disabled || !opt.label) continue;
        const rawLbl = String(opt.label).trim();
        if (/^orchestrator\\b/i.test(rawLbl)) {
          hasOrchOption = true;
          continue;
        }
        const parsed = parseHostModelOptionLabel(rawLbl);
        if (!parsed.baseLower) continue;
        let entry = modelsByLower.get(parsed.baseLower);
        if (!entry) {
          const family = detectFamilyForPicker(parsed.baseName);
          entry = {
            baseName: parsed.baseName,
            baseLower: parsed.baseLower,
            family,
            tab: family === 'gemini' ? 'gemini' : 'other',
            tone: detectToneForPicker(parsed.baseName),
            tierMap: new Map(),
            tiers: [],
            singleOpt: null,
          };
          modelsByLower.set(parsed.baseLower, entry);
          orderedLowers.push(parsed.baseLower);
        }
        if (parsed.effortKey && EFFORT_UI_LABELS[parsed.effortKey]) {
          if (!entry.tierMap.has(parsed.effortKey)) {
            entry.tierMap.set(parsed.effortKey, {
              key: parsed.effortKey,
              label: EFFORT_UI_LABELS[parsed.effortKey],
              short: EFFORT_SHORT_LABELS[parsed.effortKey],
              opt,
            });
          }
        } else if (!entry.singleOpt) {
          entry.singleOpt = opt;
        }
      }

      for (const entry of modelsByLower.values()) {
        entry.tiers = EFFORT_ORDER.filter((k) => entry.tierMap.has(k)).map((k) => entry.tierMap.get(k));
      }

      const groupDefaults = new Map();
      if (Array.isArray(ctx.groups)) {
        for (const g of ctx.groups) {
          const gOpts = Array.isArray(g?.options) ? g.options : [];
          for (const go of gOpts) {
            const p = parseHostModelOptionLabel(go?.label);
            if (p.baseLower && p.effortKey && !groupDefaults.has(p.baseLower)) {
              groupDefaults.set(p.baseLower, EFFORT_UI_LABELS[p.effortKey]);
            }
          }
        }
      }

      const orchPlannersByLower = new Map();
      const orchSubOrder = [];
      const planners = Array.isArray(ctx.orchestratorPlanners) ? ctx.orchestratorPlanners : [];
      for (const pl of planners) {
        if (!pl || !pl.label) continue;
        const p = parseHostModelOptionLabel(pl.label);
        if (!p.baseLower || !p.effortKey || !EFFORT_UI_LABELS[p.effortKey]) continue;
        let sub = orchPlannersByLower.get(p.baseLower);
        if (!sub) {
          sub = {
            baseName: p.baseName,
            baseLower: p.baseLower,
            tone: detectToneForPicker(p.baseName),
            tierMap: new Map(),
            tiers: [],
          };
          orchPlannersByLower.set(p.baseLower, sub);
          orchSubOrder.push(p.baseLower);
        }
        if (!sub.tierMap.has(p.effortKey)) {
          sub.tierMap.set(p.effortKey, {
            key: p.effortKey,
            label: EFFORT_UI_LABELS[p.effortKey],
            short: EFFORT_SHORT_LABELS[p.effortKey],
            opt: pl,
          });
        }
      }
      for (const sub of orchPlannersByLower.values()) {
        sub.tiers = EFFORT_ORDER.filter((k) => sub.tierMap.has(k)).map((k) => sub.tierMap.get(k));
      }

      const selRaw = String(ctx.selectedModel?.label || '').trim();
      let activeIsOrch = /^orchestrator\\b/i.test(selRaw) && hasOrchOption;
      let activeBaseLower = '';
      let activeBaseName = '';
      let activeEffortKey = '';
      let activeEffortLabel = '';
      let activeOrchSubBase = '';
      let activeOrchSubLower = '';

      const saved = loadSavedModelEfforts();

      if (activeIsOrch) {
        activeBaseName = 'Orchestrator';
        activeBaseLower = 'orchestrator';
        const pickVal = ctx.orchestratorPick?.model;
        const pickedOpt =
          (pickVal && planners.find((o) => o?.value === pickVal)) ||
          ctx.orchestratorDefaultPlanner ||
          planners[0] ||
          null;
        const pp = parseHostModelOptionLabel(pickedOpt?.label);
        const subEntry = orchPlannersByLower.get(pp.baseLower) || (orchSubOrder[0] ? orchPlannersByLower.get(orchSubOrder[0]) : null);
        if (subEntry) {
          activeOrchSubBase = subEntry.baseName;
          activeOrchSubLower = subEntry.baseLower;
          const idx = matchBestEffortIndex(subEntry.tiers, pp.effortKey || saved['orch::' + subEntry.baseLower] || 'medium');
          const chosen = subEntry.tiers[Math.max(0, idx)];
          if (chosen) {
            activeEffortKey = chosen.key;
            activeEffortLabel = chosen.label;
          }
        }
      } else if (selRaw) {
        const sp = parseHostModelOptionLabel(selRaw);
        activeBaseLower = sp.baseLower;
        const entry = modelsByLower.get(sp.baseLower);
        activeBaseName = entry ? entry.baseName : sp.baseName;
        if (entry && entry.tiers.length) {
          const idx = matchBestEffortIndex(entry.tiers, sp.effortKey || 'medium');
          const chosen = entry.tiers[Math.max(0, idx)];
          if (chosen) {
            activeEffortKey = chosen.key;
            activeEffortLabel = chosen.label;
          }
        }
      }

      // Bridge React's ~4-16ms async batched setState window so 0ms UI reconciliation sees the exact committed target
      if (pendingHostOptimistic) {
        if (performance.now() < pendingHostOptimistic.expiresAt) {
          const converged = pendingHostOptimistic.isOrch
            ? (activeIsOrch && activeOrchSubLower === pendingHostOptimistic.orchSubLower && activeEffortKey === pendingHostOptimistic.effortKey)
            : (!activeIsOrch && activeBaseLower === pendingHostOptimistic.baseLower && (!pendingHostOptimistic.effortKey || activeEffortKey === pendingHostOptimistic.effortKey));
          if (converged) {
            pendingHostOptimistic = null;
          } else {
            activeIsOrch = pendingHostOptimistic.isOrch;
            activeBaseName = pendingHostOptimistic.baseName;
            activeBaseLower = pendingHostOptimistic.baseLower;
            activeEffortKey = pendingHostOptimistic.effortKey;
            activeEffortLabel = pendingHostOptimistic.effortLabel;
            activeOrchSubBase = pendingHostOptimistic.orchSubBase;
            activeOrchSubLower = pendingHostOptimistic.orchSubLower;
          }
        } else {
          pendingHostOptimistic = null;
        }
      }

      if (opts.persistActive !== false) {
        if (activeIsOrch && activeOrchSubLower && activeEffortLabel) {
          saveModelEffortPref('orch::' + activeOrchSubLower, activeEffortLabel);
          saveModelEffortPref('orch_active_sub', activeOrchSubBase);
          try { localStorage.setItem(MP_LAST_ORCH_STORE, activeOrchSubBase + ' ' + activeEffortLabel); } catch {}
        } else if (!activeIsOrch && activeBaseLower && activeEffortLabel) {
          saveModelEffortPref(activeBaseLower, activeEffortLabel);
        }
      }

      const freshSaved = loadSavedModelEfforts();
      const resolveModelEffort = (baseLower, fallbackText) => {
        const entry = modelsByLower.get(baseLower);
        if (!entry || !entry.tiers.length) return { idx: -1, label: '', short: '', tiers: [] };
        if (!activeIsOrch && baseLower === activeBaseLower && activeEffortLabel) {
          const idx = matchBestEffortIndex(entry.tiers, activeEffortLabel);
          const t = entry.tiers[Math.max(0, idx)];
          return { idx: Math.max(0, idx), label: t.label, short: t.short, tiers: entry.tiers };
        }
        const pref = freshSaved[baseLower] || fallbackText || groupDefaults.get(baseLower) || 'Medium';
        const idx = matchBestEffortIndex(entry.tiers, pref);
        const t = entry.tiers[Math.max(0, idx)];
        return { idx: Math.max(0, idx), label: t.label, short: t.short, tiers: entry.tiers };
      };

      const resolveOrchState = () => {
        if (!hasOrchOption || !orchSubOrder.length) return null;
        let subEntry = activeIsOrch && activeOrchSubLower ? orchPlannersByLower.get(activeOrchSubLower) : null;
        if (!subEntry && freshSaved.orch_active_sub) {
          subEntry = orchPlannersByLower.get(String(freshSaved.orch_active_sub).toLowerCase()) || null;
        }
        if (!subEntry) {
          const defP = parseHostModelOptionLabel(ctx.orchestratorDefaultPlanner?.label);
          subEntry = orchPlannersByLower.get(defP.baseLower) || orchPlannersByLower.get(orchSubOrder[0]);
        }
        if (!subEntry) return null;
        const wantEff = (activeIsOrch && subEntry.baseLower === activeOrchSubLower && activeEffortLabel)
          ? activeEffortLabel
          : (freshSaved['orch::' + subEntry.baseLower] || parseHostModelOptionLabel(ctx.orchestratorDefaultPlanner?.label).effortKey || 'Medium');
        const idx = matchBestEffortIndex(subEntry.tiers, wantEff);
        const chosen = subEntry.tiers[Math.max(0, idx)];
        return {
          subBase: subEntry.baseName,
          subLower: subEntry.baseLower,
          effortIdx: Math.max(0, idx),
          effortLabel: chosen ? chosen.label : 'Medium',
          effortShort: chosen ? chosen.short : 'Med',
          rowText: subEntry.baseName + ' ' + (chosen ? chosen.label : 'Medium'),
          tiers: subEntry.tiers,
        };
      };

      // Keep renderer.js localStorage effort cache warmed with authoritative tiers
      try {
        const cacheObj = {};
        for (const entry of modelsByLower.values()) {
          if (entry.tiers.length >= 2) {
            cacheObj[entry.baseName] = entry.tiers.map((t) => ({
              label: t.label,
              base: t.label,
              effort: '',
              hasNestedSub: false,
              short: t.short,
              isEffort: true,
            }));
          }
        }
        if (hasOrchOption && orchSubOrder.length) {
          cacheObj.Orchestrator = orchSubOrder.map((k) => {
            const sub = orchPlannersByLower.get(k);
            const eff = freshSaved['orch::' + k] || (k === activeOrchSubLower && activeEffortLabel) || 'Medium';
            const idx = matchBestEffortIndex(sub.tiers, eff);
            const chosen = sub.tiers[Math.max(0, idx)];
            const eLbl = chosen ? chosen.label : 'Medium';
            return {
              label: sub.baseName + ' ' + eLbl,
              base: sub.baseName,
              effort: eLbl,
              hasNestedSub: true,
              short: sub.baseName + ' ' + eLbl,
              isEffort: false,
            };
          });
          for (const sub of orchPlannersByLower.values()) {
            if (sub.tiers.length >= 2) {
              cacheObj['Orchestrator::' + sub.baseName] = sub.tiers.map((t) => ({
                label: t.label,
                short: t.short,
                isEffort: true,
              }));
            }
          }
        }
        localStorage.setItem(MP_EFFORT_CACHE_STORE, JSON.stringify(cacheObj));
      } catch {}

      return {
        ctx,
        triggerBtn,
        modelsByLower,
        orderedLowers,
        hasOrchOption,
        orchPlannersByLower,
        orchSubOrder,
        activeIsOrch,
        activeBaseLower,
        activeBaseName,
        activeEffortKey,
        activeEffortLabel,
        activeOrchSubBase,
        activeOrchSubLower,
        resolveModelEffort,
        resolveOrchState,
      };
    }

    function tryDirectHostEffortCommit(modelBaseName, effortLabel, isOrchMode) {
      try {
        const baseLower = String(modelBaseName || '').replace(/\\s+/g, ' ').trim().toLowerCase();
        if (!baseLower) return false;
        const catalog = readHostModelCatalog({ persistActive: false });
        if (!catalog) return false;
        const { ctx } = catalog;

        if (isOrchMode) {
          const subEntry = catalog.orchPlannersByLower.get(baseLower) || (catalog.orchSubOrder[0] ? catalog.orchPlannersByLower.get(catalog.orchSubOrder[0]) : null);
          if (!subEntry || !subEntry.tiers.length || typeof ctx.orchestratorPick?.select !== 'function') return false;
          const idx = matchBestEffortIndex(subEntry.tiers, effortLabel);
          const chosen = subEntry.tiers[Math.max(0, idx)];
          if (!chosen || !chosen.opt) return false;
          const curSelLower = String(ctx.selectedModel?.label || '').trim().toLowerCase();
          const subFam = ['neon', 'carbon', 'argon'].find((fam) => subEntry.baseLower.includes(fam)) || '';
          const orchOpts = ctx.modelOptions.filter((o) => !o?.disabled && String(o?.label || '').trim().toLowerCase().startsWith('orchestrator'));
          const orchBaseOpt = (subFam && orchOpts.find((o) => String(o.label || '').toLowerCase().includes('(' + subFam + ')'))) || orchOpts[0];
          if (orchBaseOpt && (!curSelLower.startsWith('orchestrator') || (subFam && !curSelLower.includes('(' + subFam + ')')))) {
            ctx.setSelectedModel(orchBaseOpt);
          }
          ctx.orchestratorPick.select(chosen.opt.value);
          pendingHostOptimistic = {
            isOrch: true,
            baseName: 'Orchestrator',
            baseLower: 'orchestrator',
            effortKey: chosen.key,
            effortLabel: chosen.label,
            orchSubBase: subEntry.baseName,
            orchSubLower: subEntry.baseLower,
            expiresAt: performance.now() + 600,
          };
          saveModelEffortPref('orch::' + subEntry.baseLower, chosen.label);
          saveModelEffortPref('orch_active_sub', subEntry.baseName);
          try { localStorage.setItem(MP_LAST_ORCH_STORE, subEntry.baseName + ' ' + chosen.label); } catch {}
          if (typeof window.__agyMpBridge?.syncSelection === 'function') {
            window.__agyMpBridge.syncSelection('Orchestrator', subEntry.baseName + ' ' + chosen.label, true, subEntry.baseName);
          }
          return true;
        }

        const entry = catalog.modelsByLower.get(baseLower);
        if (!entry) return false;
        let targetOpt = null;
        let committedEffort = '';
        if (entry.tiers.length) {
          const idx = matchBestEffortIndex(entry.tiers, effortLabel);
          const chosen = entry.tiers[Math.max(0, idx)];
          targetOpt = chosen?.opt || null;
          committedEffort = chosen?.label || '';
        } else {
          targetOpt = entry.singleOpt;
        }
        if (!targetOpt) return false;
        if (ctx.orchestratorPick && ctx.orchestratorPick.model && typeof ctx.orchestratorPick.select === 'function') {
          ctx.orchestratorPick.select(0);
        }
        ctx.setSelectedModel(targetOpt);
        pendingHostOptimistic = {
          isOrch: false,
          baseName: entry.baseName,
          baseLower: entry.baseLower,
          effortKey: committedEffort ? canonicalEffortKey(committedEffort) : '',
          effortLabel: committedEffort,
          orchSubBase: '',
          orchSubLower: '',
          expiresAt: performance.now() + 600,
        };
        if (committedEffort) {
          saveModelEffortPref(entry.baseLower, committedEffort);
        }
        if (typeof window.__agyMpBridge?.syncSelection === 'function') {
          window.__agyMpBridge.syncSelection(entry.baseName, committedEffort, false, '');
        }
        return true;
      } catch {
        return false;
      }
    }
    window.__agyDirectCommitModelEffort = tryDirectHostEffortCommit;
    window.__agyReadHostModelCatalog = readHostModelCatalog;

    function syncRgbEffortTrailFx() {
      try {
        const canvases = document.querySelectorAll('#agy-model-picker #amp-re-fx-canvas, .amp-effort-box #amp-re-fx-canvas');
        for (const canvas of canvases) {
          const box = canvas.closest('.amp-effort-box') || canvas.parentElement?.parentElement;
          const track = box ? box.querySelector('#amp-cx-track, .amp-re-track') : null;
          if (!box || !track) continue;
          if (canvas.__agyRgbFxVer === BRIDGE_VERSION) {
            const pkr = box.closest('#agy-model-picker');
            if ((!pkr || pkr.classList.contains('open')) && typeof box.__agyStartFx === 'function') {
              box.__agyStartFx();
            }
            continue;
          }
          if (typeof box.__agyStopFx === 'function') {
            try { box.__agyStopFx(); } catch {}
          }
          canvas.__agyFxAttached = true;
          canvas.__agyRgbFxVer = BRIDGE_VERSION;
          canvas.__agyRgbFxV1 = true;
          canvas.__agyRgbFxV2 = true;
          canvas.__agyRgbFxV3 = true;
          canvas.__agyRgbFxV4 = true;
          canvas.__agyRgbFxV5 = true;
          canvas.__agyRgbFxV6 = true;
          canvas.__agyRgbFxV7 = true;
          canvas.__agyRgbFxV8 = true;
          canvas.__agyRgbFxV9 = true;

          const picker = box.closest('#agy-model-picker');
          const reducedMotionMql = (() => {
            try { return window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch { return null; }
          })();

          const getTargetState = () => {
            const rawR = Number.parseFloat(track.style.getPropertyValue('--amp-r'));
            const ratio = Number.isFinite(rawR) ? Math.max(0, Math.min(1, rawR)) : 0.5;
            const tier = track.getAttribute('data-effort-tier') || '';
            let profile;
            if (tier === 'low' || (!tier && ratio <= 0.15)) {
              profile = { tier: 'low', speedMul: 0.62, ampMul: 0.72, petalProb: 0.03, slashProb: 0 };
            } else if (tier === 'xhigh' || (!tier && ratio > 0.85)) {
              profile = { tier: 'xhigh', speedMul: 3.80, ampMul: 1.65, petalProb: 0.34, slashProb: 0.10 };
            } else if (tier === 'high' || (!tier && ratio > 0.55)) {
              profile = { tier: 'high', speedMul: 2.20, ampMul: 1.32, petalProb: 0.18, slashProb: 0.04 };
            } else {
              profile = { tier: 'medium', speedMul: 1.15, ampMul: 1.00, petalProb: 0.08, slashProb: 0.01 };
            }
            return { ratio, dragging: track.classList.contains('dragging'), profile };
          };

          const NODE_COUNT = 22;
          const nodes = [];
          const upperPts = [];
          const lowerPts = [];
          const outerWidths = new Float32Array(NODE_COUNT);
          const auraWidths = new Float32Array(NODE_COUNT);
          const mainWidths = new Float32Array(NODE_COUNT);
          const subNodes = [];
          for (let i = 0; i < NODE_COUNT; i++) {
            nodes.push({ x: 0, y: 0 });
            upperPts.push({ x: 0, y: 0 });
            lowerPts.push({ x: 0, y: 0 });
            subNodes.push({ x: 0, y: 0 });
          }
          const petals = [];
          const slashes = [];
          const rings = [];
          let thumbX = 0;
          let lastThumbX = 0;
          let visualRatio = 0.5;
          let visualVel = 0;
          let lastWrittenVr = -1;
          let isCustomDragging = false;
          let smoothVx = 0;
          let initialized = false;
          let rafId = 0;
          let lastTs = 0;
          let idleWave = 0;
          let windSmooth = -1;
          let curSpeedMul = 1.15;
          let curAmpMul = 1.0;
          let pendingArrivalBurst = false;
          let settledCommitFrames = 0;
          const padX = 10;
          const padY = 18;
          let cachedTw = track.clientWidth || 220;
          let cachedTh = track.clientHeight || 22;
          let resizeObs = null;
          const syncCanvasSize = () => {
            const tw = track.clientWidth || cachedTw || 220;
            const th = track.clientHeight || cachedTh || 22;
            cachedTw = tw;
            cachedTh = th;
            const cw = tw + padX * 2;
            const ch = th + padY * 2;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const pw = Math.round(cw * dpr);
            const ph = Math.round(ch * dpr);
            if (canvas.width !== pw || canvas.height !== ph) {
              canvas.width = pw;
              canvas.height = ph;
            }
          };
          syncCanvasSize();
          if (typeof ResizeObserver === 'function') {
            resizeObs = new ResizeObserver(() => syncCanvasSize());
            try { resizeObs.observe(track); } catch {}
          }
          const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true }) || canvas.getContext('2d');
          const PETAL_COLORS = [
            'rgba(255, 42, 109, 0.96)',
            'rgba(255, 138, 0, 0.95)',
            'rgba(255, 230, 0, 0.94)',
            'rgba(57, 255, 20, 0.94)',
            'rgba(0, 240, 255, 0.95)',
            'rgba(91, 108, 255, 0.94)',
            'rgba(217, 70, 239, 0.95)',
          ];

          const isMotionReduced = () => {
            if (document.documentElement.getAttribute('data-agy-motion') === 'off') return true;
            return Boolean(reducedMotionMql && reducedMotionMql.matches);
          };

          const spawnPetal = (x, y, vxBase, burst, spdMul) => {
            if (petals.length > 56) petals.shift();
            const ang = (Math.random() - 0.5) * (burst ? Math.PI * 2 : 1.25);
            const sMul = Math.max(0.45, Math.min(2.4, spdMul || 1));
            const spd = (burst ? (1.6 + Math.random() * 4.0) : (0.7 + Math.random() * 2.1)) * (0.65 + sMul * 0.35);
            const wDir = windSmooth >= 0 ? 1 : -1;
            petals.push({
              x: x + (Math.random() - 0.5) * 8,
              y: y + (Math.random() - 0.5) * 10,
              vx: burst ? Math.cos(ang) * spd : (vxBase * 0.35 + wDir * (0.9 + Math.random() * 1.9) * (0.6 + sMul * 0.4)),
              vy: burst ? Math.sin(ang) * spd : ((Math.random() - 0.5) * 1.45),
              size: (burst ? 4.0 : 3.2) + Math.random() * 3.8,
              rot: Math.random() * Math.PI * 2,
              vrot: (Math.random() - 0.5) * 0.19 * (0.7 + sMul * 0.35),
              alpha: 0.95,
              decay: burst ? 0.024 : 0.026,
              color: PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)],
            });
          };

          const spawnSlash = (x, y, dir, spdMul) => {
            if (slashes.length > 18) slashes.shift();
            const sMul = Math.max(0.6, Math.min(2.5, spdMul || 1));
            slashes.push({
              x,
              y: y + (Math.random() - 0.5) * 12,
              vx: dir * (3.2 + Math.random() * 3.8) * (0.65 + sMul * 0.35),
              len: 14 + Math.random() * 22,
              alpha: 0.92,
              hue: 'hsl(' + Math.round((idleWave * 46 + Math.random() * 360) % 360) + ', 100%, 66%)',
            });
          };

          const renderRibbonBand = (c, pts, halfWidths, gradStops, compositeOp) => {
            const len = pts.length;
            if (len < 3) return;
            for (let i = 0; i < len; i++) {
              const p = pts[i];
              const prev = pts[i > 0 ? i - 1 : 0];
              const next = pts[i < len - 1 ? i + 1 : len - 1];
              const dx = next.x - prev.x;
              const dy = next.y - prev.y;
              const d = Math.hypot(dx, dy) || 1;
              const nx = -dy / d;
              const ny = dx / d;
              const hw = halfWidths[i];
              upperPts[i].x = p.x + nx * hw;
              upperPts[i].y = p.y + ny * hw;
              lowerPts[i].x = p.x - nx * hw;
              lowerPts[i].y = p.y - ny * hw;
            }
            c.save();
            if (compositeOp) c.globalCompositeOperation = compositeOp;
            const g = c.createLinearGradient(pts[0].x, pts[0].y, pts[len - 1].x, pts[len - 1].y);
            for (let i = 0; i < gradStops.length; i++) g.addColorStop(gradStops[i][0], gradStops[i][1]);
            c.fillStyle = g;
            c.beginPath();
            c.moveTo(upperPts[0].x, upperPts[0].y);
            for (let i = 1; i < len; i++) {
              const prev = upperPts[i - 1];
              const cur = upperPts[i];
              c.quadraticCurveTo(prev.x, prev.y, (prev.x + cur.x) * 0.5, (prev.y + cur.y) * 0.5);
            }
            const tail = pts[len - 1];
            const preTail = pts[len - 3];
            c.lineTo(tail.x + (tail.x - preTail.x) * 0.25, upperPts[len - 1].y - 1.4);
            c.lineTo(tail.x - (tail.x - preTail.x) * 0.22, tail.y);
            c.lineTo(tail.x + (tail.x - preTail.x) * 0.25, lowerPts[len - 1].y + 1.4);
            for (let i = len - 1; i >= 1; i--) {
              const cur = lowerPts[i];
              const prev = lowerPts[i - 1];
              c.quadraticCurveTo(cur.x, cur.y, (cur.x + prev.x) * 0.5, (cur.y + prev.y) * 0.5);
            }
            c.closePath();
            c.fill();
            c.restore();
          };

          const tick = (ts) => {
            rafId = 0;
            if (!box.isConnected || !canvas.isConnected || !track.isConnected) {
              if (resizeObs) { try { resizeObs.disconnect(); } catch {} resizeObs = null; }
              return;
            }
            if (document.hidden || (picker && !picker.classList.contains('open'))) {
              lastTs = 0;
              return;
            }
            if (!ctx) return;
            const rawDt = lastTs ? Math.max(0.002, (ts - lastTs) / 1000) : 0.016;
            const springDt = Math.min(0.16, rawDt);
            const dt = Math.min(0.034, rawDt);
            const dt60 = dt * 60;
            lastTs = ts;
            const tw = cachedTw || 220;
            const th = cachedTh || 22;
            const cw = tw + padX * 2;
            const ch = th + padY * 2;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            if (isMotionReduced()) {
              ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
              ctx.clearRect(0, 0, cw, ch);
              rafId = window.requestAnimationFrame(tick);
              return;
            }
            const st = getTargetState();
            const prof = st.profile;
            const blend = 1 - Math.exp(-6.5 * dt);
            curSpeedMul += (prof.speedMul - curSpeedMul) * blend;
            curAmpMul += (prof.ampMul - curAmpMul) * blend;
            idleWave += dt * 5.2 * curSpeedMul;
            const usableW = Math.max(1, tw - 22);
            const targetRatio = st.ratio;
            const midY = padY + th * 0.5;
            if (!initialized) {
              initialized = true;
              visualRatio = targetRatio;
              visualVel = 0;
              thumbX = padX + 11 + visualRatio * usableW;
              lastThumbX = thumbX;
              track.style.setProperty('--amp-vr', visualRatio.toFixed(5));
              lastWrittenVr = visualRatio;
              windSmooth = visualRatio < 0.12 ? 1 : -1;
              for (let i = 0; i < NODE_COUNT; i++) {
                nodes[i].x = thumbX + windSmooth * i * 4.5;
                nodes[i].y = midY;
              }
            }
            // Exact analytical critically-damped spring advancing on true wall-clock springDt (immune to frame drops & zero tail creep!)
            const activeDrag = isCustomDragging || st.dragging;
            const omega = activeDrag ? 30 : 20.5;
            const diff = visualRatio - targetRatio;
            if (Math.abs(diff) * usableW < 0.35 && Math.abs(visualVel) < 0.045) {
              visualRatio = targetRatio;
              visualVel = 0;
            } else {
              const exp = Math.exp(-omega * springDt);
              const nextR = targetRatio + (diff + (visualVel + omega * diff) * springDt) * exp;
              const nextV = (visualVel - (visualVel + omega * diff) * omega * springDt) * exp;
              visualRatio = Math.max(0, Math.min(1, nextR));
              visualVel = nextV;
            }
            if (visualRatio !== lastWrittenVr) {
              track.style.setProperty('--amp-vr', visualRatio.toFixed(5));
              lastWrittenVr = visualRatio;
            }
            if (!activeDrag && pendingCommitPayload && visualRatio === targetRatio && visualVel === 0) {
              settledCommitFrames += 1;
              if (settledCommitFrames >= 2) {
                settledCommitFrames = 0;
                flushDeferredEffortCommit();
              }
            } else {
              settledCommitFrames = 0;
            }
            const targetX = padX + 11 + targetRatio * usableW;
            thumbX = padX + 11 + visualRatio * usableW;
            const rawVx = (thumbX - lastThumbX) / Math.max(0.004, springDt);
            lastThumbX = thumbX;
            const vxAlpha = 1 - Math.exp(-14 * dt);
            smoothVx += (rawVx - smoothVx) * vxAlpha;
            const speed = Math.abs(smoothVx);
            // Continuous velocity-blended wind direction: settles smoothly *during* deceleration, never flipping after stop!
            const idleWindDir = visualRatio < 0.12
              ? 1
              : (visualRatio < 0.22 ? (1 - ((visualRatio - 0.12) / 0.10) * 2) : -1);
            const motionWeight = Math.min(1, Math.max(0, (speed - 16) / 140));
            const motionWindDir = smoothVx >= 0 ? -1 : 1;
            const targetWindDir = idleWindDir * (1 - motionWeight) + motionWindDir * motionWeight;
            windSmooth += (targetWindDir - windSmooth) * (1 - Math.exp(-12 * dt));
            const windDir = windSmooth;
            const windSign = windSmooth >= 0 ? 1 : -1;

            if (pendingArrivalBurst && Math.abs(targetX - thumbX) <= 2.2) {
              pendingArrivalBurst = false;
              rings.push({ x: targetX, y: midY, r: 7, maxR: 38, alpha: 0.92 });
              for (let i = 0; i < 12; i++) spawnPetal(targetX, midY, 0, true, curSpeedMul);
              for (let i = 0; i < 4; i++) spawnSlash(targetX, midY, i % 2 === 0 ? -1 : 1, curSpeedMul);
            }

            const energy = Math.min(2.15, (0.34 + visualRatio * 0.52 + (speed / 260) * 0.85 + (activeDrag ? 0.28 : 0)) * curAmpMul);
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
              const follow = 1 - Math.exp(-(24 - frac * 10) * dt);
              cur.x += (desiredX - cur.x) * follow;
              cur.y += (desiredY - cur.y) * follow;
            }
            if (speed > 35 || (activeDrag && Math.random() < 0.38 * dt60)) {
              if (Math.random() < 0.72 * dt60) spawnPetal(thumbX, midY, -smoothVx * 0.014, false, curSpeedMul);
              if (speed > 130 && Math.random() < 0.45 * dt60) spawnSlash(thumbX, midY, windSign, curSpeedMul);
            } else {
              if (Math.random() < prof.petalProb * dt60) {
                const idx = 2 + Math.floor(Math.random() * 12);
                spawnPetal(nodes[idx].x, nodes[idx].y, 0, false, curSpeedMul);
              }
              if (prof.slashProb > 0 && Math.random() < prof.slashProb * dt60) {
                const idx = 2 + Math.floor(Math.random() * 8);
                spawnSlash(nodes[idx].x, nodes[idx].y, windSign, curSpeedMul);
              }
            }
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, cw, ch);
            const huePhase = (idleWave * 46) % 360;
            const hStop = (offset, light, alpha) => 'hsla(' + Math.round((huePhase + offset) % 360) + ', 100%, ' + light + '%, ' + alpha + ')';
            for (let i = 0; i < NODE_COUNT; i++) {
              const f = i / (NODE_COUNT - 1);
              const auraW = (1 - f * 0.72) * (5.6 + energy * 3.8);
              outerWidths[i] = auraW * 1.48;
              auraWidths[i] = auraW;
              const belly = Math.sin(Math.min(1, f * 1.15) * Math.PI);
              mainWidths[i] = Math.max(0.8, (2.9 + belly * 4.1) * (0.72 + energy * 0.28) * (1 - f * 0.42));
              subNodes[i].x = nodes[i].x + windDir * (f * 6);
              subNodes[i].y = nodes[i].y - (2.0 + Math.sin(idleWave * 1.4 - i * 0.62) * (3.2 * curAmpMul * f));
            }
            // Zero-shadowBlur 3-layer soft additive RGB ribbon (GPU-friendly 60-120fps)
            renderRibbonBand(
              ctx,
              nodes,
              outerWidths,
              [
                [0.00, 'rgba(255, 255, 255, 0.26)'],
                [0.18, hStop(0, 62, 0.24)],
                [0.42, hStop(95, 60, 0.20)],
                [0.68, hStop(195, 60, 0.14)],
                [1.00, hStop(310, 60, 0.00)],
              ],
              'lighter'
            );
            renderRibbonBand(
              ctx,
              nodes,
              auraWidths,
              [
                [0.00, 'rgba(255, 255, 255, 0.68)'],
                [0.15, hStop(0, 62, 0.62)],
                [0.32, hStop(55, 60, 0.56)],
                [0.50, hStop(125, 58, 0.48)],
                [0.68, hStop(195, 60, 0.38)],
                [0.84, hStop(265, 62, 0.24)],
                [1.00, hStop(320, 60, 0.00)],
              ],
              'lighter'
            );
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
                [1.00, hStop(325, 62, 0.00)],
              ],
              null
            );

            ctx.save();
            ctx.beginPath();
            ctx.moveTo(subNodes[0].x, subNodes[0].y);
            for (let i = 1; i < NODE_COUNT; i++) ctx.lineTo(subNodes[i].x, subNodes[i].y);
            const sg = ctx.createLinearGradient(subNodes[0].x, subNodes[0].y, subNodes[NODE_COUNT - 1].x, subNodes[NODE_COUNT - 1].y);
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
              sl.x += sl.vx * dt60;
              sl.alpha -= 0.055 * dt60;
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
            const petalDrag = Math.pow(0.96, dt60);
            for (let i = petals.length - 1; i >= 0; i--) {
              const p = petals[i];
              p.x += p.vx * dt60;
              p.y += (p.vy + Math.sin(idleWave + p.rot) * 0.25) * dt60;
              p.vx *= petalDrag;
              p.vy *= petalDrag;
              p.rot += p.vrot * dt60;
              p.alpha -= p.decay * dt60;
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
            const ringAlpha = 1 - Math.exp(-14 * dt);
            for (let i = rings.length - 1; i >= 0; i--) {
              const rg = rings[i];
              rg.r += (rg.maxR - rg.r) * ringAlpha;
              rg.alpha -= 0.055 * dt60;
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

          let suppressNextBurst = false;
          let deferredCommitTimer = 0;
          let pendingCommitPayload = null;
          const getModelChipName = () => (box.querySelector('.amp-re-model-chip')?.textContent || '').trim();
          const getTickBtns = () => Array.from(box.querySelectorAll('.amp-re-tick'));
          const isOrchEffortMode = () => Boolean(
            box.dataset.ampOrchMode === '1' ||
            box.id === 'amp-orch-effort-slot' ||
            box.closest('#amp-orch-effort-slot') ||
            picker?.querySelector('.amp-row.active[data-agy-is-orch="1"]')
          );
          let lastCommittedSig = (() => {
            const ticks = getTickBtns();
            const activeBtn = ticks.find((b) => b.classList.contains('active'));
            const effKey = canonicalEffortKey(activeBtn?.getAttribute('data-eff-lbl') || activeBtn?.textContent || '');
            return (isOrchEffortMode() ? 'orch:' : 'mod:') + getModelChipName().toLowerCase() + ':' + effKey;
          })();
          const resolveTierMeta = (lbl, r) => {
            const k = canonicalEffortKey(lbl);
            if (k === 'minimal' || k === 'low' || (!k && r <= 0.15)) return { tier: 'low', shimmerDur: '3.2s' };
            if (k === 'xhigh' || k === 'max' || (!k && r > 0.85)) return { tier: 'xhigh', shimmerDur: '0.85s' };
            if (k === 'high' || (!k && r > 0.55)) return { tier: 'high', shimmerDur: '1.35s' };
            return { tier: 'medium', shimmerDur: '2.1s' };
          };
          const syncOptimisticPickerRows = (chipName, rawLbl) => {
            if (!picker || !chipName || !rawLbl) return;
            const fullLbl = effortDisplayLabel(rawLbl);
            const orchMode = isOrchEffortMode();
            const key = orchMode ? 'orchestrator' : chipName.toLowerCase();
            const rowTxt = orchMode ? (chipName + ' ' + fullLbl) : fullLbl;
            if (orchMode) {
              saveModelEffortPref('orch::' + chipName.toLowerCase(), fullLbl);
              saveModelEffortPref('orch_active_sub', chipName);
              try { localStorage.setItem(MP_LAST_ORCH_STORE, rowTxt); } catch {}
            } else {
              saveModelEffortPref(key, fullLbl);
            }
            const rows = picker.querySelectorAll('.amp-row');
            for (const row of rows) {
              const rowIsOrch = row.getAttribute('data-agy-is-orch') === '1';
              const rowModel = (row.getAttribute('data-model') || '').trim().toLowerCase();
              const isMatch = orchMode ? rowIsOrch : (!rowIsOrch && rowModel === key);
              if (isMatch) {
                const effSpan = row.querySelector('.amp-eff-txt');
                if (effSpan && effSpan.textContent !== rowTxt) effSpan.textContent = rowTxt;
                const chk = row.querySelector('.amp-check');
                if (chk && row.classList.contains('active') && chk.textContent !== '✓') chk.textContent = '✓';
              }
            }
            if (orchMode) {
              const fly = document.getElementById('agy-orch-flyout');
              if (fly && fly.classList.contains('open')) {
                const subPills = fly.querySelectorAll('.amp-sub-pill');
                for (const pill of subPills) {
                  const sb = (pill.getAttribute('data-sub-base') || '').trim().toLowerCase();
                  const isActiveSub = sb === chipName.toLowerCase();
                  pill.classList.toggle('active', isActiveSub);
                  if (isActiveSub) {
                    const spans = pill.querySelectorAll('span');
                    const rightSpan = spans.length > 1 ? spans[spans.length - 1] : null;
                    const wantPillTxt = fullLbl + ' ✓';
                    if (rightSpan && rightSpan.textContent !== wantPillTxt) rightSpan.textContent = wantPillTxt;
                  }
                }
              }
            }
          };
          const paintEffortVisualTarget = (ratioVal, idxVal, withBurst) => {
            const ticks = getTickBtns();
            const n = ticks.length;
            if (n < 2) return;
            const clampedIdx = Math.max(0, Math.min(n - 1, idxVal));
            const targetBtn = ticks[clampedIdx];
            if (!targetBtn) return;
            const medIdx = (() => {
              const mi = ticks.findIndex((b) => canonicalEffortKey(b.getAttribute('data-eff-lbl') || b.textContent) === 'medium');
              return mi >= 0 ? mi : Math.floor(n / 2);
            })();
            const lbl = effortDisplayLabel(targetBtn.getAttribute('data-eff-lbl') || targetBtn.textContent || '');
            const shortLbl = effortShortLabel(lbl);
            const meta = resolveTierMeta(lbl, ratioVal);
            track.style.setProperty('--amp-r', Math.max(0, Math.min(1, ratioVal)).toFixed(5));
            track.style.setProperty('--amp-fx-dur', meta.shimmerDur);
            if (track.getAttribute('data-effort-tier') !== meta.tier) {
              track.setAttribute('data-effort-tier', meta.tier);
            }
            for (let i = 0; i < n; i++) {
              const shouldActive = i === clampedIdx;
              if (ticks[i].classList.contains('active') !== shouldActive) {
                ticks[i].classList.toggle('active', shouldActive);
              }
            }
            const bigEl = box.querySelector('#amp-cx-big');
            if (bigEl) {
              if (bigEl.textContent !== shortLbl) bigEl.textContent = shortLbl;
              if (bigEl.getAttribute('data-eff-lbl') !== lbl) bigEl.setAttribute('data-eff-lbl', lbl);
            }
            const bBtn = box.querySelector('#amp-cx-bolt');
            const rBtn = box.querySelector('#amp-cx-reset');
            const wantBolt = clampedIdx >= n - 1;
            const wantReset = clampedIdx === medIdx;
            if (bBtn && bBtn.classList.contains('is-active') !== wantBolt) bBtn.classList.toggle('is-active', wantBolt);
            if (rBtn && rBtn.classList.contains('is-active') !== wantReset) rBtn.classList.toggle('is-active', wantReset);
            syncOptimisticPickerRows(getModelChipName(), lbl);
            if (typeof box.__agyStartFx === 'function') box.__agyStartFx();
            if (withBurst && typeof box.__agyFxBurst === 'function') box.__agyFxBurst();
          };
          const scheduleDeferredCommit = (targetIdx) => {
            const ticks = getTickBtns();
            const targetBtn = ticks[targetIdx];
            if (!targetBtn) return;
            const chipName = getModelChipName();
            const orchMode = isOrchEffortMode();
            const lbl = effortDisplayLabel(targetBtn.getAttribute('data-eff-lbl') || targetBtn.textContent || '');
            pendingCommitPayload = { chipName, orchMode, lbl, targetBtn };
            settledCommitFrames = 0;
            if (deferredCommitTimer) {
              window.clearTimeout(deferredCommitTimer);
              deferredCommitTimer = 0;
            }
            if (findBestModelSelectorCtx()) {
              flushDeferredEffortCommit();
              return;
            }
            deferredCommitTimer = window.setTimeout(() => {
              deferredCommitTimer = 0;
              flushDeferredEffortCommit();
            }, 640);
          };
          const flushDeferredEffortCommit = () => {
            if (deferredCommitTimer) {
              window.clearTimeout(deferredCommitTimer);
              deferredCommitTimer = 0;
            }
            if (!pendingCommitPayload) return;
            const payload = pendingCommitPayload;
            pendingCommitPayload = null;
            const effKey = canonicalEffortKey(payload.lbl);
            const nextSig = (payload.orchMode ? 'orch:' : 'mod:') + payload.chipName.toLowerCase() + ':' + effKey;
            if (nextSig === lastCommittedSig) return;
            lastCommittedSig = nextSig;
            if (tryDirectHostEffortCommit(payload.chipName, payload.lbl, payload.orchMode)) {
              return;
            }
            if (payload.targetBtn && payload.targetBtn.isConnected) {
              suppressNextBurst = true;
              const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
              ev.__agyDeferredCommit = true;
              payload.targetBtn.dispatchEvent(ev);
            }
          };
          box.__agyFlushDeferredEffort = flushDeferredEffortCommit;
          box.__agyResetCommittedSig = (nextSig) => {
            if (deferredCommitTimer) {
              window.clearTimeout(deferredCommitTimer);
              deferredCommitTimer = 0;
            }
            pendingCommitPayload = null;
            settledCommitFrames = 0;
            if (typeof nextSig === 'string') lastCommittedSig = nextSig;
          };

          const onEffortBoxClickCapture = (e) => {
            if (e.__agyDeferredCommit) return;
            const t = e.target instanceof Element ? e.target : null;
            if (!t) return;
            const tickBtn = t.closest('.amp-re-tick');
            const boltBtn = !tickBtn ? t.closest('#amp-cx-bolt') : null;
            const resetBtn = !tickBtn && !boltBtn ? t.closest('#amp-cx-reset') : null;
            if (!tickBtn && !boltBtn && !resetBtn) return;

            const ticks = getTickBtns();
            const n = ticks.length;
            if (n < 2) return;
            const curActiveIdx = Math.max(0, ticks.findIndex((b) => b.classList.contains('active')));
            const medIdx = (() => {
              const mi = ticks.findIndex((b) => /^medium$/i.test(b.getAttribute('data-eff-lbl') || ''));
              return mi >= 0 ? mi : Math.floor(n / 2);
            })();
            let targetIdx = curActiveIdx;
            if (tickBtn) {
              const parsed = Number.parseInt(tickBtn.getAttribute('data-eff-idx') || '', 10);
              targetIdx = Number.isFinite(parsed) ? parsed : ticks.indexOf(tickBtn);
            } else if (boltBtn) {
              targetIdx = curActiveIdx < n - 1 ? n - 1 : 0;
            } else if (resetBtn) {
              targetIdx = medIdx;
            }
            targetIdx = Math.max(0, Math.min(n - 1, targetIdx));
            const snapR = n > 1 ? targetIdx / (n - 1) : 1;

            e.stopImmediatePropagation();
            e.stopPropagation();
            e.preventDefault();

            paintEffortVisualTarget(snapR, targetIdx, true);
            scheduleDeferredCommit(targetIdx);
          };

          // Also intercept track pointerdown/move/up so clicking directly on the progress bar glides smoothly & debounces cleanly!
          let trackPtrId = -1;
          let trackDownX = 0;
          let trackMoved = false;
          let trackRect = null;
          const ratioFromTrackX = (clientX) => {
            const rc = trackRect || track.getBoundingClientRect();
            const usable = Math.max(1, rc.width - 22);
            return Math.max(0, Math.min(1, (clientX - rc.left - 11) / usable));
          };
          const onTrackPointerDownCapture = (e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            const ticks = getTickBtns();
            const n = ticks.length;
            if (n < 2) return;
            e.stopImmediatePropagation();
            e.stopPropagation();
            trackPtrId = e.pointerId;
            trackDownX = e.clientX;
            trackRect = track.getBoundingClientRect();
            const usable = Math.max(1, trackRect.width - 22);
            const curThumbClientX = trackRect.left + 11 + visualRatio * usable;
            try { track.setPointerCapture(e.pointerId); } catch {}
            // Grabbing the fireball directly enters 1:1 drag immediately without snapping away first;
            // clicking an open spot on the track glides smoothly toward snapR without click-jitter 2-stage hops.
            if (Math.abs(e.clientX - curThumbClientX) <= 16) {
              trackMoved = true;
              isCustomDragging = true;
              track.classList.add('dragging');
            } else {
              trackMoved = false;
              isCustomDragging = false;
              const r = ratioFromTrackX(e.clientX);
              const idx = Math.round(r * (n - 1));
              const snapR = n > 1 ? idx / (n - 1) : 1;
              paintEffortVisualTarget(snapR, idx, false);
            }
          };
          const onTrackPointerMoveCapture = (e) => {
            if (trackPtrId < 0 || e.pointerId !== trackPtrId) return;
            const ticks = getTickBtns();
            const n = ticks.length;
            if (n < 2) return;
            e.stopImmediatePropagation();
            e.stopPropagation();
            if (!trackMoved && Math.abs(e.clientX - trackDownX) >= 8) {
              trackMoved = true;
              isCustomDragging = true;
              track.classList.add('dragging');
            }
            if (trackMoved) {
              const r = ratioFromTrackX(e.clientX);
              const idx = Math.round(r * (n - 1));
              paintEffortVisualTarget(r, idx, false);
            }
          };
          const finishTrackPointer = (e) => {
            if (trackPtrId < 0 || e.pointerId !== trackPtrId) return;
            const ticks = getTickBtns();
            const n = ticks.length;
            e.stopImmediatePropagation();
            e.stopPropagation();
            try { track.releasePointerCapture(e.pointerId); } catch {}
            trackPtrId = -1;
            isCustomDragging = false;
            track.classList.remove('dragging');
            const r = ratioFromTrackX(e.clientX);
            trackRect = null;
            if (n >= 2) {
              const idx = Math.round(r * (n - 1));
              const snapR = n > 1 ? idx / (n - 1) : 1;
              paintEffortVisualTarget(snapR, idx, true);
              scheduleDeferredCommit(idx);
            }
          };

          box.addEventListener('click', onEffortBoxClickCapture, true);
          track.addEventListener('pointerdown', onTrackPointerDownCapture, true);
          track.addEventListener('pointermove', onTrackPointerMoveCapture, true);
          track.addEventListener('pointerup', finishTrackPointer, true);
          track.addEventListener('pointercancel', finishTrackPointer, true);

          box.__agySnapFxTo = (nextRatio) => {
            const r = Number.isFinite(nextRatio) ? Math.max(0, Math.min(1, nextRatio)) : 0.5;
            syncCanvasSize();
            const tw = track.clientWidth || cachedTw || 220;
            const th = track.clientHeight || cachedTh || 22;
            const usableW = Math.max(1, tw - 22);
            const midY = padY + th * 0.5;
            initialized = true;
            visualRatio = r;
            visualVel = 0;
            smoothVx = 0;
            pendingArrivalBurst = false;
            thumbX = padX + 11 + r * usableW;
            lastThumbX = thumbX;
            windSmooth = r < 0.12 ? 1 : -1;
            for (let i = 0; i < NODE_COUNT; i++) {
              nodes[i].x = thumbX + windSmooth * i * 4.5;
              nodes[i].y = midY;
            }
            track.style.setProperty('--amp-r', r.toFixed(5));
            track.style.setProperty('--amp-vr', r.toFixed(5));
            lastWrittenVr = r;
            if (typeof box.__agyStartFx === 'function') box.__agyStartFx();
          };
          box.__agyNudgeCrossModelFx = (nextRatio) => {
            const r = Number.isFinite(nextRatio) ? Math.max(0, Math.min(1, nextRatio)) : 0.5;
            if (!initialized) {
              const curVr = Number.parseFloat(track.style.getPropertyValue('--amp-vr'));
              const startR = Number.isFinite(curVr) ? Math.max(0, Math.min(1, curVr)) : r;
              box.__agySnapFxTo(startR);
            }
            track.style.setProperty('--amp-r', r.toFixed(5));
            if (!isMotionReduced()) {
              const dist = Math.abs(r - visualRatio);
              const midY = padY + (cachedTh || 22) * 0.5;
              if (dist > 0.025) {
                pendingArrivalBurst = true;
                for (let i = 0; i < 4; i++) spawnPetal(thumbX, midY, 0, false, curSpeedMul);
              } else {
                visualVel = r >= 0.5 ? -0.58 : 0.58;
                for (let i = 0; i < 5; i++) spawnPetal(thumbX, midY, 0, false, curSpeedMul);
              }
            } else {
              visualRatio = r;
              visualVel = 0;
              track.style.setProperty('--amp-vr', r.toFixed(5));
              lastWrittenVr = r;
            }
            if (typeof box.__agyStartFx === 'function') box.__agyStartFx();
          };
          box.__agyFxBurst = () => {
            if (suppressNextBurst) {
              suppressNextBurst = false;
              return;
            }
            if (isMotionReduced()) return;
            pendingArrivalBurst = true;
            // Launch a couple of subtle sparks immediately so transition feels responsive
            const midY = padY + (cachedTh || 22) * 0.5;
            for (let i = 0; i < 4; i++) spawnPetal(thumbX, midY, 0, false, curSpeedMul);
          };
          box.__agyStartFx = () => {
            syncCanvasSize();
            if (!rafId && box.isConnected && canvas.isConnected && track.isConnected) {
              lastTs = 0;
              rafId = window.requestAnimationFrame(tick);
            }
          };
          box.__agyStopFx = () => {
            if (deferredCommitTimer) {
              window.clearTimeout(deferredCommitTimer);
              deferredCommitTimer = 0;
            }
            try { box.removeEventListener('click', onEffortBoxClickCapture, true); } catch {}
            try { track.removeEventListener('pointerdown', onTrackPointerDownCapture, true); } catch {}
            try { track.removeEventListener('pointermove', onTrackPointerMoveCapture, true); } catch {}
            try { track.removeEventListener('pointerup', finishTrackPointer, true); } catch {}
            try { track.removeEventListener('pointercancel', finishTrackPointer, true); } catch {}
            if (rafId) {
              window.cancelAnimationFrame(rafId);
              rafId = 0;
            }
            if (resizeObs) {
              try { resizeObs.disconnect(); } catch {}
              resizeObs = null;
            }
          };
          if (!picker || picker.classList.contains('open')) {
            rafId = window.requestAnimationFrame(tick);
          }
        }
      } catch {}
    }

    let observedPickerEl = null;
    let pickerObs = null;
    let pickerObsRaf = 0;
    let orchFlyoutTimer = 0;
    const AMP_BOLT_SVG =
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
        '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>' +
      '</svg>';
    const AMP_RESET_SVG =
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>' +
      '</svg>';

    function escPickerHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function clearUnifiedOrchFlyoutTimer() {
      if (orchFlyoutTimer) {
        window.clearTimeout(orchFlyoutTimer);
        orchFlyoutTimer = 0;
      }
    }

    function closeOrchFlyoutDom() {
      clearUnifiedOrchFlyoutTimer();
      const fly = document.getElementById('agy-orch-flyout');
      if (fly) fly.classList.remove('open');
    }

    function scheduleUnifiedOrchFlyoutClose(delayMs = 180) {
      clearUnifiedOrchFlyoutTimer();
      orchFlyoutTimer = window.setTimeout(() => {
        orchFlyoutTimer = 0;
        closeOrchFlyoutDom();
      }, delayMs);
    }

    function openOrSyncOrchFlyout(pickerEl, catalog, anchorRow, forceOpen) {
      if (!catalog || !catalog.hasOrchOption || !catalog.orchSubOrder.length) {
        if (forceOpen) closeOrchFlyoutDom();
        return;
      }
      let fly = document.getElementById('agy-orch-flyout');
      if (!forceOpen && (!fly || !fly.classList.contains('open'))) return;
      clearUnifiedOrchFlyoutTimer();
      if (!fly) {
        fly = document.createElement('div');
        fly.id = 'agy-orch-flyout';
        fly.className = 'notranslate';
        document.body.appendChild(fly);
        fly.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        fly.addEventListener('mousedown', (ev) => ev.stopPropagation());
      }
      if (!fly.__agyUnifiedHoverBound) {
        fly.__agyUnifiedHoverBound = true;
        fly.addEventListener('mouseenter', () => clearUnifiedOrchFlyoutTimer());
        fly.addEventListener('mouseleave', () => scheduleUnifiedOrchFlyoutClose(180));
      }
      const orchSt = catalog.resolveOrchState();
      const saved = loadSavedModelEfforts();
      const pillsHtml = catalog.orchSubOrder.map((subLower) => {
        const sub = catalog.orchPlannersByLower.get(subLower);
        const isCur = Boolean(orchSt && orchSt.subLower === subLower);
        const rawEff = isCur
          ? orchSt.effortLabel
          : (saved['orch::' + subLower] || 'Medium');
        const idx = matchBestEffortIndex(sub.tiers, rawEff);
        const chosen = sub.tiers[Math.max(0, idx)];
        const showEff = chosen ? chosen.label : 'Medium';
        const fullLbl = sub.baseName + ' ' + showEff;
        return (
          '<button type="button" class="amp-sub-pill' + (isCur ? ' active' : '') + '"' +
            ' data-agy-model-tone="' + escPickerHtml(sub.tone) + '"' +
            ' data-sub-lbl="' + escPickerHtml(fullLbl) + '"' +
            ' data-sub-base="' + escPickerHtml(sub.baseName) + '">' +
            '<span>' + escPickerHtml(sub.baseName) + '</span>' +
            '<span style="opacity:0.78;font-size:11px">' + escPickerHtml(showEff) + (isCur ? ' ✓' : '') + '</span>' +
          '</button>'
        );
      }).join('');
      fly.innerHTML =
        '<div class="amp-fly-head">Orchestrator 子模型</div>' +
        '<div class="amp-sub-pills">' + pillsHtml + '</div>';
      fly.classList.add('open');

      if (pickerEl) {
        const rowEl = anchorRow || pickerEl.querySelector('.amp-row[data-agy-is-orch="1"]');
        const pr = pickerEl.getBoundingClientRect();
        const rr = rowEl ? rowEl.getBoundingClientRect() : pr;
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
        const top = Math.max(10, Math.min(window.innerHeight - fh - 10, rr.top - 10));
        fly.setAttribute('data-side', side);
        fly.style.left = Math.round(left) + 'px';
        fly.style.top = Math.round(top) + 'px';
      }
    }

    function anchorPickerBottomSteady(pickerEl, triggerBtn) {
      if (!pickerEl || !pickerEl.classList.contains('open')) return;
      const btn = (triggerBtn && triggerBtn.isConnected) ? triggerBtn : findBestModelSelectorHandle()?.triggerBtn;
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const w = pickerEl.offsetWidth || 316;
      const h = pickerEl.offsetHeight || 310;
      const left = Math.max(10, Math.min(window.innerWidth - w - 10, r.left));
      pickerEl.style.left = Math.round(left) + 'px';
      if (r.top - h - 8 >= 12) {
        pickerEl.style.top = 'auto';
        pickerEl.style.bottom = Math.round(window.innerHeight - r.top + 8) + 'px';
      } else if (r.bottom + 8 + h <= window.innerHeight - 10) {
        pickerEl.style.bottom = 'auto';
        pickerEl.style.top = Math.round(r.bottom + 8) + 'px';
      } else {
        pickerEl.style.bottom = 'auto';
        pickerEl.style.top = Math.round(Math.max(10, window.innerHeight - h - 12)) + 'px';
      }
    }

    function syncRowGlider(pickerEl, instant) {
      const listEl = pickerEl?.querySelector('.amp-list');
      if (!listEl) return;
      let glider = listEl.querySelector('.amp-row-glider');
      if (!glider) {
        glider = document.createElement('div');
        glider.className = 'amp-row-glider';
        glider.setAttribute('aria-hidden', 'true');
        listEl.prepend(glider);
      }
      if (listEl.getAttribute('data-has-glider') !== '1') {
        listEl.setAttribute('data-has-glider', '1');
      }
      if (instant) {
        listEl.setAttribute('data-glider-instant', '1');
      }
      const activeRow = listEl.querySelector('.amp-row.active');
      if (activeRow && activeRow.offsetHeight > 0) {
        listEl.style.setProperty('--amp-glider-x', activeRow.offsetLeft + 'px');
        listEl.style.setProperty('--amp-glider-y', activeRow.offsetTop + 'px');
        listEl.style.setProperty('--amp-glider-w', activeRow.offsetWidth + 'px');
        listEl.style.setProperty('--amp-glider-h', activeRow.offsetHeight + 'px');
        listEl.style.setProperty('--amp-glider-op', '1');
      } else {
        listEl.style.setProperty('--amp-glider-op', '0');
      }
      if (instant) {
        window.requestAnimationFrame(() => {
          if (listEl.isConnected) listEl.removeAttribute('data-glider-instant');
        });
      }
    }

    function replaySwapAnim(el) {
      if (!el) return;
      el.classList.remove('amp-swapping');
      void el.offsetWidth;
      el.classList.add('amp-swapping');
    }

    function syncPersistentEffortPanel(pickerEl, spec, opts = {}) {
      const box = pickerEl?.querySelector('.amp-effort-box');
      if (!box) return;
      if (!spec || !Array.isArray(spec.tiers) || spec.tiers.length < 2) {
        box.classList.add('is-hidden');
        return;
      }
      box.classList.remove('is-hidden');
      box.dataset.ampOrchMode = spec.isOrch ? '1' : '0';

      const n = spec.tiers.length;
      const clampedIdx = Math.max(0, Math.min(n - 1, spec.activeIdx >= 0 ? spec.activeIdx : Math.floor(n / 2)));
      const chosen = spec.tiers[clampedIdx];
      const ratio = n > 1 ? clampedIdx / (n - 1) : 1;
      const tierKey = chosen.key;
      const tierMeta = (() => {
        if (tierKey === 'minimal' || tierKey === 'low') return { tier: 'low', shimmerDur: '3.2s' };
        if (tierKey === 'xhigh' || tierKey === 'max') return { tier: 'xhigh', shimmerDur: '0.85s' };
        if (tierKey === 'high') return { tier: 'high', shimmerDur: '1.35s' };
        return { tier: 'medium', shimmerDur: '2.1s' };
      })();

      const hasPersistentDom =
        !box.querySelector('#amp-orch-effort-slot') &&
        Boolean(box.querySelector(':scope > .amp-re-head')) &&
        Boolean(box.querySelector(':scope > .amp-re-stage > #amp-cx-track')) &&
        Boolean(box.querySelector(':scope > .amp-re-stage > #amp-re-fx-canvas')) &&
        Boolean(box.querySelector(':scope > .amp-re-ticks'));

      const ticksSig = spec.tiers.map((t) => t.key).join('|');
      const buildTicksHtml = () =>
        spec.tiers.map((t, i) => (
          '<button type="button" class="amp-re-tick' + (i === clampedIdx ? ' active' : '') + '"' +
            ' data-eff-idx="' + i + '" data-eff-lbl="' + escPickerHtml(t.label) + '">' +
            escPickerHtml(t.short) +
          '</button>'
        )).join('');

      if (!hasPersistentDom) {
        if (typeof box.__agyStopFx === 'function') {
          try { box.__agyStopFx(); } catch {}
        }
        box.innerHTML =
          '<div class="amp-re-head">' +
            '<div class="amp-re-title">' +
              '<span class="amp-re-live-dot"></span>' +
              '<span>思考深度</span>' +
              '<span class="amp-re-model-chip">' + escPickerHtml(spec.chipName) + '</span>' +
            '</div>' +
            '<div class="amp-re-right">' +
              '<span class="amp-re-val" id="amp-cx-big" data-eff-lbl="' + escPickerHtml(chosen.label) + '">' + escPickerHtml(chosen.short) + '</span>' +
              '<button type="button" class="amp-re-mini-btn" id="amp-cx-bolt" data-tip="满血思考 (最高档)" title="满血思考 (最高档)">' + AMP_BOLT_SVG + '</button>' +
              '<button type="button" class="amp-re-mini-btn" id="amp-cx-reset" data-tip="重置均衡 (Med)" title="重置均衡 (Med)">' + AMP_RESET_SVG + '</button>' +
            '</div>' +
          '</div>' +
          '<div class="amp-re-stage">' +
            '<div class="amp-re-track" id="amp-cx-track" data-effort-tier="' + tierMeta.tier + '" style="--amp-r:' + ratio.toFixed(5) + ';--amp-vr:' + ratio.toFixed(5) + ';--amp-fx-dur:' + tierMeta.shimmerDur + '">' +
              '<div class="amp-re-fill"></div>' +
              '<div class="amp-re-thumb"></div>' +
            '</div>' +
            '<canvas class="amp-re-fx-canvas" id="amp-re-fx-canvas"></canvas>' +
          '</div>' +
          '<div class="amp-re-ticks" data-ticks-sig="' + escPickerHtml(ticksSig) + '">' + buildTicksHtml() + '</div>';
        syncRgbEffortTrailFx();
      } else {
        const chipEl = box.querySelector('.amp-re-model-chip');
        if (chipEl && chipEl.textContent !== spec.chipName) {
          chipEl.textContent = spec.chipName;
          if (opts.animate) replaySwapAnim(chipEl);
        }
        const ticksWrap = box.querySelector('.amp-re-ticks');
        if (ticksWrap) {
          if (ticksWrap.getAttribute('data-ticks-sig') !== ticksSig) {
            ticksWrap.setAttribute('data-ticks-sig', ticksSig);
            ticksWrap.innerHTML = buildTicksHtml();
            if (opts.animate) replaySwapAnim(ticksWrap);
          } else {
            const btns = ticksWrap.querySelectorAll('.amp-re-tick');
            for (let i = 0; i < btns.length; i++) {
              const want = i === clampedIdx;
              if (btns[i].classList.contains('active') !== want) btns[i].classList.toggle('active', want);
            }
          }
        }
        const bigEl = box.querySelector('#amp-cx-big');
        if (bigEl) {
          const prevBig = bigEl.textContent;
          if (prevBig !== chosen.short) {
            bigEl.textContent = chosen.short;
            if (opts.animate && opts.modelChanged) replaySwapAnim(bigEl);
          } else if (opts.animate && opts.modelChanged) {
            replaySwapAnim(bigEl);
          }
          if (bigEl.getAttribute('data-eff-lbl') !== chosen.label) {
            bigEl.setAttribute('data-eff-lbl', chosen.label);
          }
        }
      }

      const medIdx = (() => {
        const mi = spec.tiers.findIndex((t) => t.key === 'medium');
        return mi >= 0 ? mi : Math.floor(n / 2);
      })();
      const boltBtn = box.querySelector('#amp-cx-bolt');
      const resetBtn = box.querySelector('#amp-cx-reset');
      const isMax = n > 1 && clampedIdx >= n - 1;
      const isMed = clampedIdx === medIdx;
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

      const track = box.querySelector('#amp-cx-track');
      if (track) {
        track.style.setProperty('--amp-r', ratio.toFixed(5));
        track.style.setProperty('--amp-fx-dur', tierMeta.shimmerDur);
        if (track.getAttribute('data-effort-tier') !== tierMeta.tier) {
          track.setAttribute('data-effort-tier', tierMeta.tier);
        }
      }

      const liveCanvas = box.querySelector('#amp-re-fx-canvas');
      if (liveCanvas && liveCanvas.__agyRgbFxVer !== BRIDGE_VERSION) {
        syncRgbEffortTrailFx();
      }
      if (typeof box.__agyResetCommittedSig === 'function') {
        box.__agyResetCommittedSig((spec.isOrch ? 'orch:' : 'mod:') + spec.chipName.toLowerCase() + ':' + chosen.key);
      }
      if (!opts.animate) {
        if (typeof box.__agySnapFxTo === 'function') box.__agySnapFxTo(ratio);
      } else if (opts.modelChanged) {
        if (typeof box.__agyNudgeCrossModelFx === 'function') box.__agyNudgeCrossModelFx(ratio);
      } else {
        if (typeof box.__agyStartFx === 'function') box.__agyStartFx();
        if (opts.withBurst && typeof box.__agyFxBurst === 'function') box.__agyFxBurst();
      }
    }

    function buildRowHtmlFromCatalogItem(baseName, tone, rightTxt, isSelected, isOrch) {
      return (
        '<button type="button" class="amp-row' + (isSelected ? ' active' : '') + '"' +
          ' data-model="' + escPickerHtml(baseName) + '"' +
          ' data-agy-model-tone="' + escPickerHtml(tone) + '"' +
          (isOrch ? ' data-agy-is-orch="1"' : '') + '>' +
          '<span class="amp-name">' + escPickerHtml(baseName) + '</span>' +
          '<span class="amp-row-r">' +
            (rightTxt ? '<span class="amp-eff-txt">' + escPickerHtml(rightTxt) + '</span>' : '') +
            '<span class="amp-check">' + (isSelected ? '✓' : '') + '</span>' +
            (isOrch ? '<span class="amp-orch-chev" aria-hidden="true">›</span>' : '') +
          '</span>' +
        '</button>'
      );
    }

    function renderTabRowsFromCatalog(pickerEl, catalog, targetTab, slideDir) {
      const listEl = pickerEl?.querySelector('.amp-list');
      if (!listEl || !catalog) return;
      const tabsEl = pickerEl.querySelector('.amp-tabs');
      if (tabsEl) tabsEl.setAttribute('data-tab', targetTab);
      pickerEl.querySelectorAll('.amp-tab').forEach((tb) => {
        tb.classList.toggle('active', tb.getAttribute('data-amp-tab') === targetTab);
      });

      const entries = catalog.orderedLowers
        .map((k) => catalog.modelsByLower.get(k))
        .filter((e) => e && e.tab === targetTab);
      const blocks = [];
      if (targetTab === 'gemini') {
        if (entries.length) {
          blocks.push(entries.map((e) => {
            const eff = catalog.resolveModelEffort(e.baseLower, '');
            const isSel = !catalog.activeIsOrch && e.baseLower === catalog.activeBaseLower;
            return buildRowHtmlFromCatalogItem(e.baseName, e.tone, eff.label, isSel, false);
          }).join(''));
        }
        if (catalog.hasOrchOption) {
          const orchSt = catalog.resolveOrchState();
          const orchTxt = orchSt ? orchSt.rowText : '';
          blocks.push(buildRowHtmlFromCatalogItem('Orchestrator', detectToneForPicker('Orchestrator ' + orchTxt), orchTxt, catalog.activeIsOrch, true));
        }
      } else {
        const claudes = entries.filter((e) => e.family === 'claude');
        const others = entries.filter((e) => e.family !== 'claude');
        const mapGroup = (arr) => arr.map((e) => {
          const eff = catalog.resolveModelEffort(e.baseLower, '');
          const isSel = !catalog.activeIsOrch && e.baseLower === catalog.activeBaseLower;
          return buildRowHtmlFromCatalogItem(e.baseName, e.tone, eff.label, isSel, false);
        }).join('');
        if (claudes.length) blocks.push(mapGroup(claudes));
        if (others.length) blocks.push(mapGroup(others));
      }

      listEl.innerHTML = '<div class="amp-row-glider" aria-hidden="true"></div>' + blocks.join('<div class="amp-hairline"></div>');
      listEl.setAttribute('data-has-glider', '1');
      if (slideDir) {
        listEl.removeAttribute('data-tab-anim');
        void listEl.offsetWidth;
        listEl.setAttribute('data-tab-anim', slideDir);
      }
    }

    function reconcilePickerFromHost(pickerEl, opts = {}) {
      if (!pickerEl || !pickerEl.classList.contains('open')) return false;
      const catalog = readHostModelCatalog();
      if (!catalog) return false;
      try {
        if (opts.syncActiveTab) {
          const wantTab = catalog.activeIsOrch
            ? 'gemini'
            : (catalog.modelsByLower.get(catalog.activeBaseLower)?.tab || 'gemini');
          const curTab = pickerEl.querySelector('.amp-tabs')?.getAttribute('data-tab') || 'gemini';
          if (curTab !== wantTab) {
            renderTabRowsFromCatalog(pickerEl, catalog, wantTab, '');
          }
        }

        const rows = pickerEl.querySelectorAll('.amp-row');
        for (const row of rows) {
          const isOrch = row.getAttribute('data-agy-is-orch') === '1';
          const baseName = (row.getAttribute('data-model') || '').trim();
          const baseLower = baseName.toLowerCase();
          const isSelected = isOrch
            ? catalog.activeIsOrch
            : (!catalog.activeIsOrch && baseLower === catalog.activeBaseLower);
          if (row.classList.contains('active') !== isSelected) {
            row.classList.toggle('active', isSelected);
          }
          const chk = row.querySelector('.amp-check');
          if (chk) {
            const wantChk = isSelected ? '✓' : '';
            if (chk.textContent !== wantChk) chk.textContent = wantChk;
          }
          let wantTxt = '';
          if (isOrch) {
            wantTxt = catalog.resolveOrchState()?.rowText || '';
          } else {
            const curDomEff = (row.querySelector('.amp-eff-txt')?.textContent || '').trim();
            wantTxt = catalog.resolveModelEffort(baseLower, curDomEff).label;
          }
          let effSpan = row.querySelector('.amp-eff-txt');
          if (wantTxt) {
            if (!effSpan) {
              const rowRight = row.querySelector('.amp-row-r');
              if (rowRight) {
                effSpan = document.createElement('span');
                effSpan.className = 'amp-eff-txt';
                rowRight.insertBefore(effSpan, rowRight.firstChild);
              }
            }
            if (effSpan && effSpan.textContent !== wantTxt) {
              effSpan.textContent = wantTxt;
            }
          }
          if (isOrch && wantTxt) {
            const nextTone = detectToneForPicker('Orchestrator ' + wantTxt);
            if (row.getAttribute('data-agy-model-tone') !== nextTone) {
              row.setAttribute('data-agy-model-tone', nextTone);
            }
          }
        }

        let effortSpec = null;
        if (catalog.activeIsOrch) {
          const orchSt = catalog.resolveOrchState();
          if (orchSt && orchSt.tiers.length >= 2) {
            effortSpec = {
              chipName: orchSt.subBase,
              tiers: orchSt.tiers,
              activeIdx: orchSt.effortIdx,
              isOrch: true,
            };
          }
        } else if (catalog.activeBaseLower) {
          const eff = catalog.resolveModelEffort(catalog.activeBaseLower, catalog.activeEffortLabel);
          if (eff.tiers.length >= 2) {
            effortSpec = {
              chipName: catalog.activeBaseName,
              tiers: eff.tiers,
              activeIdx: eff.idx,
              isOrch: false,
            };
          }
        }

        syncPersistentEffortPanel(pickerEl, effortSpec, {
          animate: Boolean(opts.animateSlider),
          modelChanged: Boolean(opts.modelChanged),
          withBurst: Boolean(opts.withBurst),
        });
        syncRowGlider(pickerEl, Boolean(opts.instantGlider));
        anchorPickerBottomSteady(pickerEl, catalog.triggerBtn);
        openOrSyncOrchFlyout(pickerEl, catalog, null, false);
        return true;
      } finally {
        try { pickerObs?.takeRecords(); } catch {}
      }
    }

    function onPickerClickCapture(e) {
      const pickerEl = observedPickerEl || document.getElementById('agy-model-picker');
      if (!pickerEl || !pickerEl.classList.contains('open')) return;
      const t = e.target instanceof Element ? e.target : null;
      if (!t) return;

      const tabBtn = t.closest('.amp-tab');
      if (tabBtn && pickerEl.contains(tabBtn)) {
        const nextTab = tabBtn.getAttribute('data-amp-tab');
        const curTab = pickerEl.querySelector('.amp-tabs')?.getAttribute('data-tab') || 'gemini';
        if (!nextTab) return;
        const effBox = pickerEl.querySelector('.amp-effort-box');
        if (effBox && typeof effBox.__agyFlushDeferredEffort === 'function') {
          effBox.__agyFlushDeferredEffort();
        }
        const catalog = readHostModelCatalog({ persistActive: false });
        if (!catalog) return;
        e.stopImmediatePropagation();
        e.stopPropagation();
        e.preventDefault();
        if (nextTab === curTab) return;
        closeOrchFlyoutDom();
        const slideDir = nextTab === 'other' ? 'right' : 'left';
        renderTabRowsFromCatalog(pickerEl, catalog, nextTab, slideDir);
        if (typeof window.__agyMpBridge?.setTab === 'function') {
          window.__agyMpBridge.setTab(nextTab);
        }
        reconcilePickerFromHost(pickerEl, { instantGlider: true, animateSlider: false });
        return;
      }

      const rowBtn = t.closest('.amp-row');
      if (rowBtn && pickerEl.contains(rowBtn)) {
        const effBox = pickerEl.querySelector('.amp-effort-box');
        if (effBox && typeof effBox.__agyFlushDeferredEffort === 'function') {
          effBox.__agyFlushDeferredEffort();
        }
        const catalog = readHostModelCatalog({ persistActive: false });
        if (!catalog) return;
        e.stopImmediatePropagation();
        e.stopPropagation();
        e.preventDefault();
        if (effBox && typeof effBox.__agyResetCommittedSig === 'function') {
          effBox.__agyResetCommittedSig();
        }

        const isOrch = rowBtn.getAttribute('data-agy-is-orch') === '1';
        if (isOrch) {
          const orchSt = catalog.resolveOrchState();
          const modelChanged = !catalog.activeIsOrch;
          if (orchSt) {
            tryDirectHostEffortCommit(orchSt.subBase, orchSt.effortLabel, true);
          }
          reconcilePickerFromHost(pickerEl, {
            instantGlider: false,
            animateSlider: true,
            modelChanged,
          });
          openOrSyncOrchFlyout(pickerEl, readHostModelCatalog() || catalog, rowBtn, true);
          return;
        }

        closeOrchFlyoutDom();
        const baseName = (rowBtn.getAttribute('data-model') || '').trim();
        if (!baseName) return;
        const baseLower = baseName.toLowerCase();
        const rowEffTxt = (rowBtn.querySelector('.amp-eff-txt')?.textContent || '').trim();
        const resolved = catalog.resolveModelEffort(baseLower, rowEffTxt);
        const modelChanged = catalog.activeIsOrch || catalog.activeBaseLower !== baseLower;
        if (!tryDirectHostEffortCommit(baseName, resolved.label, false)) {
          return;
        }
        reconcilePickerFromHost(pickerEl, {
          instantGlider: false,
          animateSlider: true,
          modelChanged,
        });
      }
    }

    function onPickerPointerOver(e) {
      const pickerEl = observedPickerEl;
      if (!pickerEl || !pickerEl.classList.contains('open')) return;
      const t = e.target instanceof Element ? e.target : null;
      const orchRow = t ? t.closest('.amp-row[data-agy-is-orch="1"]') : null;
      if (orchRow && pickerEl.contains(orchRow)) {
        clearUnifiedOrchFlyoutTimer();
        const catalog = readHostModelCatalog({ persistActive: false });
        if (catalog) openOrSyncOrchFlyout(pickerEl, catalog, orchRow, true);
      }
    }

    function onPickerPointerOut(e) {
      const pickerEl = observedPickerEl;
      if (!pickerEl || !pickerEl.classList.contains('open')) return;
      const t = e.target instanceof Element ? e.target : null;
      const orchRow = t ? t.closest('.amp-row[data-agy-is-orch="1"]') : null;
      if (!orchRow || !pickerEl.contains(orchRow)) return;
      const rel = e.relatedTarget instanceof Element ? e.relatedTarget : null;
      if (rel && (orchRow.contains(rel) || rel.closest('#agy-orch-flyout'))) return;
      scheduleUnifiedOrchFlyoutClose(180);
    }

    function onOrchFlyoutClickCapture(e) {
      const t = e.target instanceof Element ? e.target : null;
      if (!t) return;
      const pill = t.closest('#agy-orch-flyout .amp-sub-pill');
      if (!pill) return;
      const pickerEl = observedPickerEl || document.getElementById('agy-model-picker');
      const effBox = pickerEl?.querySelector('.amp-effort-box');
      if (effBox && typeof effBox.__agyFlushDeferredEffort === 'function') {
        effBox.__agyFlushDeferredEffort();
      }
      const catalog = readHostModelCatalog();
      if (!pickerEl || !catalog) return;
      e.stopImmediatePropagation();
      e.stopPropagation();
      e.preventDefault();

      const subBase = (pill.getAttribute('data-sub-base') || '').trim();
      if (!subBase) return;
      const subLower = subBase.toLowerCase();
      const subEntry = catalog.orchPlannersByLower.get(subLower);
      if (!subEntry || !subEntry.tiers.length) return;
      const saved = loadSavedModelEfforts();
      const idx = matchBestEffortIndex(subEntry.tiers, saved['orch::' + subLower] || 'Medium');
      const chosen = subEntry.tiers[Math.max(0, idx)];
      const prevOrchSt = catalog.resolveOrchState();
      const modelChanged = !catalog.activeIsOrch || !prevOrchSt || prevOrchSt.subLower !== subLower;
      if (!tryDirectHostEffortCommit(subEntry.baseName, chosen.label, true)) return;
      reconcilePickerFromHost(pickerEl, {
        instantGlider: false,
        animateSlider: true,
        modelChanged,
      });
      openOrSyncOrchFlyout(pickerEl, readHostModelCatalog() || catalog, null, true);
    }

    function onPickerAnimStart(e) {
      if (typeof e?.animationName === 'string' && e.animationName.startsWith('agy-slider-')) {
        syncEffortFlowSpeed(false);
      }
    }

    document.addEventListener('click', onOrchFlyoutClickCapture, true);

    function ensurePickerFlowObserver() {
      syncRgbEffortTrailFx();
      const pickerEl = document.getElementById('agy-model-picker');
      if (pickerEl === observedPickerEl) return;
      if (pickerObs) {
        try { pickerObs.disconnect(); } catch {}
        pickerObs = null;
      }
      if (pickerObsRaf) {
        cancelAnimationFrame(pickerObsRaf);
        pickerObsRaf = 0;
      }
      if (observedPickerEl) {
        try { observedPickerEl.removeEventListener('animationstart', onPickerAnimStart); } catch {}
        try { observedPickerEl.removeEventListener('click', onPickerClickCapture, true); } catch {}
        try { observedPickerEl.removeEventListener('pointerover', onPickerPointerOver); } catch {}
        try { observedPickerEl.removeEventListener('pointerout', onPickerPointerOut); } catch {}
      }
      observedPickerEl = pickerEl;
      if (!pickerEl) return;
      let wasPickerOpen = pickerEl.classList.contains('open');
      if (wasPickerOpen) {
        reconcilePickerFromHost(pickerEl, { instantGlider: true, animateSlider: false, syncActiveTab: true });
      }
      pickerObs = new MutationObserver((mutations) => {
        const isOpenNow = pickerEl.classList.contains('open');
        if (isOpenNow && !wasPickerOpen) {
          wasPickerOpen = true;
          reconcilePickerFromHost(pickerEl, { instantGlider: true, animateSlider: false, syncActiveTab: true });
          syncEffortFlowSpeed(true);
          return;
        }
        if (!isOpenNow && wasPickerOpen) {
          wasPickerOpen = false;
          closeOrchFlyoutDom();
          const effBox = pickerEl.querySelector('.amp-effort-box');
          if (effBox && typeof effBox.__agyFlushDeferredEffort === 'function') {
            effBox.__agyFlushDeferredEffort();
          }
          return;
        }
        wasPickerOpen = isOpenNow;
        if (!isOpenNow) return;

        const liveCanvas = pickerEl.querySelector('#amp-re-fx-canvas');
        if (liveCanvas && liveCanvas.__agyRgbFxVer !== BRIDGE_VERSION) {
          syncRgbEffortTrailFx();
        }
        let externalListOrBoxMutation = false;
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          const el = m.target && m.target.nodeType === 1 ? m.target : m.target?.parentElement;
          if (!el) continue;
          if (m.type === 'childList' && (el.classList.contains('amp-list') || el.classList.contains('amp-effort-box') || el.id === 'amp-orch-effort-slot')) {
            externalListOrBoxMutation = true;
            break;
          }
        }
        if (!externalListOrBoxMutation) return;

        if (pickerObsRaf) return;
        pickerObsRaf = requestAnimationFrame(() => {
          pickerObsRaf = 0;
          reconcilePickerFromHost(pickerEl, { instantGlider: false, animateSlider: false });
          syncEffortFlowSpeed(true);
          syncRgbEffortTrailFx();
        });
      });
      pickerObs.observe(pickerEl, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-eff-lbl', 'class'],
      });
      pickerEl.addEventListener('animationstart', onPickerAnimStart);
      pickerEl.addEventListener('click', onPickerClickCapture, true);
      pickerEl.addEventListener('pointerover', onPickerPointerOver);
      pickerEl.addEventListener('pointerout', onPickerPointerOut);
      syncEffortFlowSpeed(true);
    }

    window.__agyKitFindCommandsService = findCommandsService;
    window.__agyKitTriggerToggleAuxPane = triggerToggleAuxPane;
    window.__agyKitSyncEffortFlow = syncEffortFlowSpeed;
    window.__agyKitResolveEffortTier = resolveEffortTier;

    const FALLBACK_BTN_ID = 'agy-kit-aux-toggle-fallback';
    const DOCK_SVG = '<span class="relative flex items-center justify-center" style="width: 18px; height: 18px;"><span class="absolute inset-0 flex items-center justify-center"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM580-200V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H580Z"></path></svg></span></span>';

    function createFallbackAuxButton() {
      const btn = document.createElement('button');
      btn.id = FALLBACK_BTN_ID;
      btn.type = 'button';
      btn.setAttribute('data-agy-kit-fallback-aux', '1');
      btn.setAttribute('aria-label', '切换右侧面板');
      btn.setAttribute('title', '切换右侧面板 (⌘⇧B)');
      btn.className = 'agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center h-7 w-7 shrink-0 rounded-lg bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary notranslate';
      btn.innerHTML = DOCK_SVG;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        triggerToggleAuxPane();
      });
      return btn;
    }

    function syncAuxSidebarFallbackButton() {
      try {
        const nativeBtn = document.querySelector('[data-testid="toggle-aux-sidebar"]');
        let btn = document.getElementById(FALLBACK_BTN_ID);
        if (nativeBtn) {
          if (btn) btn.remove();
          return;
        }

        const moreBtn = document.querySelector('[data-testid="pane-titlebar-toolbar"] [data-testid="titlebar-more-actions"]') ||
          document.querySelector('[data-testid="titlebar-more-actions"]');
        const toolbar = document.querySelector('[data-testid="pane-titlebar-toolbar"]');
        const targetParent = moreBtn?.parentElement || toolbar?.firstElementChild || toolbar;

        if (!btn) btn = createFallbackAuxButton();

        if (targetParent) {
          btn.classList.remove('agy-kit-fallback-fixed');
          if (moreBtn && moreBtn.parentElement === targetParent) {
            if (moreBtn.nextElementSibling !== btn) {
              moreBtn.insertAdjacentElement('afterend', btn);
            }
          } else if (btn.parentElement !== targetParent) {
            targetParent.appendChild(btn);
          }
        } else if (document.body) {
          btn.classList.add('agy-kit-fallback-fixed');
          if (btn.parentElement !== document.body) {
            document.body.appendChild(btn);
          }
        }
      } catch {}
    }

    /* Composer Top-Right Quick Prompt Dock (Responsive: Wide BTW+PROMPTS <-> Compact Icon-Only) */
    const QUICK_DOCK_ID = 'agy-quick-dock';
    const BTW_PILL_ID = 'agy-btw-pill';
    const PROMPTS_PILL_ID = 'agy-prompts-pill';
    const QUICK_POPOVER_ID = 'agy-quick-popover';
    const QUICK_SUBPOP_ID = 'agy-quick-subpopover';
    const AGY_BTW_ICO = '<svg class="agb-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3v12"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/><path d="M14 6h-2a4 4 0 0 0-4 4"/></svg>';
    const AGY_PROMPTS_ICO = '<svg class="agb-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z"/></svg>';
    const AGY_GIT_MAIN_ICO = '<svg class="agb-ico" data-git-ico="main" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="3" x2="12" y2="8.5"/><circle cx="12" cy="12" r="3.5"/><line x1="12" y1="15.5" x2="12" y2="21"/></svg>';
    const AGY_GIT_BRANCH_ICO = '<svg class="agb-ico" data-git-ico="branch" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></svg>';
    const AGY_QUICK_CHEV = '<svg class="agb-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
    const AGY_SUB_CHEV = '<svg class="aqp-sub-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>';

    const HANDOFF_PROMPT_TEXT = [
      '请为当前对话执行一次完整的 Handoff 交接：',
      '1. 总结当前对话的全部重点：包括已完成的工作、关键决策与约束、涉及的文件路径/改动与当前状态、已踩坑点以及尚未解决的问题。',
      '2. 使用 conversations 技能（ConversationService/CreateConversation）自动新开一个对话（若当前处于项目中则沿用 $ANTIGRAVITY_PROJECT_ID），将这份完整的 Handoff 总结与上下文直接作为新对话的初始提示词交接过去，并在当前对话中返回新对话链接方便我一键切换。',
      '3. 明确要求新对话先将所有下一步要做的任务全部整理写入执行计划（Plan / Steps）中，再按计划继续推进。',
      '4. 新对话的名称与之前的对话名字保持不变（使用 conversations 技能读取当前对话标题，并将新对话重命名为相同名称）。',
    ].join('\\n');

    const CLEAN_EXEC_PROMPT_TEXT = [
      '请为当前对话执行「去噪开新执行」：',
      '1. 彻底忽略前面所有试错过程、无效排查与已推翻的旧思路，只提取你最后给出的定稿整改方案、核心结论与完整可执行指令（若我在本消息中附带了新的修改要求，请一并整合进最终执行指令）。',
      '2. 使用 conversations 技能（ConversationService/CreateConversation）自动新开一个干净对话（若当前处于项目中则沿用 $ANTIGRAVITY_PROJECT_ID），将这份去噪后的最终方案与完整执行指令直接作为新对话的初始提示词发过去立即执行，并在当前对话中返回新对话链接方便我一键切换。',
      '3. 新对话名称与当前对话保持一致（使用 conversations 技能读取当前对话标题并重命名），且不要在新对话中携带前面踩过的坑或历史包袱。',
    ].join('\\n');

    const QUICK_PINNED_ITEMS = [
      {
        id: 'handoff',
        tag: 'HANDOFF',
        label: 'Handoff 交接',
        tone: 'accent',
        action: 'insert',
        mode: 'append',
        text: HANDOFF_PROMPT_TEXT,
      },
      {
        id: 'clean-exec',
        tag: 'CLEAN',
        label: '去噪开新执行',
        tone: 'emerald',
        action: 'insert',
        mode: 'append',
        text: CLEAN_EXEC_PROMPT_TEXT,
      },
      {
        id: 'btw',
        tag: 'BTW',
        label: '/btw 分支侧聊',
        tone: 'sky',
        action: 'insert',
        mode: 'prefix',
        text: '/btw ',
      },
    ];

    const QUICK_PROMPT_GROUPS = [
      {
        id: 'plan',
        title: '推进与规划',
        tone: 'accent',
        items: [
          {
            id: 'plan',
            tag: 'PLAN',
            label: '先出计划再动手',
            desc: '拆解改动点、风险与验收标准，确认后再执行',
            action: 'insert',
            mode: 'append',
            text: '先不要改代码或文件，请按当前需求拆出清晰的执行计划（列出改动点、潜在风险与验收标准），等我确认后再动手。',
          },
          {
            id: 'grill',
            tag: 'GRILL',
            label: '反向追问对齐',
            desc: '先用选择题问清模糊需求与边界 (/grill-me)',
            action: 'insert',
            mode: 'prefix',
            text: '/grill-me ',
          },
          {
            id: 'goal',
            tag: 'GOAL',
            label: '死磕到底模式',
            desc: '长任务/过夜模式，彻底做完验完才停止 (/goal)',
            action: 'insert',
            mode: 'prefix',
            text: '/goal ',
          },
        ],
      },
      {
        id: 'qa',
        title: '质检与收尾',
        tone: 'emerald',
        items: [
          {
            id: 'verify',
            tag: 'VERIFY',
            label: '真实验收自查',
            desc: '实跑命令/测试/构建，凭真实证据确认零回归',
            action: 'insert',
            mode: 'append',
            text: '请对刚才的全部改动做一次完整验收：运行实际命令、测试或构建确认无报错，逐项核对是否满足原需求且无回归，贴出关键验证证据后再汇报。',
          },
          {
            id: 'review',
            tag: 'REVIEW',
            label: '批判性复审',
            desc: '严审当前改动或方案，直指 Bug、遗漏与过度设计',
            action: 'insert',
            mode: 'append',
            text: '请以严格审阅者视角复查刚才的改动或当前方案：直接挑出最可能出 Bug、遗漏边界条件、存在安全/性能隐患或过度设计的地方，只列干货问题与具体改进建议。',
          },
          {
            id: 'sync',
            tag: 'SYNC',
            label: '同步项目日志',
            desc: '运行 plog check，更新分区日志并 stamp',
            action: 'insert',
            mode: 'append',
            text: '请按项目日志规范执行 plog check，把本轮进展、最新状态与待办同步到对应分区日志并完成 stamp。',
          },
        ],
      },
      {
        id: 'debug',
        title: '排障与止损',
        tone: 'amber',
        items: [
          {
            id: 'debug',
            tag: 'DEBUG',
            label: '系统化查根因',
            desc: '先暂停修改，查日志复现定位确定根因再修',
            action: 'insert',
            mode: 'append',
            text: '先暂停继续修改，请用系统化排障方式定位根因：列出最小复现步骤、检查真实报错日志与运行状态，找出确定根因后再给出修复方案。',
          },
          {
            id: 'rollback',
            tag: 'ROLLBACK',
            label: '安全回退止损',
            desc: '汇总本轮改动文件并评估最安全的回退方案',
            action: 'insert',
            mode: 'append',
            text: '刚才的改动方向不对，请先列出本轮修改过的所有文件与变更摘要，评估最安全的回退方案，等我确认后再恢复。',
          },
        ],
      },
      {
        id: 'ops',
        title: '快捷操作',
        tone: 'sky',
        items: [
          {
            id: 'copy',
            tag: 'COPY',
            label: '复制最新回复',
            desc: '一键把智能体最后一条完整回答复制到剪贴板',
            action: 'copy_last',
          },
          {
            id: 'clear',
            tag: 'CLEAR',
            label: '清空输入框',
            desc: '一键清空当前对话框里正在编辑的内容',
            action: 'clear_composer',
          },
          {
            id: 'retry',
            tag: 'RETRY',
            label: '换思路重答',
            desc: '换一个更简洁直接的思路重新给出方案',
            action: 'insert',
            mode: 'append',
            text: '刚才的回答不够理想，请换一个更简洁直接的思路重新给出方案，重点解决核心问题。',
          },
        ],
      },
    ];

    let quickDockResizeObs = null;
    let quickDockObservedComp = null;
    let quickDockRaf = 0;
    let quickPopOpen = false;
    let quickActiveGroupId = null;
    let quickSubCloseTimer = 0;

    function getVisibleComposerForQuickDock() {
      const all = document.querySelectorAll('.surface-composer');
      for (let i = 0; i < all.length; i++) {
        const r = all[i].getBoundingClientRect();
        if (r.width > 80 && r.height > 20) return all[i];
      }
      return null;
    }

    function getVisibleComposerEditor() {
      const comp = getVisibleComposerForQuickDock();
      return comp
        ? comp.querySelector('[data-lexical-editor="true"], [contenteditable="true"], textarea')
        : document.querySelector('.surface-composer [data-lexical-editor="true"], .surface-composer [contenteditable="true"], .surface-composer textarea');
    }

    function moveCaretToEdge(editor, toEnd) {
      try {
        const sel = window.getSelection();
        if (!sel) return;
        const range = document.createRange();
        range.selectNodeContents(editor);
        range.collapse(!toEnd);
        sel.removeAllRanges();
        sel.addRange(range);
      } catch {}
    }

    function pasteIntoComposerEditor(editor, text) {
      if (!editor || !text) return false;
      try {
        editor.focus();
        if (typeof DataTransfer === 'function' && typeof ClipboardEvent === 'function') {
          const dt = new DataTransfer();
          dt.setData('text/plain', text);
          editor.dispatchEvent(new ClipboardEvent('paste', {
            bubbles: true,
            cancelable: true,
            clipboardData: dt,
          }));
          return true;
        }
        if (typeof document.execCommand === 'function') {
          return document.execCommand('insertText', false, text);
        }
      } catch {}
      return false;
    }

    function clearComposerEditor() {
      const editor = getVisibleComposerEditor();
      if (!editor) return false;
      try {
        if (editor.tagName === 'TEXTAREA') {
          const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
          if (setter) setter.call(editor, '');
          else editor.value = '';
          editor.dispatchEvent(new Event('input', { bubbles: true }));
          editor.focus();
          return true;
        }
        editor.focus();
        const sel = window.getSelection();
        if (sel) {
          const range = document.createRange();
          range.selectNodeContents(editor);
          sel.removeAllRanges();
          sel.addRange(range);
        }
        if (typeof document.execCommand === 'function') {
          document.execCommand('delete', false);
        }
        if ((editor.innerText || editor.textContent || '').trim()) {
          editor.dispatchEvent(new InputEvent('beforeinput', {
            bubbles: true,
            cancelable: true,
            inputType: 'deleteContentBackward',
          }));
        }
        return true;
      } catch {}
      return false;
    }

    function copyLastAssistantReply() {
      try {
        const root = document.querySelector('main') || document.body;
        if (!root) return false;
        const candidates = [];
        const selectors = [
          '[data-testid*="assistant-message"]',
          '[data-message-author-role="assistant"]',
          '.prose',
          '[class*="markdown"]',
        ];
        for (let s = 0; s < selectors.length; s++) {
          const nodes = root.querySelectorAll(selectors[s]);
          for (let i = 0; i < nodes.length; i++) {
            const el = nodes[i];
            if (el.closest('.surface-composer, #agy-quick-dock, #agy-quick-popover, #agy-git-dock, #agy-git-popover, #agy-gh-popover, nav, [role="navigation"]')) continue;
            const rc = el.getBoundingClientRect();
            if (rc.width < 40 || rc.height < 12) continue;
            const txt = (el.innerText || '').trim();
            if (txt.length > 0) candidates.push({ el, txt });
          }
          if (candidates.length > 0) break;
        }
        if (candidates.length === 0) return false;
        const latest = candidates[candidates.length - 1].txt;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          void navigator.clipboard.writeText(latest);
          return true;
        }
        const ta = document.createElement('textarea');
        ta.value = latest;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch {}
      return false;
    }

    function insertQuickPromptIntoComposer(text, mode) {
      const editor = getVisibleComposerEditor();
      if (editor) {
        try {
          const rawExisting = editor.tagName === 'TEXTAREA'
            ? (editor.value || '')
            : (editor.innerText || editor.textContent || '');
          const trimmed = rawExisting.trim();
          const prefixToken = text.trim();
          if (editor.tagName === 'TEXTAREA') {
            let nextVal = text;
            if (mode === 'prefix') {
              if (prefixToken && trimmed.startsWith(prefixToken)) {
                editor.focus();
                editor.setSelectionRange(editor.value.length, editor.value.length);
                return true;
              }
              nextVal = trimmed ? (text + rawExisting.replace(/^\\s+/, '')) : text;
            } else {
              nextVal = trimmed ? (rawExisting.replace(/\\s*$/, '') + '\\n' + text) : text;
            }
            const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
            if (setter) setter.call(editor, nextVal);
            else editor.value = nextVal;
            editor.dispatchEvent(new Event('input', { bubbles: true }));
            editor.focus();
            editor.setSelectionRange(nextVal.length, nextVal.length);
            return true;
          }

          editor.focus();
          if (mode === 'prefix') {
            if (prefixToken && trimmed.startsWith(prefixToken)) {
              moveCaretToEdge(editor, true);
              return true;
            }
            if (trimmed) {
              moveCaretToEdge(editor, false);
              const ok = pasteIntoComposerEditor(editor, text);
              window.setTimeout(() => moveCaretToEdge(editor, true), 0);
              if (ok) return true;
            } else {
              const ok = pasteIntoComposerEditor(editor, text);
              window.setTimeout(() => moveCaretToEdge(editor, true), 0);
              if (ok) return true;
            }
          } else {
            const payload = trimmed ? ('\\n' + text) : text;
            if (trimmed) moveCaretToEdge(editor, true);
            if (pasteIntoComposerEditor(editor, payload)) {
              window.setTimeout(() => moveCaretToEdge(editor, true), 0);
              return true;
            }
          }
        } catch {}
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          void navigator.clipboard.writeText(text);
        }
      } catch {}
      return false;
    }

    function flashQuickPill(pillEl, tempText, fallbackTag) {
      if (!pillEl) return;
      pillEl.setAttribute('data-quick-flash', '1');
      const fl = pillEl.querySelector('.agb-flash-txt');
      const tag = pillEl.querySelector('.agb-tag');
      if (fl) fl.textContent = tempText;
      if (tag && fallbackTag) tag.textContent = tempText;
      if (pillEl.__agyFlashTimer) window.clearTimeout(pillEl.__agyFlashTimer);
      pillEl.__agyFlashTimer = window.setTimeout(() => {
        pillEl.__agyFlashTimer = 0;
        if (!pillEl.isConnected) return;
        pillEl.removeAttribute('data-quick-flash');
        const curFl = pillEl.querySelector('.agb-flash-txt');
        const curTag = pillEl.querySelector('.agb-tag');
        if (curFl) curFl.textContent = '';
        if (curTag && fallbackTag) curTag.textContent = fallbackTag;
      }, 1200);
    }

    function cancelQuickSubClose() {
      if (quickSubCloseTimer) {
        window.clearTimeout(quickSubCloseTimer);
        quickSubCloseTimer = 0;
      }
    }

    function closeQuickSubpopover() {
      cancelQuickSubClose();
      quickActiveGroupId = null;
      const sub = document.getElementById(QUICK_SUBPOP_ID);
      if (sub) sub.classList.remove('open');
      const pop = document.getElementById(QUICK_POPOVER_ID);
      if (pop) {
        pop.querySelectorAll('.aqp-cat-row[data-active="1"]').forEach((r) => r.removeAttribute('data-active'));
      }
    }

    function scheduleQuickSubClose() {
      cancelQuickSubClose();
      quickSubCloseTimer = window.setTimeout(() => {
        quickSubCloseTimer = 0;
        closeQuickSubpopover();
      }, 150);
    }

    function closeQuickPopover() {
      closeQuickSubpopover();
      quickPopOpen = false;
      const pop = document.getElementById(QUICK_POPOVER_ID);
      if (pop) pop.classList.remove('open');
      const pill = document.getElementById(PROMPTS_PILL_ID);
      if (pill) pill.setAttribute('data-quick-open', '0');
    }

    function positionQuickPopover() {
      const pop = document.getElementById(QUICK_POPOVER_ID);
      const pill = document.getElementById(PROMPTS_PILL_ID);
      if (!pop || !pill || !quickPopOpen) return;
      const pr = pill.getBoundingClientRect();
      const pw = pop.offsetWidth || 196;
      const left = Math.max(8, Math.min(window.innerWidth - pw - 10, pr.right - pw));
      const bottom = Math.max(12, Math.round(window.innerHeight - pr.top + 6));
      pop.style.left = Math.round(left) + 'px';
      pop.style.bottom = bottom + 'px';
      pop.style.top = 'auto';
    }

    function positionQuickSubpopover(catRowEl) {
      const sub = document.getElementById(QUICK_SUBPOP_ID);
      const pop = document.getElementById(QUICK_POPOVER_ID);
      if (!sub || !pop || !catRowEl) return;
      const popRect = pop.getBoundingClientRect();
      const rowRect = catRowEl.getBoundingClientRect();
      const subW = sub.offsetWidth || 292;
      const subH = sub.offsetHeight || 220;
      let left = popRect.left - subW - 6;
      if (left < 8) left = Math.min(window.innerWidth - subW - 8, popRect.right + 6);
      let top = rowRect.top - 6;
      if (top + subH > window.innerHeight - 10) {
        top = Math.max(8, window.innerHeight - subH - 10);
      }
      sub.style.left = Math.round(left) + 'px';
      sub.style.top = Math.round(top) + 'px';
      sub.style.bottom = 'auto';
    }

    function runQuickPromptItem(item) {
      const promptsPill = document.getElementById(PROMPTS_PILL_ID);
      closeQuickPopover();
      if (item.action === 'copy_last') {
        const ok = copyLastAssistantReply();
        flashQuickPill(promptsPill, ok ? '✓ 已复制' : '无回复', 'PROMPTS');
        return;
      }
      if (item.action === 'clear_composer') {
        clearComposerEditor();
        flashQuickPill(promptsPill, '✓ 已清空', 'PROMPTS');
        return;
      }
      insertQuickPromptIntoComposer(item.text, item.mode || 'append');
      flashQuickPill(promptsPill, '✓ ' + item.tag, 'PROMPTS');
    }

    function ensureQuickSubpopoverEl() {
      let sub = document.getElementById(QUICK_SUBPOP_ID);
      if (sub) return sub;
      sub = document.createElement('div');
      sub.id = QUICK_SUBPOP_ID;
      sub.className = 'notranslate';
      sub.addEventListener('pointerenter', () => cancelQuickSubClose());
      sub.addEventListener('pointerleave', () => scheduleQuickSubClose());
      if (document.body) document.body.appendChild(sub);
      return sub;
    }

    function openQuickSubpopover(group, catRowEl) {
      cancelQuickSubClose();
      const sub = ensureQuickSubpopoverEl();
      const pop = document.getElementById(QUICK_POPOVER_ID);
      if (!sub || !pop || !group) return;
      quickActiveGroupId = group.id;
      pop.querySelectorAll('.aqp-cat-row').forEach((r) => {
        if (r === catRowEl) r.setAttribute('data-active', '1');
        else r.removeAttribute('data-active');
      });
      sub.setAttribute('data-tone', group.tone);
      sub.innerHTML = '';

      const head = document.createElement('div');
      head.className = 'aqp-head';
      head.innerHTML =
        '<span class="aqp-sub-title"><span class="aqp-group-dot"></span><span>' + group.title + '</span></span>' +
        '<span class="aqp-count">' + group.items.length + ' 项</span>';
      sub.appendChild(head);

      const list = document.createElement('div');
      list.className = 'aqp-list';
      for (let i = 0; i < group.items.length; i++) {
        const item = group.items[i];
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'aqp-row';
        row.setAttribute('data-quick-item', item.id);
        row.innerHTML =
          '<span class="aqp-row-tag">' + item.tag + '</span>' +
          '<span class="aqp-row-copy">' +
            '<span class="aqp-row-name">' + item.label + '</span>' +
            '<span class="aqp-row-desc">' + item.desc + '</span>' +
          '</span>';
        row.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          runQuickPromptItem(item);
        });
        list.appendChild(row);
      }
      sub.appendChild(list);
      sub.classList.add('open');
      positionQuickSubpopover(catRowEl);
    }

    function ensureQuickPopoverEl() {
      let pop = document.getElementById(QUICK_POPOVER_ID);
      if (pop) return pop;
      pop = document.createElement('div');
      pop.id = QUICK_POPOVER_ID;
      pop.className = 'notranslate';
      pop.addEventListener('pointerenter', () => cancelQuickSubClose());
      pop.addEventListener('pointerleave', () => scheduleQuickSubClose());

      const head = document.createElement('div');
      head.className = 'aqp-head';
      head.innerHTML = '<span class="aqp-title">快捷指令</span>';
      pop.appendChild(head);

      const pinnedList = document.createElement('div');
      pinnedList.className = 'aqp-pinned-list';
      for (let p = 0; p < QUICK_PINNED_ITEMS.length; p++) {
        const item = QUICK_PINNED_ITEMS[p];
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'aqp-pin-row';
        row.setAttribute('data-tone', item.tone);
        row.setAttribute('data-quick-item', item.id);
        row.innerHTML =
          '<span class="aqp-pin-tag">' + item.tag + '</span>' +
          '<span class="aqp-pin-name">' + item.label + '</span>';
        row.addEventListener('pointerenter', () => closeQuickSubpopover());
        row.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          runQuickPromptItem(item);
        });
        pinnedList.appendChild(row);
      }
      pop.appendChild(pinnedList);

      const div = document.createElement('div');
      div.className = 'aqp-divider';
      pop.appendChild(div);

      const list = document.createElement('div');
      list.className = 'aqp-cat-list';
      for (let g = 0; g < QUICK_PROMPT_GROUPS.length; g++) {
        const group = QUICK_PROMPT_GROUPS[g];
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'aqp-cat-row';
        row.setAttribute('data-tone', group.tone);
        row.setAttribute('data-group-id', group.id);
        row.innerHTML =
          '<span class="aqp-cat-l">' +
            AGY_SUB_CHEV +
            '<span class="aqp-group-dot"></span>' +
            '<span class="aqp-cat-name">' + group.title + '</span>' +
          '</span>' +
          '<span class="aqp-cat-num">' + group.items.length + '</span>';
        row.addEventListener('pointerenter', () => openQuickSubpopover(group, row));
        row.addEventListener('focus', () => openQuickSubpopover(group, row));
        row.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          openQuickSubpopover(group, row);
        });
        list.appendChild(row);
      }
      pop.appendChild(list);
      if (document.body) document.body.appendChild(pop);
      return pop;
    }

    function openQuickPopover() {
      const pop = ensureQuickPopoverEl();
      if (!pop) return;
      quickPopOpen = true;
      pop.classList.add('open');
      const pill = document.getElementById(PROMPTS_PILL_ID);
      if (pill) pill.setAttribute('data-quick-open', '1');
      positionQuickPopover();
    }

    function ensureQuickDockEl() {
      let dock = document.getElementById(QUICK_DOCK_ID);
      if (dock) return dock;
      dock = document.createElement('div');
      dock.id = QUICK_DOCK_ID;
      dock.className = 'notranslate';

      const btwPill = document.createElement('div');
      btwPill.id = BTW_PILL_ID;
      btwPill.className = 'notranslate';
      btwPill.setAttribute('role', 'button');
      btwPill.setAttribute('tabindex', '0');
      btwPill.setAttribute('data-quick-kind', 'btw');
      btwPill.setAttribute('title', '填入 /btw 分支侧聊前缀：完全脱离当前上下文，仅回答该分支问题，不打断主线');
      btwPill.innerHTML =
        '<span class="agb-dot"></span>' +
        AGY_BTW_ICO +
        '<span class="agb-tag">BTW</span>';
      const triggerBtw = (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeQuickPopover();
        insertQuickPromptIntoComposer('/btw ', 'prefix');
        flashQuickPill(btwPill, '✓ /btw', 'BTW');
      };
      btwPill.addEventListener('click', triggerBtw);
      btwPill.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') triggerBtw(e);
      });

      const sep = document.createElement('span');
      sep.className = 'agb-sep';

      const promptsPill = document.createElement('div');
      promptsPill.id = PROMPTS_PILL_ID;
      promptsPill.className = 'notranslate';
      promptsPill.setAttribute('role', 'button');
      promptsPill.setAttribute('tabindex', '0');
      promptsPill.setAttribute('data-quick-kind', 'prompts');
      promptsPill.setAttribute('data-quick-open', '0');
      promptsPill.setAttribute('title', '打开快捷指令分类菜单（Handoff / BTW / 推进与规划 / 质检与收尾 / 排障与止损 / 快捷操作）');
      promptsPill.innerHTML =
        '<span class="agb-dot"></span>' +
        AGY_PROMPTS_ICO +
        '<span class="agb-tag">PROMPTS</span>' +
        '<span class="agb-flash-txt"></span>' +
        AGY_QUICK_CHEV;
      const togglePrompts = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (quickPopOpen) closeQuickPopover();
        else openQuickPopover();
      };
      promptsPill.addEventListener('click', togglePrompts);
      promptsPill.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') togglePrompts(e);
      });

      dock.appendChild(btwPill);
      dock.appendChild(sep);
      dock.appendChild(promptsPill);
      if (document.body) document.body.appendChild(dock);
      return dock;
    }

    function syncGitAndGhEnhancements() {
      const gitPill = document.getElementById('agy-git-branch-pill');
      if (gitPill) {
        const kind = gitPill.getAttribute('data-git-kind') || 'nogit';
        const want = kind === 'main' ? 'main' : 'branch';
        const ico = gitPill.querySelector('.agb-ico');
        if (ico && ico.getAttribute('data-git-ico') !== want) {
          const tmp = document.createElement('span');
          tmp.innerHTML = want === 'main' ? AGY_GIT_MAIN_ICO : AGY_GIT_BRANCH_ICO;
          const nextSvg = tmp.firstElementChild;
          if (nextSvg) ico.replaceWith(nextSvg);
        }
      }
      const ghPill = document.getElementById('agy-gh-pill');
      if (ghPill) {
        const isLinked = ghPill.getAttribute('data-gh-kind') === 'linked';
        const hasDiff = Boolean(ghPill.querySelector('.agh-sync.up, .agh-sync.down'));
        const existingZero = ghPill.querySelector('.agh-sync.zero');
        if (isLinked && !hasDiff) {
          if (!existingZero) {
            const z = document.createElement('span');
            z.className = 'agh-sync zero';
            z.textContent = '0';
            const chev = ghPill.querySelector('.agb-chev');
            if (chev) ghPill.insertBefore(z, chev);
            else ghPill.appendChild(z);
          }
        } else if (existingZero) {
          existingZero.remove();
        }
      }
    }

    let quickDockCompactState = false;
    function layoutQuickDock() {
      syncGitAndGhEnhancements();
      const dock = ensureQuickDockEl();
      if (!dock) return;
      if (document.documentElement.getAttribute('data-agy-hide-git-dock') === '1') {
        dock.style.display = 'none';
        closeQuickPopover();
        return;
      }
      const comp = getVisibleComposerForQuickDock();
      if (!comp) {
        dock.style.display = 'none';
        closeQuickPopover();
        return;
      }
      if (comp !== quickDockObservedComp && typeof ResizeObserver === 'function') {
        try { quickDockResizeObs?.disconnect(); } catch {}
        quickDockObservedComp = comp;
        quickDockResizeObs = new ResizeObserver(() => scheduleQuickDockLayout());
        quickDockResizeObs.observe(comp);
        if (comp.parentElement) quickDockResizeObs.observe(comp.parentElement);
        const mainEl = comp.closest('main') || document.querySelector('main');
        if (mainEl) quickDockResizeObs.observe(mainEl);
        if (document.body) quickDockResizeObs.observe(document.body);
      }
      const rc = comp.getBoundingClientRect();
      if (quickDockCompactState) {
        if (rc.width >= 580) quickDockCompactState = false;
      } else {
        if (rc.width < 560) quickDockCompactState = true;
      }
      if (quickDockCompactState) {
        document.documentElement.setAttribute('data-agy-dock-compact', '1');
      } else {
        document.documentElement.removeAttribute('data-agy-dock-compact');
      }

      dock.style.top = Math.max(4, Math.round(rc.top - 25)) + 'px';
      dock.style.right = Math.max(8, Math.round(window.innerWidth - rc.right + 4)) + 'px';
      dock.style.left = 'auto';
      dock.style.display = 'inline-flex';

      const gitDock = document.getElementById('agy-git-dock');
      if (gitDock && getComputedStyle(gitDock).display !== 'none') {
        const qW = Math.ceil(dock.getBoundingClientRect().width);
        const avail = Math.max(80, Math.round(rc.width - qW - 18));
        gitDock.style.maxWidth = avail + 'px';
      }
      if (quickPopOpen) {
        positionQuickPopover();
        if (quickActiveGroupId) {
          const activeRow = document.querySelector('#' + QUICK_POPOVER_ID + ' .aqp-cat-row[data-group-id="' + quickActiveGroupId + '"]');
          if (activeRow) positionQuickSubpopover(activeRow);
        }
      }
    }

    function scheduleQuickDockLayout() {
      if (quickDockRaf) return;
      quickDockRaf = window.requestAnimationFrame(() => {
        quickDockRaf = 0;
        layoutQuickDock();
      });
    }

    function onQuickDockViewportChange() {
      scheduleQuickDockLayout();
    }
    function onQuickPopoverOutsidePointerDown(e) {
      if (!quickPopOpen) return;
      if (e.target instanceof Element && e.target.closest('#' + QUICK_POPOVER_ID + ', #' + QUICK_SUBPOP_ID + ', #' + QUICK_DOCK_ID)) return;
      closeQuickPopover();
    }
    function onQuickPopoverKeydown(e) {
      if (e.key === 'Escape' && quickPopOpen) closeQuickPopover();
    }
    window.addEventListener('resize', onQuickDockViewportChange, { passive: true });
    window.addEventListener('scroll', onQuickDockViewportChange, true);
    window.addEventListener('transitionend', onQuickDockViewportChange, true);
    document.addEventListener('pointerdown', onQuickPopoverOutsidePointerDown, true);
    document.addEventListener('keydown', onQuickPopoverKeydown, true);

    function onMacShortcutKeydown(e) {
      if (e.metaKey && e.altKey && !e.ctrlKey && !e.shiftKey && e.code === 'KeyK') {
        const btn = document.getElementById('agy-inline-theme-btn');
        if (btn) {
          e.preventDefault();
          e.stopPropagation();
          btn.click();
        }
      }
    }
    window.addEventListener('keydown', onMacShortcutKeydown, true);

    /* ================================================================
     *  Chat Smart URL Links
     *  - Turns inline <code> URLs (http(s)://..., localhost:PORT, 127.0.0.1:PORT)
     *    into clickable links without mutating React child nodes.
     *  - Click -> open in Antigravity right-side browser pane (openUrlInBrowserPane).
     *  - Cmd+Click (or Ctrl+Click) -> open in external default browser (Chrome).
     * ================================================================ */
    const CHAT_URL_HINT = '点击在右侧浏览器打开 · ⌘+点击在外部默认浏览器打开';
    const HTTP_URL_RE = /^https?:\\/\\/[^\\s"'<>\\x60]+$/i;
    const LOCAL_HOSTPORT_RE = /^(?:localhost|127\\.0\\.0\\.1|0\\.0\\.0\\.0|\\[::1\\]):\\d{2,5}(?:\\/[^\\s"'<>\\x60]*)?$/i;

    function normalizeChatCodeUrl(raw) {
      if (!raw) return '';
      let s = String(raw).trim();
      if (!s || s.length > 2048 || /\\s/.test(s)) return '';
      // Strip accidental trailing sentence punctuation
      s = s.replace(/[。，；、,;]+$/, '');
      if (s.endsWith(')') && !s.includes('(')) s = s.slice(0, -1);
      if (s.endsWith('）') && !s.includes('（')) s = s.slice(0, -1);
      let candidate = '';
      if (HTTP_URL_RE.test(s)) {
        candidate = s;
      } else if (LOCAL_HOSTPORT_RE.test(s)) {
        candidate = 'http://' + s.replace(/^0\\.0\\.0\\.0(?=:)/, '127.0.0.1');
      } else {
        return '';
      }
      try {
        const u = new URL(candidate);
        if ((u.protocol !== 'http:' && u.protocol !== 'https:') || !u.hostname) return '';
        return u.href;
      } catch {
        return '';
      }
    }

    function enhanceChatUrlLinks() {
      const codes = document.querySelectorAll('code');
      for (let i = 0; i < codes.length; i++) {
        const el = codes[i];
        if (
          el.closest('pre, a, [contenteditable="true"], [role="navigation"], #agy-model-picker, #agy-cc-modal, #agy-quick-popover, #agy-quick-subpopover, [data-ag-pulse-bar]')
        ) {
          if (el.hasAttribute('data-agy-url-link')) {
            el.removeAttribute('data-agy-url-link');
            if (el.getAttribute('title') === CHAT_URL_HINT) el.removeAttribute('title');
          }
          continue;
        }
        const url = normalizeChatCodeUrl(el.textContent);
        if (url) {
          if (el.getAttribute('data-agy-url-link') !== url) {
            el.setAttribute('data-agy-url-link', url);
          }
          if (el.getAttribute('title') !== CHAT_URL_HINT) {
            el.setAttribute('title', CHAT_URL_HINT);
          }
        } else if (el.hasAttribute('data-agy-url-link')) {
          el.removeAttribute('data-agy-url-link');
          if (el.getAttribute('title') === CHAT_URL_HINT) el.removeAttribute('title');
        }
      }
    }

    function findOpenUrlInBrowserPane(startEl) {
      const candidates = [
        startEl,
        document.querySelector('[data-testid="conversation-view"]'),
        document.querySelector('a.text-link'),
        document.querySelector('main'),
        document.querySelector('code'),
      ].filter(Boolean);

      for (const el of candidates) {
        let fk = '';
        for (const k of Object.keys(el)) {
          if (k.startsWith('__reactFiber$')) { fk = k; break; }
        }
        if (!fk) continue;
        let f = el[fk];
        for (let i = 0; i < 120 && f; i++, f = f.return) {
          const p = f.memoizedProps;
          if (!p || typeof p !== 'object') continue;
          if (typeof p.value?.openUrlInBrowserPane === 'function') return p.value.openUrlInBrowserPane;
          if (typeof p.value?.openUrlInPreview === 'function') return p.value.openUrlInPreview;
          if (typeof p.openUrlInPreview === 'function') return p.openUrlInPreview;
        }
      }
      return null;
    }

    function openUrlInExternalBrowser(url) {
      try {
        if (typeof window.electronNative?.openExternal === 'function') {
          window.electronNative.openExternal(url);
          return true;
        }
      } catch {}
      try {
        window.open(url, '_blank', 'noopener,noreferrer');
        return true;
      } catch {
        return false;
      }
    }

    function resolveClickableChatUrl(target) {
      if (!target || typeof target.closest !== 'function') return null;
      const codeEl = target.closest('code[data-agy-url-link]');
      if (codeEl) {
        const u = codeEl.getAttribute('data-agy-url-link');
        if (u) return { url: u, el: codeEl };
      }
      const aEl = target.closest('a[href]');
      if (
        aEl &&
        !aEl.closest('[role="navigation"], [data-testid="sidebar-navigation-items"], nav, header, #agy-model-picker, #agy-cc-modal, #agy-quick-popover, #agy-quick-subpopover, [data-ag-pulse-bar]')
      ) {
        const href = aEl.getAttribute('href') || '';
        if (/^https?:\\/\\//i.test(href)) {
          return { url: href, el: aEl };
        }
      }
      return null;
    }

    function onChatUrlClickCapture(e) {
      if (e.button !== 0) return;
      if (e.altKey || e.shiftKey) return;
      const sel = window.getSelection?.();
      if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) return;

      const hit = resolveClickableChatUrl(e.target);
      if (!hit) return;

      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      if (e.metaKey || e.ctrlKey) {
        openUrlInExternalBrowser(hit.url);
        return;
      }

      const openInRight = findOpenUrlInBrowserPane(hit.el);
      let opened = false;
      if (openInRight) {
        try {
          opened = openInRight(hit.url) !== false;
        } catch {
          opened = false;
        }
      }
      if (!opened) {
        openUrlInExternalBrowser(hit.url);
      }
    }
    document.addEventListener('click', onChatUrlClickCapture, true);

    let syncRaf = 0;
    let syncDelayTimer = 0;
    function runFullSyncNow() {
      markPulseNoTranslate();
      syncPulseShadowTheme();
      fixMacChromeI18n();
      syncAuxSidebarFallbackButton();
      layoutQuickDock();
      patchProjectsStateOrder();
      patchDomContextMenu();
      syncDockedPluginsSection();
      syncProjectCustomIcons();
      enhanceContextMenus();
      syncAutomationsButtonBadge();
      enhanceChatUrlLinks();
      ensurePickerFlowObserver();
      syncEffortFlowSpeed(true);
    }
    function scheduleSync() {
      const pkr = document.getElementById('agy-model-picker');
      if (pkr && pkr.classList.contains('open')) {
        if (syncDelayTimer) return;
        syncDelayTimer = window.setTimeout(() => {
          syncDelayTimer = 0;
          if (!syncRaf) {
            syncRaf = requestAnimationFrame(() => {
              syncRaf = 0;
              runFullSyncNow();
            });
          }
        }, 180);
        return;
      }
      if (syncRaf) return;
      syncRaf = requestAnimationFrame(() => {
        syncRaf = 0;
        runFullSyncNow();
      });
    }

    markPulseNoTranslate();
    syncPulseShadowTheme();
    syncBodyThemeForPulse();
    fixMacChromeI18n();
    syncAuxSidebarFallbackButton();
    layoutQuickDock();
    patchProjectsStateOrder();
    patchDomContextMenu();
    syncDockedPluginsSection();
    syncProjectCustomIcons();
    enhanceContextMenus();
    syncAutomationsButtonBadge();
    enhanceChatUrlLinks();
    ensurePickerFlowObserver();
    syncEffortFlowSpeed(true);

    const bodyObs = new MutationObserver((mutations) => {
      if (!observedPickerEl && document.getElementById('agy-model-picker')) {
        ensurePickerFlowObserver();
      }
      let hasExternal = false;
      for (let i = 0; i < mutations.length; i++) {
        const t = mutations[i].target;
        const el = t && t.nodeType === 1 ? t : t?.parentElement;
        if (!el || !el.closest('#agy-model-picker, #agy-orch-flyout')) {
          hasExternal = true;
          break;
        }
      }
      if (!hasExternal) return;
      scheduleSync();
    });
    if (document.body) {
      bodyObs.observe(document.body, { childList: true, subtree: true });
    }
    const htmlObs = new MutationObserver(() => {
      syncBodyThemeForPulse();
      syncPulseShadowTheme();
      patchDomContextMenu();
      syncDockedPluginsSection();
      syncProjectCustomIcons();
      enhanceContextMenus();
      syncAutomationsButtonBadge();
      layoutQuickDock();
      syncEffortFlowSpeed(true);
    });
    htmlObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-agy-theme', 'data-agy-dark', 'data-er-variant', 'data-agy-motion'],
    });
    window.__agyKitBridgeCleanup = () => {
      if (syncRaf) { cancelAnimationFrame(syncRaf); syncRaf = 0; }
      if (syncDelayTimer) { clearTimeout(syncDelayTimer); syncDelayTimer = 0; }
      if (effortRetryRaf) { cancelAnimationFrame(effortRetryRaf); effortRetryRaf = 0; }
      if (quickDockRaf) { cancelAnimationFrame(quickDockRaf); quickDockRaf = 0; }
      try { window.removeEventListener('resize', onQuickDockViewportChange, { passive: true }); } catch {}
      try { window.removeEventListener('scroll', onQuickDockViewportChange, true); } catch {}
      try { window.removeEventListener('transitionend', onQuickDockViewportChange, true); } catch {}
      try { document.removeEventListener('pointerdown', onQuickPopoverOutsidePointerDown, true); } catch {}
      try { document.removeEventListener('keydown', onQuickPopoverKeydown, true); } catch {}
      cancelQuickSubClose();
      try { quickDockResizeObs?.disconnect(); } catch {}
      quickDockResizeObs = null;
      quickDockObservedComp = null;
      try { document.getElementById(QUICK_SUBPOP_ID)?.remove(); } catch {}
      try { document.getElementById(QUICK_POPOVER_ID)?.remove(); } catch {}
      try { document.getElementById(QUICK_DOCK_ID)?.remove(); } catch {}
      try { document.documentElement?.removeAttribute('data-agy-dock-compact'); } catch {}
      try { window.removeEventListener('keydown', onMacShortcutKeydown, true); } catch {}
      try { document.removeEventListener('click', onChatUrlClickCapture, true); } catch {}
      try {
        document.querySelectorAll('code[data-agy-url-link]').forEach((el) => {
          el.removeAttribute('data-agy-url-link');
          if (el.getAttribute('title') === CHAT_URL_HINT) el.removeAttribute('title');
        });
      } catch {}
      try { document.removeEventListener('contextmenu', recordProjectContextTarget, true); } catch {}
      try { document.removeEventListener('pointerdown', recordProjectContextTarget, true); } catch {}
      closeProjectIconPopover();
      try {
        document.querySelectorAll('.agy-clean-finder-svg, [data-testid="' + CHANGE_ICON_ITEM_TID + '"], [data-testid="' + AUTO_BADGE_TID + '"]').forEach((el) => el.remove());
      } catch {}
      try { bodyObs.disconnect(); } catch {}
      try { htmlObs.disconnect(); } catch {}
      try { pickerObs?.disconnect(); } catch {}
      pickerObs = null;
      clearUnifiedOrchFlyoutTimer();
      try { document.removeEventListener('click', onOrchFlyoutClickCapture, true); } catch {}
      if (observedPickerEl) {
        try { observedPickerEl.removeEventListener('animationstart', onPickerAnimStart); } catch {}
        try { observedPickerEl.removeEventListener('click', onPickerClickCapture, true); } catch {}
        try { observedPickerEl.removeEventListener('pointerover', onPickerPointerOver); } catch {}
        try { observedPickerEl.removeEventListener('pointerout', onPickerPointerOut); } catch {}
        observedPickerEl = null;
      }
      try { document.getElementById(FALLBACK_BTN_ID)?.remove(); } catch {}
      try { pulseAttrObs?.disconnect(); } catch {}
      pulseAttrObs = null;
      observedOrigPulse = null;
      try {
        document.querySelectorAll(\`[data-testid="\${DOCKED_PULSE_TID}"], [data-testid="\${DOCKED_PLUGINS_MGR_TID}"]\`).forEach((el) => el.remove());
      } catch {}
      try { document.documentElement?.removeAttribute('data-agy-pulse-docked'); } catch {}
      try {
        document.querySelectorAll('[data-ag-pulse-bar], [id^="ag-pulse-status-bar"]').forEach((host) => {
          host.shadowRoot?.getElementById(PULSE_SHADOW_STYLE_ID)?.remove();
        });
      } catch {}
      try {
        if (patchedPsp && origPspGetState && patchedPsp.getState?.__agyKitOrigGetState === origPspGetState) {
          patchedPsp.getState = origPspGetState;
        }
      } catch {}
      patchedPsp = null;
      origPspGetState = null;
      try {
        if (patchedFeatureProto && origProtoFeatureGet && patchedFeatureProto.get?.__agyKitOrigFeatureGet === origProtoFeatureGet) {
          patchedFeatureProto.get = origProtoFeatureGet;
        }
      } catch {}
      patchedFeatureProto = null;
      origProtoFeatureGet = null;
      lastDomCtxThemed = null;
      delete window.__agyKitDomContextMenuPatched;
      delete window.__agyKitOutsideProjectOrderPatched;
      delete window.__agyKitGetProjectsOrder;
      delete window.__agyKitSyncEffortFlow;
      delete window.__agyKitResolveEffortTier;
      delete window.__agyKitBridgeVersion;
      if (bodyThemeForced && document.body) {
        if (savedBodyDataTheme === null) document.body.removeAttribute('data-theme');
        else document.body.setAttribute('data-theme', savedBodyDataTheme);
        bodyThemeForced = false;
      }
    };
  })()`;
}

async function ensureMainPageInjected(target, bundle) {
  return withCdp(target.webSocketDebuggerUrl, async (cdp) => {
    const readSnapExpr = `(() => {
      const h = document.documentElement;
      const cs = getComputedStyle(h);
      const theme = h.getAttribute('data-agy-theme') || 'google';
      const erVariant = h.getAttribute('data-er-variant') || '';
      const dark = theme === 'edgerunners' || h.getAttribute('data-agy-dark') === '1' ||
        h.classList.contains('dark') || (document.body && (document.body.classList.contains('dark') || document.body.classList.contains('theme-dark')));
      const accent = (theme === 'edgerunners' && erVariant === 'nighttime')
        ? (cs.getPropertyValue('--agy-ui-accent').trim() || cs.getPropertyValue('--gs-accent').trim() || '#FF2FB0')
        : (cs.getPropertyValue('--agy-ui-accent').trim() || cs.getPropertyValue('--gs-accent').trim() || cs.getPropertyValue('--primary').trim());
      return {
        theme,
        dark: Boolean(dark),
        erVariant,
        bg: cs.getPropertyValue('--gs-bg').trim() || cs.getPropertyValue('--background').trim(),
        side: cs.getPropertyValue('--gs-side').trim(),
        card: cs.getPropertyValue('--gs-side-elev').trim() || cs.getPropertyValue('--card').trim(),
        pop: cs.getPropertyValue('--gs-pop-bg').trim(),
        ink: cs.getPropertyValue('--gs-ink').trim() || cs.getPropertyValue('--foreground').trim(),
        accent,
        line: cs.getPropertyValue('--gs-line').trim(),
        radiusCard: cs.getPropertyValue('--gs-radius-card').trim() || '12px',
      };
    })`;

    const probe = await cdp.evaluate(`(() => {
      const isAgy = Boolean(
        document.title.includes('Antigravity') ||
        location.pathname.startsWith('/c/') ||
        document.querySelector('.agy-shell, .surface-composer, [data-testid="sidebar-split"], [data-testid="new-conversation-button"], [data-testid="model-selector-trigger"], [data-ag-pulse-bar]')
      );
      if (!isAgy) return { isAgy: false };
      const mounted = Boolean(
        window.__agyKitCdpMounted ||
        window.__agyEdgerunners ||
        document.getElementById('agy-inline-theme-btn')
      );
      if (mounted && !window.__agyKitCdpMounted) window.__agyKitCdpMounted = true;
      return {
        isAgy: true,
        href: location.href,
        gitSig: window.__agyGitBadgeSig || '',
        projectsMetaSig: window.__agyProjectsMetaSig || '',
        pendingGitCmd: (Array.isArray(window.__agyGitCmdQueue) && window.__agyGitCmdQueue.length) ? window.__agyGitCmdQueue.shift() : null,
        cssHash: document.getElementById('agy-kit-theme-css') ? (window.__agyKitCssHash || null) : null,
        bridgeCssHash: document.getElementById('agy-kit-mac-pulse-bridge') ? (window.__agyKitBridgeCssHash || null) : null,
        bridgeVersion: window.__agyKitBridgeVersion || 0,
        mounted,
        snapshot: (${readSnapExpr})(),
      };
    })()`);

    if (!probe || !probe.isAgy) return { skipped: true, reason: 'not-antigravity-dom' };

    const upsertCssExpr = (id, hashVar, hashVal, cssText) => `(() => {
      const head = document.head || document.documentElement;
      let el = document.getElementById(${JSON.stringify(id)});
      if (!el) {
        el = document.createElement('style');
        el.id = ${JSON.stringify(id)};
        head.appendChild(el);
      }
      const next = ${JSON.stringify(cssText)};
      if (el.textContent !== next) el.textContent = next;
      window[${JSON.stringify(hashVar)}] = ${JSON.stringify(hashVal)};
      return true;
    })()`;

    let mutated = false;
    if (probe.cssHash !== bundle.themeCssHash) {
      await cdp.evaluate(upsertCssExpr('agy-kit-theme-css', '__agyKitCssHash', bundle.themeCssHash, bundle.themeCss));
      mutated = true;
    }
    if (probe.bridgeCssHash !== bundle.bridgeCssHash) {
      await cdp.evaluate(upsertCssExpr('agy-kit-mac-pulse-bridge', '__agyKitBridgeCssHash', bundle.bridgeCssHash, bundle.bridgeCss));
      mutated = true;
    }
    if (probe.bridgeVersion !== BRIDGE_VERSION) {
      await cdp.evaluate(buildPreHookScript(bundle.i18nFixes));
      mutated = true;
    }

    if (!probe.mounted) {
      const savedTheme = loadSavedUserTheme();
      const savedPrefs = {
        prefs: {
          scope: 'full',
          museMode: 'off',
          museAvatar: 'ultraman',
          musePosition: 'composer',
          i18n: true,
          modelPicker: true,
          codexQuote: true,
          mediaModalFix: false,
          fileCtx: false,
          pulse: false,
          uiMotion: true,
          dialSound: false,
          autoCheckUpdate: false,
        },
      };
      if (savedTheme?.theme) {
        savedPrefs.theme = savedTheme.theme;
      }
      await cdp.evaluate(`(() => {
        try {
          const raw = localStorage.getItem('agy-kit-prefs:v1');
          const cur = raw ? JSON.parse(raw) : {};
          const merged = Object.assign({}, cur, {
            pulse: false,
            mediaModalFix: false,
            fileCtx: false,
            autoCheckUpdate: false,
          });
          if (!localStorage.getItem('agy-ultraman-migrated:v1')) {
            merged.museAvatar = 'ultraman';
            localStorage.setItem('agy-ultraman-migrated:v1', '1');
            localStorage.setItem('agy-muse-avatar:v1', 'ultraman');
          }
          if (!localStorage.getItem('agy-muse-off-migrated:v1')) {
            merged.museMode = 'off';
            localStorage.setItem('agy-muse-off-migrated:v1', '1');
          } else if (!merged.museMode) {
            merged.museMode = 'off';
          }
          localStorage.setItem('agy-kit-prefs:v1', JSON.stringify(merged));
          const savedVariant = ${JSON.stringify(savedTheme?.erVariant || '')};
          if (savedVariant && !localStorage.getItem('agy-edgerunners-variant:v1')) {
            localStorage.setItem('agy-edgerunners-variant:v1', savedVariant);
          }
        } catch {}
      })()`);

      const runner = `(() => {
        if (window.__agyKitCdpMounted) return 'already';
        window.__agyKitCdpMounted = true;
        const AGY_PHRASES = ${bundle.phrasesRaw};
        const AGY_TELEMETRY_PORT = null;
        const AGY_PET_BRIDGE = null;
        const AGY_SAVED_PREFS = ${JSON.stringify(savedPrefs)};
        ${bundle.rendererJs}
      })()`;
      await cdp.evaluate(runner);
      mutated = true;
    }

    const activeHref = probe.href || target.url;
    if (probe.pendingGitCmd) {
      const cmdRes = executeGitCommand(probe.pendingGitCmd, activeHref);
      await cdp.evaluate(`typeof window.__agyGitCmdResult === 'function' && window.__agyGitCmdResult(${JSON.stringify(cmdRes)})`);
    } else {
      const gitInfo = resolveGitInfoForHref(activeHref);
      const nextGitSig = JSON.stringify(gitInfo);
      if (!probe.mounted || nextGitSig !== probe.gitSig) {
        await cdp.evaluate(`typeof window.__agyUpdateGitBadge === 'function' && window.__agyUpdateGitBadge(${nextGitSig})`);
      }
    }

    const projectsMeta = collectProjectsHoverMeta();
    const nextProjectsSig = JSON.stringify(projectsMeta);
    if (!probe.mounted || nextProjectsSig !== probe.projectsMetaSig) {
      await cdp.evaluate(`typeof window.__agyUpdateProjectsMeta === 'function' && window.__agyUpdateProjectsMeta(${nextProjectsSig})`);
    }

    const snap = mutated ? await cdp.evaluate(`${readSnapExpr}()`) : probe.snapshot;
    return { skipped: false, newlyMounted: !probe.mounted, snapshot: snap };
  });
}

function buildPanelSyncCss(snap) {
  if (!snap || snap.theme === 'off') return '';
  const borderColor = snap.line || (snap.dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.10)');
  const accentColor = snap.accent || (snap.dark ? '#A8C7FA' : '#1A73E8');
  const specular = snap.dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.88)';
  const cardShadow = snap.dark
    ? '0 4px 16px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.06)'
    : '0 2px 10px rgba(15,23,42,0.05), inset 0 1px 0 rgba(255,255,255,0.85)';
  return `
:root {
  --background: ${snap.bg || (snap.dark ? '#131314' : '#F9FBFE')} !important;
  --color-background: ${snap.bg || (snap.dark ? '#131314' : '#F9FBFE')} !important;
  --card: ${snap.card || (snap.dark ? '#1E1F20' : '#FFFFFF')} !important;
  --color-card: ${snap.card || (snap.dark ? '#1E1F20' : '#FFFFFF')} !important;
  --popover: ${snap.pop || snap.card || (snap.dark ? '#1E1F20' : '#FFFFFF')} !important;
  --foreground: ${snap.ink || (snap.dark ? '#E3E3E3' : '#1F1F1F')} !important;
  --color-foreground: ${snap.ink || (snap.dark ? '#E3E3E3' : '#1F1F1F')} !important;
  --primary: ${accentColor} !important;
  --color-primary: ${accentColor} !important;
}
html[data-agy-panel-theme="${snap.theme}"] .panel-sticky-head {
  background: color-mix(in srgb, var(--background) 88%, transparent) !important;
  backdrop-filter: blur(14px) saturate(155%) !important;
  -webkit-backdrop-filter: blur(14px) saturate(155%) !important;
  border-bottom-color: ${borderColor} !important;
}
html[data-agy-panel-theme="${snap.theme}"] .detail-card,
html[data-agy-panel-theme="${snap.theme}"] .kpi-card,
html[data-agy-panel-theme="${snap.theme}"] .session-usage-overview,
html[data-agy-panel-theme="${snap.theme}"] .other-acct-card,
html[data-agy-panel-theme="${snap.theme}"] .drilldown-budget-card,
html[data-agy-panel-theme="${snap.theme}"] .insights-dist-card {
  border-radius: ${snap.radiusCard || '12px'} !important;
  border-color: ${borderColor} !important;
  box-shadow: ${cardShadow} !important;
  transition: border-color 160ms ease, box-shadow 160ms ease !important;
}
html[data-agy-panel-theme="${snap.theme}"] .detail-card:hover,
html[data-agy-panel-theme="${snap.theme}"] .kpi-card:hover {
  border-color: color-mix(in srgb, ${accentColor} 38%, ${borderColor}) !important;
  box-shadow: 0 6px 20px rgba(0,0,0,${snap.dark ? '0.36' : '0.07'}), inset 0 1px 0 ${specular} !important;
}
html[data-agy-panel-theme="${snap.theme}"] .composition-drilldown-popover,
html[data-agy-panel-theme="${snap.theme}"] .panel-appearance-popover {
  background:
    linear-gradient(var(--pulse-card), var(--pulse-card)) padding-box,
    linear-gradient(
      135deg,
      color-mix(in srgb, var(--pulse-accent, ${accentColor}) 82%, #ffffff) 0%,
      var(--pulse-accent, ${accentColor}) 42%,
      color-mix(in srgb, var(--pulse-accent, ${accentColor}) 76%, #000000) 74%,
      color-mix(in srgb, var(--pulse-accent, ${accentColor}) 82%, #ffffff) 100%
    ) border-box !important;
  border: 1.5px solid transparent !important;
  box-shadow:
    0 ${snap.dark ? '10px 28px rgba(0,0,0,0.50)' : '8px 24px rgba(15,23,42,0.14)'},
    0 0 0 1px color-mix(in srgb, var(--pulse-accent, ${accentColor}) 18%, transparent),
    0 4px 20px -4px color-mix(in srgb, var(--pulse-accent, ${accentColor}) 30%, transparent) !important;
}
${snap.theme === 'edgerunners' ? `
html[data-agy-panel-theme="edgerunners"] .widget-header {
  box-shadow: inset 0 -1px 0 ${accentColor};
}
` : ''}`;
}

async function syncPulsePanelIframe(target, snap) {
  return withCdp(target.webSocketDebuggerUrl, async (cdp) => {
    if (!snap || snap.theme === 'off') {
      await cdp.evaluate(`(() => {
        const s = document.getElementById('agy-kit-pulse-panel-sync');
        if (s) s.remove();
        document.documentElement.removeAttribute('data-agy-panel-theme');
        delete window.__agyKitPanelSyncSig;
        if (window.__agyOrigPanelDataTheme !== undefined) {
          if (window.__agyOrigPanelDataTheme === null) document.documentElement.removeAttribute('data-theme');
          else document.documentElement.setAttribute('data-theme', window.__agyOrigPanelDataTheme);
          delete window.__agyOrigPanelDataTheme;
        }
        return true;
      })()`);
      return { synced: false, restored: true };
    }

    const sig = `${snap.theme}|${snap.dark}|${snap.erVariant}|${snap.bg}|${snap.card}|${snap.accent}`;
    const alreadySynced = await cdp.evaluate(
      `window.__agyKitPanelSyncSig === ${JSON.stringify(sig)} && Boolean(document.getElementById('agy-kit-pulse-panel-sync'))`
    );
    if (alreadySynced) {
      return { synced: true, theme: snap.theme, dark: snap.dark, cached: true };
    }

    const css = buildPanelSyncCss(snap);
    await cdp.evaluate(`(() => {
      const h = document.documentElement;
      if (window.__agyOrigPanelDataTheme === undefined) {
        window.__agyOrigPanelDataTheme = h.getAttribute('data-theme');
      }
      h.setAttribute('data-theme', ${JSON.stringify(snap.dark ? 'dark' : 'light')});
      h.setAttribute('data-agy-panel-theme', ${JSON.stringify(snap.theme)});
      const head = document.head || h;
      let el = document.getElementById('agy-kit-pulse-panel-sync');
      if (!el) {
        el = document.createElement('style');
        el.id = 'agy-kit-pulse-panel-sync';
        head.appendChild(el);
      }
      const next = ${JSON.stringify(css)};
      if (el.textContent !== next) el.textContent = next;
      window.__agyKitPanelSyncSig = ${JSON.stringify(sig)};
      return true;
    })()`);
    return { synced: true, theme: snap.theme, dark: snap.dark };
  });
}

async function runSyncCycle(bundle) {
  const port = readDevToolsPort();
  if (!port) return { ok: false, reason: 'no-devtools-port' };
  const targets = await httpGetJson(port, '/json/list');
  const mainTargets = targets.filter(isAntigravityMainPage);
  const panelTargets = targets.filter(isPulsePanelIframe);

  let activeSnapshot = null;
  const pageResults = [];
  for (const t of mainTargets) {
    try {
      const res = await ensureMainPageInjected(t, bundle);
      pageResults.push({ id: t.id, title: t.title, ...res });
      if (!res.skipped && res.snapshot && !activeSnapshot) {
        activeSnapshot = res.snapshot;
      }
    } catch (err) {
      pageResults.push({ id: t.id, title: t.title, error: err.message });
    }
  }

  const panelResults = [];
  if (activeSnapshot) {
    for (const p of panelTargets) {
      try {
        const res = await syncPulsePanelIframe(p, activeSnapshot);
        panelResults.push({ id: p.id, ...res });
      } catch (err) {
        panelResults.push({ id: p.id, error: err.message });
      }
    }
  }

  if (activeSnapshot?.theme && VALID_THEMES.has(activeSnapshot.theme)) {
    saveUserTheme(activeSnapshot.theme, activeSnapshot.erVariant || '');
  }

  const summary = {
    ok: true,
    checkedAt: new Date().toISOString(),
    port,
    mainPages: pageResults.length,
    panelIframes: panelResults.length,
    activeTheme: activeSnapshot?.theme || null,
    erVariant: activeSnapshot?.erVariant || null,
    activeAccent: activeSnapshot?.accent || null,
    dark: activeSnapshot?.dark ?? null,
    pageResults,
    panelResults,
  };
  try {
    writeFileSync(STATE_FILE, JSON.stringify(summary, null, 2));
  } catch {}
  return summary;
}

async function cmdRestore() {
  const port = readDevToolsPort();
  if (!port) {
    console.log(JSON.stringify({ ok: false, reason: 'no-devtools-port' }));
    return;
  }
  const targets = await httpGetJson(port, '/json/list');
  for (const t of targets.filter(isAntigravityMainPage)) {
    try {
      await withCdp(t.webSocketDebuggerUrl, (cdp) => cdp.evaluate(`(() => {
        window.__agyKitBridgeCleanup?.();
        delete window.__agyKitCssHash;
        delete window.__agyKitBridgeCssHash;
        ['agy-kit-theme-css', 'agy-kit-mac-pulse-bridge', 'agy-theme-style'].forEach((id) => {
          document.getElementById(id)?.remove();
        });
        document.querySelectorAll('[data-ag-pulse-bar], [id^="ag-pulse-status-bar"]').forEach((host) => {
          host.shadowRoot?.getElementById('agy-kit-pulse-shadow-theme')?.remove();
        });
        document.documentElement.removeAttribute('data-agy-theme');
        document.documentElement.removeAttribute('data-agy-dark');
        document.documentElement.removeAttribute('data-er-variant');
        return true;
      })()`));
    } catch {}
  }
  for (const p of targets.filter(isPulsePanelIframe)) {
    try {
      await syncPulsePanelIframe(p, { theme: 'off' });
    } catch {}
  }
  console.log(JSON.stringify({ ok: true, restoredAt: new Date().toISOString() }, null, 2));
}

async function cmdInspect() {
  const port = readDevToolsPort();
  if (!port) {
    console.log(JSON.stringify({ ok: false, reason: 'no-devtools-port' }, null, 2));
    return;
  }
  const targets = await httpGetJson(port, '/json/list');
  const mainTargets = targets.filter(isAntigravityMainPage);
  const panelTargets = targets.filter(isPulsePanelIframe);
  const devTargets = targets.filter((t) => t.type === 'page' && !isAntigravityMainPage(t));

  const mainInfo = [];
  for (const t of mainTargets) {
    try {
      const info = await withCdp(t.webSocketDebuggerUrl, (cdp) => cdp.evaluate(`(() => {
        const h = document.documentElement;
        const themeBtn = document.getElementById('agy-inline-theme-btn');
        const ctxBtn = document.getElementById('agy-codex-ctx-btn');
        const muse = document.getElementById('hakimi-muse-stage');
        const pulseBar = document.querySelector('[data-ag-pulse-bar], [id^="ag-pulse-status-bar"]');
        const rect = (el) => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), display: getComputedStyle(el).display };
        };
        const pulseCs = pulseBar ? getComputedStyle(pulseBar) : null;
        return {
          title: document.title,
          bridgeVersion: window.__agyKitBridgeVersion || 0,
          studioModelPickerVersion: window.__agyStudioModelPickerVersion || 0,
          effortFlowSynced: typeof window.__agyKitSyncEffortFlow === 'function',
          hasThemeCss: Boolean(document.getElementById('agy-kit-theme-css')),
          hasBridgeCss: Boolean(document.getElementById('agy-kit-mac-pulse-bridge')),
          mounted: Boolean(window.__agyKitCdpMounted),
          outsideProjectOrderPatched: Boolean(window.__agyKitOutsideProjectOrderPatched),
          projectsOrder: typeof window.__agyKitGetProjectsOrder === 'function' ? window.__agyKitGetProjectsOrder() : null,
          theme: h.getAttribute('data-agy-theme'),
          dark: h.getAttribute('data-agy-dark'),
          erVariant: h.getAttribute('data-er-variant'),
          bodyDataTheme: document.body?.getAttribute('data-theme') ?? null,
          themeBtnRect: rect(themeBtn),
          themeBtnTitle: themeBtn ? themeBtn.getAttribute('title') : null,
          visibleSwatchCount: Array.from(document.querySelectorAll('#agy-cc-modal .agy-cc-swatches .agy-cc-swatch')).filter((s) => getComputedStyle(s).display !== 'none').length,
          hiddenCcRows: Array.from(document.querySelectorAll('#agy-cc-modal .agy-cc-row')).filter((r) => getComputedStyle(r).display === 'none').length,
          pinnedHeaderText: document.querySelector('[data-testid="pinned-section-header"]')?.textContent?.trim() ?? null,
          topRightAriaLabels: [
            document.querySelector('[data-testid="sidebar-toggle"]')?.getAttribute('aria-label') ?? null,
            document.querySelector('[data-testid="titlebar-more-actions"]')?.getAttribute('aria-label') ?? null,
            document.querySelector('[data-testid="toggle-overview-panel"]')?.getAttribute('aria-label') ?? null,
            document.querySelector('[data-testid="toggle-aux-sidebar"]')?.getAttribute('aria-label') ?? null,
            document.querySelector('[data-testid="sidebar-search-button"]')?.getAttribute('aria-label') ?? null,
          ],
          nativeAuxToggleRect: rect(document.querySelector('[data-testid="toggle-aux-sidebar"]')),
          fallbackAuxToggleRect: rect(document.getElementById('agy-kit-aux-toggle-fallback')),
          ctxBtnRect: rect(ctxBtn),
          museRect: rect(muse),
          museMode: (() => { try { return JSON.parse(localStorage.getItem('agy-kit-prefs:v1') || '{}').museMode || null; } catch { return null; } })(),
          museAvatar: typeof window.__agyMuseAvatar === 'function' ? window.__agyMuseAvatar() : null,
          modelTrigger: (() => {
            const btn = document.querySelector('[data-testid="model-selector-trigger"], .agy-model-trigger');
            const comp = btn ? (btn.closest('.surface-composer, [data-testid="agent-input-box"], .rounded-composer') || btn.parentElement) : document.querySelector('.surface-composer');
            if (!btn) return null;
            return {
              text: (btn.textContent || '').replace(/\\s+/g, ' ').trim(),
              shortLabel: btn.getAttribute('data-agy-short-label'),
              compact: btn.getAttribute('data-agy-compact') === '1',
              family: btn.getAttribute('data-agy-mfamily'),
              tone: btn.getAttribute('data-agy-model-tone'),
              composerW: comp ? Math.round(comp.getBoundingClientRect().width) : null,
            };
          })(),
          modelTriggers: Array.from(document.querySelectorAll('[data-testid="model-selector-trigger"], .agy-model-trigger')).map((btn) => {
            const comp = btn.closest('.surface-composer, [data-testid="agent-input-box"], .rounded-composer') || btn.parentElement;
            return {
              text: (btn.textContent || '').replace(/\\s+/g, ' ').trim(),
              shortLabel: btn.getAttribute('data-agy-short-label'),
              compact: btn.getAttribute('data-agy-compact') === '1',
              family: btn.getAttribute('data-agy-mfamily'),
              tone: btn.getAttribute('data-agy-model-tone'),
              inSurfaceComposer: Boolean(btn.closest('.surface-composer')),
              composerW: comp ? Math.round(comp.getBoundingClientRect().width) : null,
            };
          }),
          gitBadge: (() => {
            const dock = document.getElementById('agy-git-dock');
            const gb = document.getElementById('agy-git-branch-pill');
            const gh = document.getElementById('agy-gh-pill');
            if (!gb && !gh) return null;
            return {
              dockVisible: dock ? getComputedStyle(dock).display !== 'none' : null,
              visible: gb ? getComputedStyle(gb).display !== 'none' : false,
              kind: gb ? gb.getAttribute('data-git-kind') : null,
              text: gb ? (gb.textContent || '').replace(/\\s+/g, ' ').trim() : '',
              rect: rect(gb),
              ghPill: gh ? {
                visible: getComputedStyle(gh).display !== 'none',
                kind: gh.getAttribute('data-gh-kind'),
                text: (gh.textContent || '').replace(/\\s+/g, ' ').trim(),
                rect: rect(gh),
              } : null,
            };
          })(),
          quickDock: (() => {
            const dock = document.getElementById('agy-quick-dock');
            const btw = document.getElementById('agy-btw-pill');
            const prompts = document.getElementById('agy-prompts-pill');
            const pop = document.getElementById('agy-quick-popover');
            const sub = document.getElementById('agy-quick-subpopover');
            if (!dock) return null;
            return {
              visible: getComputedStyle(dock).display !== 'none',
              compact: document.documentElement.getAttribute('data-agy-dock-compact') === '1',
              rect: rect(dock),
              btw: btw ? { visible: getComputedStyle(btw).display !== 'none', rect: rect(btw) } : null,
              prompts: prompts ? { text: (prompts.textContent || '').replace(/\\s+/g, ' ').trim(), open: prompts.getAttribute('data-quick-open') === '1', rect: rect(prompts) } : null,
              popoverMounted: Boolean(pop),
              subpopoverMounted: Boolean(sub),
            };
          })(),
          pulseNavColor: (() => {
            const el = document.querySelector('[data-testid="sidebar-nav-item-antigravity-pulse"]');
            return el ? getComputedStyle(el).color : null;
          })(),
          pulseBarRect: rect(pulseBar),
          pulseBarNoTranslate: pulseBar ? pulseBar.classList.contains('notranslate') : null,
          pulseBarThemeAttr: pulseBar ? pulseBar.getAttribute('data-pulse-theme') : null,
          pulseBarBg: pulseCs ? pulseCs.getPropertyValue('--pulse-background').trim() : null,
          pulseBarAccent: pulseCs ? pulseCs.getPropertyValue('--pulse-accent').trim() : null,
          bodyPrimary: document.body ? getComputedStyle(document.body).getPropertyValue('--primary').trim() : null,
          pulseShadowThemeInjected: Boolean(pulseBar?.shadowRoot?.getElementById('agy-kit-pulse-shadow-theme')),
          pulseCardBgImage: (() => {
            const card = pulseBar?.shadowRoot?.querySelector('.card');
            return card ? getComputedStyle(card).backgroundImage.slice(0, 140) : null;
          })(),
          voicePillColor: (() => {
            const el = document.querySelector('span[data-testid="voice-live-pill"]');
            return el ? getComputedStyle(el).color : null;
          })(),
          micSvgColor: (() => {
            const el = document.querySelector('button[data-tooltip-id="input-send-button-record-tooltip"] svg');
            return el ? getComputedStyle(el).color : null;
          })(),
          sendBtnBg: (() => {
            const el = document.querySelector('button[data-testid="send-button"], button[data-testid="input-send-button"]');
            return el ? getComputedStyle(el).backgroundColor : null;
          })(),
          domContextMenuPatched: (() => {
            if (!window.__agyKitDomContextMenuPatched) return false;
            try {
              const el = document.querySelector('[data-testid="project-header"]') || document.querySelector('[data-testid="conversation-row-sidebar"]');
              const fk = el ? Object.keys(el).find((k) => k.startsWith('__reactFiber$')) : null;
              let fib = fk ? el[fk] : null;
              for (let i = 0; i < 400 && fib; i++, fib = fib.return) {
                const pv = fib.memoizedProps?.value;
                if (pv && typeof pv === 'object' && typeof pv.get === 'function' && pv.getCache instanceof Map) {
                  const cms = pv.get('contextMenuSystem');
                  return Boolean(cms && typeof cms === 'object' && cms.useNativeMenu === false);
                }
              }
            } catch {}
            return false;
          })(),
          contextMenuRows: (() => {
            const rows = document.querySelectorAll('[data-testid="project-header"], [data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"]');
            const stats = { total: rows.length, baseUi: 0, native: 0, other: 0 };
            for (const el of rows) {
              const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
              let f = fk ? el[fk] : null;
              let found = 'other';
              for (let i = 0; i < 15 && f; i++, f = f.return) {
                const oc = f.memoizedProps?.onContextMenu;
                if (oc) {
                  const s = String(oc);
                  if (s.includes('preventBaseUIHandler') || s.includes('baseUIHandlerPrevented')) { found = 'baseUi'; break; }
                  if (s.includes('currentTarget') || s.includes('trb(')) { found = 'native'; break; }
                }
              }
              stats[found]++;
            }
            return stats;
          })(),
          topPluginsHidden: (() => {
            const el = document.querySelector('a[data-testid="plugins-button"]');
            return el ? getComputedStyle(el).display === 'none' : null;
          })(),
          pulseDocked: document.documentElement.getAttribute('data-agy-pulse-docked') === '1',
          topPulseHidden: (() => {
            const el = document.querySelector('[data-testid="sidebar-nav-item-antigravity-pulse"]');
            return el ? getComputedStyle(el).display === 'none' : null;
          })(),
          dockedPulseRect: rect(document.querySelector('[data-testid="agy-docked-pulse-plugin-item"]')),
          dockedPluginsMgrBtn: Boolean(document.querySelector('[data-testid="agy-docked-plugins-manager-btn"]')),
          projectCustomIconsCount: (() => {
            try {
              const obj = JSON.parse(localStorage.getItem('agy-project-icons:v1') || '{}');
              return Object.keys(obj).length;
            } catch { return 0; }
          })(),
          finderIconCleanRule: Boolean(document.getElementById('agy-kit-mac-pulse-bridge')?.textContent?.includes('svg[aria-label="Finder"]')),
          rgbEffortTrailActive: Boolean(document.querySelector('#amp-re-fx-canvas')?.__agyRgbFxV1),
          sidebarNavOrder: Array.from(document.querySelectorAll('[data-testid="sidebar-navigation-items"] > *')).map((el) => ({
            tid: el.getAttribute('data-testid'),
            order: getComputedStyle(el).order,
            display: getComputedStyle(el).display,
          })),
          pluginsSectionOrder: (() => {
            const el = document.querySelector('[data-testid="plugins-section"]');
            return el ? getComputedStyle(el).order : null;
          })(),
          automationsIconColor: (() => {
            const el = document.querySelector('button[data-testid="automations-button"] svg');
            return el ? getComputedStyle(el).color : null;
          })(),
          automationsCard: (() => {
            const btn = document.querySelector('button[data-testid="automations-button"]');
            if (!btn) return null;
            const cs = getComputedStyle(btn);
            const badge = btn.querySelector('[data-testid="agy-auto-count-badge"]');
            return {
              height: cs.height,
              borderColor: cs.borderTopColor,
              bgImage: cs.backgroundImage.slice(0, 120),
              badgeText: badge ? badge.textContent : null,
            };
          })(),
          pluginsIconColor: (() => {
            const el = document.querySelector('a[data-testid="plugins-button"] svg');
            return el ? getComputedStyle(el).color : null;
          })(),
          dockedPulseIconColor: (() => {
            const el = document.querySelector('[data-testid="agy-docked-pulse-plugin-item"] svg');
            return el ? getComputedStyle(el).color : null;
          })(),
          addProjectIconColor: (() => {
            const el = document.querySelector('button[data-testid="sidebar-add-project-button"] svg');
            return el ? getComputedStyle(el).color : null;
          })(),
          convActionIconColor: (() => {
            const el = document.querySelector('button[data-testid="conversation-archive-button"] svg, button[data-testid="conversation-kebab"] svg');
            return el ? getComputedStyle(el).color : null;
          })(),
          pulseHostI18n: (() => { try { return localStorage.getItem('ag-pulse-host-ui-localization'); } catch { return null; } })(),
          kitI18nPref: (() => { try { return JSON.parse(localStorage.getItem('agy-kit-prefs:v1') || '{}').i18n; } catch { return null; } })(),
        };
      })()`));
      mainInfo.push({ id: t.id, url: t.url, ...info });
    } catch (err) {
      mainInfo.push({ id: t.id, url: t.url, error: err.message });
    }
  }

  const panelInfo = [];
  for (const p of panelTargets) {
    try {
      const info = await withCdp(p.webSocketDebuggerUrl, (cdp) => cdp.evaluate(`(() => {
        const h = document.documentElement;
        const w = document.querySelector('.widget') || h;
        const cs = getComputedStyle(w);
        return {
          hasSyncCss: Boolean(document.getElementById('agy-kit-pulse-panel-sync')),
          panelTheme: h.getAttribute('data-agy-panel-theme'),
          dataTheme: h.getAttribute('data-theme'),
          pulseThemeAttr: h.getAttribute('data-pulse-theme') || w.getAttribute('data-pulse-theme'),
          pulseBg: cs.getPropertyValue('--pulse-background').trim(),
          pulseAccent: cs.getPropertyValue('--pulse-accent').trim(),
        };
      })()`));
      panelInfo.push({ id: p.id, ...info });
    } catch (err) {
      panelInfo.push({ id: p.id, error: err.message });
    }
  }

  console.log(JSON.stringify({
    port,
    untouchedOtherPages: devTargets.map((t) => ({ title: t.title, url: t.url })),
    mainPages: mainInfo,
    panelIframes: panelInfo,
  }, null, 2));
}

async function cmdReload() {
  const port = readDevToolsPort();
  if (!port) throw new Error('Antigravity DevToolsActivePort not found');
  const targets = await httpGetJson(port, '/json/list');
  const reloaded = [];
  for (const t of targets.filter(isAntigravityMainPage)) {
    await withCdp(t.webSocketDebuggerUrl, (cdp) => cdp.send('Page.reload', { ignoreCache: false }));
    reloaded.push({ id: t.id, title: t.title });
  }
  console.log(JSON.stringify({ ok: true, reloaded }, null, 2));
}

async function cmdSetTheme(themeId, variant) {
  if (!VALID_THEMES.has(themeId)) {
    console.error(`Invalid theme "${themeId}". Valid: ${[...VALID_THEMES].join(', ')}`);
    process.exit(2);
  }
  const port = readDevToolsPort();
  if (!port) throw new Error('Antigravity DevToolsActivePort not found');
  const targets = await httpGetJson(port, '/json/list');
  for (const t of targets.filter(isAntigravityMainPage)) {
    await withCdp(t.webSocketDebuggerUrl, (cdp) => cdp.evaluate(`(() => {
      try { localStorage.setItem('agy-theme-mode:v1', ${JSON.stringify(themeId)}); } catch {}
      document.documentElement.setAttribute('data-agy-theme', ${JSON.stringify(themeId)});
      if (${JSON.stringify(Boolean(variant))}) {
        document.documentElement.setAttribute('data-er-variant', ${JSON.stringify(variant || '')});
      } else if (${JSON.stringify(themeId !== 'edgerunners')}) {
        document.documentElement.removeAttribute('data-er-variant');
      }
      if (typeof window.__agySetTheme === 'function') window.__agySetTheme(${JSON.stringify(themeId)});
      return true;
    })()`));
  }
  const bundle = loadBundle();
  const res = await runSyncCycle(bundle);
  console.log(JSON.stringify({ ok: true, switchedTo: themeId, activeTheme: res.activeTheme, panelIframes: res.panelIframes }, null, 2));
}

async function cmdDaemon() {
  let bundle = loadBundle();
  let lastSig = '';
  let lastErrMsg = '';
  let running = true;
  let sleepMs = Math.min(POLL_TARGETS_MS, POLL_THEME_MS);
  const stop = () => { running = false; };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);

  try {
    writeFileSync(PID_FILE, `${process.pid}\n`);
  } catch {}

  try {
    while (running) {
      try {
        const res = await runSyncCycle(bundle);
        lastErrMsg = '';
        if (res.ok) {
          const sig = JSON.stringify([res.activeTheme, res.erVariant, res.activeAccent, res.dark, res.mainPages, res.panelIframes]);
          if (sig !== lastSig) {
            lastSig = sig;
            console.log(`[${new Date().toLocaleTimeString()}] synced theme=${res.activeTheme} variant=${res.erVariant || '-'} accent=${res.activeAccent || '-'} dark=${res.dark} pages=${res.mainPages} panels=${res.panelIframes}`);
          }
          sleepMs = res.mainPages > 0 ? Math.min(POLL_TARGETS_MS, POLL_THEME_MS) : 3000;
        } else {
          if (lastSig !== res.reason) {
            lastSig = res.reason;
            console.log(`[${new Date().toLocaleTimeString()}] waiting: ${res.reason}`);
          }
          sleepMs = 3000;
        }
      } catch (err) {
        if (err.message !== lastErrMsg) {
          lastErrMsg = err.message;
          lastSig = '';
          console.error(`[${new Date().toLocaleTimeString()}] sync error:`, err.message);
        }
        sleepMs = 3000;
      }
      if (!running) break;
      await new Promise((r) => setTimeout(r, sleepMs));
    }
  } finally {
    try {
      if (existsSync(PID_FILE) && readFileSync(PID_FILE, 'utf8').trim() === String(process.pid)) {
        unlinkSync(PID_FILE);
      }
    } catch {}
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , cmd = 'once', arg1, arg2] = process.argv;
  try {
    if (cmd === 'once') {
      const res = await runSyncCycle(loadBundle());
      console.log(JSON.stringify(res, null, 2));
    } else if (cmd === 'daemon') {
      await cmdDaemon();
    } else if (cmd === 'restore') {
      await cmdRestore();
    } else if (cmd === 'inspect') {
      await cmdInspect();
    } else if (cmd === 'reload') {
      await cmdReload();
    } else if (cmd === 'set-theme') {
      await cmdSetTheme(arg1, arg2);
    } else {
      console.error('Usage: agy-theme-cdp.mjs [once|daemon|restore|inspect|reload|set-theme <id>]');
      process.exit(2);
    }
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}
