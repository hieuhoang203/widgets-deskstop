import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  HelpCircle,
  LayoutGrid,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react';
import type { LivingMusicConfig, MusicTrack } from '../types';
import { getPlatformAPI } from '../services/platform';
import { FRAGMENT_SHADER, SCENE_META, VERTEX_SHADER } from './shaders';

interface LivingMusicOverlayProps {
  open: boolean;
  track: MusicTrack;
  config: LivingMusicConfig;
  ecoMode: boolean;
  onlineLyrics: boolean;
  onUpdateConfig: (next: LivingMusicConfig) => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

interface LrcLine {
  timeSec: number;
  text: string;
}

function parseLrc(raw?: string): LrcLine[] {
  if (!raw) return [];
  const timed: LrcLine[] = [];
  const plain: LrcLine[] = [];
  const tagRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const row of raw.split(/\r?\n/)) {
    const trimmed = row.trim();
    if (!trimmed) continue;
    const matches = Array.from(trimmed.matchAll(tagRegex));
    if (matches.length > 0) {
      const text = trimmed.replace(tagRegex, '').trim();
      if (!text) continue;
      for (const m of matches) {
        const min = parseInt(m[1], 10);
        const sec = parseInt(m[2], 10);
        const fracRaw = m[3] || '0';
        const frac = parseInt(fracRaw, 10) / Math.pow(10, fracRaw.length);
        timed.push({ timeSec: min * 60 + sec + frac, text });
      }
    } else if (!/^\[[a-z]{2,}:.*\]$/i.test(trimmed)) {
      plain.push({ timeSec: -1, text: trimmed });
    }
  }

  if (timed.length > 0) {
    timed.sort((a, b) => a.timeSec - b.timeSec);
    return timed;
  }
  return plain;
}

const GARGANTUA_PRESETS: Array<[number, number]> = [
  [0, 0],
  [0.45, 0.25],
  [-0.45, -0.25],
  [0.2, 0.85],
  [-0.2, -0.85],
  [0.6, 1.4],
  [-0.55, 2.1],
  [0.12, -1.55],
];

