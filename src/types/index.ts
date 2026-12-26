export type GlassThemeId = 'ocean' | 'aurora' | 'emerald' | 'sunset' | 'amber' | 'obsidian';

export interface SystemThemeInfo {
  isDark: boolean;
  accentHex: string; // e.g. "#f4a98e" or Windows system accent color
}
export type WidgetScale = 'compact' | 'normal' | 'large';
export type WallpaperMode = 'aurora-live' | 'ocean-stars' | 'nebula-drift' | 'transparent';
export type DesktopFilter = 'all' | 'app' | 'folder' | 'file' | 'archive';
export type DesktopViewMode = 'grid' | 'list' | 'details';
export type DesktopSortBy = 'name' | 'date' | 'size' | 'type';
export type DateFilter = 'all' | 'today' | 'week' | 'month';
export type WidgetKey = 'calendarFocus' | 'music' | 'system' | 'desktop';

export interface WidgetPosition {
  x: number;
  y: number;
  width?: number;
  height?: number;
}

export interface SnapGuide {
  orientation: 'v' | 'h';
  pos: number;
  label?: string;
}

export interface LayoutPreset {
  id: string;
  name: string;
  builtIn?: boolean;
  widgets: Record<WidgetKey, boolean>;
  positions: Record<WidgetKey, WidgetPosition>;
  glassTheme: GlassThemeId;
}

export interface FocusState {
  mode: 'work' | 'short' | 'long';
  durations: {
    work: number; // minutes
    short: number;
    long: number;
  };
  running: boolean;
  remainingSec: number;
  lastUpdatedAt: number; // epoch ms
}

export interface LivingMusicConfig {
  scene: number; // 1..7
  autoByTrack: boolean;
  slideshowSec: 0 | 30 | 60 | 180;
  quality: 'auto' | 'low' | 'high';
  reactivity: 'soft' | 'medium' | 'strong';
  lyricsOffsetMs: number;
  showLyrics: boolean;
}

export interface AppConfig {
  widgets: Record<WidgetKey, boolean>;
  positions: Record<WidgetKey, WidgetPosition>;
  locked: boolean;
  snapToGrid: boolean;
  activePresetId: string;
  presets: LayoutPreset[];
  appearance: {
    glassTheme: GlassThemeId;
    widgetScale: WidgetScale;
    desktopCols: number;
    desktopRows: number;
    autoGrid: boolean;
    showExtensions: boolean;
    showHidden: boolean;
    showSystem: boolean;
    wallpaperMode: WallpaperMode;
    blurIntensity: number; // 12..32
  };
  general: {
    autoStart: boolean;
    skipLoginDelay: boolean;
    ecoMode: boolean;
    onlineLyrics: boolean;
    onboardingDone: boolean;
    hideDesktopIcons: boolean;
    pinToDesktopLayer: boolean;
    hiddenItemPaths: string[];
    extraAppPaths: string[];
    pinnedFolders: string[];
    desktopViewMode: DesktopViewMode;
    desktopSort: DesktopSortBy;
    sortAsc: boolean;
    dateFilter: DateFilter;
  };
  focus: FocusState;
  livingMusic: LivingMusicConfig;
  displayAssignments: Record<WidgetKey | 'all', string>;
}

export interface DesktopItem {
  id: string;
  name: string;
  displayName: string;
  ext: string;
  path: string;
  isDir: boolean;
  isApp: boolean;
  isArchive: boolean;
  isHidden: boolean;
  size: number;
  mtimeMs: number;
  iconDataUrl?: string;
}

export interface SystemMetrics {
  cpuPercent: number;
  cpuModel: string;
  cpuCores: number;
  cpuSpeedGhz: number;
  ramUsedGb: number;
  ramTotalGb: number;
  ramPercent: number;
  netDownKbps: number;
  netUpKbps: number;
  uptimeSec: number;
  volume: number;
  muted: boolean;
  audioDevice: string;
  batteryPercent: number | null;
  batteryCharging: boolean;
}

export interface DisplayInfo {
  id: string;
  index: number;
  label: string;
  width: number;
  height: number;
  scaleFactor: number;
  refreshRate: number;
  primary: boolean;
}

export interface MusicTrack {
  id: string;
  hasMedia?: boolean;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  positionSec: number;
  isPlaying: boolean;
  coverGradient: string;
  coverUrl?: string;
  source: string;
  lrc?: string;
  canPlayPause?: boolean;
  canNext?: boolean;
  canPrev?: boolean;
  canSeek?: boolean;
}

export interface FileTask {
  id: string;
  type: 'copy' | 'move' | 'zip' | 'unzip' | 'delete' | 'rename';
  label: string;
  progress: number; // 0..100
  status: 'queued' | 'running' | 'paused' | 'done' | 'error' | 'cancelled';
  detail?: string;
  bytesDone?: number;
  bytesTotal?: number;
}

