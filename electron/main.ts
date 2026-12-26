import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  Notification,
  screen,
  shell,
  systemPreferences,
  Tray,
} from 'electron';
import { autoUpdater } from 'electron-updater';
import crypto from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import os from 'os';
import path from 'path';
import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import { promisify } from 'util';
import type {
  AppConfig,
  DesktopItem,
  DisplayInfo,
  MusicTrack,
  QuickLookData,
  SystemMetrics,
  UpdateStatus,
} from '../src/types';

const execFileAsync = promisify(execFile);

const CONFIG_DIR = path.join(app.getPath('appData'), 'GlassWidgetsAura');
const CONFIG_PATH = path.join(CONFIG_DIR, 'config.json');
const CONFIG_BAK = path.join(CONFIG_DIR, 'config.json.bak');
const CONFIG_INVALID = path.join(CONFIG_DIR, 'config.invalid.json');
const LYRICS_DIR = path.join(CONFIG_DIR, 'lyrics');
const ICON_CACHE_DIR = path.join(CONFIG_DIR, 'icon-cache');

// Low-memory & low-CPU Chromium switches (ideal for always-on desktop widget overlay)
app.commandLine.appendSwitch('disable-http-cache');
app.commandLine.appendSwitch('disk-cache-size', '1');
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=128');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

const APP_EXTS = new Set(['.lnk', '.exe', '.url', '.appref-ms', '.bat', '.cmd', '.msi']);
const ARCHIVE_EXTS = new Set(['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2']);
const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg']);
const TEXT_EXTS = new Set([
  '.txt',
  '.md',
  '.json',
  '.js',
  '.ts',
  '.tsx',
  '.jsx',
  '.css',
  '.html',
  '.xml',
  '.yaml',
  '.yml',
  '.log',
  '.csv',
  '.ini',
  '.env',
  '.py',
  '.lrc',
  '.ps1',
  '.sh',
]);

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let cachedConfig: AppConfig | null = null;
let desktopIconsHiddenByUs = false;
const iconCache = new Map<string, string>();

// Main-process cursor hit-testing state (100% reliable on Windows 10/11)
let interactiveCaptureAll = true;
let interactiveRects: Array<{ x: number; y: number; width: number; height: number }> = [];
let lastIgnoredMouse: boolean | null = null;
let lastCursorX = -99999;
let lastCursorY = -99999;
let rectsVersion = 0;
let lastCheckedRectsVersion = -1;
let cachedWinBounds: Electron.Rectangle | null = null;
let needsIconRefreshOnBridgeReady = false;
let hitTestTimer: NodeJS.Timeout | null = null;
let updateCheckTimer: NodeJS.Timeout | null = null;
const desktopWatchers: fs.FSWatcher[] = [];

let updateStatus: UpdateStatus = {
  state: 'idle',
  currentVersion: app.getVersion(),
};

function setUpdateStatus(patch: Partial<UpdateStatus>) {
  updateStatus = {
    ...updateStatus,
    ...patch,
    currentVersion: app.getVersion(),
  };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update:status', updateStatus);
  }
  rebuildTrayMenu();
}

async function triggerUpdateCheck(manual = false): Promise<UpdateStatus> {
  if (!app.isPackaged) {
    setUpdateStatus({
      state: 'dev',
      message: 'Tự động cập nhật chỉ hoạt động ở bản cài đặt (.exe).',
    });
    return updateStatus;
  }
  if (updateStatus.state === 'downloading' || updateStatus.state === 'downloaded') {
    return updateStatus;
  }
  try {
    setUpdateStatus({
      state: 'checking',
      message: manual ? 'Đang kiểm tra bản cập nhật mới...' : undefined,
    });
    await autoUpdater.checkForUpdates();
  } catch (err) {
    setUpdateStatus({
      state: 'error',
      message: `Không thể kiểm tra cập nhật: ${err instanceof Error ? err.message : String(err)}`,
    });
  }
  return updateStatus;
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    setUpdateStatus({ state: 'checking', message: 'Đang kiểm tra bản cập nhật mới...' });
  });

  autoUpdater.on('update-available', (info) => {
    setUpdateStatus({
      state: 'available',
      latestVersion: info.version,
      percent: 0,
      message: `Đã tìm thấy phiên bản mới v${info.version}, đang tải xuống...`,
    });
  });

  autoUpdater.on('update-not-available', () => {
    setUpdateStatus({
      state: 'not-available',
      latestVersion: app.getVersion(),
      message: 'Bạn đang sử dụng phiên bản mới nhất.',
    });
  });

  autoUpdater.on('download-progress', (prog) => {
    const pct = Math.max(0, Math.min(100, Math.round(prog.percent || 0)));
    setUpdateStatus({
      state: 'downloading',
      percent: pct,
      message: `Đang tải bản cập nhật v${updateStatus.latestVersion || ''} (${pct}%)...`,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    setUpdateStatus({
      state: 'downloaded',
      latestVersion: info.version,
      percent: 100,
      message: `Đã tải xong v${info.version}. Nhấn để cập nhật và khởi động lại.`,
    });
    if (Notification.isSupported()) {
      const n = new Notification({
        title: `GlassWidgets Aura v${info.version} sẵn sàng`,
        body: 'Bản cập nhật đã tải xong. Nhấn vào đây hoặc mở Cài đặt để cập nhật ngay.',
      });
      n.on('click', () => {
        sendTrayAction('open-settings');
      });
      n.show();
    }
  });

  autoUpdater.on('error', (err) => {
    setUpdateStatus({
      state: 'error',
      message: err?.message || 'Lỗi khi kiểm tra cập nhật.',
    });
  });

  // Silent background check 10s after launch, then every 4 hours
  setTimeout(() => {
    triggerUpdateCheck(false);
  }, 10_000);

  if (updateCheckTimer) clearInterval(updateCheckTimer);
  updateCheckTimer = setInterval(() => {
    triggerUpdateCheck(false);
  }, 4 * 60 * 60 * 1000);
}

function startDesktopWatchers() {
  let debounceTimer: NodeJS.Timeout | null = null;
  const notifyChange = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('fs:desktopChanged');
      }
    }, 500);
  };

  const dirs = [app.getPath('desktop')];
  if (process.platform === 'win32') {
    const pub = path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'Desktop');
    if (fs.existsSync(pub)) dirs.push(pub);
  }
  for (const dir of dirs) {
    try {
      const w = fs.watch(dir, { persistent: false }, notifyChange);
      desktopWatchers.push(w);
    } catch {
      // ignore if directory cannot be watched
    }
  }
}

function startCursorHitTesting() {
  if (hitTestTimer) clearInterval(hitTestTimer);
  hitTestTimer = setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed()) return;

    if (interactiveCaptureAll) {
      if (lastIgnoredMouse !== false) {
        lastIgnoredMouse = false;
        mainWindow.setIgnoreMouseEvents(false);
      }
      return;
    }

    const pt = screen.getCursorScreenPoint();
    // Skip work completely when mouse is stationary and interactive rects haven't changed
    if (pt.x === lastCursorX && pt.y === lastCursorY && rectsVersion === lastCheckedRectsVersion) {
      return;
    }
    lastCursorX = pt.x;
    lastCursorY = pt.y;
    lastCheckedRectsVersion = rectsVersion;

    const bounds = cachedWinBounds || mainWindow.getBounds();
    cachedWinBounds = bounds;
    const relX = pt.x - bounds.x;
    const relY = pt.y - bounds.y;
    const pad = 8;
    const insideAny = interactiveRects.some(
      (r) =>
        relX >= r.x - pad &&
        relX <= r.x + r.width + pad &&
        relY >= r.y - pad &&
        relY <= r.y + r.height + pad
    );
    const shouldIgnore = !insideAny;

    if (shouldIgnore !== lastIgnoredMouse) {
      lastIgnoredMouse = shouldIgnore;
      mainWindow.setIgnoreMouseEvents(shouldIgnore, { forward: true });
    }
  }, 80);
}

