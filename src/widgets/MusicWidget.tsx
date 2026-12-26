import React, { useRef, useState } from 'react';
import { Music2, Pause, Play, SkipBack, SkipForward, Sparkles } from 'lucide-react';
import type { MusicTrack } from '../types';

interface MusicWidgetProps {
  track: MusicTrack;
  ecoMode: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onOpenLivingMusic: () => void;
}

export const MusicWidget: React.FC<MusicWidgetProps> = ({
  track,
  ecoMode,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onOpenLivingMusic,
}) => {
  const barRef = useRef<HTMLDivElement>(null);
  const [draggingSeek, setDraggingSeek] = useState(false);

  const hasMedia = track.hasMedia !== false;
  const canSeek = hasMedia && track.durationSec > 0;
  const pct = canSeek ? Math.min(100, (track.positionSec / track.durationSec) * 100) : 0;

  const seekFromClientX = (clientX: number) => {
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect || !canSeek) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(Math.round(ratio * track.durationSec));
  };

  const handleBarMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canSeek) return;
    e.stopPropagation();
    setDraggingSeek(true);
    seekFromClientX(e.clientX);
    const onMove = (ev: MouseEvent) => seekFromClientX(ev.clientX);
    const onUp = () => {
      setDraggingSeek(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div className="flex h-full items-center gap-5 px-4 py-3.5 text-white">
      {/* Album Cover + Peeking Vinyl Record (Matches reference artwork) */}
      <div
        data-no-drag="true"
        onClick={onOpenLivingMusic}
        title="Nhấp để mở Living Music toàn màn hình"
        className="group relative flex h-[96px] w-[108px] shrink-0 cursor-pointer items-center transition-transform duration-200 ease-out hover:scale-[1.04]"
      >
        {/* Peeking dark vinyl disc behind right edge */}
        <div
          className="absolute right-0 flex h-[86px] w-[86px] items-center justify-center rounded-full bg-gradient-to-br from-neutral-800 via-neutral-950 to-neutral-800 ring-1 ring-white/15"
          style={{
            animation:
              hasMedia && track.isPlaying && !ecoMode ? 'spin 8s linear infinite' : undefined,
          }}
        >
          <div className="h-[58px] w-[58px] rounded-full border border-white/10" />
          <div
            className="absolute h-5 w-5 rounded-full"
            style={{ background: 'var(--glass-accent)' }}
          />
          <div className="absolute h-1.5 w-1.5 rounded-full bg-neutral-950" />
        </div>

        {/* Square Rounded Album Art */}
        <div
          className="relative z-10 flex h-[96px] w-[96px] items-center justify-center overflow-hidden rounded-2xl shadow-lg ring-1 ring-white/20"
          style={{ background: track.coverGradient }}
        >
          {track.coverUrl ? (
            <img
              src={track.coverUrl}
              alt={track.title}
              draggable={false}
              className="h-full w-full object-cover"
            />
          ) : (
            <Music2 className="h-9 w-9 text-white/90" />
          )}
        </div>
      </div>

      {/* Track Info + Progress + Centered Peach Play Button */}
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-[15px] font-bold leading-snug text-white">
              {hasMedia ? track.title : 'Chưa có nhạc'}
            </div>
            <div className="truncate text-[12px] text-white/65">
              {hasMedia ? track.artist : 'Mở Spotify, YouTube...'}
            </div>
          </div>

          <button
            data-no-drag="true"
            type="button"
            onClick={onOpenLivingMusic}
            title="Mở Living Music (7 cảnh WebGL)"
            style={{ color: 'var(--glass-accent)' }}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-transform duration-150 hover:scale-115 hover:bg-white/10"
          >
            <Sparkles className="h-4 w-4" />
          </button>
        </div>

        {/* Progress Bar */}
        <div
          ref={barRef}
          data-no-drag="true"
          onMouseDown={handleBarMouseDown}
          className={`group relative flex h-3 items-center ${
            canSeek ? 'cursor-pointer' : 'cursor-default opacity-45'
          }`}
        >
          <div className="h-[3.5px] w-full overflow-hidden rounded-full bg-white/18">
            <div
              className="h-full rounded-full transition-[width] duration-150"
              style={{ width: `${pct}%`, background: 'var(--glass-accent)' }}
            />
          </div>
          {canSeek && (
            <div
              className={`absolute h-2.5 w-2.5 -translate-x-1/2 rounded-full transition-transform ${
                draggingSeek ? 'scale-125' : 'scale-100 group-hover:scale-125'
              }`}
              style={{ left: `${pct}%`, background: 'var(--glass-accent)' }}
            />
          )}
        </div>

        {/* Playback Controls */}
        <div data-no-drag="true" className="flex items-center justify-center gap-5 pt-0.5">
          <button
            type="button"
            disabled={!hasMedia}
            onClick={onPrev}
            className="text-white/85 transition-transform duration-150 hover:scale-115 hover:text-white disabled:opacity-35"
            title="Bài trước"
          >
            <SkipBack className="h-4 w-4 fill-current" />
          </button>
          <button
            type="button"
            disabled={!hasMedia}
            onClick={onTogglePlay}
            style={{ background: 'var(--glass-accent)' }}
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-900 shadow-md transition-transform duration-150 hover:scale-110 active:scale-95 disabled:opacity-40"
            title={track.isPlaying ? 'Tạm dừng' : 'Phát'}
          >
            {track.isPlaying ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 translate-x-[1px] fill-current" />
            )}
          </button>
          <button
            type="button"
            disabled={!hasMedia}
            onClick={onNext}
            className="text-white/85 transition-transform duration-150 hover:scale-115 hover:text-white disabled:opacity-35"
            title="Bài tiếp theo"
          >
            <SkipForward className="h-4 w-4 fill-current" />
          </button>
        </div>
      </div>
    </div>
  );
};