export interface UpdateStatus {
  state:
    | 'idle'
    | 'checking'
    | 'available'
    | 'not-available'
    | 'downloading'
    | 'downloaded'
    | 'error'
    | 'dev';
  currentVersion: string;
  latestVersion?: string;
  percent?: number;
  message?: string;
}

export interface QuickLookData {
  kind: 'image' | 'text' | 'meta';
  name: string;
  path: string;
  ext: string;
  size: number;
  mtimeMs: number;
  content?: string;
  dataUrl?: string;
}

export interface ElectronAPI {
  isElectron: boolean;
  getConfig: () => Promise<AppConfig>;
  saveConfig: (config: AppConfig) => Promise<boolean>;
  getDisplays: () => Promise<DisplayInfo[]>;
  getSystemTheme: () => Promise<SystemThemeInfo>;
  onSystemThemeChanged: (cb: (theme: SystemThemeInfo) => void) => () => void;
  moveToDisplay: (displayId: string) => Promise<boolean>;
  updateInteractiveRects: (payload: {
    captureAll: boolean;
    rects: Array<{ x: number; y: number; width: number; height: number }>;
  }) => Promise<void>;
  setDesktopLayerMode: (pinned: boolean) => Promise<boolean>;
  setHideDesktopIcons: (hide: boolean) => Promise<boolean>;
  getSystemMetrics: () => Promise<SystemMetrics>;
  getMediaState: () => Promise<MusicTrack | null>;
  controlMedia: (action: 'toggle' | 'next' | 'prev' | 'seek', value?: number) => Promise<boolean>;
  setVolume: (vol: number) => Promise<{ volume: number; muted: boolean }>;
  toggleMute: () => Promise<{ volume: number; muted: boolean }>;
  getSpecialPaths: () => Promise<{
    desktop: string;
    home: string;
    downloads: string;
    documents: string;
    pictures: string;
  }>;
  listDir: (
    dirPath: string,
    opts?: { showHidden?: boolean; showExtensions?: boolean }
  ) => Promise<{ path: string; items: DesktopItem[]; error?: string }>;
  listInstalledApps: () => Promise<DesktopItem[]>;
  getIconsForPaths: (paths: string[]) => Promise<Record<string, string>>;
  searchRecursive: (
    dirPath: string,
    query: string,
    maxResults?: number
  ) => Promise<DesktopItem[]>;
  openItem: (itemPath: string) => Promise<boolean>;
  openSpecialLocation: (
    target: 'thispc' | 'downloads' | 'documents' | 'pictures' | 'recyclebin' | 'desktop'
  ) => Promise<boolean>;
  onDesktopChanged: (cb: () => void) => () => void;
  showInExplorer: (itemPath: string) => Promise<boolean>;
  trashItems: (paths: string[]) => Promise<{ ok: boolean; errors: string[] }>;
  deletePermanent: (paths: string[]) => Promise<{ ok: boolean; errors: string[] }>;
  createFolder: (parentDir: string, name?: string) => Promise<{ ok: boolean; path?: string; error?: string }>;
  createTextFile: (parentDir: string, name?: string) => Promise<{ ok: boolean; path?: string; error?: string }>;
  renameItem: (oldPath: string, newName: string) => Promise<{ ok: boolean; newPath?: string; error?: string }>;
  batchRename: (
    pairs: Array<{ oldPath: string; newName: string }>
  ) => Promise<{ ok: boolean; renamed: Array<{ oldPath: string; newPath: string }>; errors: string[] }>;
  duplicateItems: (paths: string[]) => Promise<{ ok: boolean; created: string[]; errors: string[] }>;
  copyOrMove: (
    sources: string[],
    destDir: string,
    mode: 'copy' | 'move'
  ) => Promise<{ ok: boolean; copied: string[]; errors: string[] }>;
  zipItems: (paths: string[], destDir: string) => Promise<{ ok: boolean; zipPath?: string; error?: string }>;
  unzipToFolder: (zipPath: string) => Promise<{ ok: boolean; outDir?: string; error?: string }>;
  readPreview: (filePath: string) => Promise<QuickLookData>;
  saveSnapshot: (dataUrl: string) => Promise<{ ok: boolean; path?: string; error?: string }>;
  fetchLyrics: (
    title: string,
    artist: string,
    durationSec?: number
  ) => Promise<{ syncedLyrics?: string; plainLyrics?: string } | null>;
  notify: (title: string, body: string) => Promise<void>;
  setAutoStart: (enabled: boolean) => Promise<boolean>;
  setSkipLoginDelay: (enabled: boolean) => Promise<boolean>;
  onTrayAction: (cb: (action: { type: string; payload?: string }) => void) => () => void;
  getUpdateStatus: () => Promise<UpdateStatus>;
  checkForUpdates: () => Promise<UpdateStatus>;
  installUpdate: () => Promise<void>;
  onUpdateStatus: (cb: (status: UpdateStatus) => void) => () => void;
  quitApp: () => Promise<void>;
}

declare global {
  interface Window {
    glassAPI?: ElectronAPI;
  }
}
