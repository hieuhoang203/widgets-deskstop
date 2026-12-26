import React, { useRef, useState } from 'react';
import { EyeOff, GripHorizontal, Maximize2 } from 'lucide-react';
import type { SnapGuide, WidgetPosition } from '../types';

export interface SnapRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface GlassPanelProps {
  id: string;
  label: string;
  children: React.ReactNode;
  className?: string;
  position: WidgetPosition;
  locked: boolean;
  editMode: boolean;
  snapToGrid: boolean;
  scale?: number;
  width: number;
  height?: number;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  resizableHeight?: boolean;
  otherRects?: SnapRect[];
  onMove: (pos: WidgetPosition) => void;
  onHide?: () => void;
  onGuidesChange?: (guides: SnapGuide[]) => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  zIndex?: number;
  onFocus?: () => void;
  onInteractiveEnter?: () => void;
  onInteractiveLeave?: () => void;
}

const SNAP_THRESHOLD = 10;
const GRID_SIZE = 16;

export const GlassPanel: React.FC<GlassPanelProps> = ({
  id,
  label,
  children,
  className = '',
  position,
  locked,
  editMode,
  snapToGrid,
  scale = 1,
  width,
  height,
  minWidth = 240,
  maxWidth = 1280,
  minHeight = 260,
  maxHeight = 760,
  resizableHeight = false,
  otherRects = [],
  onMove,
  onHide,
  onGuidesChange,
  onContextMenu,
  zIndex = 10,
  onFocus,
  onInteractiveEnter,
  onInteractiveLeave,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [resizing, setResizing] = useState(false);
  const [hovered, setHovered] = useState(false);

  const startDrag = (e: React.MouseEvent<HTMLDivElement>) => {
    onFocus?.();
    if ((locked && !editMode) || e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (
      !editMode &&
      target.closest('button, input, textarea, select, a, [data-no-drag="true"]')
    ) {
      return;
    }
    if (target.closest('[data-resize-handle="true"]') || target.closest('[data-edit-btn="true"]')) {
      return;
    }

    const rect = panelRef.current?.getBoundingClientRect();
    if (!rect) return;

    e.preventDefault();
    setDragging(true);
    const startMouseX = e.clientX;
    const startMouseY = e.clientY;
    const startX = rect.left;
    const startY = rect.top;
    const myW = rect.width;
    const myH = rect.height;

    const handleMove = (ev: MouseEvent) => {
      let nextX = Math.max(8, Math.min(window.innerWidth - myW - 8, startX + (ev.clientX - startMouseX)));
      let nextY = Math.max(8, Math.min(window.innerHeight - myH - 8, startY + (ev.clientY - startMouseY)));

      const guides: SnapGuide[] = [];

      // 1. Snap to screen center X / Y
      const screenCenterX = window.innerWidth / 2;
      const screenCenterY = window.innerHeight / 2;
      if (Math.abs(nextX + myW / 2 - screenCenterX) < SNAP_THRESHOLD + 4) {
        nextX = screenCenterX - myW / 2;
        guides.push({ orientation: 'v', pos: screenCenterX, label: 'Giữa ngang' });
      }
      if (Math.abs(nextY + myH / 2 - screenCenterY) < SNAP_THRESHOLD) {
        nextY = screenCenterY - myH / 2;
        guides.push({ orientation: 'h', pos: screenCenterY, label: 'Giữa dọc' });
      }

      // 2. Snap to edges of other widgets
      for (const other of otherRects) {
        if (other.id === id) continue;
        // Left-to-left or Right-to-right
        if (Math.abs(nextX - other.x) < SNAP_THRESHOLD) {
          nextX = other.x;
          guides.push({ orientation: 'v', pos: other.x });
        } else if (Math.abs(nextX + myW - (other.x + other.width)) < SNAP_THRESHOLD) {
          nextX = other.x + other.width - myW;
          guides.push({ orientation: 'v', pos: other.x + other.width });
        }
        // Top-to-top or Bottom-to-bottom
        if (Math.abs(nextY - other.y) < SNAP_THRESHOLD) {
          nextY = other.y;
          guides.push({ orientation: 'h', pos: other.y });
        } else if (Math.abs(nextY + myH - (other.y + other.height)) < SNAP_THRESHOLD) {
          nextY = other.y + other.height - myH;
          guides.push({ orientation: 'h', pos: other.y + other.height });
        }
      }

      // 3. Optional 16px grid snap when no strong guide matched
      if (snapToGrid && editMode && guides.length === 0) {
        nextX = Math.round(nextX / GRID_SIZE) * GRID_SIZE;
        nextY = Math.round(nextY / GRID_SIZE) * GRID_SIZE;
      }

      onGuidesChange?.(guides);
      onMove({
        ...position,
        x: Math.round(nextX),
        y: Math.round(nextY),
        width,
        height,
      });
    };

    const handleUp = () => {
      setDragging(false);
      onGuidesChange?.([]);
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
  };

  const startResize = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    setResizing(true);
    const startMouseX = e.clientX;
    const startMouseY = e.clientY;
    const startW = width;
    const startH = height || panelRef.current?.getBoundingClientRect().height || 360;

    const onMouseMove = (ev: MouseEvent) => {
      let nextW = Math.max(minWidth, Math.min(maxWidth, startW + (ev.clientX - startMouseX)));
      let nextH = resizableHeight
        ? Math.max(minHeight, Math.min(maxHeight, startH + (ev.clientY - startMouseY)))
        : height;

      if (snapToGrid) {
        nextW = Math.round(nextW / GRID_SIZE) * GRID_SIZE;
        if (nextH !== undefined) nextH = Math.round(nextH / GRID_SIZE) * GRID_SIZE;
      }

      onMove({
        ...position,
        width: Math.round(nextW),
        height: nextH !== undefined ? Math.round(nextH) : undefined,
      });
    };

    const onMouseUp = () => {
      setResizing(false);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const effectiveScale = dragging
    ? scale * 1.012
    : hovered && !editMode && !resizing
    ? scale * 1.008
    : scale;

  return (
    <div
      ref={panelRef}
      data-widget-id={id}
      data-interactive-surface="true"
      onMouseDown={startDrag}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onContextMenu={onContextMenu}
      style={{
        left: position.x,
        top: position.y,
        width,
        height: resizableHeight && height ? height : undefined,
        zIndex: dragging || resizing ? 65 : hovered ? zIndex + 5 : zIndex,
        transform: `scale(${effectiveScale})`,
        transformOrigin: 'center center',
      }}
      className={`liquid-glass fixed rounded-[26px] ${
        editMode
          ? 'cursor-move ring-2 ring-dashed ring-emerald-300/80'
          : dragging
          ? 'cursor-grabbing ring-1 ring-white/40'
          : hovered
          ? 'border-white/40'
          : locked
          ? 'cursor-default'
          : 'cursor-grab'
      } ${className}`}
    >

      {/* Layout Edit Mode Overlay Header & Resize Handle */}
      {editMode && (
        <>
          <div className="absolute -top-8 left-3 right-3 z-30 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 rounded-full bg-slate-900/85 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200 ring-1 ring-emerald-300/50 backdrop-blur-md">
              <GripHorizontal className="h-3 w-3" />
              <span>{label}</span>
              <span className="font-mono text-[10px] text-white/60">
                {Math.round(position.x)},{Math.round(position.y)} · {Math.round(width)}px
                {resizableHeight && height ? `×${Math.round(height)}` : ''}
              </span>
            </div>
            {onHide && (
              <button
                data-edit-btn="true"
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onHide();
                }}
                title="Ẩn widget này"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/85 text-white/80 ring-1 ring-white/25 hover:bg-rose-500 hover:text-white"
              >
                <EyeOff className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Bottom-right resize grip */}
          <div
            data-resize-handle="true"
            onMouseDown={startResize}
            title="Kéo để đổi kích thước widget"
            className="absolute -bottom-1.5 -right-1.5 z-40 flex h-7 w-7 cursor-nwse-resize items-center justify-center rounded-full bg-emerald-300 text-slate-900 shadow-lg ring-2 ring-slate-900/60 transition hover:scale-110"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </div>
        </>
      )}

      <div className={`relative z-10 h-full w-full ${editMode ? 'pointer-events-none select-none' : ''}`}>
        {children}
      </div>
    </div>
  );
};
