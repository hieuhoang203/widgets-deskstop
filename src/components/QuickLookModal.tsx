import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, ExternalLink, FileText, X } from 'lucide-react';
import type { QuickLookData } from '../types';
import { formatBytes } from '../utils/search';

interface QuickLookModalProps {
  data: QuickLookData | null;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onOpen: (path: string) => void;
}

export const QuickLookModal: React.FC<QuickLookModalProps> = ({
  data,
  onClose,
  onPrev,
  onNext,
  onOpen,
}) => {
  useEffect(() => {
    if (!data) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [data, onClose, onPrev, onNext]);

  if (!data) return null;

  return createPortal(
    <div
      data-interactive-surface="true"
      data-capture-all="true"
      className="fixed inset-0 z-[96] flex items-center justify-center bg-black/55 p-6 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="liquid-glass-strong relative flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/12 px-5 py-3.5">
          <div className="min-w-0">
            <div className="truncate text-[14px] font-bold">{data.name}</div>
            <div className="truncate text-[11px] text-white/60">
              {formatBytes(data.size)} · Cập nhật{' '}
              {new Date(data.mtimeMs).toLocaleString('vi-VN')}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrev}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20"
              title="Mục trước (←)"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onNext}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20"
              title="Mục sau (→)"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpen(data.path)}
              className="flex h-8 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-[12px] font-semibold hover:bg-white/25"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Mở
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 hover:bg-rose-500/50"
              title="Đóng (Esc / Space)"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="glass-scroll flex-1 overflow-auto p-5">
          {data.kind === 'image' && data.dataUrl ? (
            <div className="flex items-center justify-center">
              <img
                src={data.dataUrl}
                alt={data.name}
                className="max-h-[60vh] rounded-xl object-contain shadow-2xl"
              />
            </div>
          ) : data.kind === 'text' ? (
            <pre className="whitespace-pre-wrap break-words rounded-2xl bg-black/30 p-4 font-mono text-[12px] leading-relaxed text-emerald-100/95 ring-1 ring-white/10">
              {data.content || '(Tệp trống)'}
            </pre>
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
                <FileText className="h-8 w-8 text-emerald-200" />
              </div>
              <div className="text-[15px] font-semibold">{data.name}</div>
              <div className="max-w-md break-all font-mono text-[11px] text-white/60">
                {data.path}
              </div>
              <div className="mt-1 flex gap-4 text-[12px] text-white/75">
                <span>Loại: {data.ext || 'Thư mục'}</span>
                <span>Dung lượng: {formatBytes(data.size)}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
