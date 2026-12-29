import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ClipboardPaste, Trash2, Upload, ZoomIn } from 'lucide-react';
import { compressImageFile, formatBytes } from '../lib/imageCompress';
import { isNativeApp, pickNativePhoto } from '../lib/nativeBridge';
import {
  ATTACHMENT_TYPES,
  type AttachmentType,
  type PendingAttachmentDraft,
} from '../types';
import { LightboxModal } from './LightboxModal';

interface EvidenceUploaderProps {
  drafts: PendingAttachmentDraft[];
  onChange: React.Dispatch<React.SetStateAction<PendingAttachmentDraft[]>>;
  defaultType?: AttachmentType;
  listenGlobalPaste?: boolean;
  onError?: (message: string) => void;
  compact?: boolean;
}

export const EvidenceUploader: React.FC<EvidenceUploaderProps> = ({
  drafts,
  onChange,
  defaultType = 'Foto Masalah',
  listenGlobalPaste = false,
  onError,
  compact = false,
}) => {
  const [selectedType, setSelectedType] = useState<AttachmentType>(defaultType);
  const [isDragging, setIsDragging] = useState(false);
  const [processingCount, setProcessingCount] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSelectedType(defaultType);
  }, [defaultType]);

  const processFiles = useCallback(
    async (files: File[], overrideType?: AttachmentType) => {
      const imageFiles = files.filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) {
        onError?.('Hanya file gambar (JPG, PNG, WebP) yang didukung.');
        return;
      }

      setProcessingCount((c) => c + imageFiles.length);
      const added: PendingAttachmentDraft[] = [];
      for (const file of imageFiles) {
        try {
          const compressed = await compressImageFile(file);
          added.push({
            id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            file_name: compressed.file_name,
            mime_type: compressed.mime_type,
            size_bytes: compressed.size_bytes,
            original_size_bytes: compressed.original_size_bytes,
            attachment_type: overrideType || selectedType,
            blob: compressed.blob,
            preview_url: compressed.preview_url,
          });
        } catch (err) {
          onError?.(err instanceof Error ? err.message : 'Gagal memproses gambar.');
        } finally {
          setProcessingCount((c) => Math.max(0, c - 1));
        }
      }

      if (added.length > 0) {
        onChange((prev) => [...prev, ...added]);
      }
    },
    [onChange, onError, selectedType]
  );

  // Support Ctrl+V clipboard screenshot paste directly inside Quick Log modal
  useEffect(() => {
    if (!listenGlobalPaste) return;
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) {
            files.push(
              new File([f], `screenshot_wa_${Date.now()}.png`, { type: f.type })
            );
          }
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        void processFiles(files, 'Screenshot WA');
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [listenGlobalPaste, processFiles]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) void processFiles(files);
  };

  const handleRemove = (id: string) => {
    onChange((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateType = (id: string, nextType: AttachmentType) => {
    onChange((prev) =>
      prev.map((item) => (item.id === id ? { ...item, attachment_type: nextType } : item))
    );
  };

  return (
    <div className="space-y-3">
      {/* Label Type Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
          Jenis Lampiran Default
        </span>
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {ATTACHMENT_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setSelectedType(type)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                selectedType === type
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {/* Drop / Paste Zone + Camera Trigger */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-xl border border-dashed transition-colors ${
          isDragging
            ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
            : 'border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60'
        } ${compact ? 'p-3' : 'p-4'}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <ClipboardPaste className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Tarik gambar, pilih file, atau tekan Ctrl+V screenshot WA</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Otomatis diresize &amp; dikompresi (maks. 1280px, WebP/JPEG ~78%) sebelum diunggah.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const files = e.target.files ? Array.from(e.target.files) : [];
                if (files.length > 0) void processFiles(files, selectedType);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => {
                if (isNativeApp()) {
                  void pickNativePhoto('CAMERA').then((file) => {
                    if (file) void processFiles([file], selectedType);
                    else cameraInputRef.current?.click();
                  });
                } else {
                  cameraInputRef.current?.click();
                }
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>Kamera HP</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const files = e.target.files ? Array.from(e.target.files) : [];
                if (files.length > 0) void processFiles(files, selectedType);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => {
                if (isNativeApp()) {
                  void pickNativePhoto('PHOTOS').then((file) => {
                    if (file) void processFiles([file], selectedType);
                    else fileInputRef.current?.click();
                  });
                } else {
                  fileInputRef.current?.click();
                }
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>Pilih Gambar</span>
            </button>
          </div>
        </div>

        {processingCount > 0 && (
          <p className="mt-2.5 text-xs text-blue-700 dark:text-blue-400">
            Mengompresi {processingCount} gambar...
          </p>
        )}
      </div>

      {/* Preview Thumbnails */}
      {drafts.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {drafts.map((item, idx) => (
            <div
              key={item.id}
              className="flex items-start gap-2.5 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className="relative w-16 h-16 rounded-md overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 group cursor-pointer"
                aria-label={`Perbesar ${item.file_name}`}
              >
                <img
                  src={item.preview_url}
                  alt={item.file_name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/40 flex items-center justify-center transition-colors">
                  <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </button>

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                  {item.file_name}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {formatBytes(item.original_size_bytes)} → {formatBytes(item.size_bytes)}
                  {item.original_size_bytes > item.size_bytes && (
                    <span className="ml-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                      (-{Math.round(((item.original_size_bytes - item.size_bytes) / item.original_size_bytes) * 100)}%)
                    </span>
                  )}
                </div>
                <select
                  value={item.attachment_type}
                  onChange={(e) => handleUpdateType(item.id, e.target.value as AttachmentType)}
                  className="w-full min-h-[28px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-800 dark:text-slate-200"
                >
                  {ATTACHMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => handleRemove(item.id)}
                aria-label={`Hapus ${item.file_name}`}
                className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <LightboxModal
        items={drafts.map((d) => ({
          id: d.id,
          url: d.preview_url,
          file_name: d.file_name,
          attachment_type: d.attachment_type,
          size_bytes: d.size_bytes,
        }))}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={setLightboxIdx}
      />
    </div>
  );
};
