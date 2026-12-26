import React, { useEffect, useRef } from 'react';
import type { WallpaperMode } from '../types';

interface LiveWallpaperProps {
  mode: WallpaperMode;
  ecoMode: boolean;
}

export const LiveWallpaper: React.FC<LiveWallpaperProps> = ({ mode, ecoMode }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (mode === 'transparent') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const stars = Array.from({ length: 120 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.78,
      r: 0.7 + Math.random() * 1.9,
      phase: Math.random() * Math.PI * 2,
      speed: 0.4 + Math.random() * 1.4,
    }));

    const shootingStars: Array<{ x: number; y: number; vx: number; vy: number; life: number }> = [];
    let lastFrame = 0;

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      const minDelta = ecoMode ? 50 : 16;
      if (now - lastFrame < minDelta) return;
      lastFrame = now;

      const t = now * 0.001;

      // Sky gradient per wallpaper mode
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      if (mode === 'aurora-live') {
        sky.addColorStop(0, '#167d6a');
        sky.addColorStop(0.35, '#2bb895');
        sky.addColorStop(0.68, '#4dd7ae');
        sky.addColorStop(1, '#1a7f70');
      } else if (mode === 'ocean-stars') {
        sky.addColorStop(0, '#071b2e');
        sky.addColorStop(0.45, '#0e3c5c');
        sky.addColorStop(0.8, '#176678');
        sky.addColorStop(1, '#0b2c3d');
      } else {
        sky.addColorStop(0, '#140c2e');
        sky.addColorStop(0.45, '#2b1954');
        sky.addColorStop(0.8, '#4f2366');
        sky.addColorStop(1, '#1c1038');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Flowing Aurora / Nebula ribbons
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 3; i++) {
        const yBase = height * (0.24 + i * 0.14);
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let x = 0; x <= width; x += 28) {
          const wave =
            Math.sin(x * 0.0032 + t * (0.45 + i * 0.14) + i * 2.1) * 48 +
            Math.cos(x * 0.007 - t * 0.35 + i) * 24;
          ctx.lineTo(x, yBase + wave);
        }
        ctx.lineTo(width, height);
        ctx.closePath();

        const grad = ctx.createLinearGradient(0, yBase - 80, 0, yBase + 180);
        if (mode === 'aurora-live') {
          grad.addColorStop(0, i === 1 ? 'rgba(130, 255, 214, 0.28)' : 'rgba(92, 242, 224, 0.22)');
          grad.addColorStop(1, 'rgba(30, 180, 150, 0)');
        } else if (mode === 'ocean-stars') {
          grad.addColorStop(0, i === 1 ? 'rgba(86, 226, 255, 0.24)' : 'rgba(64, 165, 255, 0.18)');
          grad.addColorStop(1, 'rgba(10, 60, 100, 0)');
        } else {
          grad.addColorStop(0, i === 1 ? 'rgba(232, 121, 249, 0.26)' : 'rgba(129, 140, 248, 0.22)');
          grad.addColorStop(1, 'rgba(40, 16, 80, 0)');
        }
        ctx.fillStyle = grad;
        ctx.fill();
      }
      ctx.restore();

      // Twinkling stars & diamond sparkles
      for (const s of stars) {
        const alpha = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
        const sx = s.x * width;
        const sy = s.y * height;
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();

        if (s.r > 2.1) {
          ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.55).toFixed(2)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sx - 5, sy);
          ctx.lineTo(sx + 5, sy);
          ctx.moveTo(sx, sy - 5);
          ctx.lineTo(sx, sy + 5);
          ctx.stroke();
        }
      }

      // Occasional shooting star
      if (!ecoMode && Math.random() < 0.007 && shootingStars.length < 2) {
        shootingStars.push({
          x: Math.random() * width * 0.7 + width * 0.15,
          y: Math.random() * height * 0.3,
          vx: 11 + Math.random() * 6,
          vy: 4 + Math.random() * 3,
          life: 1,
        });
      }
      for (let i = shootingStars.length - 1; i >= 0; i--) {
        const st = shootingStars[i];
        st.x += st.vx;
        st.y += st.vy;
        st.life -= 0.025;
        if (st.life <= 0) {
          shootingStars.splice(i, 1);
          continue;
        }
        const g = ctx.createLinearGradient(st.x, st.y, st.x - st.vx * 8, st.y - st.vy * 8);
        g.addColorStop(0, `rgba(255,255,255,${st.life})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(st.x - st.vx * 8, st.y - st.vy * 8);
        ctx.stroke();
      }

      // Stylized serene twilight silhouette inspired by the reference artwork
      ctx.save();
      const sillColor =
        mode === 'aurora-live'
          ? 'rgba(13, 56, 52, 0.72)'
          : mode === 'ocean-stars'
          ? 'rgba(6, 22, 38, 0.78)'
          : 'rgba(18, 8, 36, 0.78)';
      ctx.fillStyle = sillColor;

      // Rolling hill & tree line on bottom right
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, height * 0.92);
      ctx.quadraticCurveTo(width * 0.25, height * 0.87, width * 0.55, height * 0.91);
      ctx.quadraticCurveTo(width * 0.82, height * 0.82, width, height * 0.86);
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();

      // Subtle nostalgic utility pole on the left
      const poleX = width * 0.085;
      const poleTop = height * 0.56;
      ctx.strokeStyle = 'rgba(10, 42, 40, 0.65)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(poleX, height);
      ctx.lineTo(poleX + 4, poleTop);
      ctx.stroke();

      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(poleX - 24, poleTop + 14);
      ctx.lineTo(poleX + 32, poleTop + 14);
      ctx.moveTo(poleX - 18, poleTop + 34);
      ctx.lineTo(poleX + 26, poleTop + 34);
      ctx.stroke();

      // Delicate power lines sweeping diagonally
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(10, 46, 44, 0.42)';
      ctx.beginPath();
      ctx.moveTo(poleX - 20, poleTop + 14);
      ctx.quadraticCurveTo(width * 0.14, height * 0.34, width * 0.24, 0);
      ctx.moveTo(poleX + 28, poleTop + 14);
      ctx.quadraticCurveTo(width * 0.19, height * 0.36, width * 0.31, 0);
      ctx.stroke();
      ctx.restore();
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, [mode, ecoMode]);

  if (mode === 'transparent') return null;

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 h-full w-full"
      style={{ zIndex: 0 }}
    />
  );
};
