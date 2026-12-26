import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
} from 'lucide-react';
import type { FocusState } from '../types';

interface CalendarFocusWidgetProps {
  now: Date;
  focus: FocusState;
  onUpdateFocus: (next: FocusState) => void;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export const CalendarFocusWidget: React.FC<CalendarFocusWidgetProps> = React.memo(({
  now,
  focus,
  onUpdateFocus,
}) => {
  const [tab, setTab] = useState<'calendar' | 'focus'>('calendar');
  const [viewDate, setViewDate] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));

  const calendarCells = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrev = new Date(year, month, 0).getDate();

    const cells: Array<{ day: number; inMonth: boolean; isToday: boolean }> = [];
    for (let i = startOffset - 1; i >= 0; i--) {
      cells.push({ day: daysInPrev - i, inMonth: false, isToday: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const isToday =
        d === now.getDate() && month === now.getMonth() && year === now.getFullYear();
      cells.push({ day: d, inMonth: true, isToday });
    }
    const totalCells = cells.length <= 35 ? 35 : 42;
    const remaining = totalCells - cells.length;
    for (let d = 1; d <= remaining; d++) {
      cells.push({ day: d, inMonth: false, isToday: false });
    }
    return cells;
  }, [viewDate, now]);

  const totalSec = focus.durations[focus.mode] * 60;
  const progress = totalSec > 0 ? 1 - focus.remainingSec / totalSec : 0;
  const ringRadius = 46;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - Math.max(0, Math.min(1, progress)));

  const focusMin = String(Math.floor(focus.remainingSec / 60)).padStart(2, '0');
  const focusSec = String(focus.remainingSec % 60).padStart(2, '0');

  const switchFocusMode = (mode: 'work' | 'short' | 'long') => {
    onUpdateFocus({
      ...focus,
      mode,
      running: false,
      remainingSec: focus.durations[mode] * 60,
      lastUpdatedAt: Date.now(),
    });
  };

  const adjustDuration = (delta: number) => {
    if (focus.running) return;
    const nextMin = Math.max(1, Math.min(90, focus.durations[focus.mode] + delta));
    onUpdateFocus({
      ...focus,
      durations: { ...focus.durations, [focus.mode]: nextMin },
      remainingSec: nextMin * 60,
      lastUpdatedAt: Date.now(),
    });
  };

  const toggleRunning = () => {
    const nextRemaining =
      focus.remainingSec <= 0 ? focus.durations[focus.mode] * 60 : focus.remainingSec;
    onUpdateFocus({
      ...focus,
      running: !focus.running,
      remainingSec: nextRemaining,
      lastUpdatedAt: Date.now(),
    });
  };

  const resetFocus = () => {
    onUpdateFocus({
      ...focus,
      running: false,
      remainingSec: focus.durations[focus.mode] * 60,
      lastUpdatedAt: Date.now(),
    });
  };

  return (
    <div className="flex flex-col gap-4 p-5 text-white">
      {/* Top Segmented Pill Switch (Matches reference exactly) */}
      <div
        data-no-drag="true"
        className="relative grid grid-cols-2 rounded-full bg-black/25 p-1 ring-1 ring-white/8"
      >
        <div
          className="pointer-events-none absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-full transition-transform duration-300 ease-out"
          style={{
            background: 'var(--glass-accent)',
            transform: tab === 'calendar' ? 'translateX(4px)' : 'translateX(calc(100% + 4px))',
          }}
        />
        <button
          type="button"
          onClick={() => setTab('calendar')}
          className={`relative z-10 flex items-center justify-center gap-1.5 rounded-full py-1.5 text-[12.5px] font-semibold transition-colors ${
            tab === 'calendar' ? 'text-slate-900' : 'text-white/75 hover:text-white'
          }`}
        >
          <CalendarDays className="h-3.5 w-3.5" />
          Lịch tháng
        </button>
        <button
          type="button"
          onClick={() => setTab('focus')}
          className={`relative z-10 flex items-center justify-center gap-1.5 rounded-full py-1.5 text-[12.5px] font-semibold transition-colors ${
            tab === 'focus' ? 'text-slate-900' : 'text-white/75 hover:text-white'
          }`}
        >
          <Timer className="h-3.5 w-3.5" />
          {focus.running && tab === 'calendar' ? `${focusMin}:${focusSec}` : 'Tập trung'}
        </button>
      </div>

      {tab === 'calendar' ? (
        <div data-no-drag="true" className="flex flex-col gap-3">
          {/* Month Title Left + Prev/Next Right */}
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => setViewDate(new Date(now.getFullYear(), now.getMonth(), 1))}
              className="text-[16px] font-bold tracking-tight text-white transition-transform duration-150 hover:scale-[1.03]"
              title="Nhấp để quay lại tháng hiện tại"
            >
              Tháng {viewDate.getMonth() + 1}, {viewDate.getFullYear()}
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setViewDate((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))
                }
                className="flex h-7 w-7 items-center justify-center rounded-full text-white/70 transition-transform duration-150 hover:scale-110 hover:bg-white/12 hover:text-white"
                title="Tháng trước"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setViewDate((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))
                }
                className="flex h-7 w-7 items-center justify-center rounded-full text-white/70 transition-transform duration-150 hover:scale-110 hover:bg-white/12 hover:text-white"
                title="Tháng sau"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Weekday Headers (T7 & CN highlighted in peach accent) */}
          <div className="grid grid-cols-7 text-center text-[11px] font-semibold tracking-wider">
            {WEEKDAYS.map((w, i) => (
              <div
                key={w}
                className="py-0.5"
                style={{ color: i >= 5 ? 'var(--glass-accent)' : 'rgba(255,255,255,0.68)' }}
              >
                {w}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-y-2 text-center text-[13px]">
            {calendarCells.map((cell, idx) => (
              <div key={idx} className="flex items-center justify-center">
                <span
                  style={cell.isToday ? { background: 'var(--glass-accent)' } : undefined}
                  className={`flex h-8 w-8 cursor-default items-center justify-center rounded-full transition-transform duration-150 ease-out hover:scale-115 ${
                    cell.isToday
                      ? 'font-bold text-slate-900'
                      : cell.inMonth
                      ? 'text-white/90 hover:bg-white/14'
                      : 'text-white/28 hover:bg-white/8'
                  }`}
                >
                  {cell.day}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div data-no-drag="true" className="flex flex-col items-center gap-3.5 pt-1">
          {/* Focus Mode Pills */}
          <div className="flex w-full justify-between gap-1.5">
            {(
              [
                ['work', 'Làm việc'],
                ['short', 'Nghỉ ngắn'],
                ['long', 'Nghỉ dài'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => switchFocusMode(m)}
                className={`flex-1 rounded-xl py-1.5 text-[11.5px] font-medium transition-transform duration-150 hover:scale-[1.03] ${
                  focus.mode === m
                    ? 'bg-white/20 text-white ring-1 ring-white/30'
                    : 'bg-white/6 text-white/65 hover:bg-white/14 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Progress Ring */}
          <div className="relative flex h-28 w-28 items-center justify-center">
            <svg className="-rotate-90 h-full w-full" viewBox="0 0 112 112">
              <circle
                cx="56"
                cy="56"
                r={ringRadius}
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="7"
              />
              <circle
                cx="56"
                cy="56"
                r={ringRadius}
                fill="none"
                stroke="var(--glass-accent)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringOffset}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute flex flex-col items-center">
              <span className="font-mono text-[24px] font-bold tracking-tight">
                {focusMin}:{focusSec}
              </span>
              <span className="text-[10.5px] text-white/60">
                {focus.running ? 'Đang tập trung' : `${focus.durations[focus.mode]} phút`}
              </span>
            </div>
          </div>

          {/* Duration +/- and Start/Reset Controls */}
          <div className="flex w-full items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={focus.running}
                onClick={() => adjustDuration(-1)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-white transition-transform hover:scale-105 hover:bg-white/20 disabled:opacity-35"
                title="Giảm 1 phút"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={focus.running}
                onClick={() => adjustDuration(1)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-white transition-transform hover:scale-105 hover:bg-white/20 disabled:opacity-35"
                title="Tăng 1 phút"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={toggleRunning}
              style={{ background: 'var(--glass-accent)' }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-[12.5px] font-bold text-slate-900 transition-transform hover:scale-[1.03] active:scale-95"
            >
              {focus.running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {focus.running ? 'Tạm dừng' : 'Bắt đầu'}
            </button>

            <button
              type="button"
              onClick={resetFocus}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-white transition-transform hover:scale-105 hover:bg-white/20"
              title="Đặt lại"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
