import React from 'react';
import { Check } from 'lucide-react';
import type { GlassThemeId, SystemThemeInfo, WidgetKey, WidgetScale } from '../types';

export const GLASS_PALETTES: Array<{
  id: GlassThemeId;
  name: string;
  dot: string;
  previewCard: string;
}> = [
  { id: 'ocean', name: 'Tím khói', dot: '#575875', previewCard: 'rgba(34, 35, 54, 0.88)' },
  { id: 'aurora', name: 'Biển sâu', dot: '#3b7aa3', previewCard: 'rgba(22, 46, 72, 0.86)' },
  { id: 'emerald', name: 'Đại dương', dot: '#2f8f7c', previewCard: 'rgba(18, 62, 58, 0.86)' },
  { id: 'sunset', name: 'Hoa hồng', dot: '#9e5d7a', previewCard: 'rgba(68, 34, 52, 0.86)' },
  { id: 'amber', name: 'Hổ phách', dot: '#a87643', previewCard: 'rgba(64, 46, 28, 0.86)' },
  { id: 'obsidian', name: 'Đá tối', dot: '#5a5e6b', previewCard: 'rgba(24, 26, 32, 0.90)' },
];

export function buildSystemThemeVars(sys: SystemThemeInfo): React.CSSProperties {
  const accent = sys.accentHex || '#f4a98e';
  if (sys.isDark) {
    return {
      '--sys-bg': '#1f2030',
      '--sys-sidebar': '#181926',
      '--sys-card': 'rgba(255, 255, 255, 0.045)',
      '--sys-card-hover': 'rgba(255, 255, 255, 0.08)',
      '--sys-input-bg': 'rgba(16, 17, 26, 0.55)',
      '--sys-border': 'rgba(255, 255, 255, 0.09)',
      '--sys-fg': '#f3f4f8',
      '--sys-muted': 'rgba(228, 232, 246, 0.62)',
      '--sys-accent': accent,
      '--sys-accent-fg': '#181926',
    } as React.CSSProperties;
  }
  return {
    '--sys-bg': '#f4f5f9',
    '--sys-sidebar': '#eaecf3',
    '--sys-card': 'rgba(255, 255, 255, 0.86)',
    '--sys-card-hover': 'rgba(255, 255, 255, 1)',
    '--sys-input-bg': 'rgba(240, 242, 248, 0.92)',
    '--sys-border': 'rgba(24, 25, 38, 0.11)',
    '--sys-fg': '#1a1b28',
    '--sys-muted': 'rgba(36, 38, 56, 0.64)',
    '--sys-accent': accent,
    '--sys-accent-fg': '#ffffff',
  } as React.CSSProperties;
}

export const GlassLogoMark: React.FC<{ size?: 'sm' | 'md' }> = ({ size = 'md' }) => {
  const dim = size === 'sm' ? 'h-4 w-4 rounded-[4px]' : 'h-8 w-8 rounded-[8px]';
  return (
    <img
      src="./app-icon.png"
      alt="GlassWidgets"
      draggable={false}
      className={`${dim} shrink-0 object-contain shadow-sm`}
    />
  );
};