// Win32 helper: pin overlay window to bottom of desktop Z-order (below normal work apps)
function sendWindowToDesktopBottom(win: BrowserWindow) {
  if (process.platform !== 'win32' || win.isDestroyed()) return;
  try {
    const hwndBuf = win.getNativeWindowHandle();
    const hwnd =
      hwndBuf.length >= 8
        ? Number(hwndBuf.readBigInt64LE(0))
        : hwndBuf.readInt32LE(0);
    const ps = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinDesktopHelper {
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
}
"@
[WinDesktopHelper]::SetWindowPos([IntPtr]${hwnd}, [IntPtr]1, 0, 0, 0, 0, 0x0013) | Out-Null
`;
    execFile('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], () => {});
  } catch {
    // ignore if unavailable
  }
}

// Win32 helper: hide/show original Windows Desktop icons (restored automatically on quit)
async function setWindowsDesktopIconsVisibility(hide: boolean): Promise<boolean> {
  if (process.platform !== 'win32') return false;
  try {
    const showCmd = hide ? 0 : 5; // SW_HIDE = 0, SW_SHOW = 5
    const ps = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class DesktopIcons {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern IntPtr FindWindow(string cls, string title);
  [DllImport("user32.dll")] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr childAfter, string cls, string title);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  public static IntPtr GetShellView() {
    IntPtr progman = FindWindow("Progman", null);
    IntPtr defView = FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
    if (defView != IntPtr.Zero) return defView;
    IntPtr found = IntPtr.Zero;
    EnumWindows((w, l) => {
      IntPtr dv = FindWindowEx(w, IntPtr.Zero, "SHELLDLL_DefView", null);
      if (dv != IntPtr.Zero) { found = dv; return false; }
      return true;
    }, IntPtr.Zero);
    return found;
  }
}
"@
$sv = [DesktopIcons]::GetShellView()
if ($sv -ne [IntPtr]::Zero) { [DesktopIcons]::ShowWindow($sv, ${showCmd}) | Out-Null }
`;
    await execFileAsync('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps]);
    desktopIconsHiddenByUs = hide;
    return true;
  } catch {
    return false;
  }
}

// CPU delta tracker & persistent Windows Native Bridge (Audio, Network, Battery, SMTC)
let prevCpuInfo = os.cpus();

interface WinBridgePollResult {
  cpuPercent?: number | null;
  cpuSpeedGhz?: number | null;
  volume: number;
  muted: boolean;
  audioDevice: string;
  netDownKbps: number;
  netUpKbps: number;
  batteryPercent: number | null;
  batteryCharging: boolean;
  media?: {
    hasMedia: boolean;
    title?: string;
    artist?: string;
    album?: string;
    source?: string;
    isPlaying?: boolean;
    durationSec?: number;
    positionSec?: number;
    sampledAtMs?: number;
    coverUrl?: string;
    canPlayPause?: boolean;
    canNext?: boolean;
    canPrev?: boolean;
    canSeek?: boolean;
  };
}

let bridgeProc: ChildProcessWithoutNullStreams | null = null;
let bridgeReady = false;
let bridgeReadyWaiters: Array<(ok: boolean) => void> = [];
let bridgeReqId = 1;
let bridgeStdoutBuf = '';
const bridgePending = new Map<number, { resolve: (v: unknown) => void; timer: NodeJS.Timeout }>();

function resolveBridgeWaiters(ok: boolean) {
  const waiters = bridgeReadyWaiters;
  bridgeReadyWaiters = [];
  for (const w of waiters) w(ok);
}

function waitForWinBridge(timeoutMs = 6000): Promise<boolean> {
  if (process.platform !== 'win32') return Promise.resolve(false);
  if (bridgeReady && bridgeProc) return Promise.resolve(true);
  if (!bridgeProc) startWinBridge();
  if (!bridgeProc) return Promise.resolve(false);
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ok);
    };
    const timer = setTimeout(() => done(bridgeReady && Boolean(bridgeProc)), timeoutMs);
    bridgeReadyWaiters.push(done);
  });
}
let lastBridgeData: WinBridgePollResult = {
  volume: 50,
  muted: false,
  audioDevice: 'Đang kết nối thiết bị âm thanh...',
  netDownKbps: 0,
  netUpKbps: 0,
  batteryPercent: null,
  batteryCharging: false,
  media: { hasMedia: false },
};

function startWinBridge() {
  if (process.platform !== 'win32' || bridgeProc) return;
  const candidates = [
    path.join(process.resourcesPath || '', 'win-bridge.ps1'),
    path.join(__dirname.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1'), 'win-bridge.ps1'),
    path.join(__dirname, 'win-bridge.ps1'),
    path.join(process.cwd(), 'electron', 'win-bridge.ps1'),
  ];
  const scriptPath = candidates.find((p) => p && fs.existsSync(p));
  if (!scriptPath) return;

  bridgeProc = spawn(
    'powershell.exe',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-WindowStyle',
      'Hidden',
      '-File',
      scriptPath,
      '-ParentPid',
      String(process.pid),
    ],
    { windowsHide: true }
  );

  bridgeProc.stdout.on('data', (chunk: Buffer) => {
    bridgeStdoutBuf += chunk.toString('utf8');
    const lines = bridgeStdoutBuf.split(/\r?\n/);
    bridgeStdoutBuf = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const msg = JSON.parse(trimmed);
        if (msg.ready) {
          bridgeReady = true;
          resolveBridgeWaiters(true);
          if (needsIconRefreshOnBridgeReady && mainWindow && !mainWindow.isDestroyed()) {
            needsIconRefreshOnBridgeReady = false;
            mainWindow.webContents.send('fs:desktopChanged');
          }
          continue;
        }
        if (typeof msg.id === 'number') {
          const entry = bridgePending.get(msg.id);
          if (entry) {
            clearTimeout(entry.timer);
            bridgePending.delete(msg.id);
            entry.resolve(msg.result ?? null);
          }
        }
      } catch {
        // ignore non-JSON noise
      }
    }
  });

  bridgeProc.on('exit', () => {
    bridgeProc = null;
    bridgeReady = false;
    resolveBridgeWaiters(false);
  });
}

function callWinBridge<T>(payload: Record<string, unknown>, timeoutMs = 2500): Promise<T | null> {
  if (!bridgeProc || !bridgeReady) return Promise.resolve(null);
  return new Promise((resolve) => {
    const id = bridgeReqId++;
    const timer = setTimeout(() => {
      bridgePending.delete(id);
      resolve(null);
    }, timeoutMs);
    bridgePending.set(id, { resolve: resolve as (v: unknown) => void, timer });
    try {
      bridgeProc?.stdin.write(`${JSON.stringify({ id, ...payload })}\n`);
    } catch {
      clearTimeout(timer);
      bridgePending.delete(id);
      resolve(null);
    }
  });
}

function formatSourceApp(raw?: string): string {
  if (!raw) return 'Windows Media';
  const lower = raw.toLowerCase();
  if (lower.includes('spotify')) return 'Spotify';
  if (lower.includes('applemusic') || lower.includes('itunes')) return 'Apple Music';
  if (lower.includes('ytmusic') || lower.includes('youtubemusic')) return 'YouTube Music';
  if (lower.includes('chrome')) return 'Google Chrome';
  if (lower.includes('msedge') || lower.includes('edge')) return 'Microsoft Edge';
  if (lower.includes('brave')) return 'Brave';
  if (lower.includes('coccoc')) return 'Cốc Cốc';
  if (lower.includes('opera')) return 'Opera';
  if (lower.includes('firefox')) return 'Firefox';
  if (lower.includes('vlc')) return 'VLC Media Player';
  if (lower.includes('potplayer')) return 'PotPlayer';
  if (lower.includes('foobar')) return 'foobar2000';
  if (lower.includes('zalo')) return 'Zalo';
  if (lower.includes('zune') || lower.includes('mediaplayer')) return 'Media Player';
  return raw.split('!').pop()?.replace(/\.exe$/i, '') || 'Windows Media';
}

function getDefaultConfig(): AppConfig {
  return {
    widgets: {
      calendarFocus: true,
      music: true,
      system: true,
      desktop: true,
    },
    positions: {
      calendarFocus: { x: 28, y: 28, width: 312 },
      music: { x: -4, y: -3, width: 420, height: 152 }, // -4 = centered bottom pair (left item)
      system: { x: -2, y: 28, width: 306 }, // -2 = right-aligned
      desktop: { x: -5, y: -3, width: -1, height: 152 }, // -5 = centered bottom pair (right item, 16px gap)
    },
    locked: true,
    snapToGrid: true,
    activePresetId: 'balanced',
    presets: [],
    appearance: {
      glassTheme: 'ocean',
      widgetScale: 'normal',
      desktopCols: 9,
      desktopRows: 3,
      autoGrid: true,
      showExtensions: false,
      showHidden: false,
      showSystem: false,
      wallpaperMode: 'transparent', // Default to real user desktop overlay in Electron
      blurIntensity: 22,
    },
    general: {
      autoStart: false,
      skipLoginDelay: false,
      ecoMode: false,
      onlineLyrics: true,
      onboardingDone: false,
      hideDesktopIcons: false,
      pinToDesktopLayer: true,
      hiddenItemPaths: [],
      extraAppPaths: [],
      pinnedFolders: [],
      desktopViewMode: 'grid',
      desktopSort: 'name',
      sortAsc: true,
      dateFilter: 'all',
    },
    focus: {
      mode: 'work',
      durations: { work: 25, short: 5, long: 15 },
      running: false,
      remainingSec: 25 * 60,
      lastUpdatedAt: Date.now(),
    },
    livingMusic: {
      scene: 7, // Aurora by default
      autoByTrack: false,
      slideshowSec: 0,
      quality: 'auto',
      reactivity: 'medium',
      lyricsOffsetMs: 0,
      showLyrics: true,
    },
    displayAssignments: {
      all: 'primary',
      calendarFocus: 'primary',
      music: 'primary',
      system: 'primary',
      desktop: 'primary',
    },
  };
}

function deepMergeConfig(base: AppConfig, incoming: Partial<AppConfig>): AppConfig {
  return {
    ...base,
    ...incoming,
    widgets: { ...base.widgets, ...(incoming.widgets || {}) },
    positions: { ...base.positions, ...(incoming.positions || {}) },
    appearance: { ...base.appearance, ...(incoming.appearance || {}) },
    general: { ...base.general, ...(incoming.general || {}) },
    focus: {
      ...base.focus,
      ...(incoming.focus || {}),
      durations: { ...base.focus.durations, ...(incoming.focus?.durations || {}) },
    },
    livingMusic: { ...base.livingMusic, ...(incoming.livingMusic || {}) },
    displayAssignments: { ...base.displayAssignments, ...(incoming.displayAssignments || {}) },
  };
}

async function loadConfig(): Promise<AppConfig> {
  if (cachedConfig) return cachedConfig;
  const def = getDefaultConfig();
  await fsp.mkdir(CONFIG_DIR, { recursive: true });

  const tryRead = async (p: string): Promise<AppConfig | null> => {
    try {
      const raw = await fsp.readFile(p, 'utf8');
      const parsed = JSON.parse(raw);
      return deepMergeConfig(def, parsed);
    } catch {
      return null;
    }
  };

  if (fs.existsSync(CONFIG_PATH)) {
    const primary = await tryRead(CONFIG_PATH);
    if (primary) {
      cachedConfig = primary;
      return primary;
    }
    // Backup corrupted config
    try {
      await fsp.copyFile(CONFIG_PATH, CONFIG_INVALID);
    } catch {
      // ignore
    }
    const backup = await tryRead(CONFIG_BAK);
    if (backup) {
      cachedConfig = backup;
      return backup;
    }
  }
  cachedConfig = def;
  return def;
}

