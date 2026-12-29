import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatBytes, isSafeImageUrl } from '../lib/imageCompress';

export interface LightboxItem {
  id: string;
  url: string;
  file_name: string;
  attachment_type: string;
  size_bytes?: number;
}

interface LightboxModalProps {
  items: LightboxItem[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex: (index: number) => void;
  onDelete?: (item: LightboxItem) => void;
}

export const LightboxModal: React.FC<LightboxModalProps> = ({
  items,
  activeIndex,
  onClose,
  onChangeIndex,
  onDelete,
}) => {
  const [zoom, setZoom] = useState(1);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isOpen = activeIndex !== null && Boolean(items[activeIndex]);

  useEffect(() => {
    setZoom(1);
    setConfirmDelete(false);
  }, [activeIndex, items.length]);

  useEffect(() => {
    if (activeIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' && items.length > 1) {
        onChangeIndex((activeIndex + 1) % items.length);
      } else if (e.key === 'ArrowLeft' && items.length > 1) {
        onChangeIndex((activeIndex - 1 + items.length) % items.length);
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))));
      } else if (e.key === '-') {
        setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeIndex, items.length, onChangeIndex, onClose]);

  if (!isOpen || activeIndex === null) return null;
  const item = items[activeIndex];
  const safeUrl = isSafeImageUrl(item.url) ? item.url : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau ${item.file_name}`}
      className="fixed inset-0 z-[90] bg-slate-950/94 backdrop-blur-sm flex flex-col"
      onClick={onClose}
    >
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 text-slate-100 border-b border-white/10 pt-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold truncate">{item.file_name}</div>
          <div className="text-xs text-slate-300">
            <span className="font-medium text-sky-300">{item.attachment_type}</span>
            {item.size_bytes ? ` · ${formatBytes(item.size_bytes)}` : ''}
            {items.length > 1 ? ` · ${activeIndex + 1} / ${items.length}` : ''}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
            disabled={zoom <= 1}
            aria-label="Perkecil"
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="min-w-[44px] text-center font-mono text-xs tabular-nums text-slate-200">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
            disabled={zoom >= 3}
            aria-label="Perbesar"
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          {zoom > 1 && (
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label="Reset zoom"
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          {onDelete &&
            (confirmDelete ? (
              <div className="flex items-center gap-1 ml-1">
                <button
                  type="button"
                  onClick={() => {
                    onDelete(item);
                    setConfirmDelete(false);
                  }}
                  className="min-h-[38px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Ya, Hapus
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[38px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white cursor-pointer"
                >
                  Batal
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Hapus gambar"
                className="min-h-[38px] min-w-[38px] ml-1 inline-flex items-center justify-center rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-200 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            ))}

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau"
            className="min-h-[38px] min-w-[38px] ml-1 inline-flex items-center justify-center rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Image Canvas */}
      <div
        className="flex-1 relative flex items-center justify-center p-4 sm:p-8 overflow-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {items.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((activeIndex - 1 + items.length) % items.length)}
            aria-label="Gambar sebelumnya"
            className="fixed left-3 sm:left-5 top-1/2 -translate-y-1/2 z-10 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-slate-900/80 hover:bg-slate-800 border border-white/15 text-white cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        {safeUrl ? (
          <img
            src={safeUrl}
            alt={item.file_name}
            referrerPolicy="no-referrer"
            onDoubleClick={() => setZoom((z) => (z > 1 ? 1 : 2))}
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: 'center center',
            }}
            className="max-h-full max-w-full object-contain rounded-lg select-none transition-transform duration-150 bg-white/5"
          />
        ) : (
          <div className="text-sm text-slate-300">Gambar tidak dapat ditampilkan.</div>
        )}

        {items.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((activeIndex + 1) % items.length)}
            aria-label="Gambar berikutnya"
            className="fixed right-3 sm:right-5 top-1/2 -translate-y-1/2 z-10 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-slate-900/80 hover:bg-slate-800 border border-white/15 text-white cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
};
