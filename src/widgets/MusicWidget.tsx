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

function formatTimeSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const MusicWidget: React.FC<MusicWidgetProps> = React.memo(({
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
  const canSeek = hasMedia && track.durationSec > 0 && track.canSeek !== false;
  const canPrev = hasMedia && track.canPrev !== false;
  const canNext = hasMedia && track.canNext !== false;
  const canPlayPause = hasMedia && track.canPlayPause !== false;
  const pct = hasMedia && track.durationSec > 0 ? Math.min(100, (track.positionSec / track.durationSec) * 100) : 0;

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
          style={{ background: track.coverUrl ? '#181926' : track.coverGradient }}
        >
          {track.coverUrl ? (
            <img
              src={track.coverUrl}
              alt={track.title}
              draggable={false}
              className="h-full w-full object-cover object-center"
            />
          ) : (
            <Music2 className="h-9 w-9 text-white/90" />
          )}
        </div>
      </div>

      {/* Track Info + Progress + Centered Peach Play Button */}
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div
              title={hasMedia ? track.title : undefined}
              className="truncate text-[14.5px] font-bold leading-snug text-white"
            >
              {hasMedia ? track.title : 'Chưa có nhạc'}
            </div>
            <div
              title={hasMedia ? `${track.artist}${track.source && track.source !== track.artist ? ` · ${track.source}` : ''}` : undefined}
              className="flex items-center gap-1.5 truncate text-[12px] text-white/65"
            >
              <span className="truncate">
                {hasMedia ? track.artist : 'Mở Spotify, YouTube...'}
              </span>
              {hasMedia && track.source && track.source !== track.artist && (
                <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.2 text-[10px] font-medium text-white/60">
                  {track.source}
                </span>
              )}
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

        {/* Progress Bar + Time */}
        <div className="flex flex-col gap-0.5">
          <div
            ref={barRef}
            data-no-drag="true"
            onMouseDown={handleBarMouseDown}
            className={`group relative flex h-2.5 items-center ${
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
          {canSeek && (
            <div className="flex justify-between font-mono text-[10px] tabular-nums text-white/45">
              <span>{formatTimeSec(track.positionSec)}</span>
              <span>{formatTimeSec(track.durationSec)}</span>
            </div>
          )}
        </div>

        {/* Playback Controls */}
        <div data-no-drag="true" className="flex items-center justify-center gap-5 pt-0.5">
          <button
            type="button"
            disabled={!hasMedia}
            onClick={onPrev}
            className={`transition-transform duration-150 disabled:opacity-35 ${
              canPrev
                ? 'text-white/85 hover:scale-115 hover:text-white'
                : 'cursor-not-allowed text-white/30'
            }`}
            title={canPrev ? 'Bài trước' : 'Nguồn phát hiện tại chưa hỗ trợ nút Bài trước qua Windows Media'}
          >
            <SkipBack className="h-4 w-4 fill-current" />
          </button>
          <button
            type="button"
            disabled={!canPlayPause}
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
            className={`transition-transform duration-150 disabled:opacity-35 ${
              canNext
                ? 'text-white/85 hover:scale-115 hover:text-white'
                : 'cursor-not-allowed text-white/30'
            }`}
            title={canNext ? 'Bài tiếp theo' : 'Nguồn phát hiện tại chưa hỗ trợ nút Bài tiếp theo qua Windows Media'}
          >
            <SkipForward className="h-4 w-4 fill-current" />
          </button>
        </div>
      </div>
    </div>
  );
});
