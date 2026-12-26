import type {
  AppConfig,
  DesktopItem,
  DisplayInfo,
  ElectronAPI,
  LayoutPreset,
  MusicTrack,
  QuickLookData,
  SystemMetrics,
} from '../types';

const STORAGE_KEY = 'glasswidgets_aura_config_v2';

export const BUILTIN_PRESETS: LayoutPreset[] = [
  {
    id: 'balanced',
    name: 'Mặc định cân đối',
    builtIn: true,
    glassTheme: 'ocean',
    widgets: { calendarFocus: true, music: true, system: true, desktop: true },
    positions: {
      calendarFocus: { x: 28, y: 28, width: 312 },
      music: { x: -4, y: -3, width: 420, height: 152 },
      system: { x: -2, y: 28, width: 306 },
      desktop: { x: -5, y: -3, width: -1, height: 152 },
    },
  },
  {
    id: 'zen-focus',
    name: 'Tối giản tập trung',
    builtIn: true,
    glassTheme: 'obsidian',
    widgets: { calendarFocus: true, music: true, system: false, desktop: true },
    positions: {
      calendarFocus: { x: 28, y: 28, width: 312 },
      music: { x: -4, y: -3, width: 420, height: 152 },
      system: { x: -2, y: 28, width: 306 },
      desktop: { x: -5, y: -3, width: -1, height: 152 },
    },
  },
  {
    id: 'chill-music',
    name: 'Chill & Âm nhạc',
    builtIn: true,
    glassTheme: 'sunset',
    widgets: { calendarFocus: true, music: true, system: true, desktop: false },
    positions: {
      calendarFocus: { x: 28, y: 28, width: 312 },
      music: { x: -1, y: -3, width: 440, height: 152 },
      system: { x: -2, y: 28, width: 306 },
      desktop: { x: -5, y: -3, width: -1, height: 152 },
    },
  },
];

