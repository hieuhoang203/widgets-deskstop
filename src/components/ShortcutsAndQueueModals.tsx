import React from 'react';
import { CheckCircle2, Clock, Keyboard, Layers, Trash2, X } from 'lucide-react';
import type { FileTask } from '../types';

export const ShortcutsModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  if (!open) return null;

  const shortcuts = [
    ['1, 2, 3, 4', 'Lọc Tất cả, Ứng dụng, Thư mục, Tệp'],
    ['H', 'Về Desktop (Home)'],
    ['Ctrl+F / F3', 'Mở tìm kiếm thông minh (hỗ trợ ext:, size:, -loại trừ, "cụm từ", *)'],
    ['Ctrl+Shift+F', 'Bật / tắt tìm đệ quy trong thư mục con'],
    ['Ctrl+B / Ctrl+D', 'Hiện thanh bên / Ghim tối đa 4 thư mục'],
    ['Ctrl+L', 'Nhập đường dẫn trực tiếp'],
    ['Space / Enter', 'Xem nhanh (Quick Look) / Mở mục'],
    ['F2 / Ctrl+Z / Ctrl+Y', 'Đổi tên (1 hoặc hàng loạt với {n}, {name}) · Hoàn tác 32 lượt'],
    ['Ctrl+Shift+N / T / D', 'Tạo thư mục mới / Tệp .txt / Nhân bản'],
    ['Ctrl+C / X / V / Shift+C', 'Sao chép, cắt, dán an toàn / Sao chép đường dẫn'],
    ['F4 / F8 / Ctrl+,', 'Tùy chọn Desktop / Hàng đợi tác vụ / Cài đặt'],
    ['Ctrl+Shift+2 / 5 / 6', 'Chuyển chế độ Lưới / Danh sách / Chi tiết'],
  ];

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/55 p-6 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="liquid-glass-strong flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/12 px-6 py-4">
          <div className="flex items-center gap-2">
            <Keyboard className="h-5 w-5 text-emerald-300" />
            <h2 className="text-[16px] font-bold">Phím tắt & Ví dụ tìm kiếm (F1)</h2>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-white/15">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="glass-scroll space-y-4 overflow-y-auto p-6 text-[12.5px]">
          <div className="grid grid-cols-1 gap-1.5">
            {shortcuts.map(([k, desc]) => (
              <div
                key={k}
                className="flex items-center justify-between gap-4 rounded-xl bg-black/20 px-3.5 py-2"
              >
                <kbd className="shrink-0 rounded-lg bg-white/15 px-2.5 py-0.5 font-mono text-[11.5px] font-semibold text-emerald-200">
                  {k}
                </kbd>
                <span className="text-right text-white/85">{desc}</span>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-emerald-500/12 p-4 ring-1 ring-emerald-300/25">
            <div className="mb-2 font-bold text-emerald-200">Ví dụ cú pháp tìm kiếm thông minh</div>
            <div className="space-y-1 font-mono text-[11.5px] text-white/85">
              <div>• <b>bao cao -nhap ext:pdf</b> → Tìm PDF chứa &ldquo;báo cáo&rdquo;, loại trừ &ldquo;nháp&rdquo;</div>
              <div>• <b>&quot;bao cao&quot; ext:pdf,docx</b> → Đúng cụm từ liên tiếp, đuôi PDF/DOCX</div>
              <div>• <b>size:&gt;=1mb size:&lt;10mb -ext:zip,rar</b> → Lọc theo dung lượng, bỏ file nén</div>
              <div>• <b>*.jpg</b> → Wildcard theo đuôi tệp kể cả khi đang ẩn đuôi</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const TaskQueueModal: React.FC<{
  open: boolean;
  tasks: FileTask[];
  onClear: () => void;
  onClose: () => void;
}> = ({ open, tasks, onClear, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/55 p-6 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="liquid-glass-strong flex max-h-[75vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/12 px-5 py-4">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-cyan-300" />
            <h2 className="text-[15px] font-bold">Tệp và hàng đợi (F8)</h2>
          </div>
          <div className="flex items-center gap-2">
            {tasks.length > 0 && (
              <button
                onClick={onClear}
                className="flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11.5px] hover:bg-white/20"
              >
                <Trash2 className="h-3.5 w-3.5" /> Dọn danh sách
              </button>
            )}
            <button onClick={onClose} className="rounded-lg p-1 hover:bg-white/15">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="glass-scroll flex-1 space-y-2 overflow-y-auto p-5 text-[12.5px]">
          {tasks.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-white/55">
              <Clock className="h-7 w-7 opacity-60" />
              <span>Chưa có tác vụ tệp nào trong phiên này</span>
            </div>
          ) : (
            tasks.map((t) => (
              <div
                key={t.id}
                className="flex flex-col gap-1.5 rounded-2xl bg-black/22 p-3.5 ring-1 ring-white/10"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{t.label}</span>
                  <span className="flex items-center gap-1 text-[11px] text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {t.status === 'done' ? 'Hoàn tất' : t.status === 'error' ? 'Lỗi' : `${t.progress}%`}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full rounded-full ${
                      t.status === 'error' ? 'bg-rose-400' : 'bg-emerald-300'
                    }`}
                    style={{ width: `${t.progress}%` }}
                  />
                </div>
                {t.detail && <div className="text-[11px] text-white/60">{t.detail}</div>}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