async function saveConfig(cfg: AppConfig): Promise<boolean> {
  try {
    await fsp.mkdir(CONFIG_DIR, { recursive: true });
    if (fs.existsSync(CONFIG_PATH)) {
      try {
        await fsp.copyFile(CONFIG_PATH, CONFIG_BAK);
      } catch {
        // ignore
      }
    }
    const tmp = `${CONFIG_PATH}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(cfg, null, 2), 'utf8');
    await fsp.rename(tmp, CONFIG_PATH);
    cachedConfig = cfg;
    rebuildTrayMenu();
    return true;
  } catch (err) {
    console.error('Failed to save config:', err);
    return false;
  }
}

function getCpuPercent(): { percent: number; model: string; cores: number; speedGhz: number } {
  const curr = os.cpus();
  let idleDiff = 0;
  let totalDiff = 0;

  for (let i = 0; i < curr.length; i++) {
    const c = curr[i].times;
    const p = prevCpuInfo[i]?.times || c;
    const idle = c.idle - p.idle;
    const total =
      c.user - p.user + (c.nice - p.nice) + (c.sys - p.sys) + (c.irq - p.irq) + idle;
    idleDiff += idle;
    totalDiff += total;
  }
  prevCpuInfo = curr;

  const percent = totalDiff > 0 ? Math.max(0, Math.min(100, Math.round((1 - idleDiff / totalDiff) * 100))) : 4;
  const first = curr[0];
  return {
    percent,
    model: first?.model || 'Desktop CPU',
    cores: curr.length,
    speedGhz: Number(((first?.speed || 3200) / 1000).toFixed(1)),
  };
}

function getAppIconPath(): string {
  const candidates = [
    path.join(process.resourcesPath || '', 'app-icon.png'),
    path.join(__dirname.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1'), 'app-icon.png'),
    path.join(__dirname, 'app-icon.png'),
    path.join(process.cwd(), 'electron', 'app-icon.png'),
    path.join(process.cwd(), 'public', 'app-icon.png'),
  ];
  return candidates.find((p) => p && fs.existsSync(p)) || '';
}

function createTrayIcon(): Electron.NativeImage {
  const iconPath = getAppIconPath();
  if (iconPath) {
    const img = nativeImage.createFromPath(iconPath);
    if (!img.isEmpty()) {
      return img.resize({ width: 32, height: 32, quality: 'best' });
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
    <rect x="3" y="3" width="26" height="26" rx="8" fill="#232250"/>
  </svg>`;
  return nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
}

function sendTrayAction(type: string, payload?: string) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send('tray:action', { type, payload });
  }
}

function rebuildTrayMenu() {
  if (!tray) return;
  const autoStart = cachedConfig?.general.autoStart ?? false;
  const hideIcons = cachedConfig?.general.hideDesktopIcons ?? false;

  const menu = Menu.buildFromTemplate([
    { label: 'Chỉnh bố cục màn hình (Ctrl+E)', click: () => sendTrayAction('toggle-layout-edit') },
    { label: 'Mở Living Music', click: () => sendTrayAction('open-living-music') },
    { label: 'Cài đặt GlassWidgets', click: () => sendTrayAction('open-settings') },
    { type: 'separator' },
    {
      label: 'Vị trí widget: Đã cố định',
      enabled: false,
    },
    {
      label: 'Ẩn icon gốc Windows',
      type: 'checkbox',
      checked: hideIcons,
      click: () => sendTrayAction('toggle-hide-icons'),
    },
    {
      label: 'Căn giữa ngang',
      submenu: [
        { label: 'Widget Nhạc', click: () => sendTrayAction('center-horizontal', 'music') },
        { label: 'Widget Desktop', click: () => sendTrayAction('center-horizontal', 'desktop') },
        { label: 'Đồng hồ & Lịch', click: () => sendTrayAction('center-horizontal', 'calendarFocus') },
        { label: 'Widget Hệ thống', click: () => sendTrayAction('center-horizontal', 'system') },
      ],
    },
    {
      label: 'Khởi động cùng Windows',
      type: 'checkbox',
      checked: autoStart,
      click: () => sendTrayAction('toggle-autostart'),
    },
    { type: 'separator' },
    updateStatus.state === 'downloaded'
      ? {
          label: `Cập nhật lên v${updateStatus.latestVersion} & Khởi động lại`,
          click: async () => {
            if (desktopIconsHiddenByUs) {
              await setWindowsDesktopIconsVisibility(false);
            }
            if (bridgeProc) {
              try {
                bridgeProc.kill();
              } catch {
                // ignore
              }
              bridgeProc = null;
            }
            autoUpdater.quitAndInstall(false, true);
          },
        }
      : updateStatus.state === 'downloading'
      ? {
          label: `Đang tải cập nhật (${updateStatus.percent ?? 0}%)...`,
          enabled: false,
        }
      : {
          label: `Kiểm tra cập nhật (v${app.getVersion()})`,
          click: () => {
            triggerUpdateCheck(true);
            sendTrayAction('open-settings');
          },
        },
    { type: 'separator' },
    { label: 'Thoát', click: () => app.quit() },
  ]);

  tray.setContextMenu(menu);
}

function createWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;

  mainWindow = new BrowserWindow({
    width,
    height,
    x: primaryDisplay.workArea.x,
    y: primaryDisplay.workArea.y,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    maximizable: false,
    fullscreenable: true,
    skipTaskbar: cachedConfig?.general.pinToDesktopLayer ?? true,
    icon: getAppIconPath() || undefined,
    title: 'GlassWidgets Aura',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (cachedConfig?.general.pinToDesktopLayer) {
    sendWindowToDesktopBottom(mainWindow);
  }

  cachedWinBounds = mainWindow.getBounds();
  mainWindow.on('move', () => {
    if (mainWindow && !mainWindow.isDestroyed()) cachedWinBounds = mainWindow.getBounds();
  });
  mainWindow.on('resize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) cachedWinBounds = mainWindow.getBounds();
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
  if (!app.isPackaged && process.env.NODE_ENV !== 'production') {
    mainWindow.loadURL(devUrl).catch(() => {
      mainWindow?.loadFile(path.join(__dirname, '../dist/index.html'));
    });
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  if (process.argv.includes('--settings')) {
    mainWindow.webContents.once('did-finish-load', () => {
      sendTrayAction('open-settings');
    });
  }
}

async function getUniquePath(destDir: string, fileName: string): Promise<string> {
  const parsed = path.parse(fileName);
  let candidate = path.join(destDir, fileName);
  let idx = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(destDir, `${parsed.name} (${idx})${parsed.ext}`);
    idx++;
  }
  return candidate;
}

function isNativeImageVisible(img: Electron.NativeImage): boolean {
  if (!img || img.isEmpty()) return false;
  const size = img.getSize();
  if (size.width <= 0 || size.height <= 0) return false;
  const buf = img.toBitmap();
  // Check BGRA buffer for any non-transparent pixel (alpha at index 3, 7, 11, ...)
  for (let i = 3; i < buf.length; i += 16) {
    if (buf[i] > 24) return true;
  }
  return false;
}

function expandWinEnvPath(raw?: string): string {
  if (!raw) return '';
  let s = raw.trim().replace(/^"(.*)"$/, '$1');
  if (process.platform === 'win32') {
    s = s.replace(/%([^%]+)%/g, (_m, varName: string) => {
      const direct = process.env[varName];
      if (direct) return direct;
      const foundKey = Object.keys(process.env).find(
        (k) => k.toLowerCase() === varName.toLowerCase()
      );
      return foundKey ? process.env[foundKey] || '' : _m;
    });
    s = s.replace(/\//g, '\\');
  }
  return s;
}

interface IconExtractHint {
  path: string;
  iconPath: string;
  iconIndex: number;
  targetPath: string;
}

function buildShortcutIconHint(fullPath: string, isDir: boolean): IconExtractHint {
  const hint: IconExtractHint = {
    path: fullPath,
    iconPath: '',
    iconIndex: 0,
    targetPath: '',
  };
  if (isDir || process.platform !== 'win32') return hint;

  const lower = fullPath.toLowerCase();
  if (lower.endsWith('.lnk')) {
    try {
      const link = shell.readShortcutLink(fullPath);
      if (link.icon) {
        const expanded = expandWinEnvPath(link.icon);
        const commaIdx = expanded.lastIndexOf(',');
        if (commaIdx > 2 && /^-?\d+$/.test(expanded.slice(commaIdx + 1).trim())) {
          hint.iconPath = expanded.slice(0, commaIdx).trim();
          hint.iconIndex = parseInt(expanded.slice(commaIdx + 1).trim(), 10) || 0;
        } else {
          hint.iconPath = expanded;
          hint.iconIndex = typeof link.iconIndex === 'number' ? link.iconIndex : 0;
        }
      }
      if (link.target) {
        hint.targetPath = expandWinEnvPath(link.target);
      }
    } catch {
      // IShellItemImageFactory in win-bridge still handles MSI / UWP / virtual .lnk
    }
  } else if (lower.endsWith('.url')) {
    try {
      const raw = fs.readFileSync(fullPath, 'utf8');
      const iconMatch = raw.match(/^IconFile=(.+)$/im);
      const idxMatch = raw.match(/^IconIndex=(-?\d+)$/im);
      if (iconMatch?.[1]) {
        hint.iconPath = expandWinEnvPath(iconMatch[1]);
      }
      if (idxMatch?.[1]) {
        hint.iconIndex = parseInt(idxMatch[1], 10) || 0;
      }
    } catch {
      // ignore read error
    }
  }
  return hint;
}

async function resolveFileIconFallback(hint: IconExtractHint): Promise<string | undefined> {
  const candidates = [hint.iconPath, hint.targetPath, hint.path].filter(
    (c): c is string => Boolean(c) && fs.existsSync(c)
  );
  for (const target of candidates) {
    try {
      const img = await app.getFileIcon(target, { size: 'large' });
      if (isNativeImageVisible(img)) {
        return img.toDataURL();
      }
    } catch {
      // try next candidate
    }
  }
  return undefined;
}

function getDiskIconCachePath(fullPath: string): string {
  let stamp = '0';
  try {
    stamp = String(Math.floor(fs.statSync(fullPath).mtimeMs));
  } catch {
    // ignore
  }
  const hash = crypto
    .createHash('md5')
    .update(`v2|${fullPath.toLowerCase()}|${stamp}`)
    .digest('hex');
  return path.join(ICON_CACHE_DIR, `${hash}.png`);
}

function readDiskIcon(fullPath: string): string | undefined {
  try {
    const cacheFile = getDiskIconCachePath(fullPath);
    if (fs.existsSync(cacheFile)) {
      const buf = fs.readFileSync(cacheFile);
      if (buf.length > 64) {
        return `data:image/png;base64,${buf.toString('base64')}`;
      }
    }
  } catch {
    // ignore cache read errors
  }
  return undefined;
}

function writeDiskIcon(fullPath: string, dataUrl: string) {
  try {
    if (!dataUrl.startsWith('data:image/png;base64,')) return;
    if (!fs.existsSync(ICON_CACHE_DIR)) {
      fs.mkdirSync(ICON_CACHE_DIR, { recursive: true });
    }
    const buf = Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64');
    if (buf.length > 64) {
      fs.writeFileSync(getDiskIconCachePath(fullPath), buf);
    }
  } catch {
    // ignore cache write errors
  }
}

async function resolveRealFileIconsBatch(
  entries: Array<{ fullPath: string; isDir: boolean }>
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  const missing: Array<{ fullPath: string; isDir: boolean }> = [];

  for (const entry of entries) {
    const memCached = iconCache.get(entry.fullPath);
    if (memCached) {
      result[entry.fullPath] = memCached;
      continue;
    }
    // Instant disk cache lookup — guarantees crisp 96x96 icons in <5ms right after Windows reboot!
    const diskCached = readDiskIcon(entry.fullPath);
    if (diskCached) {
      if (iconCache.size > 800) iconCache.clear();
      iconCache.set(entry.fullPath, diskCached);
      result[entry.fullPath] = diskCached;
      continue;
    }
    missing.push(entry);
  }

  if (missing.length === 0) return result;

  const hints = missing.map((m) => buildShortcutIconHint(m.fullPath, m.isDir));
  let usedWinBridge = false;

  // Primary on Windows: high-DPI 96x96 Win32 extractor (PrivateExtractIcons + IShellItemImageFactory)
  if (process.platform === 'win32') {
    const ready = await waitForWinBridge(12000);
    if (ready) {
      usedWinBridge = true;
      const CHUNK_SIZE = 8;
      for (let i = 0; i < hints.length; i += CHUNK_SIZE) {
        const chunk = hints.slice(i, i + CHUNK_SIZE);
        const res = await callWinBridge<{ icons?: Record<string, string> }>(
          { cmd: 'iconsBatch', items: chunk },
          8000
        );
        if (res?.icons) {
          for (const [p, url] of Object.entries(res.icons)) {
            if (url && url.length > 100) {
              if (iconCache.size > 800) iconCache.clear();
              iconCache.set(p, url);
              writeDiskIcon(p, url);
              result[p] = url;
            }
          }
        }
      }
    } else {
      // Cold boot edge case: WinBridge still initializing -> schedule automatic refresh once ready!
      needsIconRefreshOnBridgeReady = true;
    }
  }

  // Fallback for non-Windows or unresolved items (NEVER cache generic fallback permanently when WinBridge wasn't ready!)
  for (const hint of hints) {
    if (result[hint.path]) continue;
    const url = await resolveFileIconFallback(hint);
    if (url) {
      result[hint.path] = url;
      if (process.platform !== 'win32' || usedWinBridge) {
        if (iconCache.size > 800) iconCache.clear();
        iconCache.set(hint.path, url);
        writeDiskIcon(hint.path, url);
      }
    }
  }

  return result;
}

async function listDrivesWindows(): Promise<DesktopItem[]> {
  const drives: DesktopItem[] = [];
  for (let code = 65; code <= 90; code++) {
    const letter = String.fromCharCode(code);
    const drivePath = `${letter}:\\`;
    try {
      if (fs.existsSync(drivePath)) {
        drives.push({
          id: drivePath,
          name: `Local Disk (${letter}:)`,
          displayName: `Ổ đĩa (${letter}:)`,
          ext: '',
          path: drivePath,
          isDir: true,
          isApp: false,
          isArchive: false,
          isHidden: false,
          size: 0,
          mtimeMs: Date.now(),
        });
      }
    } catch {
      // ignore inaccessible drives
    }
  }
  return drives;
}

function getCurrentSystemTheme() {
  const isDark = nativeTheme.shouldUseDarkColors;
  let accentHex = '#f4a98e';
  try {
    const raw = systemPreferences.getAccentColor?.();
    if (raw && raw.length >= 6) {
      accentHex = `#${raw.slice(0, 6)}`;
    }
  } catch {
    // fallback
  }
  return { isDark, accentHex };
}

function registerIpcHandlers() {
  ipcMain.handle('config:get', () => loadConfig());
  ipcMain.handle('config:save', (_e, cfg: AppConfig) => saveConfig(cfg));
  ipcMain.handle('system:theme', () => getCurrentSystemTheme());

  ipcMain.handle('displays:list', (): DisplayInfo[] => {
    const primaryId = screen.getPrimaryDisplay().id;
    return screen.getAllDisplays().map((d, i) => ({
      id: String(d.id),
      index: i + 1,
      label: d.label || `Màn hình ${i + 1}`,
      width: d.bounds.width,
      height: d.bounds.height,
      scaleFactor: d.scaleFactor,
      refreshRate: d.displayFrequency || 60,
      primary: d.id === primaryId,
    }));
  });

  ipcMain.handle(
    'win:updateInteractiveRects',
    (
      _e,
      payload: {
        captureAll: boolean;
        rects: Array<{ x: number; y: number; width: number; height: number }>;
      }
    ) => {
      interactiveCaptureAll = Boolean(payload?.captureAll);
      interactiveRects = Array.isArray(payload?.rects) ? payload.rects : [];
      rectsVersion++;
      if (interactiveCaptureAll && mainWindow && !mainWindow.isDestroyed()) {
        lastIgnoredMouse = false;
        mainWindow.setIgnoreMouseEvents(false);
      }
    }
  );

  ipcMain.handle('win:setDesktopLayerMode', (_e, pinned: boolean) => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    mainWindow.setSkipTaskbar(pinned);
    if (pinned) {
      sendWindowToDesktopBottom(mainWindow);
    }
    return true;
  });

  ipcMain.handle('win:setHideDesktopIcons', async (_e, hide: boolean) => {
    return setWindowsDesktopIconsVisibility(hide);
  });

  ipcMain.handle('win:moveToDisplay', (_e, displayId: string) => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    const all = screen.getAllDisplays();
    const target =
      displayId === 'primary' || displayId === 'all'
        ? screen.getPrimaryDisplay()
        : all.find((d) => String(d.id) === displayId) || screen.getPrimaryDisplay();
    mainWindow.setBounds(target.workArea);
    cachedWinBounds = target.workArea;
    return true;
  });

  ipcMain.handle('system:metrics', async (): Promise<SystemMetrics> => {
    const cpu = getCpuPercent();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;

    const polled = await callWinBridge<WinBridgePollResult>({ cmd: 'poll' });
    if (polled) {
      lastBridgeData = polled;
    }

    const liveCpuPercent =
      typeof lastBridgeData.cpuPercent === 'number' && lastBridgeData.cpuPercent >= 0
        ? Math.max(0, Math.min(100, Math.round(lastBridgeData.cpuPercent)))
        : cpu.percent;
    const liveCpuSpeedGhz =
      typeof lastBridgeData.cpuSpeedGhz === 'number' && lastBridgeData.cpuSpeedGhz > 0
        ? Number(lastBridgeData.cpuSpeedGhz.toFixed(2))
        : cpu.speedGhz;

    return {
      cpuPercent: liveCpuPercent,
      cpuModel: cpu.model,
      cpuCores: cpu.cores,
      cpuSpeedGhz: liveCpuSpeedGhz,
      ramUsedGb: Number((usedMem / 1024 ** 3).toFixed(1)),
      ramTotalGb: Number((totalMem / 1024 ** 3).toFixed(1)),
      ramPercent: Math.round((usedMem / totalMem) * 100),
      netDownKbps: lastBridgeData.netDownKbps ?? 0,
      netUpKbps: lastBridgeData.netUpKbps ?? 0,
      uptimeSec: Math.floor(os.uptime()),
      volume: lastBridgeData.volume ?? 50,
      muted: lastBridgeData.muted ?? false,
      audioDevice: lastBridgeData.audioDevice || 'Default Audio Output',
      batteryPercent: lastBridgeData.batteryPercent ?? null,
      batteryCharging: lastBridgeData.batteryCharging ?? false,
    };
  });

function normalizeMatchText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanTrackTitle(raw: string): string {
  return (
    raw
      .replace(/\s*[-–—|]\s*YouTube(\s+Music)?\s*$/i, '')
      .replace(
        /\s*[\(\[](?:official\s*(?:music\s*)?video|official\s*mv|official\s*audio|mv|lyrics?|lyric\s*video|audio|visualizer|hd|4k|prod\.?[^\)\]]*)[\)\]]/gi,
        ''
      )
      .replace(/\s*\|\s*.*$/g, '')
      .trim() || raw.trim()
  );
}