export const LivingMusicOverlay: React.FC<LivingMusicOverlayProps> = ({
  open,
  track,
  config,
  ecoMode,
  onlineLyrics,
  onUpdateConfig,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onClose,
  onToast,
}) => {
  const api = useMemo(() => getPlatformAPI(), []);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hudOpen, setHudOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [customLrc, setCustomLrc] = useState<string | null>(null);
  const [camPresetIdx, setCamPresetIdx] = useState(0);
  const [camOffset, setCamOffset] = useState<[number, number]>([0, 0]);
  const [plainScroll, setPlainScroll] = useState(0);

  // Smooth 100ms real-time playback clock (drift-free: avoids backwards snapping between SMTC polls)
  const [livePosSec, setLivePosSec] = useState(track.positionSec);
  const syncAnchorRef = useRef({
    trackId: track.id,
    isPlaying: track.isPlaying,
    pos: track.positionSec,
    atMs: Date.now(),
  });

  useEffect(() => {
    const nowMs = Date.now();
    const prev = syncAnchorRef.current;
    const currentEstimated = prev.isPlaying
      ? prev.pos + (nowMs - prev.atMs) / 1000
      : prev.pos;
    const trackChanged = prev.trackId !== track.id;
    const playStateChanged = prev.isPlaying !== track.isPlaying;
    const driftSec = Math.abs(track.positionSec - currentEstimated);

    // Only re-anchor when track/play-state changed OR real drift/seek (> 0.9s) occurred
    if (trackChanged || playStateChanged || !track.isPlaying || driftSec > 0.9) {
      syncAnchorRef.current = {
        trackId: track.id,
        isPlaying: track.isPlaying,
        pos: track.positionSec,
        atMs: nowMs,
      };
      setLivePosSec(track.positionSec);
    }
  }, [track.positionSec, track.id, track.isPlaying]);

  useEffect(() => {
    if (!open || !track.isPlaying) return;
    const id = setInterval(() => {
      const elapsed = (Date.now() - syncAnchorRef.current.atMs) / 1000;
      const next = syncAnchorRef.current.pos + elapsed;
      setLivePosSec(track.durationSec > 0 ? Math.min(track.durationSec, next) : next);
    }, 100);
    return () => clearInterval(id);
  }, [open, track.isPlaying, track.durationSec]);

  // Reset file lyrics when track changes
  useEffect(() => {
    setCustomLrc(null);
    setPlainScroll(0);
    if (config.autoByTrack) {
      let hash = 0;
      for (let i = 0; i < track.title.length; i++) hash = (hash * 31 + track.title.charCodeAt(i)) | 0;
      const mapped = (Math.abs(hash) % 7) + 1;
      if (mapped !== config.scene) {
        onUpdateConfig({ ...config, scene: mapped });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track.id]);

  // Fetch online synced lyrics (LRCLIB + NetEase with exact duration matching) when enabled and track has no local lrc
  useEffect(() => {
    if (!open || !config.showLyrics || !onlineLyrics || customLrc || track.lrc) return;
    let cancelled = false;
    api.fetchLyrics(track.title, track.artist, track.durationSec).then((res) => {
      if (!cancelled && res) {
        setCustomLrc(res.syncedLyrics || res.plainLyrics || null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, config.showLyrics, onlineLyrics, customLrc, track.title, track.artist, track.durationSec, track.lrc, api]);

  // Slideshow timer (T key: 30s, 60s, 180s, off)
  useEffect(() => {
    if (!open || config.slideshowSec === 0) return;
    const id = setInterval(() => {
      onUpdateConfig({ ...config, scene: (config.scene % 7) + 1 });
    }, config.slideshowSec * 1000);
    return () => clearInterval(id);
  }, [open, config, onUpdateConfig]);

  // WebGL Renderer
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: true });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };

    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERTEX_SHADER));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const posLoc = gl.getAttribLocation(prog, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uScene = gl.getUniformLocation(prog, 'u_scene');
    const uBass = gl.getUniformLocation(prog, 'u_bass');
    const uMid = gl.getUniformLocation(prog, 'u_mid');
    const uHigh = gl.getUniformLocation(prog, 'u_high');
    const uBands = gl.getUniformLocation(prog, 'u_bands');
    const uCam = gl.getUniformLocation(prog, 'u_cam');

    const resize = () => {
      const dpr =
        ecoMode || config.quality === 'low'
          ? 0.75
          : config.quality === 'high'
          ? Math.min(2, window.devicePixelRatio || 1)
          : 1;
      const targetH = ecoMode ? Math.min(720, Math.floor(window.innerHeight * dpr)) : Math.floor(window.innerHeight * dpr);
      const ratio = window.innerWidth / Math.max(1, window.innerHeight);
      canvas.width = Math.floor(targetH * ratio);
      canvas.height = targetH;
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastDraw = 0;
    const bands = new Float32Array(20);

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      const minDelta = ecoMode ? 33 : 16;
      if (now - lastDraw < minDelta) return;
      lastDraw = now;

      const t = now * 0.001;
      const reactGain =
        config.reactivity === 'soft' ? 0.55 : config.reactivity === 'strong' ? 1.45 : 1.0;
      const active = track.isPlaying ? 1.0 : 0.22;

      for (let i = 0; i < 20; i++) {
        const freq = 0.9 + i * 0.23;
        const beat = Math.pow(0.5 + 0.5 * Math.sin(t * 2.8 + i * 0.4), 2.0);
        const harmonic = 0.5 + 0.5 * Math.cos(t * freq * 1.4 - i * 0.6);
        bands[i] = Math.min(1.0, (beat * 0.65 + harmonic * 0.35) * active * reactGain);
      }

      const bass = (bands[0] + bands[1] + bands[2]) / 3;
      const mid = (bands[7] + bands[8] + bands[9]) / 3;
      const high = (bands[16] + bands[17] + bands[18]) / 3;

      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, t);
      gl.uniform1i(uScene, config.scene);
      gl.uniform1f(uBass, bass);
      gl.uniform1f(uMid, mid);
      gl.uniform1f(uHigh, high);
      gl.uniform1fv(uBands, bands);
      gl.uniform2f(uCam, camOffset[0], camOffset[1]);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };
    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [open, config.scene, config.quality, config.reactivity, ecoMode, track.isPlaying, camOffset]);

  const saveScreenshot = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const res = await api.saveSnapshot(dataUrl);
    onToast(res.ok ? `Đã lưu ảnh cảnh vào ${res.path}` : res.error || 'Không thể lưu ảnh');
  }, [api, onToast]);

  // Keyboard controls per Living Music spec
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        setHudOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        if (helpOpen) setHelpOpen(false);
        else if (hudOpen) setHudOpen(false);
        else onClose();
        return;
      }
      if (e.key >= '1' && e.key <= '7') {
        onUpdateConfig({ ...config, scene: Number(e.key), autoByTrack: false, slideshowSec: 0 });
        return;
      }
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'n') {
        onUpdateConfig({ ...config, scene: (config.scene % 7) + 1 });
        return;
      }
      if (e.key === 'ArrowLeft') {
        onUpdateConfig({ ...config, scene: ((config.scene + 5) % 7) + 1 });
        return;
      }
      if (e.key.toLowerCase() === 'a') {
        const next = !config.autoByTrack;
        onUpdateConfig({ ...config, autoByTrack: next, slideshowSec: 0 });
        onToast(next ? 'Đã bật chọn cảnh theo bài hát' : 'Đã tắt chọn cảnh theo bài hát');
        return;
      }
      if (e.key.toLowerCase() === 't') {
        const cycle: Array<0 | 30 | 60 | 180> = [30, 60, 180, 0];
        const next = cycle[(cycle.indexOf(config.slideshowSec) + 1) % cycle.length];
        onUpdateConfig({ ...config, slideshowSec: next });
        onToast(next === 0 ? 'Đã tắt trình chiếu cảnh' : `Chuyển cảnh mỗi ${next} giây`);
        return;
      }
      if (e.key.toLowerCase() === 'q') {
        const order: Array<'auto' | 'low' | 'high'> = ['auto', 'low', 'high'];
        const next = order[(order.indexOf(config.quality) + 1) % order.length];
        onUpdateConfig({ ...config, quality: next });
        onToast(`Chất lượng: ${next === 'auto' ? 'Tự động' : next === 'low' ? 'Nhẹ' : 'Cao'}`);
        return;
      }
      if (e.key.toLowerCase() === 'b') {
        const order: Array<'soft' | 'medium' | 'strong'> = ['soft', 'medium', 'strong'];
        const next = order[(order.indexOf(config.reactivity) + 1) % order.length];
        onUpdateConfig({ ...config, reactivity: next });
        onToast(`Phản ứng nhạc: ${next === 'soft' ? 'Dịu' : next === 'medium' ? 'Vừa' : 'Mạnh'}`);
        return;
      }
      if (e.key === 'F12') {
        e.preventDefault();
        saveScreenshot();
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        onTogglePlay();
        return;
      }
      if (e.key.toLowerCase() === 'j') {
        onPrev();
        return;
      }
      if (e.key.toLowerCase() === 'k') {
        onNext();
        return;
      }
      if (e.key === 'PageUp') {
        e.preventDefault();
        onSeek(Math.max(0, track.positionSec - 10));
        setPlainScroll((s) => Math.max(0, s - 3));
        return;
      }
      if (e.key === 'PageDown') {
        e.preventDefault();
        onSeek(Math.min(track.durationSec, track.positionSec + 10));
        setPlainScroll((s) => s + 3);
        return;
      }
      if (e.key.toLowerCase() === 'l') {
        onUpdateConfig({ ...config, showLyrics: !config.showLyrics });
        return;
      }
      if (e.key === '+' || e.key === '=') {
        onUpdateConfig({
          ...config,
          lyricsOffsetMs: Math.min(5000, config.lyricsOffsetMs + 100),
        });
        return;
      }
      if (e.key === '-') {
        onUpdateConfig({
          ...config,
          lyricsOffsetMs: Math.max(-5000, config.lyricsOffsetMs - 100),
        });
        return;
      }
      if (e.key.toLowerCase() === 'r') {
        onUpdateConfig({ ...config, lyricsOffsetMs: 0 });
        onToast('Đã đặt lại độ trễ lời về 0ms');
        return;
      }
      if (e.key.toLowerCase() === 'h') {
        setHelpOpen((v) => !v);
        return;
      }
      // Gargantua camera controls
      if (config.scene === 4) {
        if (e.key === 'ArrowUp') setCamOffset(([t, y]) => [Math.min(1, t + 0.12), y]);
        if (e.key === 'ArrowDown') setCamOffset(([t, y]) => [Math.max(-1, t - 0.12), y]);
        if (e.key === '[') setCamOffset(([t, y]) => [t, y - 0.18]);
        if (e.key === ']') setCamOffset(([t, y]) => [t, y + 0.18]);
        if (e.key === '0') setCamOffset([0, 0]);
        if (e.key.toLowerCase() === 'v') {
          const nextIdx = (camPresetIdx + 1) % GARGANTUA_PRESETS.length;
          setCamPresetIdx(nextIdx);
          setCamOffset(GARGANTUA_PRESETS[nextIdx]);
        }
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    open,
    hudOpen,
    helpOpen,
    config,
    camPresetIdx,
    track.positionSec,
    track.durationSec,
    onClose,
    onNext,
    onPrev,
    onSeek,
    onToast,
    onTogglePlay,
    onUpdateConfig,
    saveScreenshot,
  ]);

  // Drag & drop .lrc / .txt lyrics
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      onToast('Tệp lời bài hát vượt quá giới hạn 512 KB');
      return;
    }
    const text = await file.text();
    setCustomLrc(text);
    onUpdateConfig({ ...config, showLyrics: true });
    onToast(`Đã nạp lời bài hát từ ${file.name}`);
  };

  const lrcLines = useMemo(() => parseLrc(customLrc ?? track.lrc), [customLrc, track.lrc]);
  const hasTimestamps = lrcLines.some((l) => l.timeSec >= 0);
  const currentTime = livePosSec + config.lyricsOffsetMs / 1000;

  // Precompute weighted timeline checkpoints for plainLyrics (no LRC timestamps) so lyrics still scroll smoothly in real time
  const plainCheckpoints = useMemo(() => {
    if (hasTimestamps || lrcLines.length === 0) return [];
    const weights = lrcLines.map((l) => Math.max(8, l.text.length));
    const total = weights.reduce((a, b) => a + b, 0);
    const out: number[] = [];
    let acc = 0;
    for (const w of weights) {
      out.push(acc / total);
      acc += w;
    }
    return out;
  }, [hasTimestamps, lrcLines]);

  const activeLineIdx = useMemo(() => {
    if (lrcLines.length === 0) return 0;
    if (hasTimestamps) {
      let idx = 0;
      for (let i = 0; i < lrcLines.length; i++) {
        if (lrcLines[i].timeSec <= currentTime) idx = i;
        else break;
      }
      return idx;
    }
    // Plain lyrics without timestamps: auto-pace proportionally across the song's active vocal window (5% -> 95%)
    if (track.durationSec > 0 && plainCheckpoints.length > 0) {
      const introSec = Math.min(12, track.durationSec * 0.05);
      const activeSpan = Math.max(1, track.durationSec - introSec - Math.min(10, track.durationSec * 0.05));
      const ratio = Math.max(0, Math.min(0.9999, (currentTime - introSec) / activeSpan));
      let idx = 0;
      for (let i = 0; i < plainCheckpoints.length; i++) {
        if (plainCheckpoints[i] <= ratio) idx = i;
        else break;
      }
      return Math.max(0, Math.min(lrcLines.length - 1, idx + plainScroll));
    }
    return Math.max(0, Math.min(lrcLines.length - 1, plainScroll));
  }, [hasTimestamps, lrcLines, currentTime, plainScroll, track.durationSec, plainCheckpoints]);

  if (!open) return null;

  const activeScene = SCENE_META.find((s) => s.id === config.scene) || SCENE_META[6];

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      onDoubleClick={() => {
        if (!hudOpen && !helpOpen) onClose();
      }}
      className="fixed inset-0 z-[100] bg-black text-white select-none"
    >
      <canvas ref={canvasRef} className="h-full w-full block" />

      {/* Synchronized Floating Lyrics */}
      {config.showLyrics && lrcLines.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 flex flex-col items-center gap-2 px-8 text-center">
          {[-1, 0, 1].map((offset) => {
            const line = lrcLines[activeLineIdx + offset];
            if (!line) return null;
            return (
              <div
                key={offset}
                className={`max-w-3xl transition-all duration-500 ${
                  offset === 0
                    ? 'text-[26px] font-bold text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)]'
                    : 'text-[16px] font-medium text-white/45'
                }`}
              >
                {line.text}
              </div>
            );
          })}
        </div>
      )}

      {/* Subtle Bottom-Right HUD Toggle Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setHudOpen((v) => !v);
        }}
        title="Bảng điều khiển Living Music (Tab)"
        className="fixed bottom-5 right-5 z-20 flex h-11 w-11 items-center justify-center rounded-2xl bg-black/40 text-white/85 ring-1 ring-white/25 backdrop-blur-xl transition hover:scale-105 hover:bg-black/65 hover:text-white"
      >
        <LayoutGrid className="h-5 w-5" />
      </button>

      {/* HUD Control Drawer (Tab) */}
      {hudOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="liquid-glass-strong fixed bottom-6 left-1/2 z-30 flex w-[min(860px,94vw)] -translate-x-1/2 flex-col gap-4 rounded-3xl p-5 shadow-2xl"
        >
          {/* Top Row: Scene & Track Info */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl shadow-lg"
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
                  <Music2 className="h-6 w-6 text-white" />
                )}
              </div>
              <div>
                <div className="text-[15px] font-bold">{track.title}</div>
                <div className="text-[12px] text-white/70">
                  {track.artist} · Cảnh {activeScene.id}: {activeScene.name}
                  {lrcLines.length > 0 && (
                    <span className="ml-2 rounded bg-white/12 px-1.5 py-0.5 text-[10px]">
                      {hasTimestamps ? 'LRC đồng bộ' : 'Lời tự chạy theo tiến độ'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={onPrev}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20"
                title="Bài trước (J)"
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                onClick={onTogglePlay}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-900 shadow-lg hover:scale-105"
                title="Phát / Tạm dừng (Space)"
              >
                {track.isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <button
                onClick={onNext}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20"
                title="Bài sau (K)"
              >
                <SkipForward className="h-4 w-4" />
              </button>
              <button
                onClick={saveScreenshot}
                className="flex h-9 items-center gap-1.5 rounded-xl bg-white/12 px-3 text-[12px] font-semibold hover:bg-white/22"
                title="Lưu ảnh nền PNG (F12)"
              >
                <Camera className="h-4 w-4 text-emerald-300" /> F12
              </button>
              <button
                onClick={() => setHelpOpen((v) => !v)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20"
                title="Gợi ý phím (H)"
              >
                <HelpCircle className="h-4 w-4" />
              </button>
              <button
                onClick={onClose}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/35 hover:bg-rose-500/60"
                title="Thoát Living Music (Esc)"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 7 Scenes Selector */}
          <div className="grid grid-cols-7 gap-1.5">
            {SCENE_META.map((s) => (
              <button
                key={s.id}
                onClick={() =>
                  onUpdateConfig({ ...config, scene: s.id, autoByTrack: false, slideshowSec: 0 })
                }
                className={`flex flex-col items-center gap-0.5 rounded-2xl px-2 py-2 text-center transition ${
                  config.scene === s.id
                    ? 'bg-white text-slate-900 shadow-lg'
                    : 'bg-white/10 text-white/85 hover:bg-white/20'
                }`}
              >
                <span className="font-mono text-[10px] opacity-70">{s.id}</span>
                <span className="truncate w-full text-[11.5px] font-bold">{s.name}</span>
              </button>
            ))}
          </div>

          {/* Quick Options */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-white/80">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => onUpdateConfig({ ...config, autoByTrack: !config.autoByTrack })}
                className={`rounded-xl px-2.5 py-1 ${
                  config.autoByTrack ? 'bg-emerald-400/30 text-emerald-100' : 'bg-white/10'
                }`}
              >
                <Sparkles className="mr-1 inline h-3 w-3" />
                Theo bài (A)
              </button>
              <button
                onClick={() => {
                  const cycle: Array<0 | 30 | 60 | 180> = [30, 60, 180, 0];
                  const next = cycle[(cycle.indexOf(config.slideshowSec) + 1) % cycle.length];
                  onUpdateConfig({ ...config, slideshowSec: next });
                }}
                className="rounded-xl bg-white/10 px-2.5 py-1 hover:bg-white/20"
              >
                Trình chiếu (T): {config.slideshowSec === 0 ? 'Tắt' : `${config.slideshowSec}s`}
              </button>
              <button
                onClick={() => {
                  const order: Array<'soft' | 'medium' | 'strong'> = ['soft', 'medium', 'strong'];
                  const next = order[(order.indexOf(config.reactivity) + 1) % order.length];
                  onUpdateConfig({ ...config, reactivity: next });
                }}
                className="rounded-xl bg-white/10 px-2.5 py-1 hover:bg-white/20"
              >
                Phản ứng (B):{' '}
                {config.reactivity === 'soft' ? 'Dịu' : config.reactivity === 'medium' ? 'Vừa' : 'Mạnh'}
              </button>
              <button
                onClick={() => onUpdateConfig({ ...config, showLyrics: !config.showLyrics })}
                className={`rounded-xl px-2.5 py-1 ${
                  config.showLyrics ? 'bg-sky-400/30 text-sky-100' : 'bg-white/10'
                }`}
              >
                Lời bài hát (L)
              </button>
            </div>
            <span className="text-white/55">
              Kéo thả tệp .lrc/.txt vào màn hình · Offset {config.lyricsOffsetMs}ms (+/−/R)
            </span>
          </div>
        </div>
      )}

      {/* Help Overlay (H) */}
      {helpOpen && (
        <div
          onClick={() => setHelpOpen(false)}
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-sm"
        >
          <div className="liquid-glass-strong max-w-lg rounded-3xl p-6 text-[12.5px] leading-relaxed">
            <h3 className="mb-3 text-[16px] font-bold text-emerald-200">Phím tắt Living Music</h3>
            <ul className="space-y-1.5 text-white/85">
              <li><b>Tab</b>: Mở / đóng bảng điều khiển</li>
              <li><b>1 – 7</b>, <b>← / → / N</b>: Chọn hoặc chuyển đổi 7 cảnh WebGL</li>
              <li><b>A</b> / <b>T</b>: Cảnh theo bài hát / Trình chiếu (30s, 1p, 3p)</li>
              <li><b>Q</b> / <b>B</b>: Chất lượng đồ họa / Mức phản ứng nhạc</li>
              <li><b>F12</b>: Lưu ảnh nền PNG sạch vào Pictures/GlassWidgets</li>
              <li><b>Space, J, K, PgUp, PgDn</b>: Phát/tạm dừng, chuyển bài, tua ±10s</li>
              <li><b>L, +, −, R</b>: Bật/tắt lời, chỉnh độ trễ ±100ms, đặt lại</li>
              <li><b>↑ ↓ [ ] 0 V</b>: Điều khiển 8 góc máy trong cảnh Gargantua (4)</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