export function createDefaultConfig(): AppConfig {
  return {
    widgets: {
      calendarFocus: true,
      music: true,
      system: true,
      desktop: true,
    },
    positions: {
      calendarFocus: { x: 28, y: 28, width: 312 },
      music: { x: -4, y: -3, width: 420, height: 152 },
      system: { x: -2, y: 28, width: 306 },
      desktop: { x: -5, y: -3, width: -1, height: 152 },
    },
    locked: true,
    snapToGrid: true,
    activePresetId: 'balanced',
    presets: BUILTIN_PRESETS,
    appearance: {
      glassTheme: 'ocean',
      widgetScale: 'normal',
      desktopCols: 10,
      desktopRows: 1,
      autoGrid: true,
      showExtensions: false,
      showHidden: false,
      showSystem: false,
      wallpaperMode: 'aurora-live',
      blurIntensity: 22,
    },
    general: {
      autoStart: false,
      skipLoginDelay: false,
      ecoMode: false,
      onlineLyrics: true,
      onboardingDone: true,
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
      scene: 7,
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

export const DEMO_TRACKS: MusicTrack[] = [
  {
    id: 'track-1',
    title: 'Cực Quang Mùa Đông',
    artist: 'Lofi Aurora Collective',
    album: 'Midnight Horizon',
    durationSec: 234,
    positionSec: 68,
    isPlaying: true,
    coverGradient: 'linear-gradient(135deg, #38f9d7 0%, #4facfe 48%, #a855f7 100%)',
    source: 'GlassWidgets Audio Engine',
    lrc: `[00:04.00] Ánh sáng xanh lướt qua bầu trời đêm tĩnh lặng
[00:12.50] Những vì sao rơi nhẹ trên mặt hồ phẳng gương
[00:22.00] Thời gian chậm lại giữa nhịp thở của thành phố
[00:34.00] Giữ lấy bình yên trong từng khung cửa kính mờ
[00:48.00] Cực quang tỏa sáng dẫn lối những giấc mơ xa
[01:02.00] Gió lạnh mùa đông mang theo giai điệu dịu êm
[01:16.00] Không gian mở rộng như dải ngân hà vô tận
[01:30.00] Để âm nhạc vẽ nên sắc màu của riêng ta`,
  },
  {
    id: 'track-2',
    title: 'Event Horizon (Gargantua)',
    artist: 'Hans Stellar',
    album: 'Interstellar Echoes',
    durationSec: 278,
    positionSec: 18,
    isPlaying: false,
    coverGradient: 'linear-gradient(135deg, #f97316 0%, #ef4444 45%, #1d4ed8 100%)',
    source: 'Spotify Desktop',
    lrc: `[00:05.00] Vượt qua chân trời sự kiện nơi ánh sáng uốn cong
[00:18.00] Đĩa bồi tụ rực cháy giữa bóng tối vĩnh hằng
[00:32.00] Một giây ở đây bằng bảy năm nơi địa cầu
[00:48.00] Trọng lực kéo dài những nốt nhạc vang vọng mãi`,
  },
  {
    id: 'track-3',
    title: 'Neon Rain 2088',
    artist: 'Synthwave Drift',
    album: 'Cyber Boulevard',
    durationSec: 198,
    positionSec: 42,
    isPlaying: false,
    coverGradient: 'linear-gradient(135deg, #ec4899 0%, #8b5cf6 52%, #06b6d4 100%)',
    source: 'YouTube Music',
    lrc: `[00:03.00] Đèn neon phản chiếu trên mặt đường sau cơn mưa
[00:15.00] Từng cột sóng âm vút cao theo nhịp bass sâu
[00:29.00] Thành phố không ngủ lướt nhanh qua khung kính`,
  },
];

// Rich fallback virtual filesystem for browser preview mode
const now = Date.now();
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

let mockItems: Record<string, DesktopItem[]> = {
  'C:\\Users\\Demo\\Desktop': [
    { id: 'm1', name: 'Recycle Bin.lnk', displayName: 'Recycle Bin', ext: '.lnk', path: 'C:\\Users\\Demo\\Desktop\\Recycle Bin.lnk', isDir: false, isApp: true, isArchive: false, isHidden: false, size: 1024, mtimeMs: now - DAY * 10 },
    { id: 'm2', name: 'Microsoft Edge.lnk', displayName: 'Microsoft Edge', ext: '.lnk', path: 'C:\\Users\\Demo\\Desktop\\Microsoft Edge.lnk', isDir: false, isApp: true, isArchive: false, isHidden: false, size: 2048, mtimeMs: now - DAY * 8 },
    { id: 'm3', name: 'Google Chrome.lnk', displayName: 'Google Chrome', ext: '.lnk', path: 'C:\\Users\\Demo\\Desktop\\Google Chrome.lnk', isDir: false, isApp: true, isArchive: false, isHidden: false, size: 2048, mtimeMs: now - DAY * 5 },
    { id: 'm4', name: 'Pritunl.lnk', displayName: 'Pritunl', ext: '.lnk', path: 'C:\\Users\\Demo\\Desktop\\Pritunl.lnk', isDir: false, isApp: true, isArchive: false, isHidden: false, size: 1536, mtimeMs: now - DAY * 4 },
    { id: 'm5', name: 'Postman.lnk', displayName: 'Postman', ext: '.lnk', path: 'C:\\Users\\Demo\\Desktop\\Postman.lnk', isDir: false, isApp: true, isArchive: false, isHidden: false, size: 2400, mtimeMs: now - DAY * 3 },
    { id: 'm6', name: 'Docker Desktop.lnk', displayName: 'Docker Desktop', ext: '.lnk', path: 'C:\\Users\\Demo\\Desktop\\Docker Desktop.lnk', isDir: false, isApp: true, isArchive: false, isHidden: false, size: 3100, mtimeMs: now - DAY * 2 },
    { id: 'm7', name: 'UltraViewer.lnk', displayName: 'UltraViewer', ext: '.lnk', path: 'C:\\Users\\Demo\\Desktop\\UltraViewer.lnk', isDir: false, isApp: true, isArchive: false, isHidden: false, size: 1800, mtimeMs: now - DAY * 2 },
    { id: 'm8', name: 'Foxit Reader.lnk', displayName: 'Foxit Reader', ext: '.lnk', path: 'C:\\Users\\Demo\\Desktop\\Foxit Reader.lnk', isDir: false, isApp: true, isArchive: false, isHidden: false, size: 2100, mtimeMs: now - DAY * 1 },
    { id: 'm9', name: 'VLC media player.lnk', displayName: 'VLC media player', ext: '.lnk', path: 'C:\\Users\\Demo\\Desktop\\VLC media player.lnk', isDir: false, isApp: true, isArchive: false, isHidden: false, size: 2200, mtimeMs: now - HOUR * 8 },
    { id: 'm10', name: 'Dự án 2026', displayName: 'Dự án 2026', ext: '', path: 'C:\\Users\\Demo\\Desktop\\Dự án 2026', isDir: true, isApp: false, isArchive: false, isHidden: false, size: 0, mtimeMs: now - HOUR * 5 },
    { id: 'm11', name: 'Tài liệu thiết kế', displayName: 'Tài liệu thiết kế', ext: '', path: 'C:\\Users\\Demo\\Desktop\\Tài liệu thiết kế', isDir: true, isApp: false, isArchive: false, isHidden: false, size: 0, mtimeMs: now - HOUR * 12 },
    { id: 'm12', name: 'Báo cáo năm 2026.pdf', displayName: 'Báo cáo năm 2026', ext: '.pdf', path: 'C:\\Users\\Demo\\Desktop\\Báo cáo năm 2026.pdf', isDir: false, isApp: false, isArchive: false, isHidden: false, size: 2_450_000, mtimeMs: now - HOUR * 2 },
    { id: 'm13', name: 'Báo cáo nháp.pdf', displayName: 'Báo cáo nháp', ext: '.pdf', path: 'C:\\Users\\Demo\\Desktop\\Báo cáo nháp.pdf', isDir: false, isApp: false, isArchive: false, isHidden: false, size: 840_000, mtimeMs: now - HOUR * 3 },
    { id: 'm14', name: 'Source.zip', displayName: 'Source', ext: '.zip', path: 'C:\\Users\\Demo\\Desktop\\Source.zip', isDir: false, isApp: false, isArchive: true, isHidden: false, size: 14_800_000, mtimeMs: now - HOUR * 4 },
    { id: 'm15', name: 'Ghi chú nhanh.txt', displayName: 'Ghi chú nhanh', ext: '.txt', path: 'C:\\Users\\Demo\\Desktop\\Ghi chú nhanh.txt', isDir: false, isApp: false, isArchive: false, isHidden: false, size: 1240, mtimeMs: now - HOUR * 1 },
  ],
  'C:\\Users\\Demo\\Desktop\\Dự án 2026': [
    { id: 'p1', name: 'Kế hoạch Q1.docx', displayName: 'Kế hoạch Q1', ext: '.docx', path: 'C:\\Users\\Demo\\Desktop\\Dự án 2026\\Kế hoạch Q1.docx', isDir: false, isApp: false, isArchive: false, isHidden: false, size: 1_540_000, mtimeMs: now - DAY * 1 },
    { id: 'p2', name: 'README.md', displayName: 'README', ext: '.md', path: 'C:\\Users\\Demo\\Desktop\\Dự án 2026\\README.md', isDir: false, isApp: false, isArchive: false, isHidden: false, size: 4200, mtimeMs: now - HOUR * 6 },
  ],
  'C:\\Users\\Demo\\Desktop\\Tài liệu thiết kế': [
    { id: 'd1', name: 'Cuc-quang-1920x1080.png', displayName: 'Cuc-quang-1920x1080', ext: '.png', path: 'C:\\Users\\Demo\\Desktop\\Tài liệu thiết kế\\Cuc-quang-1920x1080.png', isDir: false, isApp: false, isArchive: false, isHidden: false, size: 3_620_000, mtimeMs: now - DAY * 2 },
  ],
};

let mockVolume = 62;
let mockMuted = false;

const webFallbackAPI: ElectronAPI = {
  isElectron: false,
  async getConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const def = createDefaultConfig();
        return {
          ...def,
          ...parsed,
          widgets: { ...def.widgets, ...(parsed.widgets || {}) },
          positions: { ...def.positions, ...(parsed.positions || {}) },
          appearance: { ...def.appearance, ...(parsed.appearance || {}) },
          general: { ...def.general, ...(parsed.general || {}) },
          focus: { ...def.focus, ...(parsed.focus || {}), durations: { ...def.focus.durations, ...(parsed.focus?.durations || {}) } },
          livingMusic: { ...def.livingMusic, ...(parsed.livingMusic || {}) },
        };
      }
    } catch {
      // ignore
    }
    return createDefaultConfig();
  },
  async saveConfig(cfg) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
      return true;
    } catch {
      return false;
    }
  },
  async getDisplays(): Promise<DisplayInfo[]> {
    return [
      {
        id: 'primary',
        index: 1,
        label: 'Màn hình chính (LG FHD)',
        width: window.screen.width || 1920,
        height: window.screen.height || 1080,
        scaleFactor: window.devicePixelRatio || 1,
        refreshRate: 144,
        primary: true,
      },
      {
        id: 'secondary',
        index: 2,
        label: 'Màn hình phụ (Studio Display)',
        width: 2560,
        height: 1440,
        scaleFactor: 1.25,
        refreshRate: 60,
        primary: false,
      },
    ];
  },
  async getSystemTheme() {
    const isDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
    return { isDark, accentHex: '#f4a98e' };
  },
  onSystemThemeChanged() {
    return () => {};
  },
  async moveToDisplay() {
    return true;
  },
  async updateInteractiveRects() {
    // no-op in browser preview
  },
  async setDesktopLayerMode() {
    return true;
  },
  async setHideDesktopIcons() {
    return true;
  },
  async getSystemMetrics(): Promise<SystemMetrics> {
    return {
      cpuPercent: Math.max(2, Math.min(48, Math.round(4 + Math.sin(Date.now() / 3200) * 6 + Math.random() * 8))),
      cpuModel: 'AMD Ryzen 7 7840HS',
      cpuCores: 16,
      cpuSpeedGhz: 3.8,
      ramUsedGb: 9.6,
      ramTotalGb: 15.4,
      ramPercent: 63,
      netDownKbps: Math.round(18 + Math.random() * 120),
      netUpKbps: Math.round(12 + Math.random() * 85),
      uptimeSec: 63 * 3600 + 28 * 60 + Math.floor(performance.now() / 1000),
      volume: mockVolume,
      muted: mockMuted,
      audioDevice: '1 - LG FHD (AMD High Definition Audio)',
      batteryPercent: null,
      batteryCharging: false,
    };
  },
  async getMediaState() {
    return null;
  },
  async controlMedia() {
    return false;
  },
  async setVolume(vol) {
    mockVolume = Math.max(0, Math.min(100, Math.round(vol)));
    if (mockVolume > 0) mockMuted = false;
    return { volume: mockVolume, muted: mockMuted };
  },
  async toggleMute() {
    mockMuted = !mockMuted;
    return { volume: mockVolume, muted: mockMuted };
  },
  async getSpecialPaths() {
    return {
      desktop: 'C:\\Users\\Demo\\Desktop',
      home: 'C:\\Users\\Demo',
      downloads: 'C:\\Users\\Demo\\Downloads',
      documents: 'C:\\Users\\Demo\\Documents',
      pictures: 'C:\\Users\\Demo\\Pictures',
    };
  },
  async listDir(dirPath, opts) {
    if (dirPath === 'THIS_PC') {
      return {
        path: 'THIS_PC',
        items: [
          { id: 'c:', name: 'Local Disk (C:)', displayName: 'Ổ đĩa (C:)', ext: '', path: 'C:\\Users\\Demo\\Desktop', isDir: true, isApp: false, isArchive: false, isHidden: false, size: 0, mtimeMs: now },
          { id: 'd:', name: 'Data (D:)', displayName: 'Ổ đĩa (D:)', ext: '', path: 'C:\\Users\\Demo\\Desktop\\Dự án 2026', isDir: true, isApp: false, isArchive: false, isHidden: false, size: 0, mtimeMs: now },
        ],
      };
    }
    const items = (mockItems[dirPath] || mockItems['C:\\Users\\Demo\\Desktop']).map((item) => ({
      ...item,
      displayName:
        item.isDir || opts?.showExtensions || !item.ext
          ? item.name
          : item.name.slice(0, -item.ext.length),
    }));
    return { path: dirPath, items };
  },
  async listInstalledApps() {
    return (mockItems['C:\\Users\\Demo\\Desktop'] || []).filter((i) => i.isApp);
  },
  async getIconsForPaths() {
    return {};
  },
  async searchRecursive(_dirPath, _query) {
    return Object.values(mockItems).flat();
  },
  async openItem() {
    return true;
  },
  async openSpecialLocation() {
    return true;
  },
  onDesktopChanged() {
    return () => {};
  },
  async showInExplorer() {
    return true;
  },
  async trashItems(paths) {
    const set = new Set(paths);
    for (const key of Object.keys(mockItems)) {
      mockItems[key] = mockItems[key].filter((i) => !set.has(i.path));
    }
    return { ok: true, errors: [] };
  },
  async deletePermanent(paths) {
    return this.trashItems(paths);
  },
  async createFolder(parentDir, name = 'Thư mục mới') {
    const full = `${parentDir}\\${name}`;
    const list = mockItems[parentDir] || [];
    list.push({
      id: `f-${Date.now()}`,
      name,
      displayName: name,
      ext: '',
      path: full,
      isDir: true,
      isApp: false,
      isArchive: false,
      isHidden: false,
      size: 0,
      mtimeMs: Date.now(),
    });
    mockItems[parentDir] = list;
    mockItems[full] = [];
    return { ok: true, path: full };
  },
  async createTextFile(parentDir, name = 'Tài liệu mới.txt') {
    const full = `${parentDir}\\${name}`;
    const list = mockItems[parentDir] || [];
    list.push({
      id: `t-${Date.now()}`,
      name,
      displayName: name.replace(/\.txt$/, ''),
      ext: '.txt',
      path: full,
      isDir: false,
      isApp: false,
      isArchive: false,
      isHidden: false,
      size: 0,
      mtimeMs: Date.now(),
    });
    mockItems[parentDir] = list;
    return { ok: true, path: full };
  },
  async renameItem(oldPath, newName) {
    for (const key of Object.keys(mockItems)) {
      const idx = mockItems[key].findIndex((i) => i.path === oldPath);
      if (idx !== -1) {
        const item = mockItems[key][idx];
        const newPath = `${key}\\${newName}`;
        mockItems[key][idx] = { ...item, name: newName, displayName: newName, path: newPath };
        return { ok: true, newPath };
      }
    }
    return { ok: false, error: 'Không tìm thấy mục' };
  },
  async batchRename(pairs) {
    const renamed: Array<{ oldPath: string; newPath: string }> = [];
    for (const p of pairs) {
      const res = await this.renameItem(p.oldPath, p.newName);
      if (res.ok && res.newPath) renamed.push({ oldPath: p.oldPath, newPath: res.newPath });
    }
    return { ok: true, renamed, errors: [] };
  },
  async duplicateItems(paths) {
    const created: string[] = [];
    for (const p of paths) {
      for (const key of Object.keys(mockItems)) {
        const item = mockItems[key].find((i) => i.path === p);
        if (item) {
          const newName = item.ext ? `${item.displayName} (2)${item.ext}` : `${item.name} (2)`;
          const newPath = `${key}\\${newName}`;
          mockItems[key].push({ ...item, id: `dup-${Date.now()}-${Math.random()}`, name: newName, displayName: newName, path: newPath });
          created.push(newPath);
        }
      }
    }
    return { ok: true, created, errors: [] };
  },
  async copyOrMove(sources, destDir) {
    return { ok: true, copied: sources.map((s) => `${destDir}\\${s.split('\\').pop()}`), errors: [] };
  },
  async zipItems(_paths, destDir) {
    return { ok: true, zipPath: `${destDir}\\Archive.zip` };
  },
  async unzipToFolder(zipPath) {
    return { ok: true, outDir: zipPath.replace(/\.zip$/i, '') };
  },
  async readPreview(filePath): Promise<QuickLookData> {
    const all = Object.values(mockItems).flat();
    const found = all.find((i) => i.path === filePath);
    if (found?.ext === '.txt' || found?.ext === '.md') {
      return {
        kind: 'text',
        name: found.name,
        path: found.path,
        ext: found.ext,
        size: found.size,
        mtimeMs: found.mtimeMs,
        content: `# GlassWidgets Aura\n\n- Nhấn Ctrl+F và thử gõ: bao cao -nhap ext:pdf\n- Nhấn Space để xem nhanh, ← / → để chuyển mục\n- Nhấn F1 để xem toàn bộ phím tắt\n- Nhấn vào biểu tượng ✨ trên widget Nhạc để mở Living Music 7 cảnh WebGL!`,
      };
    }
    return {
      kind: 'meta',
      name: found?.name || filePath.split('\\').pop() || 'File',
      path: filePath,
      ext: found?.ext || '',
      size: found?.size || 0,
      mtimeMs: found?.mtimeMs || Date.now(),
    };
  },
  async saveSnapshot(dataUrl) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `LivingMusic_${Date.now()}.png`;
    a.click();
    return { ok: true, path: 'Downloads/LivingMusic.png' };
  },
  async fetchLyrics() {
    return null;
  },
  async notify() {
    // toast handled in UI
  },
  async setAutoStart() {
    return true;
  },
  async setSkipLoginDelay() {
    return true;
  },
  onTrayAction() {
    return () => {};
  },
  async getUpdateStatus() {
    return {
      state: 'dev',
      currentVersion: '2.0.0',
      message: 'Chỉ kiểm tra cập nhật trên bản cài đặt Windows (.exe).',
    };
  },
  async checkForUpdates() {
    return {
      state: 'dev',
      currentVersion: '2.0.0',
      message: 'Chỉ kiểm tra cập nhật trên bản cài đặt Windows (.exe).',
    };
  },
  async installUpdate() {
    // no-op in browser preview
  },
  onUpdateStatus() {
    return () => {};
  },
  async quitApp() {
    window.close();
  },
};

export function getPlatformAPI(): ElectronAPI {
  return window.glassAPI || webFallbackAPI;
}