function titlesMatchStrongly(a: string, b: string): boolean {
  const na = normalizeMatchText(a);
  const nb = normalizeMatchText(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if ((na.length >= 4 && nb.includes(na)) || (nb.length >= 4 && na.includes(nb))) {
    const ratio = Math.min(na.length, nb.length) / Math.max(na.length, nb.length);
    if (ratio >= 0.55) return true;
  }
  const ta = new Set(na.split(' ').filter((w) => w.length >= 2));
  const tb = new Set(nb.split(' ').filter((w) => w.length >= 2));
  if (ta.size === 0 || tb.size === 0) return false;
  let overlap = 0;
  for (const w of ta) if (tb.has(w)) overlap++;
  return overlap / Math.min(ta.size, tb.size) >= 0.75;
}

function parseWebTitleArtist(rawTitle: string, rawArtist: string): {
  title: string;
  artist: string;
  altTitle?: string;
  altArtist?: string;
} {
  const cleanedRaw = rawTitle
    .replace(/\s*[-–—|]\s*YouTube(\s+Music)?\s*$/i, '')
    .replace(
      /\s*[\(\[](?:official\s*(?:music\s*)?video|official\s*mv|official\s*audio|mv|lyrics?|lyric\s*video|audio|visualizer|hd|4k|prod\.?[^\)\]]*)[\)\]]/gi,
      ''
    )
    .trim();
  const cleanArt = rawArtist
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\s*(?:Official|VEVO|Music|Channel)$/i, '')
    .trim();

  // Check for "Part A - Part B" or "Part A | Part B" patterns common on YouTube / web players
  const sepMatch = cleanedRaw.match(/^(.{2,60}?)\s*(?:[-–—]|\|)\s*(.{2,80})$/);
  if (sepMatch) {
    const p1 = sepMatch[1].trim();
    const p2 = sepMatch[2].replace(/\s*\|\s*.*$/, '').trim();
    if (!cleanArt) {
      return { title: p1, artist: p2, altTitle: p2, altArtist: p1 };
    }
    // If one side matches known channel/artist, the other side is the actual song title!
    if (titlesMatchStrongly(cleanArt, p1)) {
      return { title: p2, artist: cleanArt, altTitle: cleanedRaw, altArtist: cleanArt };
    }
    if (titlesMatchStrongly(cleanArt, p2)) {
      return { title: p1, artist: cleanArt, altTitle: cleanedRaw, altArtist: cleanArt };
    }
  }

  return { title: cleanTrackTitle(cleanedRaw), artist: cleanArt };
}

const verifiedMetaCache = new Map<string, { coverUrl?: string; artist?: string }>();
const verifiedMetaPending = new Set<string>();

