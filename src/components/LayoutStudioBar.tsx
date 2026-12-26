import React, { useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Grid,
  Monitor,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { AppConfig, LayoutPreset, SnapGuide } from '../types';

interface LayoutStudioBarProps {
  open: boolean;
  config: AppConfig;
  guides: SnapGuide[];
  onApplyPreset: (preset: LayoutPreset) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
  onToggleGrid: () => void;
  onToggleTransparentDesktop: () => void;
  onToggleHideDesktopIcons: () => void;
  onResetPositions: () => void;
  onClose: () => void;
}

export const LayoutStudioBar: React.FC<LayoutStudioBarProps> = ({
  open,
  config,
  guides,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
  onToggleGrid,
  onToggleTransparentDesktop,
  onToggleHideDesktopIcons,
  onResetPositions,
  onClose,
}) => {
  const [savingNew, setSavingNew] = useState(false);
  const [presetName, setPresetName] = useState('');

  return (
    <>
      {/* Alignment Smart Snap Guide Lines */}
      {guides.map((g, i) =>
        g.orientation === 'v' ? (
          <div
            key={`v-${i}`}
            className="pointer-events-none fixed inset-y-0 z-[80] w-[1.5px] bg-emerald-300/90 shadow-[0_0_12px_#5ef2d6]"
            style={{ left: g.pos }}
          >
            {g.label && (
              <span className="absolute top-16 left-2 rounded-md bg-emerald-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                {g.label}
              </span>
            )}
          </div>
        ) : (
          <div
            key={`h-${i}`}
            className="pointer-events-none fixed inset-x-0 z-[80] h-[1.5px] bg-emerald-300/90 shadow-[0_0_12px_#5ef2d6]"
            style={{ top: g.pos }}
          >
            {g.label && (
              <span className="absolute left-6 top-2 rounded-md bg-emerald-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                {g.label}
              </span>
            )}
          </div>
        )
      )}

      {/* Subtle 16px Alignment Grid Background when Edit Mode + Grid ON */}
      {open && config.snapToGrid && (
        <div
          className="pointer-events-none fixed inset-0 z-[5]"
          style={{
            backgroundImage:
              'radial-gradient(rgba(120, 255, 224, 0.24) 1px, transparent 1px)',
            backgroundSize: '16px 16px',
          }}
        />
      )}

      {/* Top Floating Layout Studio Bar */}
      {open && (
        <div className="liquid-glass-strong fixed top-3 left-1/2 z-[85] flex max-w-[95vw] -translate-x-1/2 flex-wrap items-center gap-2 rounded-2xl px-3.5 py-2 text-[12px] text-white shadow-2xl ring-1 ring-emerald-300/50">
          <div className="flex items-center gap-1.5 pr-1 font-bold text-emerald-200">
            <Sparkles className="h-4 w-4" />
            <span>Chỉnh bố cục</span>
          </div>

          <div className="h-4 w-px bg-white/15" />

          {/* Presets List */}
          <div className="flex items-center gap-1">
            {config.presets.map((p) => (
              <div key={p.id} className="group flex items-center">
                <button
                  type="button"
                  onClick={() => onApplyPreset(p)}
                  className={`rounded-xl px-2.5 py-1 text-[11.5px] font-semibold transition ${
                    config.activePresetId === p.id
                      ? 'bg-white text-slate-900 shadow'
                      : 'bg-white/10 text-white/85 hover:bg-white/20'
                  }`}
                >
                  {p.name}
                </button>
                {!p.builtIn && (
                  <button
                    type="button"
                    onClick={() => onDeletePreset(p.id)}
                    title="Xóa preset"
                    className="-ml-1 rounded-r-lg p-1 text-white/45 hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}

            {savingNew ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (presetName.trim()) {
                    onSavePreset(presetName.trim());
                    setPresetName('');
                    setSavingNew(false);
                  }
                }}
                className="flex items-center gap-1 rounded-xl bg-black/40 px-2 py-0.5 ring-1 ring-emerald-300/60"
              >
                <input
                  autoFocus
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Tên bố cục..."
                  className="w-28 bg-transparent text-[11.5px] text-white outline-none"
                />
                <button type="submit" className="text-emerald-300 hover:text-white">
                  <Save className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSavingNew(false)}
                  className="text-white/60 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setSavingNew(true)}
                className="flex items-center gap-1 rounded-xl bg-emerald-400/20 px-2.5 py-1 text-[11.5px] font-semibold text-emerald-100 ring-1 ring-emerald-300/40 hover:bg-emerald-400/35"
              >
                <Plus className="h-3.5 w-3.5" /> Lưu bố cục
              </button>
            )}
          </div>

          <div className="h-4 w-px bg-white/15" />

          {/* Studio Toggles */}
          <button
            type="button"
            onClick={onToggleGrid}
            className={`flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11.5px] font-medium transition ${
              config.snapToGrid ? 'bg-white/25 text-white' : 'bg-white/8 text-white/70 hover:bg-white/15'
            }`}
            title="Dính lưới 16px khi kéo & đổi cỡ"
          >
            <Grid className="h-3.5 w-3.5" /> Lưới
          </button>

          <button
            type="button"
            onClick={onToggleTransparentDesktop}
            className={`flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11.5px] font-medium transition ${
              config.appearance.wallpaperMode === 'transparent'
                ? 'bg-sky-400/30 text-sky-100 ring-1 ring-sky-300/40'
                : 'bg-white/8 text-white/75 hover:bg-white/15'
            }`}
            title="Chuyển giữa Desktop thật (trong suốt) và Hình nền động"
          >
            <Monitor className="h-3.5 w-3.5" />
            {config.appearance.wallpaperMode === 'transparent' ? 'Desktop thật' : 'Nền động'}
          </button>

          <button
            type="button"
            onClick={onToggleHideDesktopIcons}
            className={`flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11.5px] font-medium transition ${
              config.general.hideDesktopIcons
                ? 'bg-amber-400/25 text-amber-100 ring-1 ring-amber-300/40'
                : 'bg-white/8 text-white/75 hover:bg-white/15'
            }`}
            title="Ẩn/hiện biểu tượng gốc trên màn hình nền Windows"
          >
            {config.general.hideDesktopIcons ? (
              <EyeOff className="h-3.5 w-3.5" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
            Icon gốc
          </button>

          <button
            type="button"
            onClick={onResetPositions}
            className="flex items-center gap-1 rounded-xl bg-white/10 px-2.5 py-1 text-[11.5px] hover:bg-white/20"
            title="Đặt lại vị trí mặc định"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1 rounded-xl bg-emerald-300 px-3 py-1 text-[11.5px] font-bold text-slate-950 shadow hover:bg-emerald-200"
          >
            <Check className="h-3.5 w-3.5" /> Xong
          </button>
        </div>
      )}
    </>
  );
};
