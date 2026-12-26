import React, { useRef } from 'react';
import { Activity, BatteryCharging, Clock, Volume2, VolumeX, Wifi } from 'lucide-react';
import type { SystemMetrics } from '../types';
import { formatUptime } from '../utils/search';

interface SystemWidgetProps {
  metrics: SystemMetrics;
  netHistory: Array<{ down: number; up: number }>;
  isPlayingMusic: boolean;
  ecoMode: boolean;
  onToggleMute: () => void;
  onChangeVolume: (delta: number) => void;
  onSetVolume: (vol: number) => void;
}

function formatNetSpeed(kbps: number): string {
  if (kbps >= 1024) return `${(kbps / 1024).toFixed(1)} MB/s`;
  return `${kbps} KB/s`;
}

export const SystemWidget: React.FC<SystemWidgetProps> = React.memo(({
  metrics,
  netHistory,
  onToggleMute,
  onChangeVolume,
  onSetVolume,
}) => {
  const sliderRef = useRef<HTMLDivElement>(null);

  const r = 36;
  const circ = 2 * Math.PI * r;
  const cpuOffset = circ * (1 - metrics.cpuPercent / 100);
  const ramOffset = circ * (1 - metrics.ramPercent / 100);

  const maxVal = Math.max(80, ...netHistory.map((p) => Math.max(p.down, p.up)));
  const buildPolyline = (pick: (p: { down: number; up: number }) => number) => {
    if (netHistory.length < 2) return '0,34 260,34';
    return netHistory
      .map((p, idx) => {
        const x = (idx / (netHistory.length - 1)) * 260;
        const y = 34 - (pick(p) / maxVal) * 28;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const updateVolFromX = (clientX: number) => {
    const rect = sliderRef.current?.getBoundingClientRect();
    if (!rect) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSetVolume(Math.round(ratio * 100));
  };

  const handleSliderMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    updateVolFromX(e.clientX);
    const onMove = (ev: MouseEvent) => updateVolFromX(ev.clientX);
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const displayVol = metrics.muted ? 0 : metrics.volume;

  return (
    <div className="flex flex-col gap-4 p-5 text-white">
      {/* Header: Heartbeat + Hệ thống | Clock + Uptime */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[14.5px] font-bold">
          <Activity className="h-4 w-4" style={{ color: 'var(--glass-accent)' }} />
          <span>Hệ thống</span>
        </div>
        <div className="flex items-center gap-2 text-[11.5px] text-white/65">
          {metrics.batteryPercent !== null && (
            <span className="flex items-center gap-1 text-emerald-300">
              <BatteryCharging className="h-3.5 w-3.5" />
              {metrics.batteryPercent}%
            </span>
          )}
          <span className="flex items-center gap-1 font-mono">
            <Clock className="h-3.5 w-3.5 opacity-70" />
            {formatUptime(metrics.uptimeSec)}
          </span>
        </div>
      </div>

      {/* Dual Circular Gauges: CPU (Peach) & RAM (Lavender) */}
      <div className="grid grid-cols-2 gap-3 pt-0.5">
        {/* CPU Ring */}
        <div className="flex flex-col items-center gap-1.5 transition-transform duration-200 ease-out hover:scale-[1.04]">
          <div className="relative flex h-[88px] w-[88px] items-center justify-center">
            <svg className="-rotate-90 h-full w-full" viewBox="0 0 88 88">
              <circle
                cx="44"
                cy="44"
                r={r}
                fill="none"
                stroke="rgba(255,255,255,0.11)"
                strokeWidth="6.5"
              />
              <circle
                cx="44"
                cy="44"
                r={r}
                fill="none"
                stroke="var(--glass-accent)"
                strokeWidth="6.5"
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={cpuOffset}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute flex flex-col items-center leading-tight">
              <span className="text-[19px] font-bold">{metrics.cpuPercent}%</span>
              <span className="text-[10px] font-medium text-white/60">CPU</span>
            </div>
          </div>
          <span className="font-mono text-[11.5px] tabular-nums text-white/65">
            {metrics.cpuSpeedGhz.toFixed(2)} GHz
          </span>
        </div>

        {/* RAM Ring */}
        <div className="flex flex-col items-center gap-1.5 transition-transform duration-200 ease-out hover:scale-[1.04]">
          <div className="relative flex h-[88px] w-[88px] items-center justify-center">
            <svg className="-rotate-90 h-full w-full" viewBox="0 0 88 88">
              <circle
                cx="44"
                cy="44"
                r={r}
                fill="none"
                stroke="rgba(255,255,255,0.11)"
                strokeWidth="6.5"
              />
              <circle
                cx="44"
                cy="44"
                r={r}
                fill="none"
                stroke="var(--glass-accent-2)"
                strokeWidth="6.5"
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={ramOffset}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute flex flex-col items-center leading-tight">
              <span className="text-[19px] font-bold">{metrics.ramPercent}%</span>
              <span className="text-[10px] font-medium text-white/60">RAM</span>
            </div>
          </div>
          <span className="text-[11.5px] text-white/65">
            {metrics.ramUsedGb} / {metrics.ramTotalGb} GB
          </span>
        </div>
      </div>

      {/* Network Graph */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[11.5px]">
          <span className="flex items-center gap-1.5 font-medium text-white/75">
            <Wifi className="h-3.5 w-3.5 opacity-80" /> Mạng
          </span>
          <div className="flex items-center gap-3 font-mono text-[11px]">
            <span className="text-sky-300">↓ {formatNetSpeed(metrics.netDownKbps)}</span>
            <span style={{ color: 'var(--glass-accent)' }}>
              ↑ {formatNetSpeed(metrics.netUpKbps)}
            </span>
          </div>
        </div>
        <div className="h-9 w-full">
          <svg className="h-full w-full" viewBox="0 0 260 36" preserveAspectRatio="none">
            <polyline
              fill="none"
              stroke="#8ec5fc"
              strokeWidth="1.8"
              strokeLinejoin="round"
              points={buildPolyline((p) => p.down)}
            />
            <polyline
              fill="none"
              stroke="var(--glass-accent)"
              strokeWidth="1.6"
              strokeLinejoin="round"
              points={buildPolyline((p) => p.up)}
            />
          </svg>
        </div>
      </div>

      {/* Horizontal Volume Slider (Click/Drag + Wheel ±2% + Mute button) */}
      <div
        data-no-drag="true"
        onWheel={(e) => {
          e.preventDefault();
          onChangeVolume(e.deltaY < 0 ? 2 : -2);
        }}
        title={`${metrics.audioDevice} · Nhấp loa để tắt tiếng · Kéo hoặc cuộn chỉnh ±2%`}
        className="flex items-center gap-3 pt-0.5"
      >
        <button
          type="button"
          onClick={onToggleMute}
          className="text-white/80 transition-transform duration-150 hover:scale-110 hover:text-white"
        >
          {metrics.muted ? (
            <VolumeX className="h-4 w-4 text-rose-300" />
          ) : (
            <Volume2 className="h-4 w-4" />
          )}
        </button>

        <div
          ref={sliderRef}
          onMouseDown={handleSliderMouseDown}
          className="group relative flex h-4 flex-1 cursor-pointer items-center"
        >
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full transition-[width] duration-100"
              style={{ width: `${displayVol}%`, background: 'var(--glass-accent)' }}
            />
          </div>
          <div
            className="absolute h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-white shadow transition-transform duration-150 group-hover:scale-115"
            style={{ left: `${displayVol}%` }}
          />
        </div>

        <span className="w-9 text-right font-mono text-[11.5px] text-white/75">
          {metrics.muted ? 'Tắt' : `${metrics.volume}%`}
        </span>
      </div>
    </div>
  );
});