export const PillToggle: React.FC<{
  checked: boolean;
  onChange: (val: boolean) => void;
}> = ({ checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    style={checked ? { background: 'var(--sys-accent)' } : undefined}
    className={`relative inline-flex h-[24px] w-[44px] shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
      checked ? '' : 'bg-white/18 ring-1 ring-white/15'
    }`}
  >
    <span
      className={`inline-block h-[18px] w-[18px] rounded-full transition-transform duration-200 ${
        checked ? 'translate-x-[23px] bg-slate-900' : 'translate-x-[3px] bg-white'
      }`}
    />
  </button>
);

export const CheckBoxSquare: React.FC<{
  checked: boolean;
  onChange: (val: boolean) => void;
}> = ({ checked, onChange }) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    style={checked ? { background: 'var(--sys-accent)', borderColor: 'var(--sys-accent)' } : undefined}
    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
      checked ? 'text-slate-900' : 'border-white/25 bg-transparent hover:border-white/45'
    }`}
  >
    {checked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
  </button>
);

export const MiniDesktopPreview: React.FC<{
  theme: GlassThemeId;
  widgets: Record<WidgetKey, boolean>;
  scale?: WidgetScale;
  centered?: Partial<Record<WidgetKey, boolean>>;
  className?: string;
}> = ({ theme, widgets, scale = 'normal', centered = {}, className = '' }) => {
  const palette = GLASS_PALETTES.find((p) => p.id === theme) || GLASS_PALETTES[0];
  const sc = scale === 'compact' ? 0.92 : scale === 'large' ? 1.05 : 1;

  return (
    <div
      className={`relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-white/10 ${className}`}
      style={{
        background:
          'linear-gradient(135deg, #3c3d59 0%, #7d7c98 32%, #d8d3dd 68%, #9d96ad 100%)',
      }}
    >
      {/* Subtle diagonal light sweep */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 25% 25%, rgba(255,255,255,0.22), transparent 55%), radial-gradient(circle at 75% 75%, rgba(244,169,142,0.22), transparent 55%)',
        }}
      />

      <div
        className="relative h-full w-full p-2.5 transition-transform duration-300"
        style={{ transform: `scale(${sc})` }}
      >
        {/* Top-Left: Calendar */}
        {widgets.calendarFocus && (
          <div
            style={{
              background: palette.previewCard,
              left: centered.calendarFocus ? '50%' : '10px',
              transform: centered.calendarFocus ? 'translateX(-50%)' : undefined,
            }}
            className="absolute top-2.5 flex h-[44%] w-[24%] flex-col justify-between rounded-lg border border-white/15 p-1.5 text-[5px] text-white/80 shadow-md transition-all duration-300"
          >
            <div className="flex gap-1">
              <span className="h-1.5 flex-1 rounded-full bg-[#f4a98e]" />
              <span className="h-1.5 flex-1 rounded-full bg-white/15" />
            </div>
            <div className="grid grid-cols-7 gap-[2px]">
              {Array.from({ length: 21 }).map((_, i) => (
                <span
                  key={i}
                  className={`h-1 w-1 rounded-full ${i === 15 ? 'bg-[#f4a98e]' : 'bg-white/30'}`}
                />
              ))}
            </div>
          </div>
        )}

        {/* Top-Right: System */}
        {widgets.system && (
          <div
            style={{
              background: palette.previewCard,
              right: centered.system ? undefined : '10px',
              left: centered.system ? '50%' : undefined,
              transform: centered.system ? 'translateX(-50%)' : undefined,
            }}
            className="absolute top-2.5 flex h-[44%] w-[24%] flex-col justify-between rounded-lg border border-white/15 p-1.5 shadow-md transition-all duration-300"
          >
            <div className="flex justify-around pt-0.5">
              <span className="h-5 w-5 rounded-full border-2 border-[#f4a98e]/85 border-t-white/20" />
              <span className="h-5 w-5 rounded-full border-2 border-[#b8a9f5]/85 border-r-white/20" />
            </div>
            <div className="h-1 w-full rounded-full bg-white/15">
              <div className="h-full w-3/5 rounded-full bg-[#f4a98e]" />
            </div>
          </div>
        )}

        {/* Bottom-Left: Music */}
        {widgets.music && (
          <div
            style={{
              background: palette.previewCard,
              left: centered.music ? '50%' : '14%',
              transform: centered.music ? 'translateX(-50%)' : undefined,
            }}
            className="absolute bottom-2.5 flex h-[22%] w-[26%] items-center gap-1.5 rounded-lg border border-white/15 px-1.5 shadow-md transition-all duration-300"
          >
            <span className="h-5 w-5 shrink-0 rounded bg-gradient-to-br from-indigo-400 to-rose-300" />
            <div className="flex flex-1 flex-col gap-1">
              <span className="h-1 w-4/5 rounded-full bg-white/80" />
              <span className="h-1 w-3/5 rounded-full bg-[#f4a98e]" />
            </div>
          </div>
        )}

        {/* Bottom-Right: Desktop */}
        {widgets.desktop && (
          <div
            style={{
              background: palette.previewCard,
              left: centered.desktop ? '50%' : '42%',
              transform: centered.desktop ? 'translateX(-50%)' : undefined,
            }}
            className="absolute bottom-2.5 flex h-[22%] w-[44%] items-center justify-around rounded-lg border border-white/15 px-2 shadow-md transition-all duration-300"
          >
            {['#38bdf8', '#f4a98e', '#a78bfa', '#34d399', '#fbbf24', '#fb7185'].map((c, i) => (
              <span key={i} className="h-3.5 w-3.5 rounded-md" style={{ background: c }} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
