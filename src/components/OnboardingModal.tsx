import React, { useEffect, useState } from 'react';
import {
  Activity,
  AppWindow,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  FileText,
  Folder,
  Info,
  LayoutGrid,
  Leaf,
  ListMusic,
  Music2,
  X,
} from 'lucide-react';
import type { AppConfig, DisplayInfo, SystemThemeInfo, WidgetKey } from '../types';
import {
  buildSystemThemeVars,
  GlassLogoMark,
  MiniDesktopPreview,
  PillToggle,
} from './SettingsPrimitives';

interface OnboardingModalProps {
  open: boolean;
  config: AppConfig;
  displays: DisplayInfo[];
  systemTheme: SystemThemeInfo;
  fromSettings?: boolean;
  onFinish: (next: AppConfig) => void;
  onClose: () => void;
}

const SAMPLE_ITEMS = [
  { name: 'Chrome', type: 'app', color: '#38bdf8', badge: 'C' },
  { name: 'Figma', type: 'app', color: '#f472b6', badge: 'F' },
  { name: 'Thiết kế', type: 'folder', color: '#f5b971', badge: '' },
  { name: 'Báo cáo.pdf', type: 'file', color: '#ef4444', badge: 'PDF' },
  { name: 'Spotify', type: 'app', color: '#22c55e', badge: 'S' },
  { name: 'Tài liệu', type: 'folder', color: '#f5b971', badge: '' },
  { name: 'Ghi chú.txt', type: 'file', color: '#3b82f6', badge: 'TXT' },
  { name: 'Dự án', type: 'folder', color: '#f5b971', badge: '' },
] as const;