async function lookupVerifiedArtwork(
  key: string,
  rawTitle: string,
  rawArtist: string,
  durationSec: number
) {
  if (verifiedMetaCache.has(key) || verifiedMetaPending.has(key)) return;
  verifiedMetaPending.add(key);
  try {
    const isGenericRawArtist =
      !rawArtist.trim() ||
      /^(Google Chrome|Microsoft Edge|Firefox|Brave|Opera|Cốc Cốc|VLC Media Player|Windows Media|Media Player)$/i.test(
        rawArtist.trim()
      );
    const parsed = parseWebTitleArtist(rawTitle, isGenericRawArtist ? '' : rawArtist);
    const title = parsed.title;
    const artist = parsed.artist;
    const hasArtistHint = Boolean(artist);

    // Skip very long videos/podcasts (>15 min) when no artist is known to avoid false song matches
    if (!hasArtistHint && durationSec > 900) {
      verifiedMetaCache.set(key, {});
      return;
    }

    const queries: string[] = [];
    if (hasArtistHint) queries.push(`${title} ${artist}`);
    if (parsed.altTitle && parsed.altArtist) queries.push(`${parsed.altTitle} ${parsed.altArtist}`);
    if (!queries.includes(title)) queries.push(title);

    const checkMatch = (cTitle: string, cArtist: string, cDur: number): boolean => {
      const titleHit =
        titlesMatchStrongly(title, cTitle) ||
        (parsed.altTitle ? titlesMatchStrongly(parsed.altTitle, cTitle) : false);
      if (!titleHit) return false;

      const artistHit =
        (hasArtistHint && titlesMatchStrongly(artist, cArtist)) ||
        (parsed.altArtist ? titlesMatchStrongly(parsed.altArtist, cArtist) : false);
      const strictDurHit = durationSec >= 30 && cDur > 0 && Math.abs(cDur - durationSec) <= 6;
      const looseDurHit = durationSec >= 30 && cDur > 0 && Math.abs(cDur - durationSec) <= 12;
      const exactTitle =
        normalizeMatchText(title) === normalizeMatchText(cTitle) ||
        (parsed.altTitle ? normalizeMatchText(parsed.altTitle) === normalizeMatchText(cTitle) : false);

      // Strict anti-false-positive rules:
      // - If we know the artist (or parsed "Artist - Title"): require BOTH title + artist (and reasonable duration if available)
      // - If artist is completely blank (e.g. webpage without MediaSession): require BOTH exact title AND exact duration (±6s)
      if (artistHit) {
        return durationSec <= 0 || cDur <= 0 || looseDurHit;
      }
      return !hasArtistHint && exactTitle && strictDurHit;
    };

    // 1. Deezer public search API (fast, crisp 500x500 cover_big + artist avatar)
    for (const q of queries) {
      try {
        const res = await fetch(
          `https://api.deezer.com/search?limit=8&q=${encodeURIComponent(q)}`
        );
        if (!res.ok) continue;
        const json = (await res.json()) as {
          data?: Array<{
            title?: string;
            duration?: number;
            artist?: { name?: string; picture_medium?: string };
            album?: { cover_medium?: string; cover_big?: string };
          }>;
        };
        const matches = (json.data || []).filter((cand) => {
          const cover = cand.album?.cover_big || cand.album?.cover_medium || cand.artist?.picture_medium;
          return Boolean(cover) && checkMatch(cand.title || '', cand.artist?.name || '', cand.duration || 0);
        });
        if (matches.length > 0) {
          matches.sort((a, b) =>
            durationSec > 0
              ? Math.abs((a.duration || durationSec) - durationSec) -
                Math.abs((b.duration || durationSec) - durationSec)
              : 0
          );
          const best = matches[0];
          const cover = best.album?.cover_big || best.album?.cover_medium || best.artist?.picture_medium;
          verifiedMetaCache.set(key, {
            coverUrl: cover,
            artist: isGenericRawArtist && best.artist?.name ? best.artist.name : undefined,
          });
          return;
        }
      } catch {
        // try next source
      }
    }

    // 2. NetEase Cloud Music (excellent Vietnamese V-Pop/V-Rap + Asian + International album covers!)
    for (const q of queries) {
      try {
        const neHeaders = { 'User-Agent': 'Mozilla/5.0', Referer: 'https://music.163.com/' };
        const res = await fetch(
          `https://music.163.com/api/search/get?s=${encodeURIComponent(q)}&type=1&limit=6`,
          { headers: neHeaders }
        );
        if (!res.ok) continue;
        const json = (await res.json()) as {
          result?: {
            songs?: Array<{
              id: number;
              name?: string;
              duration?: number;
              artists?: Array<{ name?: string }>;
            }>;
          };
        };
        const matches = (json?.result?.songs || []).filter((sg) =>
          checkMatch(sg.name || '', sg.artists?.[0]?.name || '', (sg.duration || 0) / 1000)
        );
        if (matches.length > 0) {
          matches.sort((a, b) =>
            durationSec > 0
              ? Math.abs(((a.duration || 0) / 1000 || durationSec) - durationSec) -
                Math.abs(((b.duration || 0) / 1000 || durationSec) - durationSec)
              : 0
          );
          const best = matches[0];
          const dRes = await fetch(
            `https://music.163.com/api/song/detail/?id=${best.id}&ids=[${best.id}]`,
            { headers: neHeaders }
          );
          if (dRes.ok) {
            const dJson = (await dRes.json()) as {
              songs?: Array<{ album?: { picUrl?: string } }>;
            };
            const pic = dJson?.songs?.[0]?.album?.picUrl;
            if (pic) {
              const securePic = pic.replace(/^http:\/\//i, 'https://') + '?param=300y300';
              verifiedMetaCache.set(key, {
                coverUrl: securePic,
                artist: isGenericRawArtist && best.artists?.[0]?.name ? best.artists[0].name : undefined,
              });
              return;
            }
          }
        }
      } catch {
        // try iTunes
      }
    }

    // 3. iTunes Search API
    for (const q of queries) {
      try {
        const res = await fetch(
          `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=8`
        );
        if (!res.ok) continue;
        const json = (await res.json()) as {
          results?: Array<{
            trackName?: string;
            artistName?: string;
            trackTimeMillis?: number;
            artworkUrl100?: string;
          }>;
        };
        const matches = (json.results || []).filter((cand) => {
          const cover = cand.artworkUrl100?.replace('100x100bb', '300x300bb');
          return (
            Boolean(cover) &&
            checkMatch(
              cand.trackName || '',
              cand.artistName || '',
              cand.trackTimeMillis ? cand.trackTimeMillis / 1000 : 0
            )
          );
        });
        if (matches.length > 0) {
          const best = matches[0];
          verifiedMetaCache.set(key, {
            coverUrl: best.artworkUrl100?.replace('100x100bb', '300x300bb'),
            artist: isGenericRawArtist && best.artistName ? best.artistName : undefined,
          });
          return;
        }
      } catch {
        // ignore
      }
    }

    verifiedMetaCache.set(key, {});
  } finally {
    verifiedMetaPending.delete(key);
  }
}

  ipcMain.handle('media:state', (): MusicTrack | null => {
    const m = lastBridgeData.media;
    if (!m || !m.hasMedia || !m.title) return null;

    const sourceLabel = formatSourceApp(m.source);
    const displayTitle =
      m.title.replace(/\s*[-–—|]\s*YouTube(\s+Music)?\s*$/i, '').trim() || m.title.trim();
    const rawArtist = (m.artist || '').trim();
    const durationSec = m.durationSec || 0;

    // Compensate for IPC transit delay so lyrics stay tightly locked to real playback time
    let positionSec = m.positionSec || 0;
    if (m.isPlaying && m.sampledAtMs) {
      const transitSec = Math.max(0, Math.min(3, (Date.now() - m.sampledAtMs) / 1000));
      positionSec = durationSec > 0 ? Math.min(durationSec, positionSec + transitSec) : positionSec + transitSec;
    }

    let coverUrl = m.coverUrl || undefined;
    let artist = rawArtist || sourceLabel;

    // Only when SMTC genuinely has no thumbnail, run strictly verified cover lookup
    if (!coverUrl) {
      const metaKey = `${displayTitle}|${rawArtist}|${Math.round(durationSec)}`;
      const cached = verifiedMetaCache.get(metaKey);
      if (cached) {
        if (cached.coverUrl) coverUrl = cached.coverUrl;
        if (!rawArtist && cached.artist) artist = cached.artist;
      } else {
        lookupVerifiedArtwork(metaKey, displayTitle, rawArtist, durationSec);
      }
    }

    return {
      id: `${m.source || ''}-${displayTitle}-${rawArtist || sourceLabel}`,
      hasMedia: true,
      title: displayTitle,
      artist,
      album: m.album || '',
      durationSec,
      positionSec: Number(positionSec.toFixed(2)),
      isPlaying: Boolean(m.isPlaying),
      coverGradient: 'linear-gradient(135deg, #38f9d7 0%, #4facfe 48%, #a855f7 100%)',
      coverUrl,
      source: sourceLabel,
      canPlayPause: m.canPlayPause !== false,
      canNext: m.canNext !== false,
      canPrev: m.canPrev !== false,
      canSeek: m.canSeek !== false,
    };
  });

  ipcMain.handle(
    'media:control',
    async (_e, action: 'toggle' | 'next' | 'prev' | 'seek', value?: number) => {
      const res = await callWinBridge<{
        ok: boolean;
        reason?: string;
        media?: WinBridgePollResult['media'];
      }>({ cmd: 'media', action, value }, 3500);
      if (res?.media) {
        lastBridgeData.media = res.media;
      }
      return Boolean(res?.ok);
    }
  );

  ipcMain.handle('system:setVolume', async (_e, vol: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(vol)));
    const res = await callWinBridge<{ volume: number; muted: boolean }>({
      cmd: 'setVolume',
      value: clamped,
    });
    if (res) {
      lastBridgeData.volume = res.volume;
      lastBridgeData.muted = res.muted;
      return res;
    }
    return { volume: clamped, muted: false };
  });

  ipcMain.handle('system:toggleMute', async () => {
    const res = await callWinBridge<{ volume: number; muted: boolean }>({ cmd: 'toggleMute' });
    if (res) {
      lastBridgeData.volume = res.volume;
      lastBridgeData.muted = res.muted;
      return res;
    }
    return { volume: lastBridgeData.volume, muted: !lastBridgeData.muted };
  });

  ipcMain.handle('fs:specialPaths', () => ({
    desktop: app.getPath('desktop'),
    home: app.getPath('home'),
    downloads: app.getPath('downloads'),
    documents: app.getPath('documents'),
    pictures: app.getPath('pictures'),
  }));

  ipcMain.handle(
    'fs:listDir',
    async (_e, dirPath: string, opts?: { showHidden?: boolean; showExtensions?: boolean }) => {
      try {
        if (dirPath === 'THIS_PC') {
          const items = await listDrivesWindows();
          return { path: 'THIS_PC', items };
        }
        const userDesktop = app.getPath('desktop');
        const target = dirPath || userDesktop;
        const isMainDesktop =
          target.replace(/[\\/]+$/, '').toLowerCase() ===
          userDesktop.replace(/[\\/]+$/, '').toLowerCase();

        // On Windows, real Desktop merges User Desktop + Public Desktop (where Chrome, Edge, VLC, etc. live)
        const dirsToRead: string[] = [target];
        if (isMainDesktop && process.platform === 'win32') {
          const publicDesktop = path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'Desktop');
          if (
            publicDesktop.toLowerCase() !== target.toLowerCase() &&
            fs.existsSync(publicDesktop)
          ) {
            dirsToRead.push(publicDesktop);
          }
        }

        const items: DesktopItem[] = [];
        const seenNames = new Set<string>();

        for (const dir of dirsToRead) {
          let entries: fs.Dirent[] = [];
          try {
            entries = await fsp.readdir(dir, { withFileTypes: true });
          } catch {
            continue;
          }

          for (const entry of entries) {
            const name = entry.name;
            const lowerName = name.toLowerCase();
            if (
              !opts?.showHidden &&
              (name.startsWith('.') || lowerName === 'desktop.ini' || lowerName === 'thumbs.db')
            ) {
              continue;
            }
            if (seenNames.has(lowerName)) continue;
            seenNames.add(lowerName);

            const fullPath = path.join(dir, name);
            let size = 0;
            let mtimeMs = Date.now();
            let isDir = entry.isDirectory();

            try {
              const stat = await fsp.stat(fullPath);
              size = stat.size;
              mtimeMs = stat.mtimeMs;
              isDir = stat.isDirectory();
            } catch {
              continue;
            }

            const ext = isDir ? '' : path.extname(name).toLowerCase();
            const isApp = !isDir && APP_EXTS.has(ext);
            const isArchive = !isDir && ARCHIVE_EXTS.has(ext);
            const displayName =
              isDir || opts?.showExtensions || !ext ? name : name.slice(0, -ext.length);

            items.push({
              id: fullPath,
              name,
              displayName,
              ext,
              path: fullPath,
              isDir,
              isApp,
              isArchive,
              isHidden: name.startsWith('.'),
              size,
              mtimeMs,
            });
          }
        }

        const iconsMap = await resolveRealFileIconsBatch(
          items.map((it) => ({ fullPath: it.path, isDir: it.isDir }))
        );
        for (const it of items) {
          if (iconsMap[it.path]) {
            it.iconDataUrl = iconsMap[it.path];
          }
        }

        return { path: target, items };
      } catch (err) {
        return { path: dirPath, items: [], error: String(err) };
      }
    }
  );

  // Scan ALL installed Windows apps from User/Public Desktop + User/System Start Menu Programs
  ipcMain.handle('fs:listInstalledApps', async () => {
    const userDesktop = app.getPath('desktop');
    const publicDesktop = path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'Desktop');
    const userStartMenu = path.join(
      app.getPath('appData'),
      'Microsoft',
      'Windows',
      'Start Menu',
      'Programs'
    );
    const commonStartMenu = path.join(
      process.env.ProgramData || 'C:\\ProgramData',
      'Microsoft',
      'Windows',
      'Start Menu',
      'Programs'
    );

    const roots = [
      { dir: userDesktop, maxDepth: 0 },
      { dir: publicDesktop, maxDepth: 0 },
      { dir: userStartMenu, maxDepth: 3 },
      { dir: commonStartMenu, maxDepth: 3 },
    ];

    const ignorePattern =
      /(uninstall|remove|gỡ cài đặt|readme|license|help|manual|website|documentation|release notes|changelog|visit )/i;

    const seenDisplayNames = new Set<string>();
    const apps: DesktopItem[] = [];

    const walk = async (dir: string, depth: number, maxDepth: number) => {
      if (!fs.existsSync(dir)) return;
      let entries: fs.Dirent[] = [];
      try {
        entries = await fsp.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }

      for (const entry of entries) {
        if (entry.isSymbolicLink()) continue;
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (depth < maxDepth) {
            await walk(fullPath, depth + 1, maxDepth);
          }
          continue;
        }
        const ext = path.extname(entry.name).toLowerCase();
        if (!APP_EXTS.has(ext)) continue;
        const displayName = entry.name.slice(0, -ext.length).trim();
        if (!displayName || ignorePattern.test(displayName)) continue;

        const key = displayName.toLowerCase();
        if (seenDisplayNames.has(key)) continue;
        seenDisplayNames.add(key);

        let size = 0;
        let mtimeMs = Date.now();
        try {
          const st = await fsp.stat(fullPath);
          size = st.size;
          mtimeMs = st.mtimeMs;
        } catch {
          continue;
        }

        apps.push({
          id: fullPath,
          name: entry.name,
          displayName,
          ext,
          path: fullPath,
          isDir: false,
          isApp: true,
          isArchive: false,
          isHidden: false,
          size,
          mtimeMs,
          iconDataUrl: iconCache.get(fullPath) || undefined,
        });
      }
    };

    for (const r of roots) {
      await walk(r.dir, 0, r.maxDepth);
    }

    apps.sort((a, b) => a.displayName.localeCompare(b.displayName, 'vi'));
    return apps;
  });

  // On-demand batch icon loader for paginated app list (single fast Win32 RPC call)
  ipcMain.handle('fs:getIconsForPaths', async (_e, paths: string[]) => {
    const entries = paths.map((p) => {
      let isDir = false;
      try {
        isDir = fs.statSync(p).isDirectory();
      } catch {
        // ignore
      }
      return { fullPath: p, isDir };
    });
    return resolveRealFileIconsBatch(entries);
  });

  ipcMain.handle(
    'fs:searchRecursive',
    async (_e, dirPath: string, query: string, maxResults = 300) => {
      const results: DesktopItem[] = [];
      const queue: string[] = [dirPath];
      let visited = 0;
      const maxVisited = 6000;
      const needle = query
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

      while (queue.length > 0 && results.length < maxResults && visited < maxVisited) {
        const current = queue.shift()!;
        let entries: fs.Dirent[];
        try {
          entries = await fsp.readdir(current, { withFileTypes: true });
        } catch {
          continue;
        }
        for (const entry of entries) {
          visited++;
          if (visited >= maxVisited || results.length >= maxResults) break;
          if (entry.isSymbolicLink()) continue; // skip junctions/symlinks safely
          const fullPath = path.join(current, entry.name);
          if (entry.isDirectory()) {
            queue.push(fullPath);
          }
          const normalized = entry.name
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
          if (!needle || normalized.includes(needle)) {
            try {
              const st = await fsp.stat(fullPath);
              const isDir = st.isDirectory();
              const ext = isDir ? '' : path.extname(entry.name).toLowerCase();
              results.push({
                id: fullPath,
                name: entry.name,
                displayName: entry.name,
                ext,
                path: fullPath,
                isDir,
                isApp: !isDir && APP_EXTS.has(ext),
                isArchive: !isDir && ARCHIVE_EXTS.has(ext),
                isHidden: entry.name.startsWith('.'),
                size: st.size,
                mtimeMs: st.mtimeMs,
              });
            } catch {
              // skip
            }
          }
        }
      }
      return results;
    }
  );

  ipcMain.handle('fs:openItem', async (_e, itemPath: string) => {
    const err = await shell.openPath(itemPath);
    return !err;
  });

  ipcMain.handle(
    'fs:openSpecial',
    async (
      _e,
      target: 'thispc' | 'downloads' | 'documents' | 'pictures' | 'recyclebin' | 'desktop'
    ) => {
      try {
        if (process.platform === 'win32') {
          if (target === 'thispc') {
            execFile('explorer.exe', ['shell:MyComputerFolder']);
            return true;
          }
          if (target === 'recyclebin') {
            execFile('explorer.exe', ['shell:RecycleBinFolder']);
            return true;
          }
        }
        const map: Record<string, string> = {
          desktop: app.getPath('desktop'),
          downloads: app.getPath('downloads'),
          documents: app.getPath('documents'),
          pictures: app.getPath('pictures'),
        };
        const p = map[target] || app.getPath('home');
        const err = await shell.openPath(p);
        return !err;
      } catch {
        return false;
      }
    }
  );

  ipcMain.handle('fs:showInExplorer', async (_e, itemPath: string) => {
    shell.showItemInFolder(itemPath);
    return true;
  });

  ipcMain.handle('fs:trashItems', async (_e, paths: string[]) => {
    const errors: string[] = [];
    for (const p of paths) {
      try {
        await shell.trashItem(p);
      } catch (err) {
        errors.push(`${path.basename(p)}: ${String(err)}`);
      }
    }
    return { ok: errors.length === 0, errors };
  });

  ipcMain.handle('fs:deletePermanent', async (_e, paths: string[]) => {
    const errors: string[] = [];
    for (const p of paths) {
      try {
        await fsp.rm(p, { recursive: true, force: true });
      } catch (err) {
        errors.push(`${path.basename(p)}: ${String(err)}`);
      }
    }
    return { ok: errors.length === 0, errors };
  });

  ipcMain.handle('fs:createFolder', async (_e, parentDir: string, name = 'Thư mục mới') => {
    try {
      const target = await getUniquePath(parentDir, name);
      await fsp.mkdir(target, { recursive: false });
      return { ok: true, path: target };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });

  ipcMain.handle('fs:createTextFile', async (_e, parentDir: string, name = 'Tài liệu mới.txt') => {
    try {
      const target = await getUniquePath(parentDir, name);
      await fsp.writeFile(target, '', 'utf8');
      return { ok: true, path: target };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });

  ipcMain.handle('fs:renameItem', async (_e, oldPath: string, newName: string) => {
    try {
      const parent = path.dirname(oldPath);
      const newPath = path.join(parent, newName);
      if (oldPath !== newPath && fs.existsSync(newPath)) {
        return { ok: false, error: 'Tên đích đã tồn tại' };
      }
      await fsp.rename(oldPath, newPath);
      return { ok: true, newPath };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });

  ipcMain.handle(
    'fs:batchRename',
    async (_e, pairs: Array<{ oldPath: string; newName: string }>) => {
      const renamed: Array<{ oldPath: string; newPath: string }> = [];
      const errors: string[] = [];
      for (const pair of pairs) {
        try {
          const parent = path.dirname(pair.oldPath);
          const newPath = path.join(parent, pair.newName);
          if (pair.oldPath === newPath) continue;
          if (fs.existsSync(newPath)) {
            errors.push(`Trùng tên: ${pair.newName}`);
            continue;
          }
          await fsp.rename(pair.oldPath, newPath);
          renamed.push({ oldPath: pair.oldPath, newPath });
        } catch (err) {
          errors.push(`${path.basename(pair.oldPath)}: ${String(err)}`);
        }
      }
      return { ok: errors.length === 0, renamed, errors };
    }
  );

  ipcMain.handle('fs:duplicateItems', async (_e, paths: string[]) => {
    const created: string[] = [];
    const errors: string[] = [];
    for (const p of paths) {
      try {
        const parent = path.dirname(p);
        const target = await getUniquePath(parent, path.basename(p));
        await fsp.cp(p, target, { recursive: true, errorOnExist: true });
        created.push(target);
      } catch (err) {
        errors.push(`${path.basename(p)}: ${String(err)}`);
      }
    }
    return { ok: errors.length === 0, created, errors };
  });

  ipcMain.handle(
    'fs:copyOrMove',
    async (_e, sources: string[], destDir: string, mode: 'copy' | 'move') => {
      const copied: string[] = [];
      const errors: string[] = [];
      for (const src of sources) {
        try {
          const target = await getUniquePath(destDir, path.basename(src));
          const sameDrive =
            path.parse(src).root.toLowerCase() === path.parse(destDir).root.toLowerCase();
          if (mode === 'move' && sameDrive) {
            await fsp.rename(src, target);
          } else {
            // Safe copy: across drives, keep original intact as per GlassWidgets safety guide
            await fsp.cp(src, target, { recursive: true, errorOnExist: true });
          }
          copied.push(target);
        } catch (err) {
          errors.push(`${path.basename(src)}: ${String(err)}`);
        }
      }
      return { ok: errors.length === 0, copied, errors };
    }
  );

  ipcMain.handle('fs:zipItems', async (_e, paths: string[], destDir: string) => {
    try {
      const baseName = paths.length === 1 ? path.parse(paths[0]).name : 'Archive';
      const zipPath = await getUniquePath(destDir, `${baseName}.zip`);
      const quoted = paths.map((p) => `'${p.replace(/'/g, "''")}'`).join(',');
      const cmd = `Compress-Archive -Path ${quoted} -DestinationPath '${zipPath.replace(/'/g, "''")}' -Force`;
      await execFileAsync('powershell.exe', ['-NoProfile', '-Command', cmd]);
      return { ok: true, zipPath };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });

  ipcMain.handle('fs:unzipToFolder', async (_e, zipPath: string) => {
    try {
      const parent = path.dirname(zipPath);
      const outDir = await getUniquePath(parent, path.parse(zipPath).name);
      const cmd = `Expand-Archive -Path '${zipPath.replace(/'/g, "''")}' -DestinationPath '${outDir.replace(/'/g, "''")}' -Force`;
      await execFileAsync('powershell.exe', ['-NoProfile', '-Command', cmd]);
      return { ok: true, outDir };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });

  ipcMain.handle('fs:readPreview', async (_e, filePath: string): Promise<QuickLookData> => {
    const stat = await fsp.stat(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const name = path.basename(filePath);

    if (!stat.isDirectory() && IMAGE_EXTS.has(ext) && stat.size < 12 * 1024 * 1024) {
      const buf = await fsp.readFile(filePath);
      const mime = ext === '.svg' ? 'image/svg+xml' : `image/${ext.slice(1).replace('jpg', 'jpeg')}`;
      return {
        kind: 'image',
        name,
        path: filePath,
        ext,
        size: stat.size,
        mtimeMs: stat.mtimeMs,
        dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
      };
    }

    if (!stat.isDirectory() && TEXT_EXTS.has(ext) && stat.size < 512 * 1024) {
      const content = await fsp.readFile(filePath, 'utf8');
      return {
        kind: 'text',
        name,
        path: filePath,
        ext,
        size: stat.size,
        mtimeMs: stat.mtimeMs,
        content: content.slice(0, 24000),
      };
    }

    return {
      kind: 'meta',
      name,
      path: filePath,
      ext,
      size: stat.size,
      mtimeMs: stat.mtimeMs,
    };
  });

  ipcMain.handle('livingMusic:saveSnapshot', async (_e, dataUrl: string) => {
    try {
      const outDir = path.join(app.getPath('pictures'), 'GlassWidgets');
      await fsp.mkdir(outDir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const outPath = path.join(outDir, `LivingMusic_${stamp}.png`);
      const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
      await fsp.writeFile(outPath, Buffer.from(base64, 'base64'));
      return { ok: true, path: outPath };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });

  ipcMain.handle(
    'lyrics:fetch',
    async (_e, title: string, artist: string, durationSec?: number) => {
      try {
        await fsp.mkdir(LYRICS_DIR, { recursive: true });
        const headers = { 'User-Agent': 'GlassWidgetsAura/2.0' };
        const cleanTitle = cleanTrackTitle(title);
        const cleanArtist = artist.replace(/\s*-\s*Topic$/i, '').trim();
        const isGenericSource =
          !cleanArtist ||
          /^(Google Chrome|Microsoft Edge|Firefox|Brave|Opera|Cốc Cốc|VLC Media Player|Windows Media|Media Player)$/i.test(
            cleanArtist
          );
        const targetDur = typeof durationSec === 'number' && durationSec > 0 ? durationSec : 0;

        const pickBestDuration = <T extends { duration?: number }>(list: T[]): T | undefined => {
          if (list.length === 0) return undefined;
          if (!targetDur) return list[0];
          const sorted = [...list].sort(
            (a, b) =>
              Math.abs((a.duration || targetDur) - targetDur) -
              Math.abs((b.duration || targetDur) - targetDur)
          );
          return sorted[0];
        };

        let fallbackPlain: string | undefined;

        // 1. LRCLIB /api/get (with duration when available for exact studio/MV cut)
        if (!isGenericSource) {
          try {
            const durParam = targetDur ? `&duration=${Math.round(targetDur)}` : '';
            const getUrl = `https://lrclib.net/api/get?track_name=${encodeURIComponent(cleanTitle)}&artist_name=${encodeURIComponent(cleanArtist)}${durParam}`;
            const res = await fetch(getUrl, { headers });
            if (res.ok) {
              const data = (await res.json()) as { syncedLyrics?: string; plainLyrics?: string };
              if (data.syncedLyrics?.trim()) {
                return { syncedLyrics: data.syncedLyrics, plainLyrics: data.plainLyrics };
              }
              if (data.plainLyrics?.trim()) fallbackPlain = data.plainLyrics;
            }
          } catch {
            // continue to search
          }
        }

        // 2. LRCLIB /api/search — pick closest duration match WITH syncedLyrics
        const lrcQueries = !isGenericSource
          ? [
              `track_name=${encodeURIComponent(cleanTitle)}&artist_name=${encodeURIComponent(cleanArtist)}`,
              `q=${encodeURIComponent(`${cleanTitle} ${cleanArtist}`)}`,
            ]
          : [`q=${encodeURIComponent(cleanTitle)}`];

        for (const qs of lrcQueries) {
          try {
            const res = await fetch(`https://lrclib.net/api/search?${qs}`, { headers });
            if (!res.ok) continue;
            const list = (await res.json()) as Array<{
              trackName?: string;
              artistName?: string;
              syncedLyrics?: string;
              plainLyrics?: string;
              duration?: number;
            }>;
            if (!Array.isArray(list) || list.length === 0) continue;

            const syncedList = list.filter(
              (r) =>
                Boolean(r.syncedLyrics && r.syncedLyrics.trim()) &&
                (!targetDur || !r.duration || Math.abs(r.duration - targetDur) <= 18)
            );
            const bestSynced = pickBestDuration(syncedList);
            if (bestSynced?.syncedLyrics) {
              return { syncedLyrics: bestSynced.syncedLyrics, plainLyrics: bestSynced.plainLyrics };
            }
            if (!fallbackPlain) {
              const plainBest = pickBestDuration(
                list.filter((r) => Boolean(r.plainLyrics && r.plainLyrics.trim()))
              );
              if (plainBest?.plainLyrics) fallbackPlain = plainBest.plainLyrics;
            }
          } catch {
            // try next query
          }
        }

        // 3. NetEase Cloud Music public synced LRC (huge Vietnamese V-Pop/V-Rap + International millisecond-synced catalog!)
        try {
          const neQuery = isGenericSource ? cleanTitle : `${cleanTitle} ${cleanArtist}`;
          const neHeaders = {
            'User-Agent': 'Mozilla/5.0',
            Referer: 'https://music.163.com/',
          };
          const sRes = await fetch(
            `https://music.163.com/api/search/get?s=${encodeURIComponent(neQuery)}&type=1&limit=6`,
            { headers: neHeaders }
          );
          if (sRes.ok) {
            const sJson = (await sRes.json()) as {
              result?: {
                songs?: Array<{
                  id: number;
                  name?: string;
                  duration?: number;
                  artists?: Array<{ name?: string }>;
                }>;
              };
            };
            const songs = (sJson?.result?.songs || []).filter((sg) => {
              if (!sg.name || !titlesMatchStrongly(cleanTitle, sg.name)) return false;
              const sgDur = sg.duration ? sg.duration / 1000 : 0;
              if (targetDur > 0 && sgDur > 0 && Math.abs(sgDur - targetDur) > 15) return false;
              if (!isGenericSource && sg.artists?.length) {
                const anyArtistMatch = sg.artists.some((a) =>
                  titlesMatchStrongly(cleanArtist, a.name || '')
                );
                if (!anyArtistMatch && !(targetDur > 0 && Math.abs(sgDur - targetDur) <= 5)) {
                  return false;
                }
              }
              return true;
            });

            const bestSong = pickBestDuration(
              songs.map((sg) => ({ ...sg, duration: sg.duration ? sg.duration / 1000 : undefined }))
            );
            if (bestSong) {
              const lRes = await fetch(
                `https://music.163.com/api/song/lyric?id=${bestSong.id}&lv=1`,
                { headers: neHeaders }
              );
              if (lRes.ok) {
                const lJson = (await lRes.json()) as { lrc?: { lyric?: string } };
                const rawLrc = lJson?.lrc?.lyric || '';
                if (/\[\d{1,3}:\d{2}/.test(rawLrc)) {
                  // Strip Chinese metadata credit lines (作词 / 作曲 / 编曲 / 制作人)
                  const cleanedLrc = rawLrc
                    .split(/\r?\n/)
                    .filter((line) => !/\]\s*(?:作词|作曲|编曲|制作人|混音|母带|录音)\s*[:：]/.test(line))
                    .join('\n');
                  if (cleanedLrc.trim()) {
                    return { syncedLyrics: cleanedLrc, plainLyrics: fallbackPlain };
                  }
                }
              }
            }
          }
        } catch {
          // ignore NetEase error
        }

        return fallbackPlain ? { plainLyrics: fallbackPlain } : null;
      } catch {
        return null;
      }
    }
  );

  ipcMain.handle('app:notify', (_e, title: string, body: string) => {
    if (Notification.isSupported()) {
      new Notification({ title, body }).show();
    }
  });

  ipcMain.handle('app:setAutoStart', (_e, enabled: boolean) => {
    try {
      app.setLoginItemSettings({ openAtLogin: enabled });
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('app:setSkipLoginDelay', async (_e, enabled: boolean) => {
    if (process.platform !== 'win32') return false;
    try {
      const cmd = enabled
        ? "New-Item -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Serialize' -Force | Out-Null; Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Serialize' -Name 'StartupDelayInMSec' -Type DWord -Value 0"
        : "Remove-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Serialize' -Name 'StartupDelayInMSec' -ErrorAction SilentlyContinue";
      await execFileAsync('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', cmd]);
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('update:status', () => updateStatus);
  ipcMain.handle('update:check', () => triggerUpdateCheck(true));
  ipcMain.handle('update:install', async () => {
    if (!app.isPackaged || updateStatus.state !== 'downloaded') return;
    if (desktopIconsHiddenByUs) {
      await setWindowsDesktopIconsVisibility(false);
    }
    if (bridgeProc) {
      try {
        bridgeProc.kill();
      } catch {
        // ignore
      }
      bridgeProc = null;
    }
    autoUpdater.quitAndInstall(false, true);
  });

  ipcMain.handle('app:quit', () => {
    app.quit();
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      if (argv.includes('--settings')) {
        sendTrayAction('open-settings');
      }
    }
  });

  app.whenReady().then(async () => {
    if (process.platform === 'win32') {
      app.setAppUserModelId('com.glasswidgets.aura');
    }
    const cfg = await loadConfig();
    startWinBridge();
    registerIpcHandlers();
    createWindow();
    startCursorHitTesting();
    startDesktopWatchers();
    setupAutoUpdater();

    const broadcastTheme = () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('system:themeChanged', getCurrentSystemTheme());
      }
    };
    nativeTheme.on('updated', broadcastTheme);
    if (process.platform === 'win32') {
      systemPreferences.on('accent-color-changed', broadcastTheme);
    }

    if (cfg.general.hideDesktopIcons) {
      setWindowsDesktopIconsVisibility(true);
    }

    tray = new Tray(createTrayIcon());
    tray.setToolTip('GlassWidgets Aura');
    rebuildTrayMenu();
    tray.on('double-click', () => sendTrayAction('open-living-music'));
  });

  app.on('before-quit', async () => {
    for (const w of desktopWatchers) {
      try {
        w.close();
      } catch {
        // ignore
      }
    }
    if (hitTestTimer) {
      clearInterval(hitTestTimer);
      hitTestTimer = null;
    }
    if (updateCheckTimer) {
      clearInterval(updateCheckTimer);
      updateCheckTimer = null;
    }
    if (bridgeProc) {
      try {
        bridgeProc.kill();
      } catch {
        // ignore
      }
      bridgeProc = null;
    }
    if (desktopIconsHiddenByUs) {
      await setWindowsDesktopIconsVisibility(false);
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
