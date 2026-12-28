import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AppConfig,
  DisplayInfo,
  FileTask,
  LayoutPreset,
  MusicTrack,
  SnapGuide,
  SystemMetrics,
  SystemThemeInfo,
  UpdateStatus,
  WidgetKey,
  WidgetPosition,
} from './types';
import { BUILTIN_PRESETS, createDefaultConfig, DEMO_TRACKS, getPlatformAPI } from './services/platform';
import { LiveWallpaper } from './components/LiveWallpaper';
import { GlassPanel, type SnapRect } from './components/GlassPanel';
import { LayoutStudioBar } from './components/LayoutStudioBar';
import { CalendarFocusWidget } from './widgets/CalendarFocusWidget';
import { MusicWidget } from './widgets/MusicWidget';
import { SystemWidget } from './widgets/SystemWidget';
import { DesktopWidget } from './widgets/DesktopWidget';
import { LivingMusicOverlay } from './living-music/LivingMusicOverlay';
import { SettingsModal } from './components/SettingsModal';
import { OnboardingModal } from './components/OnboardingModal';
import { ShortcutsModal, TaskQueueModal } from './components/ShortcutsAndQueueModals';

const DEFAULT_SIZES: Record<WidgetKey, { width: number; height?: number }> = {
  calendarFocus: { width: 312 },
  music: { width: 420, height: 152 },
  system: { width: 306 },
  desktop: { width: 720, height: 152 },
};

const BOTTOM_PAIR_GAP = 18;
const EDGE_MARGIN = 24;

function computeEffectiveScale(widgetScale: AppConfig['appearance']['widgetScale'], vw: number, vh: number): number {
  const userScale =
    widgetScale === 'compact' ? 0.88 : widgetScale === 'large' ? 1.08 : 1.0;
  // Responsive downscale on compact screens (e.g. 1280x720, 1366x768) so top & bottom rows never collide
  const fitW = vw < 1280 ? vw / 1280 : 1;
  const fitH = vh < 720 ? vh / 720 : 1;
  return Number(Math.max(0.72, Math.min(1.12, userScale * Math.min(fitW, fitH))).toFixed(3));
}

function computeDesktopAutoWidth(
  vw: number,
  musicWidth: number,
  desktopItemCount: number,
  scale: number
): number {
  const scaledMusicW = musicWidth * scale;
  const maxScaledAvail = Math.max(360, vw - scaledMusicW - BOTTOM_PAIR_GAP - EDGE_MARGIN * 2);
  const maxUnscaled = Math.floor(maxScaledAvail / scale);
  const idealUnscaled = Math.max(520, Math.min(860, desktopItemCount * 92 + 56));
  return Math.max(360, Math.min(maxUnscaled, idealUnscaled));
}

function resolvePosition(
  key: WidgetKey,
  raw: WidgetPosition,
  desktopItemCount: number,
  musicWidth: number,
  scale: number
): WidgetPosition {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const h = raw.height ?? DEFAULT_SIZES[key].height;
  let w = raw.width ?? DEFAULT_SIZES[key].width;

  const autoDesktopW = computeDesktopAutoWidth(vw, musicWidth, desktopItemCount, scale);
  if (w === -1 && key === 'desktop') {
    w = autoDesktopW;
  }

  // Clamp unscaled width so scaled width never exceeds viewport bounds
  const maxAllowedUnscaledW = Math.max(260, Math.floor((vw - EDGE_MARGIN * 2) / scale));
  w = Math.min(w, maxAllowedUnscaledW);

  const scaledW = w * scale;
  const scaledH = (h || 152) * scale;
  const scaledMusicW = musicWidth * scale;
  const scaledAutoDesktopW = autoDesktopW * scale;

  let x = raw.x;
  let y = raw.y;

  if (x === -1) {
    x = Math.max(EDGE_MARGIN, Math.round((vw - scaledW) / 2));
  } else if (x === -2) {
    x = Math.max(EDGE_MARGIN, Math.round(vw - scaledW - EDGE_MARGIN));
  } else if (x === -4) {
    // Left half of centered bottom pair using REAL SCALED widths (zero overlap at any scale!)
    const totalScaledW = scaledMusicW + BOTTOM_PAIR_GAP + scaledAutoDesktopW;
    x = Math.max(EDGE_MARGIN, Math.round((vw - totalScaledW) / 2));
  } else if (x === -5) {
    // Right half of centered bottom pair: exact BOTTOM_PAIR_GAP after Music's scaled right edge
    const totalScaledW = scaledMusicW + BOTTOM_PAIR_GAP + scaledW;
    const startX = Math.max(EDGE_MARGIN, Math.round((vw - totalScaledW) / 2));
    x = Math.round(startX + scaledMusicW + BOTTOM_PAIR_GAP);
  } else {
    x = Math.max(8, Math.min(Math.round(vw - scaledW - 8), x));
  }

  if (y === -2) {
    y = Math.max(190, Math.min(Math.round(vh - scaledH - 48), Math.round(vh * 0.25)));
  } else if (y === -3) {
    y = Math.max(EDGE_MARGIN, Math.round(vh - scaledH - EDGE_MARGIN));
  } else {
    y = Math.max(8, Math.min(Math.round(vh - Math.min(scaledH, 140) - 8), y));
  }

  return { x, y, width: w, height: h };
}