const STEPS = [
  { num: 1, label: 'Màn hình' },
  { num: 2, label: 'Widget' },
  { num: 3, label: 'Phím tắt' },
  { num: 4, label: 'Tùy chọn' },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  config,
  displays,
  systemTheme,
  fromSettings = false,
  onFinish,
  onClose,
}) => {
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<AppConfig>(config);
  const [practiceKey, setPracticeKey] = useState<'1' | '2' | '3' | '4' | 'H'>('1');

  useEffect(() => {
    if (open) {
      setStep(1);
      setDraft(config);
      setPracticeKey('1');
    }
  }, [open, config]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'ArrowRight') {
        if (step < 4) setStep((s) => s + 1);
        else onFinish({ ...draft, general: { ...draft.general, onboardingDone: true } });
        return;
      }
      if (e.key === 'ArrowLeft' && step > 1) {
        setStep((s) => s - 1);
        return;
      }
      if (step === 3) {
        if (e.key === '1') setPracticeKey('1');
        if (e.key === '2') setPracticeKey('2');
        if (e.key === '3') setPracticeKey('3');
        if (e.key === '4') setPracticeKey('4');
        if (e.key.toLowerCase() === 'h') setPracticeKey('H');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, step, draft, onClose, onFinish]);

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
      next.all = vals.every((v) => v === vals[0]) ? vals[0] : 'custom';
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

  const filteredSample = SAMPLE_ITEMS.filter((i) => {
    if (practiceKey === '2') return i.type === 'app';
    if (practiceKey === '3') return i.type === 'folder';
    if (practiceKey === '4') return i.type === 'file';
    return true;
  });

  const practiceFilterTitle =
    practiceKey === '2'
      ? 'Ứng dụng'
      : practiceKey === '3'
      ? 'Thư mục'
      : practiceKey === '4'
      ? 'Tệp'
      : 'Tất cả';

  return (
    <div
      data-interactive-surface="true"
      className="fixed inset-0 z-[98] flex items-center justify-center bg-black/55 p-6 backdrop-blur-md"
    >
      <div
        style={sysVars}
        className="sys-window flex h-[min(670px,88vh)] w-[min(960px,94vw)] flex-col overflow-hidden rounded-[22px]"
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <GlassLogoMark size="md" />
            <span className="text-[16px] font-bold">GlassWidgets</span>
            <span className="sys-muted ml-2 text-[13px]">
              {fromSettings ? 'Xem hướng dẫn' : 'Thiết lập lần đầu'}
            </span>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg opacity-70 hover:bg-white/10 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 4-Step Horizontal Progress Stepper */}
        <div className="flex items-center justify-center gap-3 px-8 pb-2">
          {STEPS.map((s, idx) => {
            const done = step > s.num;
            const active = step === s.num;
            return (
              <React.Fragment key={s.num}>
                <button
                  type="button"
                  onClick={() => setStep(s.num)}
                  className="flex items-center gap-2 text-[13px]"
                >
                  <span
                    style={
                      active
                        ? { background: 'var(--sys-accent)', color: 'var(--sys-accent-fg)' }
                        : undefined
                    }
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-bold transition ${
                      active
                        ? ''
                        : done
                        ? 'bg-white/12 text-emerald-300'
                        : 'bg-white/10 opacity-60'
                    }`}
                  >
                    {done ? <Check className="h-3.5 w-3.5" /> : s.num}
                  </span>
                  <span
                    style={active ? { color: 'var(--sys-accent)' } : undefined}
                    className={active ? 'font-bold' : 'sys-muted font-medium'}
                  >
                    {s.label}
                  </span>
                </button>
                {idx < STEPS.length - 1 && <div className="h-px w-14 bg-white/15" />}
              </React.Fragment>
            );
          })}
        </div>

        {/* Body */}
        <div className="glass-scroll flex-1 overflow-y-auto px-10 py-4">
          {/* STEP 1: CHỌN MÀN HÌNH */}
          {step === 1 && (
            <div className="mx-auto max-w-3xl space-y-5">
              <div className="text-center">
                <h2 className="text-[24px] font-bold">Chọn màn hình</h2>
                <p className="sys-muted mt-1 text-[13px]">
                  Chọn màn hình trên sơ đồ hoặc đặt riêng từng widget trong danh sách.
                </p>
              </div>

              <div className="sys-card grid grid-cols-[1fr_1.15fr] items-center gap-5 rounded-2xl p-5">
                <div className="space-y-2.5 border-r border-white/10 pr-4">
                  <div className="text-[15px] font-bold">{displays.length} màn hình</div>
                  <div className="sys-muted text-[12px]">
                    {displays.length} vùng đặt widget · {displays.length > 1 ? 'Mở rộng' : 'Đơn'}
                  </div>
                  {displays.map((d) => (
                    <div key={d.id} className="flex items-center gap-2 text-[12px]">
                      <span className="flex h-5 w-5 items-center justify-center rounded bg-white/10 font-mono text-[11px] font-bold">
                        {d.index}
                      </span>
                      <span className="sys-muted font-mono">
                        {d.width} × {d.height} · {Math.round(d.scaleFactor * 100)}% · {d.refreshRate} Hz
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex items-end justify-center gap-4">
                  {displays.map((d) => {
                    const isActive = activeDisplayIds.has(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => assignAllDisplays(d.id)}
                        className="flex flex-col items-center gap-1.5"
                      >
                        <div
                          style={{
                            borderColor: isActive ? 'var(--sys-accent)' : 'rgba(255,255,255,0.22)',
                            background: 'linear-gradient(135deg, #434974, #686b99, #c7b4be)',
                          }}
                          className={`relative flex items-center justify-center rounded-xl border-2 ${
                            d.primary ? 'h-[78px] w-[132px]' : 'h-[60px] w-[98px]'
                          }`}
                        >
                          <span className="text-[20px] font-bold text-white">{d.index}</span>
                          {isActive && (
                            <span
                              style={{ background: 'var(--sys-accent)' }}
                              className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full text-slate-900"
                            >
                              <Check className="h-3 w-3 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <span
                          className="text-[11px] font-semibold"
                          style={isActive ? { color: 'var(--sys-accent)' } : undefined}
                        >
                          {d.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sys-card divide-y divide-white/8 rounded-2xl">
                {(
                  [
                    ['all', 'Tất cả widget', LayoutGrid, '#f4a98e', true],
                    ['desktop', 'Desktop', AppWindow, '#7dd3fc', false],
                    ['music', 'Nhạc', Music2, '#f4a98e', false],
                    ['system', 'Hệ thống', Activity, '#5eead4', false],
                    ['calendarFocus', 'Đồng hồ, lịch và tập trung', CalendarDays, '#b8a9f5', false],
                  ] as const
                ).map(([key, label, Icon, color, bold]) => (
                  <div key={key} className="flex items-center justify-between px-5 py-2.5 text-[13px]">
                    <span className={`flex items-center gap-2.5 ${bold ? 'font-bold' : ''}`}>
                      <Icon className="h-4 w-4" style={{ color }} />
                      {label}
                    </span>
                    <select
                      value={
                        draft.displayAssignments[key] === 'primary' && displays[0]
                          ? displays[0].id
                          : draft.displayAssignments[key]
                      }
                      onChange={(e) =>
                        key === 'all'
                          ? assignAllDisplays(e.target.value)
                          : assignSingleWidgetDisplay(key, e.target.value)
                      }
                      className="sys-input w-[200px] rounded-xl px-3 py-1 text-[12px] outline-none"
                    >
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
                ))}
              </div>
            </div>
          )}

          {/* STEP 2: CHỌN WIDGET */}
          {step === 2 && (
            <div className="mx-auto max-w-4xl space-y-6">
              <div className="text-center">
                <h2 className="text-[24px] font-bold">Chọn widget</h2>
                <p className="sys-muted mt-1 text-[13px]">
                  Bật những widget bạn muốn sử dụng và xem trước bố cục.
                </p>
              </div>

              <div className="grid grid-cols-[1.15fr_1fr] items-center gap-6">
                <div className="space-y-2.5">
                  <MiniDesktopPreview
                    theme={draft.appearance.glassTheme}
                    widgets={draft.widgets}
                    scale={draft.appearance.widgetScale}
                  />
                  <p className="sys-muted text-[12px]">
                    Các widget được cố định gọn gàng trên màn hình chính.
                  </p>
                </div>

                <div className="sys-card divide-y divide-white/8 rounded-2xl">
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
                      className="flex items-center justify-between px-5 py-4 text-[14px] font-semibold"
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4" style={{ color }} />
                        {label}
                      </span>
                      <PillToggle
                        checked={draft.widgets[key]}
                        onChange={(val) =>
                          setDraft((p) => ({ ...p, widgets: { ...p.widgets, [key]: val } }))
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: THỬ PHÍM TẮT (Interactive sandbox matching pages 10, 23-26) */}
          {step === 3 && (
            <div className="mx-auto max-w-4xl space-y-6">
              <div className="text-center">
                <h2 className="text-[24px] font-bold">Thử phím tắt</h2>
                <p className="sys-muted mt-1 text-[13px]">
                  Nhấn một phím bên phải để thử lọc các mục trên Desktop.
                </p>
              </div>

              <div className="grid grid-cols-[1.25fr_1fr] items-center gap-6">
                {/* Interactive Sample Desktop Box */}
                <div
                  className="rounded-2xl p-5"
                  style={{
                    background: 'linear-gradient(135deg, #4b4a76 0%, #7d799d 55%, #b9a4b0 100%)',
                  }}
                >
                  <div className="min-h-[228px] rounded-2xl border border-white/15 bg-[#222336]/92 p-4 text-white shadow-xl">
                    <div className="mb-4 flex items-center justify-between">
                      <span className="text-[13px] font-bold">Desktop</span>
                      <span className="rounded-full bg-black/30 px-3 py-1 text-[11.5px] text-white/85 ring-1 ring-white/10">
                        {practiceFilterTitle}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-3">
                      {filteredSample.map((s) => (
                        <div
                          key={s.name}
                          className="flex flex-col items-center gap-1.5 rounded-xl p-2 text-center"
                        >
                          {s.type === 'folder' ? (
                            <Folder className="h-9 w-9 fill-amber-300 text-amber-400" />
                          ) : (
                            <span
                              style={{ background: s.color }}
                              className="flex h-9 w-9 items-center justify-center rounded-xl text-[11px] font-extrabold text-white shadow"
                            >
                              {s.badge}
                            </span>
                          )}
                          <span className="truncate w-full text-[11px] text-white/85">{s.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 5 Interactive Shortcut Cards */}
                <div className="space-y-2.5">
                  <div className="text-[14px] font-bold">Phím tắt Desktop</div>
                  {(
                    [
                      ['1', 'Xem tất cả'],
                      ['2', 'Xem ứng dụng'],
                      ['3', 'Xem thư mục'],
                      ['4', 'Xem tệp'],
                      ['H', 'Về Desktop'],
                    ] as const
                  ).map(([k, label]) => {
                    const active = practiceKey === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setPracticeKey(k)}
                        style={
                          active
                            ? {
                                borderColor: 'var(--sys-accent)',
                                background: 'rgba(244,169,142,0.14)',
                              }
                            : undefined
                        }
                        className="sys-card flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-[13px] transition hover:bg-white/10"
                      >
                        <div className="flex items-center gap-3">
                          <kbd
                            style={
                              active
                                ? {
                                    background: 'var(--sys-accent)',
                                    color: 'var(--sys-accent-fg)',
                                  }
                                : undefined
                            }
                            className={`flex h-7 w-7 items-center justify-center rounded-lg font-mono text-[12px] font-bold ${
                              active ? '' : 'bg-white/10'
                            }`}
                          >
                            {k}
                          </kbd>
                          <span className={active ? 'font-bold' : 'font-medium'}>{label}</span>
                        </div>
                        {active && (
                          <Check className="h-4 w-4" style={{ color: 'var(--sys-accent)' }} />
                        )}
                      </button>
                    );
                  })}
                  <div className="sys-muted flex items-center gap-1.5 pt-1 text-[11.5px]">
                    <Info className="h-3.5 w-3.5" /> Chỉ sử dụng tệp mẫu.
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: TÙY CHỌN CỦA BẠN */}
          {step === 4 && (
            <div className="mx-auto max-w-2xl space-y-6">
              <div className="text-center">
                <h2 className="text-[24px] font-bold">Tùy chọn của bạn</h2>
                <p className="sys-muted mt-1 text-[13px]">
                  Bạn có thể thay đổi các lựa chọn này trong Cài đặt sau khi hoàn tất.
                </p>
              </div>

              <div className="sys-card divide-y divide-white/8 rounded-2xl">
                <div className="flex items-center justify-between gap-4 px-5 py-4">
                  <div className="flex items-start gap-3">
                    <FileText className="mt-0.5 h-4 w-4" style={{ color: 'var(--sys-accent)' }} />
                    <div>
                      <div className="text-[14px] font-bold">Hiện đuôi tệp</div>
                      <div className="sys-muted text-[12px]">
                        Phân biệt các tệp trùng tên, ví dụ Báo cáo.pdf và Báo cáo.docx.
                      </div>
                    </div>
                  </div>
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

                <div className="flex items-center justify-between gap-4 px-5 py-4">
                  <div className="flex items-start gap-3">
                    <LayoutGrid className="mt-0.5 h-4 w-4 text-purple-300" />
                    <div>
                      <div className="text-[14px] font-bold">Ẩn biểu tượng gốc của Windows</div>
                      <div className="sys-muted text-[12px]">
                        Các biểu tượng gốc sẽ hiện lại khi bạn thoát GlassWidgets.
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
                    <ListMusic className="mt-0.5 h-4 w-4 text-sky-300" />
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
                      setDraft((p) => ({ ...p, general: { ...p.general, onlineLyrics: val } }))
                    }
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/10 px-8 py-4">
          <button
            type="button"
            onClick={onClose}
            className="text-[13px] font-medium opacity-75 transition hover:opacity-100"
          >
            Bỏ qua
          </button>

          <div className="flex items-center gap-2.5">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="sys-input flex items-center gap-1.5 rounded-xl px-5 py-2 text-[13px] font-semibold hover:bg-white/12"
              >
                <ArrowLeft className="h-4 w-4" /> Quay lại
              </button>
            )}
            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s + 1)}
                style={{ background: 'var(--sys-accent)', color: 'var(--sys-accent-fg)' }}
                className="flex items-center gap-1.5 rounded-xl px-6 py-2 text-[13px] font-bold shadow"
              >
                Tiếp tục <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  onFinish({ ...draft, general: { ...draft.general, onboardingDone: true } })
                }
                style={{ background: 'var(--sys-accent)', color: 'var(--sys-accent-fg)' }}
                className="flex items-center gap-1.5 rounded-xl px-6 py-2 text-[13px] font-bold shadow"
              >
                <Check className="h-4 w-4 stroke-[3]" /> Hoàn tất
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
