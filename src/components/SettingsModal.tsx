import React, { useEffect, useState } from 'react';
import {
  Activity,
  AppWindow,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  Clock,
  Download,
  FileText,
  Info,
  LayoutGrid,
  Leaf,
  ListMusic,
  Lock,
  Minus,
  Monitor,
  Music2,
  Palette,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Sliders,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  AppConfig,
  DisplayInfo,
  SystemThemeInfo,
  UpdateStatus,
  WidgetKey,
  WidgetScale,
} from '../types';
import {
  buildSystemThemeVars,
  CheckBoxSquare,
  GLASS_PALETTES,
  GlassLogoMark,
  MiniDesktopPreview,
  PillToggle,
} from './SettingsPrimitives';

interface SettingsModalProps {
  open: boolean;
  config: AppConfig;
  displays: DisplayInfo[];
  systemTheme: SystemThemeInfo;
  updateStatus: UpdateStatus;
  onCheckUpdates: () => void;
  onInstallUpdate: () => void;
  onSave: (next: AppConfig, centeredKeys: WidgetKey[]) => void;
  onClose: () => void;
  onResetPositions: () => void;
  onOpenOnboarding: (currentDraft: AppConfig) => void;
  initialDraft?: AppConfig | null;
}

const NAV_ITEMS = [
  { id: 'displays', label: 'Màn hình', icon: Monitor },
  { id: 'widgets', label: 'Widget', icon: LayoutGrid },
  { id: 'appearance', label: 'Giao diện', icon: Palette },
  { id: 'alignment', label: 'Căn chỉnh', icon: Sliders },
  { id: 'general', label: 'Chung', icon: SlidersHorizontal },
] as const;