export const App: React.FC = () => {
  const api = useMemo(() => getPlatformAPI(), []);
  const [config, setConfig] = useState<AppConfig>(() => createDefaultConfig());
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);
  const [now, setNow] = useState(() => new Date());
  const [viewportTick, setViewportTick] = useState(0);
  const [zOrder, setZOrder] = useState<WidgetKey[]>([
    'calendarFocus',
    'music',
    'system',
    'desktop',
  ]);

  // Layout Studio state
  const [editMode, setEditMode] = useState(false);
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const [desktopItemCount, setDesktopItemCount] = useState(6);

  // Music Player State (Real Windows SMTC in Electron; demo fallback only in web preview)
  const emptyTrack: MusicTrack = useMemo(
    () => ({
      id: 'empty',
      hasMedia: false,
      title: 'Chưa có nhạc',
      artist: 'Mở Spotify, YouTube, VLC... để bắt đầu',
      album: '',
      durationSec: 0,
      positionSec: 0,
      isPlaying: false,
      coverGradient: 'linear-gradient(135deg, #c084fc 0%, #818cf8 50%, #38bdf8 100%)',
      source: '',
    }),
    []
  );
  const [tracks, setTracks] = useState<MusicTrack[]>(DEMO_TRACKS);
  const [trackIdx, setTrackIdx] = useState(0);
  const [realMedia, setRealMedia] = useState<MusicTrack | null>(null);
  const currentTrack = api.isElectron ? realMedia || emptyTrack : tracks[trackIdx];

  // Widget right-click context menu
  const [widgetMenu, setWidgetMenu] = useState<{
    key: WidgetKey;
    x: number;
    y: number;
  } | null>(null);

  // System Metrics
  const [metrics, setMetrics] = useState<SystemMetrics>({
    cpuPercent: 4,
    cpuModel: 'Desktop CPU',
    cpuCores: 16,
    cpuSpeedGhz: 3.8,
    ramUsedGb: 9.6,
    ramTotalGb: 15.4,
    ramPercent: 63,
    netDownKbps: 24,
    netUpKbps: 12,
    uptimeSec: 63 * 3600 + 28 * 60,
    volume: 62,
    muted: false,
    audioDevice: '1 - LG FHD (AMD High Definition Audio)',
    batteryPercent: null,
    batteryCharging: false,
  });
  const [netHistory, setNetHistory] = useState<Array<{ down: number; up: number }>>(() =>
    Array.from({ length: 28 }, () => ({ down: 18, up: 10 }))
  );

  // Overlays & Modals
  const [livingMusicOpen, setLivingMusicOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsDraft, setSettingsDraft] = useState<AppConfig | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingFromSettings, setOnboardingFromSettings] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [tasks, setTasks] = useState<FileTask[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({
    state: 'idle',
    currentVersion: '2.0.0',
  });
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const [systemTheme, setSystemTheme] = useState<SystemThemeInfo>({
    isDark: true,
    accentHex: '#f4a98e',
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  // Load persisted config + migrate legacy layout to clean 4-corner layout automatically
  useEffect(() => {
    api.getConfig().then((loaded) => {
      loaded.presets = BUILTIN_PRESETS.concat(
        (loaded.presets || []).filter((p) => !p.builtIn)
      );
      // Auto-upgrade previous layouts & hardcoded bottom dock coordinates to dynamic aligned sentinels
      let migrated = false;
      if (
        (loaded.positions.music?.y === 26 && loaded.positions.desktop?.y === -2) ||
        (loaded.positions.music?.x === 28 && loaded.positions.desktop?.y === -3)
      ) {
        loaded.positions = createDefaultConfig().positions;
        migrated = true;
      } else {
        if (loaded.positions.desktop?.height === 136 || loaded.positions.music?.height === 136) {
          loaded.positions.desktop.height = 152;
          loaded.positions.music.height = 152;
          migrated = true;
        }
        // Keep compact Desktop Dock dynamically bottom-aligned with Music at any widgetScale / resolution
        if (
          loaded.positions.desktop &&
          (loaded.positions.desktop.height || 152) <= 190 &&
          loaded.positions.desktop.y > 0
        ) {
          loaded.positions.desktop = {
            x: -5,
            y: -3,
            width: -1,
            height: loaded.positions.music?.height || 152,
          };
          migrated = true;
        }
      }
      if (migrated) {
        api.saveConfig(loaded);
      }
      loaded.locked = true;
      if (loaded.focus.running) {
        const elapsed = Math.floor((Date.now() - loaded.focus.lastUpdatedAt) / 1000);
        const rem = Math.max(0, loaded.focus.remainingSec - elapsed);
        loaded.focus.remainingSec = rem;
        if (rem === 0) loaded.focus.running = false;
      }
      setConfig(loaded);
      if (!loaded.general.onboardingDone) {
        setOnboardingOpen(true);
      }
    });
    api.getDisplays().then(setDisplays);
    api.getSystemTheme().then(setSystemTheme);
    api.getUpdateStatus().then(setUpdateStatus);
    const offTheme = api.onSystemThemeChanged(setSystemTheme);
    const offUpdate = api.onUpdateStatus((status) => {
      setUpdateStatus(status);
      if (status.state === 'downloaded') {
        setUpdateBannerDismissed(false);
      }
    });
    return () => {
      offTheme();
      offUpdate();
    };
  }, [api]);

  const updateConfig = useCallback(
    (updater: (prev: AppConfig) => AppConfig) => {
      setConfig((prev) => {
        const next = updater(prev);
        api.saveConfig(next);
        return next;
      });
    },
    [api]
  );

  // Main-process Cursor Hit-Testing Sync (100% reliable on Windows 10/11)
  const anyOverlayModalOpen =
    editMode ||
    Boolean(widgetMenu) ||
    livingMusicOpen ||
    settingsOpen ||
    onboardingOpen ||
    shortcutsOpen ||
    queueOpen;

  const captureAllMouse =
    !api.isElectron || config.appearance.wallpaperMode !== 'transparent' || anyOverlayModalOpen;

  const syncInteractiveRects = useCallback(() => {
    if (!api.isElectron) return;
    const hasPortalOverlay = Boolean(document.querySelector('[data-capture-all="true"]'));
    if (captureAllMouse || hasPortalOverlay) {
      api.updateInteractiveRects({ captureAll: true, rects: [] });
      return;
    }
    const els = document.querySelectorAll<HTMLElement>('[data-interactive-surface="true"]');
    const rects = Array.from(els).map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, width: r.width, height: r.height };
    });
    api.updateInteractiveRects({ captureAll: false, rects });
  }, [api, captureAllMouse]);

  // Event-driven interactive rect sync: ResizeObserver + MutationObserver (instant detection for popovers/portals, zero idle polling)
  useEffect(() => {
    let rafId = 0;
    const scheduleSync = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        syncInteractiveRects();
      });
    };

    syncInteractiveRects();
    const settleTimer = setTimeout(syncInteractiveRects, 180);

    const ro = new ResizeObserver(scheduleSync);
    const observeSurfaces = () => {
      ro.disconnect();
      document
        .querySelectorAll<HTMLElement>('[data-interactive-surface="true"]')
        .forEach((el) => ro.observe(el));
    };
    observeSurfaces();

    const mo = new MutationObserver(() => {
      observeSurfaces();
      scheduleSync();
    });
    mo.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-interactive-surface', 'data-capture-all'],
    });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      clearTimeout(settleTimer);
      ro.disconnect();
      mo.disconnect();
    };
  }, [
    syncInteractiveRects,
    config.widgets,
    config.positions,
    config.appearance.widgetScale,
    desktopItemCount,
    viewportTick,
    updateStatus.state,
    updateBannerDismissed,
    toast,
  ]);

  useEffect(() => {
    document.documentElement.setAttribute('data-glass-theme', config.appearance.glassTheme);
    document.documentElement.style.setProperty(
      '--glass-blur',
      `${config.appearance.blurIntensity}px`
    );
  }, [config.appearance.glassTheme, config.appearance.blurIntensity]);

  useEffect(() => {
    const onResize = () => setViewportTick((v) => v + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Calendar date updater (every 60s instead of 1s -> eliminates full-tree 1Hz re-renders!)
  useEffect(() => {
    const id = setInterval(() => {
      const d = new Date();
      setNow((prev) =>
        prev.getDate() === d.getDate() &&
        prev.getMonth() === d.getMonth() &&
        prev.getFullYear() === d.getFullYear()
          ? prev
          : d
      );
    }, 60_000);
    return () => clearInterval(id);
  }, []);

  // 1-second Focus Pomodoro ticker (runs ONLY while a focus session is actively running)
  useEffect(() => {
    if (!config.focus.running) return;
    const id = setInterval(() => {
      setConfig((prev) => {
        if (!prev.focus.running) return prev;
        const nextRem = prev.focus.remainingSec - 1;
        if (nextRem <= 0) {
          api.notify('GlassWidgets Tập trung', 'Đã hết phiên tập trung!');
          showToast('Đã hoàn thành phiên tập trung!');
          const updated: AppConfig = {
            ...prev,
            focus: {
              ...prev.focus,
              running: false,
              remainingSec: 0,
              lastUpdatedAt: Date.now(),
            },
          };
          api.saveConfig(updated);
          return updated;
        }
        return {
          ...prev,
          focus: { ...prev.focus, remainingSec: nextRem, lastUpdatedAt: Date.now() },
        };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [config.focus.running, api, showToast]);

  // Web-preview demo track progress ticker (disabled in Electron where real SMTC drives playback)
  useEffect(() => {
    if (api.isElectron) return;
    const id = setInterval(() => {
      setTracks((prev) =>
        prev.map((t, i) => {
          if (i !== trackIdx || !t.isPlaying) return t;
          const nextPos = t.positionSec + 1;
          return { ...t, positionSec: nextPos >= t.durationSec ? 0 : nextPos };
        })
      );
    }, 1000);
    return () => clearInterval(id);
  }, [api.isElectron, trackIdx]);

  // System telemetry + real Windows SMTC media poller (2s normal / 3.5s ecoMode for ultra-low CPU)
  useEffect(() => {
    let active = true;
    const poll = async () => {
      const m = await api.getSystemMetrics();
      if (!active) return;
      setMetrics(m);
      setNetHistory((prev) => [...prev.slice(-27), { down: m.netDownKbps, up: m.netUpKbps }]);
      if (api.isElectron) {
        const media = await api.getMediaState();
        if (active) setRealMedia(media);
      }
    };
    poll();
    const intervalMs = config.general.ecoMode ? 3500 : 2000;
    const id = setInterval(poll, intervalMs);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [api, config.general.ecoMode]);

  const centerWidget = useCallback(
    (key: WidgetKey) => {
      const vw = window.innerWidth;
      const effScale = computeEffectiveScale(
        config.appearance.widgetScale,
        vw,
        window.innerHeight
      );
      const mW = config.positions.music.width || DEFAULT_SIZES.music.width;
      const cur = resolvePosition(key, config.positions[key], desktopItemCount, mW, effScale);
      const scaledW = (cur.width || DEFAULT_SIZES[key].width) * effScale;
      const cx = Math.max(EDGE_MARGIN, Math.round((vw - scaledW) / 2));
      updateConfig((p) => ({
        ...p,
        positions: {
          ...p.positions,
          [key]: { ...cur, x: cx },
        },
      }));
      showToast('Đã căn giữa ngang widget');
    },
    [config.positions, config.appearance.widgetScale, desktopItemCount, updateConfig, showToast]
  );

  const resetPositions = useCallback(() => {
    const def = createDefaultConfig().positions;
    updateConfig((p) => ({ ...p, positions: def, activePresetId: 'balanced' }));
    showToast('Đã đặt lại vị trí & kích thước mặc định');
  }, [updateConfig, showToast]);

  const toggleHideIcons = useCallback(() => {
    updateConfig((p) => {
      const next = !p.general.hideDesktopIcons;
      api.setHideDesktopIcons(next);
      showToast(next ? 'Đã ẩn icon gốc của Windows Desktop' : 'Đã hiện lại icon gốc Windows');
      return { ...p, general: { ...p.general, hideDesktopIcons: next } };
    });
  }, [api, showToast, updateConfig]);

  // Tray actions & Global shortcuts (Ctrl+, Settings, Ctrl+E Layout Studio, Ctrl+F5 refresh)
  useEffect(() => {
    const offTray = api.onTrayAction(({ type, payload }) => {
      if (type === 'open-settings') setSettingsOpen(true);
      else if (type === 'open-living-music') setLivingMusicOpen(true);
      else if (type === 'toggle-layout-edit') setEditMode((v) => !v);
      else if (type === 'toggle-hide-icons') toggleHideIcons();
      else if (type === 'toggle-lock') {
        showToast('Vị trí widget luôn được cố định trên màn hình chính');
      } else if (type === 'center-horizontal' && payload) {
        centerWidget(payload as WidgetKey);
      } else if (type === 'toggle-autostart') {
        updateConfig((p) => {
          const next = !p.general.autoStart;
          api.setAutoStart(next);
          return { ...p, general: { ...p.general, autoStart: next } };
        });
      }
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === ',') {
        e.preventDefault();
        setSettingsOpen(true);
      } else if (e.ctrlKey && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setEditMode((v) => !v);
      } else if (e.key === 'Escape' && editMode) {
        setEditMode(false);
      } else if (e.ctrlKey && e.key === 'F5') {
        e.preventDefault();
        setViewportTick((v) => v + 1);
        showToast('Đã làm mới hình nền & bố cục');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      offTray();
      window.removeEventListener('keydown', onKey);
    };
  }, [api, centerWidget, editMode, showToast, toggleHideIcons, updateConfig]);

  const bringToFront = (key: WidgetKey) => {
    setZOrder((prev) => [...prev.filter((k) => k !== key), key]);
  };

  const scaleFactor = computeEffectiveScale(
    config.appearance.widgetScale,
    window.innerWidth,
    window.innerHeight
  );

  void viewportTick;

  // Compute bounding rects of all visible widgets using exact scaled geometry + collision guard
  const musicW = config.positions.music.width || DEFAULT_SIZES.music.width;
  const resolved = {
    calendarFocus: resolvePosition(
      'calendarFocus',
      config.positions.calendarFocus,
      desktopItemCount,
      musicW,
      scaleFactor
    ),
    music: resolvePosition('music', config.positions.music, desktopItemCount, musicW, scaleFactor),
    system: resolvePosition('system', config.positions.system, desktopItemCount, musicW, scaleFactor),
    desktop: resolvePosition(
      'desktop',
      config.positions.desktop,
      desktopItemCount,
      musicW,
      scaleFactor
    ),
  };

  // Bottom-row alignment & collision guard: keep Music & compact Desktop Dock identical in height, Y baseline, and cleanly spaced!
  if (config.widgets.music && config.widgets.desktop) {
    const isDesktopCompact = (resolved.desktop.height || DEFAULT_SIZES.desktop.height!) <= 190;
    const sameBottomBand = Math.abs(resolved.music.y - resolved.desktop.y) < 160;

    if (isDesktopCompact && sameBottomBand) {
      const unifiedH = resolved.music.height || DEFAULT_SIZES.music.height!;
      resolved.music = { ...resolved.music, height: unifiedH };
      resolved.desktop = {
        ...resolved.desktop,
        y: resolved.music.y,
        height: unifiedH,
      };
    }

    const mScaledW = (resolved.music.width || DEFAULT_SIZES.music.width) * scaleFactor;
    const dScaledW = (resolved.desktop.width || DEFAULT_SIZES.desktop.width) * scaleFactor;
    const horizontalOverlap =
      resolved.music.x < resolved.desktop.x + dScaledW + BOTTOM_PAIR_GAP &&
      resolved.desktop.x < resolved.music.x + mScaledW + BOTTOM_PAIR_GAP;

    if (sameBottomBand && horizontalOverlap) {
      const vw = window.innerWidth;
      const totalScaledW = mScaledW + BOTTOM_PAIR_GAP + dScaledW;
      const startX = Math.max(EDGE_MARGIN, Math.round((vw - totalScaledW) / 2));
      resolved.music = { ...resolved.music, x: startX };
      resolved.desktop = {
        ...resolved.desktop,
        x: Math.round(startX + mScaledW + BOTTOM_PAIR_GAP),
      };
    }
  }

  const allSnapRects: SnapRect[] = (
    ['calendarFocus', 'music', 'system', 'desktop'] as WidgetKey[]
  )
    .filter((k) => config.widgets[k])
    .map((k) => ({
      id: k,
      x: resolved[k].x,
      y: resolved[k].y,
      width: resolved[k].width || DEFAULT_SIZES[k].width,
      height: resolved[k].height || (k === 'music' ? 124 : k === 'calendarFocus' ? 350 : 280),
    }));

  const applyPreset = (preset: LayoutPreset) => {
    updateConfig((p) => ({
      ...p,
      activePresetId: preset.id,
      widgets: { ...preset.widgets },
      positions: { ...preset.positions },
      appearance: { ...p.appearance, glassTheme: preset.glassTheme },
    }));
    showToast(`Đã áp dụng bố cục "${preset.name}"`);
  };

  const saveCurrentAsPreset = (name: string) => {
    const newPreset: LayoutPreset = {
      id: `custom-${Date.now()}`,
      name,
      builtIn: false,
      widgets: { ...config.widgets },
      positions: {
        calendarFocus: resolved.calendarFocus,
        music: resolved.music,
        system: resolved.system,
        desktop: resolved.desktop,
      },
      glassTheme: config.appearance.glassTheme,
    };
    updateConfig((p) => ({
      ...p,
      activePresetId: newPreset.id,
      presets: [...p.presets, newPreset],
    }));
    showToast(`Đã lưu bố cục "${name}"`);
  };

  const deletePreset = (id: string) => {
    updateConfig((p) => ({
      ...p,
      presets: p.presets.filter((x) => x.id !== id),
      activePresetId: p.activePresetId === id ? 'balanced' : p.activePresetId,
    }));
    showToast('Đã xóa bố cục');
  };

  const syncMediaAfterControl = useCallback(
    (followUpMs?: number) => {
      api.getMediaState().then(setRealMedia);
      if (followUpMs) {
        setTimeout(() => {
          api.getSystemMetrics().then(() => {
            api.getMediaState().then(setRealMedia);
          });
        }, followUpMs);
      }
    },
    [api]
  );

  const togglePlay = () => {
    if (api.isElectron) {
      setRealMedia((prev) => (prev ? { ...prev, isPlaying: !prev.isPlaying } : prev));
      api.controlMedia('toggle').then(() => syncMediaAfterControl(300));
      return;
    }
    setTracks((prev) =>
      prev.map((t, i) => (i === trackIdx ? { ...t, isPlaying: !t.isPlaying } : t))
    );
  };
  const prevTrack = () => {
    if (api.isElectron) {
      api.controlMedia('prev').then((ok) => {
        if (!ok) {
          showToast('Trang web/ứng dụng này chưa hỗ trợ chuyển bài trước qua Windows Media');
        }
        syncMediaAfterControl(400);
      });
      return;
    }
    setTrackIdx((i) => (i - 1 + tracks.length) % tracks.length);
  };
  const nextTrack = () => {
    if (api.isElectron) {
      api.controlMedia('next').then((ok) => {
        if (!ok) {
          showToast('Trang web/ứng dụng này chưa hỗ trợ chuyển bài tiếp qua Windows Media');
        }
        syncMediaAfterControl(400);
      });
      return;
    }
    setTrackIdx((i) => (i + 1) % tracks.length);
  };
  const seekTrack = (sec: number) => {
    if (api.isElectron) {
      setRealMedia((prev) => (prev ? { ...prev, positionSec: sec } : prev));
      api.controlMedia('seek', sec).then(() => syncMediaAfterControl(250));
      return;
    }
    setTracks((prev) => prev.map((t, i) => (i === trackIdx ? { ...t, positionSec: sec } : t)));
  };

  const addTask = useCallback((task: FileTask) => {
    setTasks((prev) => {
      const idx = prev.findIndex((x) => x.id === task.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = task;
        return copy;
      }
      return [task, ...prev].slice(0, 30);
    });
  }, []);

  return (
    <div
      data-glass-theme={config.appearance.glassTheme}
      className="relative h-screen w-screen overflow-hidden"
    >
      {/* Dynamic Live Wallpaper (hidden completely when wallpaperMode === 'transparent' for real Desktop) */}
      <LiveWallpaper
        mode={config.appearance.wallpaperMode}
        ecoMode={config.general.ecoMode}
      />

      {/* Layout Studio Bar + Smart Snap Guide Lines */}
      <LayoutStudioBar
        open={editMode}
        config={config}
        guides={guides}
        onApplyPreset={applyPreset}
        onSavePreset={saveCurrentAsPreset}
        onDeletePreset={deletePreset}
        onToggleGrid={() => updateConfig((p) => ({ ...p, snapToGrid: !p.snapToGrid }))}
        onToggleTransparentDesktop={() =>
          updateConfig((p) => ({
            ...p,
            appearance: {
              ...p.appearance,
              wallpaperMode:
                p.appearance.wallpaperMode === 'transparent' ? 'aurora-live' : 'transparent',
            },
          }))
        }
        onToggleHideDesktopIcons={toggleHideIcons}
        onResetPositions={resetPositions}
        onClose={() => setEditMode(false)}
      />

      {/* 1. Top-Left: Clock, Calendar & Focus (Pomodoro) */}
      {config.widgets.calendarFocus && (
        <GlassPanel
          id="calendarFocus"
          label="Đồng hồ & Lịch"
          position={resolved.calendarFocus}
          width={resolved.calendarFocus.width || DEFAULT_SIZES.calendarFocus.width}
          minWidth={250}
          maxWidth={380}
          locked={config.locked}
          editMode={editMode}
          snapToGrid={config.snapToGrid}
          otherRects={allSnapRects}
          onGuidesChange={setGuides}
          scale={scaleFactor}
          zIndex={10 + zOrder.indexOf('calendarFocus')}
          onFocus={() => bringToFront('calendarFocus')}
          onContextMenu={(e) => {
            e.preventDefault();
            setWidgetMenu({ key: 'calendarFocus', x: e.clientX, y: e.clientY });
          }}
          onHide={() =>
            updateConfig((p) => ({ ...p, widgets: { ...p.widgets, calendarFocus: false } }))
          }
          onMove={(pos) =>
            updateConfig((p) => ({
              ...p,
              positions: { ...p.positions, calendarFocus: pos },
            }))
          }
        >
          <CalendarFocusWidget
            now={now}
            focus={config.focus}
            onUpdateFocus={(focus) => updateConfig((p) => ({ ...p, focus }))}
          />
        </GlassPanel>
      )}

      {/* 2. Bottom-Left: Music Widget with Peeking Vinyl */}
      {config.widgets.music && (
        <GlassPanel
          id="music"
          label="Widget Nhạc"
          position={resolved.music}
          width={resolved.music.width || DEFAULT_SIZES.music.width}
          height={resolved.music.height || DEFAULT_SIZES.music.height}
          minWidth={300}
          maxWidth={560}
          minHeight={124}
          maxHeight={180}
          resizableHeight
          locked={config.locked}
          editMode={editMode}
          snapToGrid={config.snapToGrid}
          otherRects={allSnapRects}
          onGuidesChange={setGuides}
          scale={scaleFactor}
          zIndex={10 + zOrder.indexOf('music')}
          onFocus={() => bringToFront('music')}
          onContextMenu={(e) => {
            e.preventDefault();
            setWidgetMenu({ key: 'music', x: e.clientX, y: e.clientY });
          }}
          onHide={() => updateConfig((p) => ({ ...p, widgets: { ...p.widgets, music: false } }))}
          onMove={(pos) =>
            updateConfig((p) => ({
              ...p,
              positions: { ...p.positions, music: pos },
            }))
          }
        >
          <MusicWidget
            track={currentTrack}
            ecoMode={config.general.ecoMode}
            onTogglePlay={togglePlay}
            onPrev={prevTrack}
            onNext={nextTrack}
            onSeek={seekTrack}
            onOpenLivingMusic={() => setLivingMusicOpen(true)}
          />
        </GlassPanel>
      )}

      {/* 3. Top-Right: System Telemetry & Interactive Volume */}
      {config.widgets.system && (
        <GlassPanel
          id="system"
          label="Hệ thống"
          position={resolved.system}
          width={resolved.system.width || DEFAULT_SIZES.system.width}
          minWidth={268}
          maxWidth={440}
          locked={config.locked}
          editMode={editMode}
          snapToGrid={config.snapToGrid}
          otherRects={allSnapRects}
          onGuidesChange={setGuides}
          scale={scaleFactor}
          zIndex={10 + zOrder.indexOf('system')}
          onFocus={() => bringToFront('system')}
          onContextMenu={(e) => {
            e.preventDefault();
            setWidgetMenu({ key: 'system', x: e.clientX, y: e.clientY });
          }}
          onHide={() => updateConfig((p) => ({ ...p, widgets: { ...p.widgets, system: false } }))}
          onMove={(pos) =>
            updateConfig((p) => ({
              ...p,
              positions: { ...p.positions, system: pos },
            }))
          }
        >
          <SystemWidget
            metrics={metrics}
            netHistory={netHistory}
            isPlayingMusic={currentTrack.isPlaying}
            ecoMode={config.general.ecoMode}
            onToggleMute={() => {
              api.toggleMute().then((res) =>
                setMetrics((m) => ({ ...m, volume: res.volume, muted: res.muted }))
              );
            }}
            onChangeVolume={(delta) => {
              api.setVolume(metrics.volume + delta).then((res) =>
                setMetrics((m) => ({ ...m, volume: res.volume, muted: res.muted }))
              );
            }}
            onSetVolume={(vol) => {
              api.setVolume(vol).then((res) =>
                setMetrics((m) => ({ ...m, volume: res.volume, muted: res.muted }))
              );
            }}
          />
        </GlassPanel>
      )}

      {/* 4. Bottom-Right: Sleek Desktop Dock Bar (Resizable to full Explorer!) */}
      {config.widgets.desktop && (
        <GlassPanel
          id="desktop"
          label="Desktop"
          position={resolved.desktop}
          width={resolved.desktop.width || DEFAULT_SIZES.desktop.width}
          height={resolved.desktop.height || DEFAULT_SIZES.desktop.height}
          minWidth={420}
          maxWidth={Math.max(900, window.innerWidth - 40)}
          minHeight={124}
          maxHeight={Math.max(520, window.innerHeight - 120)}
          resizableHeight
          locked={config.locked}
          editMode={editMode}
          snapToGrid={config.snapToGrid}
          otherRects={allSnapRects}
          onGuidesChange={setGuides}
          scale={scaleFactor}
          zIndex={10 + zOrder.indexOf('desktop')}
          onFocus={() => bringToFront('desktop')}
          onHide={() => updateConfig((p) => ({ ...p, widgets: { ...p.widgets, desktop: false } }))}
          onMove={(pos) =>
            updateConfig((p) => ({
              ...p,
              positions: { ...p.positions, desktop: pos },
            }))
          }
        >
          <DesktopWidget
            config={config}
            compactDock={(resolved.desktop.height || 136) <= 190}
            onVisibleCountChange={setDesktopItemCount}
            onUpdateConfig={updateConfig}
            onToast={showToast}
            onAddTask={addTask}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            onOpenQueue={() => setQueueOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onToggleEditMode={() => setEditMode((v) => !v)}
          />
        </GlassPanel>
      )}

      {/* Widget Right-Click Context Menu */}
      {widgetMenu && (
        <div
          onClick={() => setWidgetMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setWidgetMenu(null);
          }}
          className="fixed inset-0 z-[94]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              left: Math.min(widgetMenu.x, window.innerWidth - 220),
              top: Math.min(widgetMenu.y, window.innerHeight - 230),
            }}
            className="liquid-glass-strong fixed w-52 rounded-2xl p-1.5 text-[12px] text-white shadow-2xl"
          >
            <button
              onClick={() => {
                setEditMode(true);
                setWidgetMenu(null);
              }}
              className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left font-semibold text-emerald-200 hover:bg-white/18"
            >
              <span>Chỉnh bố cục & Resize</span>
              <span className="text-[10px] text-white/50">Ctrl+E</span>
            </button>
            <button
              onClick={() => {
                centerWidget(widgetMenu.key);
                setWidgetMenu(null);
              }}
              className="flex w-full rounded-xl px-3 py-1.5 text-left hover:bg-white/18"
            >
              Căn giữa ngang widget này
            </button>
            <button
              onClick={() => {
                setSettingsOpen(true);
                setWidgetMenu(null);
              }}
              className="flex w-full rounded-xl px-3 py-1.5 text-left hover:bg-white/18"
            >
              Cài đặt GlassWidgets
            </button>
            <div className="my-1 h-px bg-white/10" />
            <button
              onClick={() => {
                const k = widgetMenu.key;
                updateConfig((p) => ({ ...p, widgets: { ...p.widgets, [k]: false } }));
                setWidgetMenu(null);
              }}
              className="flex w-full rounded-xl px-3 py-1.5 text-left text-rose-200 hover:bg-rose-500/35"
            >
              Ẩn widget này
            </button>
          </div>
        </div>
      )}

      {/* Auto-Update Ready Floating Banner */}
      {updateStatus.state === 'downloaded' && !updateBannerDismissed && !editMode && (
        <div
          data-interactive-surface="true"
          className="liquid-glass-strong fixed top-3 left-1/2 z-[105] flex -translate-x-1/2 items-center gap-3 rounded-full px-4 py-2 text-[12.5px] text-white shadow-2xl ring-1 ring-emerald-300/45"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-300 animate-pulse" />
          <span className="font-medium">
            Đã tải xong <b>GlassWidgets Aura v{updateStatus.latestVersion}</b>
          </span>
          <button
            type="button"
            onClick={() => api.installUpdate()}
            style={{ background: 'var(--glass-accent)' }}
            className="rounded-full px-3 py-1 text-[11.5px] font-bold text-slate-900 shadow transition hover:scale-105"
          >
            Cập nhật ngay
          </button>
          <button
            type="button"
            onClick={() => setUpdateBannerDismissed(true)}
            className="rounded-full px-2 py-0.5 text-[11.5px] text-white/65 hover:bg-white/10 hover:text-white"
          >
            Để sau
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="liquid-glass-strong fixed top-14 left-1/2 z-[110] -translate-x-1/2 rounded-full px-5 py-2 text-[12.5px] font-semibold text-white shadow-2xl">
          {toast}
        </div>
      )}

      {/* Living Music Fullscreen 7-Scene WebGL Overlay */}
      <LivingMusicOverlay
        open={livingMusicOpen}
        track={currentTrack}
        config={config.livingMusic}
        ecoMode={config.general.ecoMode}
        onlineLyrics={config.general.onlineLyrics}
        onUpdateConfig={(livingMusic) => updateConfig((p) => ({ ...p, livingMusic }))}
        onTogglePlay={togglePlay}
        onPrev={prevTrack}
        onNext={nextTrack}
        onSeek={seekTrack}
        onClose={() => setLivingMusicOpen(false)}
        onToast={showToast}
      />

      {/* Settings Modal (System-adaptive theme, 5 screens matching GlassWidgets-Settings.pdf) */}
      <SettingsModal
        open={settingsOpen}
        config={config}
        displays={displays}
        systemTheme={systemTheme}
        updateStatus={updateStatus}
        onCheckUpdates={() => {
          api.checkForUpdates().then((st) => {
            setUpdateStatus(st);
            if (st.message) showToast(st.message);
          });
        }}
        onInstallUpdate={() => api.installUpdate()}
        initialDraft={settingsDraft}
        onSave={(next, centeredKeys) => {
          const updated: AppConfig = {
            ...next,
            locked: true,
            positions: { ...next.positions },
          };

          // Apply horizontal centering checkboxes
          for (const k of ['desktop', 'music', 'system', 'calendarFocus'] as WidgetKey[]) {
            if (centeredKeys.includes(k)) {
              updated.positions[k] = { ...updated.positions[k], x: -1 };
            } else if (updated.positions[k].x === -1 && config.positions[k].x === -1) {
              updated.positions[k] = createDefaultConfig().positions[k];
            }
          }

          // Apply custom Desktop grid rows/cols to widget height/width when custom grid is selected
          if (!updated.appearance.autoGrid) {
            const targetH = Math.max(152, Math.min(540, 56 + updated.appearance.desktopRows * 96));
            const targetW = Math.max(460, Math.min(window.innerWidth - 60, updated.appearance.desktopCols * 88 + 44));
            updated.positions.desktop = {
              ...updated.positions.desktop,
              width: targetW,
              height: targetH,
            };
          }

          api.setAutoStart(updated.general.autoStart);
          if (updated.general.skipLoginDelay !== config.general.skipLoginDelay) {
            api.setSkipLoginDelay(updated.general.skipLoginDelay);
          }
          api.setDesktopLayerMode(updated.general.pinToDesktopLayer);
          if (updated.general.hideDesktopIcons !== config.general.hideDesktopIcons) {
            api.setHideDesktopIcons(updated.general.hideDesktopIcons);
          }
          if (updated.displayAssignments.all !== config.displayAssignments.all) {
            api.moveToDisplay(updated.displayAssignments.all);
          }
          updateConfig(() => updated);
          setSettingsDraft(null);
          showToast('Đã lưu thay đổi');
        }}
        onClose={() => {
          setSettingsOpen(false);
          setSettingsDraft(null);
        }}
        onResetPositions={resetPositions}
        onOpenOnboarding={(currentDraft) => {
          setSettingsDraft(currentDraft);
          setSettingsOpen(false);
          setOnboardingFromSettings(true);
          setOnboardingOpen(true);
        }}
      />

      {/* First-Run 4-Step Onboarding (returns to Settings draft if opened from Settings) */}
      <OnboardingModal
        open={onboardingOpen}
        config={onboardingFromSettings && settingsDraft ? settingsDraft : config}
        displays={displays}
        systemTheme={systemTheme}
        fromSettings={onboardingFromSettings}
        onFinish={(next) => {
          if (onboardingFromSettings) {
            setSettingsDraft(next);
            setOnboardingOpen(false);
            setOnboardingFromSettings(false);
            setSettingsOpen(true);
            showToast('Đã cập nhật bản nháp · Nhấn Lưu thay đổi để áp dụng');
          } else {
            api.setHideDesktopIcons(next.general.hideDesktopIcons);
            updateConfig(() => next);
            setOnboardingOpen(false);
            showToast('Chào mừng bạn đến với GlassWidgets!');
          }
        }}
        onClose={() => {
          if (onboardingFromSettings) {
            setOnboardingOpen(false);
            setOnboardingFromSettings(false);
            setSettingsOpen(true);
          } else {
            updateConfig((p) => ({ ...p, general: { ...p.general, onboardingDone: true } }));
            setOnboardingOpen(false);
          }
        }}
      />

      {/* F1 Shortcuts & F8 Queue */}
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <TaskQueueModal
        open={queueOpen}
        tasks={tasks}
        onClear={() => setTasks([])}
        onClose={() => setQueueOpen(false)}
      />
    </div>
  );
};