type TabId = (typeof NAV_ITEMS)[number]['id'];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  config,
  displays,
  systemTheme,
  updateStatus,
  onCheckUpdates,
  onInstallUpdate,
  onSave,
  onClose,
  onResetPositions,
  onOpenOnboarding,
  initialDraft,
}) => {
  const [tab, setTab] = useState<TabId>('displays');
  const [draft, setDraft] = useState<AppConfig>(config);
  const [centeredMap, setCenteredMap] = useState<Record<WidgetKey, boolean>>({
    desktop: false,
    music: false,
    system: false,
    calendarFocus: false,
  });
  const [selectedAlignDisplay, setSelectedAlignDisplay] = useState<string>('primary');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(initialDraft || config);
      setSavedBanner(false);
      setCenteredMap({
        desktop: config.positions.desktop.x === -1,
        music: config.positions.music.x === -1,
        system: config.positions.system.x === -1,
        calendarFocus: config.positions.calendarFocus.x === -1,
      });
      if (displays.length > 0) {
        setSelectedAlignDisplay(displays[0].id);
      }
    }
  }, [open, config, initialDraft, displays]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (confirmResetOpen) setConfirmResetOpen(false);
        else onClose();
      } else if (
        e.key === 'ArrowRight' &&
        !confirmResetOpen &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        const idx = NAV_ITEMS.findIndex((t) => t.id === tab);
        setTab(NAV_ITEMS[(idx + 1) % NAV_ITEMS.length].id);
      } else if (
        e.key === 'ArrowLeft' &&
        !confirmResetOpen &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        const idx = NAV_ITEMS.findIndex((t) => t.id === tab);
        setTab(NAV_ITEMS[(idx - 1 + NAV_ITEMS.length) % NAV_ITEMS.length].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, tab, confirmResetOpen, onClose]);

  if (!open) return null;

  const sysVars = buildSystemThemeVars(systemTheme);

  const assignAllDisplays = (displayId: string) => {
    setDraft((p) => ({
      ...p,
      displayAssignments: {
        all: displayId,
        desktop: displayId,
        music: displayId,
        system: displayId,
        calendarFocus: displayId,
      },
    }));
  };

  const assignSingleWidgetDisplay = (key: WidgetKey, displayId: string) => {
    setDraft((p) => {
      const next = { ...p.displayAssignments, [key]: displayId };
      const vals = [next.desktop, next.music, next.system, next.calendarFocus];
      const allSame = vals.every((v) => v === vals[0]);
      next.all = allSame ? vals[0] : 'custom';
      return { ...p, displayAssignments: next };
    });
  };

  const activeDisplayIds = new Set<string>(
    [
      draft.displayAssignments.desktop,
      draft.displayAssignments.music,
      draft.displayAssignments.system,
      draft.displayAssignments.calendarFocus,
    ].flatMap((v) =>
      v === 'all' ? displays.map((d) => d.id) : v === 'primary' && displays[0] ? [displays[0].id] : [v]
    )
  );

  const activeGlassPalette =
    GLASS_PALETTES.find((g) => g.id === draft.appearance.glassTheme) || GLASS_PALETTES[0];

  const handleSave = () => {
    const centeredKeys = (Object.keys(centeredMap) as WidgetKey[]).filter((k) => centeredMap[k]);
    onSave(draft, centeredKeys);
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2600);
  };

  const enabledWidgetCount = Object.values(draft.widgets).filter(Boolean).length;

  return (
    <div
      data-interactive-surface="true"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/50 p-6 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        style={sysVars}
        onClick={(e) => e.stopPropagation()}
        className="sys-window relative flex h-[min(670px,88vh)] w-[min(980px,94vw)] overflow-hidden rounded-[22px]"
      >
        {/* LEFT SIDEBAR (Matches PDF exactly) */}
        <aside className="sys-sidebar flex w-[232px] shrink-0 flex-col justify-between p-5">
          <div>
            {/* Brand Header */}
            <div className="mb-6 flex items-center gap-3 px-1">
              <GlassLogoMark size="md" />
              <span className="text-[17px] font-bold tracking-tight">GlassWidgets</span>
            </div>

            <div className="sys-muted mb-2.5 px-2 text-[10.5px] font-semibold tracking-widest uppercase">
              CÀI ĐẶT
            </div>

            {/* 5 Navigation Tabs */}
            <nav className="flex flex-col gap-1">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-medium transition ${
                      active
                        ? 'bg-white/10 font-semibold'
                        : 'opacity-75 hover:bg-white/6 hover:opacity-100'
                    }`}
                  >
                    {active && (
                      <span
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full"
                        style={{ background: 'var(--sys-accent)' }}
                      />
                    )}
                    <Icon
                      className="h-[17px] w-[17px]"
                      style={active ? { color: 'var(--sys-accent)' } : undefined}
                    />
                    <span style={active ? { color: 'var(--sys-accent)' } : undefined}>{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Bottom Sidebar: Xem hướng dẫn + Version */}
          <div className="border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={() => onOpenOnboarding(draft)}
              className="mb-3 flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13px] opacity-80 transition hover:bg-white/8 hover:opacity-100"
            >
              <span className="flex items-center gap-2.5">
                <BookOpen className="h-4 w-4 opacity-80" />
                Xem hướng dẫn
              </span>
              <ChevronRight className="h-4 w-4 opacity-55" />
            </button>

            <div className="sys-muted flex items-center justify-between px-2.5 text-[11.5px]">
              <span className="flex items-center gap-2">
                <GlassLogoMark size="sm" />
                <span>Phiên bản {updateStatus.currentVersion}</span>
              </span>
              {updateStatus.state === 'downloaded' && (
                <span
                  title={`Có bản mới v${updateStatus.latestVersion}`}
                  className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"
                />
              )}
            </div>
          </div>
        </aside>

        {/* RIGHT MAIN AREA */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Minimal Window Close Bar */}
          <div className="flex items-center justify-end px-4 pt-3">
            <button
              type="button"
              onClick={onClose}
              title="Đóng (Esc)"
              className="flex h-8 w-8 items-center justify-center rounded-lg opacity-70 transition hover:bg-white/10 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Scrollable Tab Body */}
          <div className="glass-scroll flex-1 overflow-y-auto px-8 pb-6">
            {/* 01 · MÀN HÌNH */}
            {tab === 'displays' && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-[26px] font-bold tracking-tight">Màn hình</h1>
                  <p className="sys-muted mt-1 text-[13.5px]">
                    Chọn nơi hiển thị tất cả widget hoặc đặt riêng từng widget.
                  </p>
                </div>

                {/* Top Monitor Topology Card */}
                <div className="sys-card grid grid-cols-[1fr_1.15fr] items-center gap-5 rounded-2xl p-5">
                  <div className="space-y-3 border-r border-white/10 pr-4">
                    <div>
                      <div className="text-[16px] font-bold">{displays.length} màn hình</div>
                      <div className="sys-muted text-[12px]">
                        {displays.length} vùng đặt widget · {displays.length > 1 ? 'Mở rộng' : 'Đơn'}
                      </div>
                    </div>
                    <div className="space-y-2">
                      {displays.map((d) => (
                        <div key={d.id} className="flex items-center gap-2.5 text-[12px]">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-white/10 font-mono text-[11px] font-bold">
                            {d.index}
                          </span>
                          <span className="sys-muted font-mono">
                            {d.width} × {d.height} · {Math.round(d.scaleFactor * 100)}% · {d.refreshRate} Hz
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Interactive Clickable Monitor Diagram */}
                  <div className="flex items-end justify-center gap-4">
                    {displays.map((d) => {
                      const isActive = activeDisplayIds.has(d.id);
                      const isMain = d.primary;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => assignAllDisplays(d.id)}
                          title={`Nhấp để đưa tất cả widget sang ${d.label}`}
                          className="group flex flex-col items-center gap-1.5"
                        >
                          <div
                            style={{
                              borderColor: isActive ? 'var(--sys-accent)' : 'rgba(255,255,255,0.22)',
                              background:
                                'linear-gradient(135deg, #434974 0%, #686b99 45%, #c7b4be 100%)',
                            }}
                            className={`relative flex items-center justify-center rounded-xl border-2 transition-transform duration-150 group-hover:scale-[1.03] ${
                              isMain ? 'h-[86px] w-[142px]' : 'h-[66px] w-[108px]'
                            }`}
                          >
                            <span className="text-[22px] font-bold text-white drop-shadow">
                              {d.index}
                            </span>
                            {isActive && (
                              <span
                                style={{ background: 'var(--sys-accent)' }}
                                className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-slate-900 shadow"
                              >
                                <Check className="h-3 w-3 stroke-[3]" />
                              </span>
                            )}
                          </div>
                          <div className="h-1.5 w-8 rounded-b bg-white/35" />
                          <span
                            className="max-w-[130px] truncate text-[11.5px] font-semibold"
                            style={isActive ? { color: 'var(--sys-accent)' } : undefined}
                          >
                            {d.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Per-Widget Display Assignment Rows */}
                <div className="sys-card divide-y divide-white/8 rounded-2xl">
                  {(
                    [
                      ['all', 'Tất cả widget', LayoutGrid, '#f4a98e', true],
                      ['desktop', 'Desktop', AppWindow, '#7dd3fc', false],
                      ['music', 'Nhạc', Music2, '#f4a98e', false],
                      ['system', 'Hệ thống', Activity, '#5eead4', false],
                      ['calendarFocus', 'Đồng hồ, lịch và tập trung', CalendarDays, '#b8a9f5', false],
                    ] as const
                  ).map(([key, label, Icon, color, isBold]) => {
                    const val = draft.displayAssignments[key];
                    const resolvedVal =
                      val === 'primary' && displays[0] ? displays[0].id : val;
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-4 px-5 py-3"
                      >
                        <div className="flex items-center gap-3 text-[13.5px]">
                          <Icon className="h-4 w-4" style={{ color }} />
                          <span className={isBold ? 'font-bold' : 'font-medium'}>{label}</span>
                        </div>
                        <select
                          value={resolvedVal}
                          onChange={(e) => {
                            if (key === 'all') assignAllDisplays(e.target.value);
                            else assignSingleWidgetDisplay(key, e.target.value);
                          }}
                          className="sys-input w-[210px] rounded-xl px-3 py-1.5 text-[12.5px] outline-none"
                        >
                          {key === 'all' && val === 'custom' && (
                            <option value="custom">Tùy chỉnh</option>
                          )}
                          {displays.map((d) => (
                            <option key={d.id} value={d.id} className="bg-slate-900 text-white">
                              {d.index} · {d.label}
                            </option>
                          ))}
                          {displays.length > 1 && (
                            <option value="all" className="bg-slate-900 text-white">
                              Tất cả màn hình
                            </option>
                          )}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 02 · WIDGET */}
            {tab === 'widgets' && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-[26px] font-bold tracking-tight">Widget</h1>
                  <p className="sys-muted mt-1 text-[13.5px]">
                    Bật những widget bạn muốn dùng trên Desktop.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {(
                    [
                      {
                        key: 'desktop' as WidgetKey,
                        title: 'Desktop',
                        desc: 'Mở ứng dụng và duyệt tệp.',
                        icon: AppWindow,
                        color: '#7dd3fc',
                        bg: 'linear-gradient(135deg, #3c4270, #6f759e)',
                      },
                      {
                        key: 'music' as WidgetKey,
                        title: 'Nhạc',
                        desc: 'Điều khiển phiên phát hiện tại.',
                        icon: Music2,
                        color: '#f4a98e',
                        bg: 'linear-gradient(135deg, #4b4776, #8f84aa)',
                      },
                      {
                        key: 'system' as WidgetKey,
                        title: 'Hệ thống',
                        desc: 'Xem CPU, RAM, mạng và âm lượng.',
                        icon: Activity,
                        color: '#5eead4',
                        bg: 'linear-gradient(135deg, #1b5c63, #3a9688)',
                      },
                      {
                        key: 'calendarFocus' as WidgetKey,
                        title: 'Đồng hồ, lịch và tập trung',
                        desc: 'Xem lịch và hẹn giờ tập trung.',
                        icon: CalendarDays,
                        color: '#b8a9f5',
                        bg: 'linear-gradient(135deg, #5a5d7c, #b9b4c7)',
                      },
                    ]
                  ).map((item) => {
                    const enabled = draft.widgets[item.key];
                    const Icon = item.icon;
                    return (
                      <div key={item.key} className="sys-card flex flex-col gap-3 rounded-2xl p-3.5">
                        {/* Visual Mini Preview Banner */}
                        <div
                          style={{ background: item.bg }}
                          className="relative flex h-[116px] items-center justify-center overflow-hidden rounded-xl border border-white/10 p-3"
                        >
                          <div
                            className={`flex h-full w-full items-center justify-center rounded-xl bg-[#222336]/90 px-3 py-2 text-white shadow-lg ring-1 ring-white/15 transition ${
                              enabled ? '' : 'opacity-35 blur-[1px]'
                            }`}
                          >
                            {item.key === 'desktop' && (
                              <div className="flex w-full items-center justify-around">
                                {['#38bdf8', '#22d3ee', '#f472b6', '#60a5fa', '#4ade80', '#fb923c'].map(
                                  (c, i) => (
                                    <span
                                      key={i}
                                      className="h-6 w-6 rounded-lg shadow"
                                      style={{ background: c }}
                                    />
                                  )
                                )}
                              </div>
                            )}
                            {item.key === 'music' && (
                              <div className="flex w-full items-center gap-3">
                                <span className="h-12 w-12 shrink-0 rounded-xl bg-gradient-to-br from-indigo-400 to-rose-300" />
                                <div className="flex-1 space-y-1.5">
                                  <div className="h-2 w-24 rounded-full bg-white/85" />
                                  <div className="h-1.5 w-16 rounded-full bg-white/45" />
                                  <div className="h-1 w-full rounded-full bg-[#f4a98e]" />
                                </div>
                              </div>
                            )}
                            {item.key === 'system' && (
                              <div className="flex w-full items-center justify-around">
                                <div className="flex h-12 w-12 items-center justify-center rounded-full border-[3px] border-[#f4a98e] text-[10px] font-bold">
                                  CPU
                                </div>
                                <div className="flex h-12 w-12 items-center justify-center rounded-full border-[3px] border-[#b8a9f5] text-[10px] font-bold">
                                  RAM
                                </div>
                              </div>
                            )}
                            {item.key === 'calendarFocus' && (
                              <div className="flex w-32 flex-col gap-1.5">
                                <div className="flex gap-1">
                                  <span className="h-2 flex-1 rounded-full bg-[#f4a98e]" />
                                  <span className="h-2 flex-1 rounded-full bg-white/15" />
                                </div>
                                <div className="grid grid-cols-7 gap-1">
                                  {Array.from({ length: 14 }).map((_, i) => (
                                    <span
                                      key={i}
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        i === 10 ? 'bg-[#f4a98e]' : 'bg-white/35'
                                      }`}
                                    />
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>

                          {!enabled && (
                            <span className="absolute rounded-full bg-black/65 px-3 py-1 text-[11.5px] font-semibold text-white backdrop-blur-sm">
                              Đang ẩn
                            </span>
                          )}
                        </div>

                        {/* Label + Toggle */}
                        <div className="flex items-center justify-between gap-2 px-1">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-[14px] font-bold">
                              <Icon className="h-4 w-4 shrink-0" style={{ color: item.color }} />
                              <span className="truncate">{item.title}</span>
                            </div>
                            <div className="sys-muted mt-0.5 truncate text-[12px]">{item.desc}</div>
                          </div>
                          <PillToggle
                            checked={enabled}
                            onChange={(val) =>
                              setDraft((p) => ({
                                ...p,
                                widgets: { ...p.widgets, [item.key]: val },
                              }))
                            }
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {enabledWidgetCount === 0 && (
                  <div className="sys-card flex items-center gap-2.5 rounded-xl px-4 py-3 text-[12.5px] text-amber-300">
                    <Info className="h-4 w-4 shrink-0" />
                    <span>Không có widget nào đang bật. Bạn vẫn có thể mở lại từ biểu tượng ở khay hệ thống.</span>
                  </div>
                )}
              </div>
            )}

            {/* 03 · GIAO DIỆN */}
            {tab === 'appearance' && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-[26px] font-bold tracking-tight">Giao diện</h1>
                  <p className="sys-muted mt-1 text-[13.5px]">
                    Tùy chỉnh màu kính, kích thước và cách hiển thị tệp.
                  </p>
                </div>

                {/* Top Live Preview + Glass Color & Scale */}
                <div className="sys-card grid grid-cols-[1.15fr_1fr] items-center gap-6 rounded-2xl p-5">
                  <MiniDesktopPreview
                    theme={draft.appearance.glassTheme}
                    widgets={draft.widgets}
                    scale={draft.appearance.widgetScale}
                  />

                  <div className="flex flex-col gap-5">
                    {/* 6 Glass Colors */}
                    <div>
                      <div className="mb-3 flex items-center justify-between text-[13.5px]">
                        <span className="font-bold">Màu kính</span>
                        <span style={{ color: 'var(--sys-accent)' }} className="font-semibold">
                          {activeGlassPalette.name}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        {GLASS_PALETTES.map((g) => {
                          const selected = draft.appearance.glassTheme === g.id;
                          return (
                            <button
                              key={g.id}
                              type="button"
                              title={g.name}
                              onClick={() =>
                                setDraft((p) => ({
                                  ...p,
                                  appearance: { ...p.appearance, glassTheme: g.id },
                                }))
                              }
                              style={{
                                background: g.dot,
                                boxShadow: selected
                                  ? '0 0 0 2px var(--sys-bg), 0 0 0 4px var(--sys-accent)'
                                  : undefined,
                              }}
                              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 transition-transform hover:scale-110"
                            >
                              {selected && <Check className="h-4 w-4 text-white stroke-[3]" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Widget Size */}
                    <div>
                      <div className="mb-2.5 text-[13.5px] font-bold">Cỡ widget</div>
                      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/20 p-1">
                        {(
                          [
                            ['compact', 'Nhỏ'],
                            ['normal', 'Vừa'],
                            ['large', 'Lớn'],
                          ] as Array<[WidgetScale, string]>
                        ).map(([s, label]) => {
                          const active = draft.appearance.widgetScale === s;
                          return (
                            <button
                              key={s}
                              type="button"
                              onClick={() =>
                                setDraft((p) => ({
                                  ...p,
                                  appearance: { ...p.appearance, widgetScale: s },
                                }))
                              }
                              style={
                                active
                                  ? { background: 'var(--sys-accent)', color: 'var(--sys-accent-fg)' }
                                  : undefined
                              }
                              className={`rounded-lg py-2 text-[13px] font-semibold transition ${
                                active ? 'shadow' : 'opacity-75 hover:opacity-100'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Card: Lưới Desktop + Hiện đuôi tệp */}
                <div className="sys-card divide-y divide-white/8 rounded-2xl">
                  <div className="space-y-3 p-5">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <LayoutGrid className="mt-0.5 h-4 w-4 text-sky-300" />
                        <div>
                          <div className="text-[14px] font-bold">Lưới Desktop</div>
                          <div className="sys-muted text-[12px]">
                            {draft.appearance.autoGrid
                              ? 'Số cột và hàng tự thay đổi theo diện tích màn hình.'
                              : 'Chọn số cột và hàng để sắp xếp biểu tượng.'}
                          </div>
                        </div>
                      </div>
                      <select
                        value={draft.appearance.autoGrid ? 'auto' : 'custom'}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            appearance: { ...p.appearance, autoGrid: e.target.value === 'auto' },
                          }))
                        }
                        className="sys-input w-[210px] rounded-xl px-3 py-1.5 text-[12.5px] outline-none"
                      >
                        <option value="auto" className="bg-slate-900 text-white">
                          Tự động theo màn hình
                        </option>
                        <option value="custom" className="bg-slate-900 text-white">
                          Tùy chỉnh
                        </option>
                      </select>
                    </div>

                    {/* Custom Columns & Rows Steppers (Matches page 19 of PDF) */}
                    {!draft.appearance.autoGrid && (
                      <div className="flex flex-wrap items-center gap-6 pl-7 pt-1 text-[13px]">
                        <div className="flex items-center gap-3">
                          <span className="sys-muted font-medium">Cột</span>
                          <div className="sys-input flex items-center gap-3 rounded-xl px-2.5 py-1">
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((p) => ({
                                  ...p,
                                  appearance: {
                                    ...p.appearance,
                                    desktopCols: Math.max(4, p.appearance.desktopCols - 1),
                                  },
                                }))
                              }
                              className="p-0.5 opacity-75 hover:opacity-100"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-6 text-center font-mono font-bold">
                              {draft.appearance.desktopCols}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((p) => ({
                                  ...p,
                                  appearance: {
                                    ...p.appearance,
                                    desktopCols: Math.min(16, p.appearance.desktopCols + 1),
                                  },
                                }))
                              }
                              className="p-0.5 opacity-75 hover:opacity-100"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="sys-muted font-medium">Hàng</span>
                          <div className="sys-input flex items-center gap-3 rounded-xl px-2.5 py-1">
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((p) => ({
                                  ...p,
                                  appearance: {
                                    ...p.appearance,
                                    desktopRows: Math.max(1, p.appearance.desktopRows - 1),
                                  },
                                }))
                              }
                              className="p-0.5 opacity-75 hover:opacity-100"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-6 text-center font-mono font-bold">
                              {draft.appearance.desktopRows}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((p) => ({
                                  ...p,
                                  appearance: {
                                    ...p.appearance,
                                    desktopRows: Math.min(6, p.appearance.desktopRows + 1),
                                  },
                                }))
                              }
                              className="p-0.5 opacity-75 hover:opacity-100"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Show File Extensions Row with Live Example */}
                  <div className="flex items-center justify-between px-5 py-4">
                    <div className="flex items-center gap-3">
                      <FileText className="h-4 w-4 text-purple-300" />
                      <span className="text-[14px] font-bold">Hiện đuôi tệp</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="sys-muted font-mono text-[12.5px]">
                        {draft.appearance.showExtensions ? 'Báo cáo.pdf' : 'Báo cáo'}
                      </span>
                      <PillToggle
                        checked={draft.appearance.showExtensions}
                        onChange={(val) =>
                          setDraft((p) => ({
                            ...p,
                            appearance: { ...p.appearance, showExtensions: val },
                          }))
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 04 · CĂN CHỈNH */}
            {tab === 'alignment' && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-[26px] font-bold tracking-tight">Căn chỉnh</h1>
                  <p className="sys-muted mt-1 text-[13.5px]">
                    Sắp xếp và cố định widget trên màn hình đang chọn.
                  </p>
                </div>

                {/* Top Card: Live Layout Preview + Center Horizontally Checkboxes */}
                <div className="sys-card grid grid-cols-[1.1fr_1fr] gap-6 rounded-2xl p-5">
                  <div className="flex flex-col gap-3 border-r border-white/10 pr-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-bold">Bố cục hiện tại</span>
                      <select
                        value={selectedAlignDisplay}
                        onChange={(e) => setSelectedAlignDisplay(e.target.value)}
                        className="sys-input rounded-xl px-2.5 py-1 text-[12px] outline-none"
                      >
                        {displays.map((d) => (
                          <option key={d.id} value={d.id} className="bg-slate-900 text-white">
                            {d.index} · {d.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <MiniDesktopPreview
                      theme={draft.appearance.glassTheme}
                      widgets={draft.widgets}
                      scale={draft.appearance.widgetScale}
                      centered={centeredMap}
                    />
                    <span className="sys-muted text-[11.5px]">
                      Vị trí được lưu riêng cho từng màn hình.
                    </span>
                  </div>

                  <div className="flex flex-col">
                    <div className="mb-2 text-[14px] font-bold">Căn giữa theo chiều ngang</div>
                    <div className="divide-y divide-white/8">
                      {(
                        [
                          ['desktop', 'Desktop', AppWindow, '#7dd3fc'],
                          ['music', 'Nhạc', Music2, '#f4a98e'],
                          ['system', 'Hệ thống', Activity, '#5eead4'],
                          ['calendarFocus', 'Đồng hồ, lịch và tập trung', CalendarDays, '#b8a9f5'],
                        ] as const
                      ).map(([key, label, Icon, color]) => (
                        <div
                          key={key}
                          className="flex items-center justify-between py-3.5 text-[13.5px]"
                        >
                          <div className="flex items-center gap-2.5">
                            <Icon className="h-4 w-4" style={{ color }} />
                            <span>{label}</span>
                          </div>
                          <CheckBoxSquare
                            checked={centeredMap[key]}
                            onChange={(val) =>
                              setCenteredMap((prev) => ({ ...prev, [key]: val }))
                            }
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Bottom Card: Lock Position + Reset Position */}
                <div className="sys-card divide-y divide-white/8 rounded-2xl">
                  <div className="flex items-center justify-between px-5 py-4">
                    <div className="flex items-center gap-3 text-[14px] font-bold">
                      <Lock className="h-4 w-4" style={{ color: 'var(--sys-accent)' }} />
                      <div>
                        <div>Khóa vị trí widget</div>
                        <div className="sys-muted text-[11.5px] font-normal">
                          Widget luôn được cố định trên màn hình chính, không thể kéo thả.
                        </div>
                      </div>
                    </div>
                    <span
                      style={{ color: 'var(--sys-accent)' }}
                      className="rounded-full bg-white/10 px-3 py-1 text-[12px] font-semibold"
                    >
                      Đang cố định
                    </span>
                  </div>

                  <div className="flex items-center justify-between px-5 py-4">
                    <div className="flex items-center gap-3 text-[14px] font-bold">
                      <RotateCcw className="h-4 w-4 text-purple-300" />
                      <span>Đặt lại vị trí widget</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmResetOpen(true)}
                      className="sys-input rounded-xl px-5 py-1.5 text-[13px] font-semibold transition hover:bg-white/15"
                    >
                      Đặt lại
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 05 · CHUNG */}
            {tab === 'general' && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-[26px] font-bold tracking-tight">Chung</h1>
                  <p className="sys-muted mt-1 text-[13.5px]">
                    Quản lý khởi động, hiệu suất và quyền riêng tư.
                  </p>
                </div>

                {/* Group: Khởi động */}
                <div className="space-y-2.5">
                  <div className="text-[13px] font-bold opacity-90">Khởi động</div>
                  <div className="sys-card divide-y divide-white/8 rounded-2xl">
                    <div className="flex items-center justify-between gap-4 px-5 py-4">
                      <div className="flex items-start gap-3">
                        <Power className="mt-0.5 h-4 w-4" style={{ color: 'var(--sys-accent)' }} />
                        <div>
                          <div className="text-[14px] font-bold">Khởi động cùng Windows</div>
                          <div className="sys-muted text-[12px]">
                            Tự mở GlassWidgets khi bạn đăng nhập.
                          </div>
                        </div>
                      </div>
                      <PillToggle
                        checked={draft.general.autoStart}
                        onChange={(val) =>
                          setDraft((p) => ({ ...p, general: { ...p.general, autoStart: val } }))
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4 px-5 py-4">
                      <div className="flex items-start gap-3">
                        <Clock className="mt-0.5 h-4 w-4 text-purple-300" />
                        <div>
                          <div className="text-[14px] font-bold">Bỏ độ trễ khi đăng nhập</div>
                          <div className="sys-muted text-[12px]">
                            Áp dụng cho mọi ứng dụng khởi động của tài khoản này.
                          </div>
                        </div>
                      </div>
                      <PillToggle
                        checked={draft.general.skipLoginDelay}
                        onChange={(val) =>
                          setDraft((p) => ({
                            ...p,
                            general: { ...p.general, skipLoginDelay: val },
                          }))
                        }
                      />
                    </div>
                  </div>
                </div>

                {/* Group: Desktop và Living Music */}
                <div className="space-y-2.5">
                  <div className="text-[13px] font-bold opacity-90">Desktop và Living Music</div>
                  <div className="sys-card divide-y divide-white/8 rounded-2xl">
                    <div className="flex items-center justify-between gap-4 px-5 py-4">
                      <div className="flex items-start gap-3">
                        <LayoutGrid className="mt-0.5 h-4 w-4 text-sky-300" />
                        <div>
                          <div className="text-[14px] font-bold">Ẩn biểu tượng gốc của Windows</div>
                          <div className="sys-muted text-[12px]">
                            Biểu tượng gốc hiện lại khi bạn thoát GlassWidgets.
                          </div>
                        </div>
                      </div>
                      <PillToggle
                        checked={draft.general.hideDesktopIcons}
                        onChange={(val) =>
                          setDraft((p) => ({
                            ...p,
                            general: { ...p.general, hideDesktopIcons: val },
                          }))
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4 px-5 py-4">
                      <div className="flex items-start gap-3">
                        <Leaf className="mt-0.5 h-4 w-4 text-emerald-300" />
                        <div>
                          <div className="text-[14px] font-bold">Tiết kiệm tài nguyên</div>
                          <div className="sys-muted text-[12px]">
                            Giảm tần suất cập nhật hiệu ứng và thanh nhạc.
                          </div>
                        </div>
                      </div>
                      <PillToggle
                        checked={draft.general.ecoMode}
                        onChange={(val) =>
                          setDraft((p) => ({ ...p, general: { ...p.general, ecoMode: val } }))
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4 px-5 py-4">
                      <div className="flex items-start gap-3">
                        <ListMusic className="mt-0.5 h-4 w-4 text-purple-300" />
                        <div>
                          <div className="text-[14px] font-bold">Tìm lời bài hát trực tuyến</div>
                          <div className="sys-muted text-[12px]">
                            Gửi tên bài, ca sĩ, album và thời lượng tới LRCLIB để tìm lời.
                          </div>
                        </div>
                      </div>
                      <PillToggle
                        checked={draft.general.onlineLyrics}
                        onChange={(val) =>
                          setDraft((p) => ({
                            ...p,
                            general: { ...p.general, onlineLyrics: val },
                          }))
                        }
                      />
                    </div>
                  </div>
                </div>

                {/* Group: Cập nhật ứng dụng */}
                <div className="space-y-2.5">
                  <div className="text-[13px] font-bold opacity-90">Cập nhật ứng dụng</div>
                  <div className="sys-card rounded-2xl px-5 py-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <Download className="mt-0.5 h-4 w-4 text-emerald-300" />
                        <div>
                          <div className="text-[14px] font-bold">
                            GlassWidgets Aura v{updateStatus.currentVersion}
                          </div>
                          <div className="sys-muted text-[12px]">
                            {updateStatus.message ||
                              'Tự động kiểm tra và tải phiên bản mới từ GitHub Releases.'}
                          </div>
                        </div>
                      </div>

                      {updateStatus.state === 'downloaded' ? (
                        <button
                          type="button"
                          onClick={onInstallUpdate}
                          style={{ background: 'var(--sys-accent)', color: 'var(--sys-accent-fg)' }}
                          className="shrink-0 rounded-xl px-4 py-1.5 text-[12.5px] font-bold shadow transition hover:scale-[1.02]"
                        >
                          Cập nhật v{updateStatus.latestVersion}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={
                            updateStatus.state === 'checking' || updateStatus.state === 'downloading'
                          }
                          onClick={onCheckUpdates}
                          className="sys-input flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-1.5 text-[12.5px] font-semibold transition hover:bg-white/15 disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${
                              updateStatus.state === 'checking' ? 'animate-spin' : ''
                            }`}
                          />
                          {updateStatus.state === 'checking'
                            ? 'Đang kiểm tra...'
                            : updateStatus.state === 'downloading'
                            ? `Đang tải ${updateStatus.percent ?? 0}%`
                            : 'Kiểm tra cập nhật'}
                        </button>
                      )}
                    </div>

                    {updateStatus.state === 'downloading' && (
                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                        <div
                          className="h-full rounded-full transition-[width] duration-200"
                          style={{
                            width: `${updateStatus.percent ?? 0}%`,
                            background: 'var(--sys-accent)',
                          }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* FOOTER */}
          <div className="flex items-center justify-between border-t border-white/10 px-8 py-4">
            <div className="text-[12.5px]">
              {savedBanner ? (
                <span className="flex items-center gap-2 font-medium text-emerald-300">
                  <Check className="h-4 w-4" /> Đã lưu thay đổi
                </span>
              ) : draft.displayAssignments.all === 'custom' && tab === 'displays' ? (
                <span className="sys-muted flex items-center gap-2">
                  <Info className="h-4 w-4" /> Mỗi widget có thể dùng một màn hình riêng.
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="sys-input rounded-xl px-6 py-2 text-[13px] font-semibold transition hover:bg-white/12"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleSave}
                style={{ background: 'var(--sys-accent)', color: 'var(--sys-accent-fg)' }}
                className="rounded-xl px-6 py-2 text-[13px] font-bold shadow-md transition-transform hover:scale-[1.02] active:scale-95"
              >
                Lưu thay đổi
              </button>
            </div>
          </div>
        </div>

        {/* CONFIRM RESET MODAL (Matches page 21 of PDF) */}
        {confirmResetOpen && (
          <div
            onClick={() => setConfirmResetOpen(false)}
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="sys-window w-full max-w-[420px] rounded-2xl p-6 shadow-2xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/8">
                  <RotateCcw className="h-5 w-5" style={{ color: 'var(--sys-accent)' }} />
                </div>
                <button
                  onClick={() => setConfirmResetOpen(false)}
                  className="rounded-lg p-1 opacity-65 hover:bg-white/10 hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <h3 className="text-[18px] font-bold">Đặt lại vị trí widget?</h3>
              <p className="sys-muted mt-2 text-[13px] leading-relaxed">
                Các widget sẽ trở về vị trí mặc định của nhóm màn hình hiện tại. Màu kính và kích thước vẫn được giữ nguyên.
              </p>
              <div className="mt-6 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(false)}
                  className="sys-input rounded-xl px-5 py-2 text-[13px] font-semibold hover:bg-white/12"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetPositions();
                    setCenteredMap({
                      desktop: false,
                      music: false,
                      system: false,
                      calendarFocus: false,
                    });
                    setConfirmResetOpen(false);
                  }}
                  style={{ background: 'var(--sys-accent)', color: 'var(--sys-accent-fg)' }}
                  className="rounded-xl px-5 py-2 text-[13px] font-bold shadow"
                >
                  Đặt lại
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
