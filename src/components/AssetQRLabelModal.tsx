import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Download, Info, Printer, RotateCw, X } from 'lucide-react';
import type { Asset } from '../types';

/** Value encoded in every asset QR code: Serial Number first, fallback to Asset Code */
export function getAssetQRValue(asset: Pick<Asset, 'serial_number' | 'asset_code'>): string {
  const sn = (asset.serial_number || '').trim();
  return sn || (asset.asset_code || '').trim();
}

/** Crisp square QR code inside a neat white rounded frame (reusable across cards, detail, forms) */
export const AssetQRPreview: React.FC<{
  value: string;
  size?: number;
  className?: string;
  onClick?: (dataUrl: string) => void;
}> = ({ value, size = 160, className = '', onClick }) => {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    const text = (value || '').trim();
    if (!text) {
      setDataUrl('');
      return;
    }
    QRCode.toDataURL(text, {
      width: Math.max(240, size * 2),
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!value.trim()) {
    return (
      <div
        className={`rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-[11px] text-slate-400 text-center p-2 ${className}`}
      >
        Isi S/N / Kode
      </div>
    );
  }

  const content = (
    <div
      className={`rounded-2xl bg-white border border-slate-200 shadow-xs p-2.5 flex items-center justify-center ${className}`}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`QR ${value}`}
          className="w-full h-full object-contain aspect-square"
        />
      ) : (
        <div className="w-full h-full aspect-square flex items-center justify-center text-[11px] text-slate-400">
          QR...
        </div>
      )}
    </div>
  );

  if (onClick && dataUrl) {
    return (
      <button
        type="button"
        onClick={() => onClick(dataUrl)}
        aria-label={`Perbesar QR Code ${value}`}
        className="block w-full cursor-pointer transition-transform hover:scale-[1.02]"
      >
        {content}
      </button>
    );
  }
  return content;
};

interface AssetQRLabelModalProps {
  asset?: Asset | null;
  assets?: Asset[];
  allAssets?: Asset[];
  divisions?: string[];
  onClose: () => void;
}

interface RenderedLabel {
  asset: Asset;
  qrValue: string;
  qrUrl: string;
  stickerUrl: string;
  displayName: string;
  displaySerial: string;
  displayLocation: string;
  displayCode: string;
}

type PrintScale = 85 | 90 | 95 | 100 | 105;
type PrintRotation = 0 | 90 | 180 | 270;

const SCALE_OPTIONS: PrintScale[] = [85, 90, 95, 100, 105];
const ROTATION_OPTIONS: PrintRotation[] = [0, 90, 180, 270];

// 600 DPI exact ratio for 2.30" × 0.94" (Brother P-touch P900W)
const STICKER_W = 1380;
const STICKER_H = 564;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fitSingleLineFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxSize: number,
  minSize: number,
  weight: string,
  family: string
): { fontSize: number; text: string } {
  for (let size = maxSize; size >= minSize; size -= 2) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) {
      return { fontSize: size, text };
    }
  }
  ctx.font = `${weight} ${minSize}px ${family}`;
  let out = text;
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return { fontSize: minSize, text: out === text ? text : `${out}…` };
}

function wrapUpToTwoLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  fontSizeSingle: number,
  fontSizeMulti: number,
  weight: string,
  family: string
): { fontSize: number; lines: string[]; lineHeight: number } {
  const clean = text.trim() || '-';
  ctx.font = `${weight} ${fontSizeSingle}px ${family}`;
  if (ctx.measureText(clean).width <= maxWidth) {
    return {
      fontSize: fontSizeSingle,
      lines: [clean],
      lineHeight: Math.round(fontSizeSingle * 1.12),
    };
  }

  ctx.font = `${weight} ${fontSizeMulti}px ${family}`;
  if (ctx.measureText(clean).width <= maxWidth) {
    return {
      fontSize: fontSizeMulti,
      lines: [clean],
      lineHeight: Math.round(fontSizeMulti * 1.12),
    };
  }

  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === 2) break;
    }
  }

  if (lines.length < 2 && current) {
    lines.push(current);
  }

  // Clamp last line with ellipsis if still wider than maxWidth or words remain
  if (lines.length > 2) lines.length = 2;
  const usedWords = lines.join(' ').split(/\s+/).filter(Boolean).length;
  const hadOverflow = usedWords < words.length;
  let last = lines[lines.length - 1] || '';
  if (hadOverflow || ctx.measureText(last).width > maxWidth) {
    while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[lines.length - 1] = `${last.replace(/[.,;:\s]+$/, '')}…`;
  }

  return {
    fontSize: fontSizeMulti,
    lines,
    lineHeight: Math.round(fontSizeMulti * 1.12),
  };
}

async function renderHorizontalSticker(target: Asset): Promise<RenderedLabel> {
  const qrValue = getAssetQRValue(target) || target.asset_code || 'AST';
  const displayName = (target.name || '-').trim();
  const serialText = (target.serial_number || '').trim() || '-';
  const displaySerial = `S/N : ${serialText}`;
  const displayLocation = (target.division_location || target.category || '-').trim();
  const displayCode = (target.asset_code || '-').trim();

  const qrUrl = await QRCode.toDataURL(qrValue, {
    width: 480,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#FFFFFF' },
  });

  const canvas = document.createElement('canvas');
  canvas.width = STICKER_W;
  canvas.height = STICKER_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      asset: target,
      qrValue,
      qrUrl,
      stickerUrl: qrUrl,
      displayName,
      displaySerial,
      displayLocation,
      displayCode,
    };
  }

  // Pure high-contrast white background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, STICKER_W, STICKER_H);

  // Bold rounded black border matching physical Brother P-touch label reference
  const borderPad = 18;
  const borderStroke = 14;
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = borderStroke;
  drawRoundedRect(
    ctx,
    borderPad,
    borderPad,
    STICKER_W - borderPad * 2,
    STICKER_H - borderPad * 2,
    54
  );
  ctx.stroke();

  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Gagal merender QR Code'));
    el.src = qrUrl;
  });

  // Left: crisp square QR Code
  const qrSize = 446;
  const qrX = 56;
  const qrY = Math.round((STICKER_H - qrSize) / 2);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
  ctx.imageSmoothingEnabled = true;

  // Right: 4 concise wrapped black text lines
  const textX = qrX + qrSize + 38;
  const maxTextW = STICKER_W - borderPad - 38 - textX;
  const sansFamily = '"Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  const monoFamily = '"IBM Plex Mono", ui-monospace, Consolas, monospace';

  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const nameBlock = wrapUpToTwoLines(ctx, displayName, maxTextW, 68, 56, '700', sansFamily);
  const snBlock = fitSingleLineFont(ctx, displaySerial, maxTextW, 56, 36, '700', monoFamily);
  const locBlock = fitSingleLineFont(ctx, displayLocation, maxTextW, 54, 36, '600', sansFamily);
  const codeBlock = fitSingleLineFont(ctx, displayCode, maxTextW, 60, 38, '700', monoFamily);

  const gap1 = nameBlock.lines.length > 1 ? 18 : 26;
  const gap2 = 18;
  const gap3 = 18;

  const totalH =
    nameBlock.lines.length * nameBlock.lineHeight +
    gap1 +
    Math.round(snBlock.fontSize * 1.1) +
    gap2 +
    Math.round(locBlock.fontSize * 1.1) +
    gap3 +
    Math.round(codeBlock.fontSize * 1.1);

  let curY = Math.round((STICKER_H - totalH) / 2);

  // Line 1: Nama Aset (max 2 wrapped lines)
  ctx.font = `700 ${nameBlock.fontSize}px ${sansFamily}`;
  for (const line of nameBlock.lines) {
    ctx.fillText(line, textX, curY);
    curY += nameBlock.lineHeight;
  }
  curY += gap1;

  // Line 2: S/N : <serial_number>
  ctx.font = `700 ${snBlock.fontSize}px ${monoFamily}`;
  ctx.fillText(snBlock.text, textX, curY);
  curY += Math.round(snBlock.fontSize * 1.1) + gap2;

  // Line 3: Divisi / Lokasi
  ctx.font = `600 ${locBlock.fontSize}px ${sansFamily}`;
  ctx.fillText(locBlock.text, textX, curY);
  curY += Math.round(locBlock.fontSize * 1.1) + gap3;

  // Line 4: Kode Aset
  ctx.font = `700 ${codeBlock.fontSize}px ${monoFamily}`;
  ctx.fillText(codeBlock.text, textX, curY);

  return {
    asset: target,
    qrValue,
    qrUrl,
    stickerUrl: canvas.toDataURL('image/png'),
    displayName,
    displaySerial,
    displayLocation,
    displayCode,
  };
}

export const AssetQRLabelModal: React.FC<AssetQRLabelModalProps> = ({
  asset,
  assets,
  allAssets,
  divisions = [],
  onClose,
}) => {
  const isBatchMode = Array.isArray(assets) && assets.length > 0;
  const initialTargets = useMemo(() => {
    if (isBatchMode) return assets;
    return asset ? [asset] : [];
  }, [asset, assets, isBatchMode]);

  const [selectedIds, setSelectedIds] = useState<string[]>(() => initialTargets.map((a) => a.id));
  const [divisionFilter, setDivisionFilter] = useState('ALL');
  const [rendered, setRendered] = useState<RenderedLabel[]>([]);
  const [generating, setGenerating] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [scale, setScale] = useState<PrintScale>(100);
  const [rotation, setRotation] = useState<PrintRotation>(0);

  const printSheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSelectedIds(initialTargets.map((a) => a.id));
  }, [initialTargets]);

  const poolAssets = useMemo(() => {
    if (allAssets && allAssets.length > 0) return allAssets;
    return initialTargets;
  }, [allAssets, initialTargets]);

  const activeTargets = useMemo(() => {
    if (!isBatchMode) return initialTargets;
    return poolAssets.filter((a) => selectedIds.includes(a.id));
  }, [initialTargets, isBatchMode, poolAssets, selectedIds]);

  const filteredPoolForPicker = useMemo(() => {
    if (divisionFilter === 'ALL') return poolAssets;
    return poolAssets.filter((a) =>
      (a.division_location || '').toLowerCase().includes(divisionFilter.toLowerCase())
    );
  }, [divisionFilter, poolAssets]);

  useEffect(() => {
    if (activeTargets.length === 0) {
      setRendered([]);
      setGenerating(false);
      return;
    }
    let active = true;
    setGenerating(true);

    void Promise.all(activeTargets.map(renderHorizontalSticker))
      .then((results) => {
        if (active) setRendered(results);
      })
      .finally(() => {
        if (active) setGenerating(false);
      });

    return () => {
      active = false;
    };
  }, [activeTargets]);

  // Rev 1: Close only via Escape, X, or Tutup button (not backdrop click)
  useEffect(() => {
    if (initialTargets.length === 0) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !printing) onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [initialTargets.length, onClose, printing]);

  // Ensure print body class is always cleaned up on unmount
  useEffect(() => {
    return () => {
      document.body.classList.remove('printing-asset-labels');
    };
  }, []);

  if (initialTargets.length === 0) return null;

  const handleDownloadSingle = (item: RenderedLabel) => {
    const a = document.createElement('a');
    a.href = item.stickerUrl || item.qrUrl;
    a.download = `label-${item.asset.asset_code.toLowerCase()}-2.30x0.94.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePrint = async () => {
    if (rendered.length === 0 || generating || printing) return;
    setPrinting(true);

    const cleanup = () => {
      document.body.classList.remove('printing-asset-labels');
      setPrinting(false);
      window.removeEventListener('afterprint', cleanup);
    };

    try {
      // Wait for every image inside the document.body print portal to finish decoding
      const sheet = printSheetRef.current;
      if (sheet) {
        const imgs = Array.from(sheet.querySelectorAll('img'));
        await Promise.all(
          imgs.map(async (img) => {
            if (!img.complete || img.naturalWidth === 0) {
              await new Promise<void>((resolve) => {
                img.addEventListener('load', () => resolve(), { once: true });
                img.addEventListener('error', () => resolve(), { once: true });
              });
            }
            if (typeof img.decode === 'function') {
              try {
                await img.decode();
              } catch {
                // Ignore decode failure if already painted
              }
            }
          })
        );
      }

      document.body.classList.add('printing-asset-labels');
      window.addEventListener('afterprint', cleanup);

      // Give browser 2 frames to apply @media print & body class layout cleanly
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );

      window.print();

      // Safety fallback in case browser doesn't emit afterprint (e.g. mobile WebView)
      window.setTimeout(() => {
        if (document.body.classList.contains('printing-asset-labels')) {
          cleanup();
        }
      }, 2500);
    } catch {
      cleanup();
    }
  };

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectAllFiltered = () => {
    setSelectedIds(filteredPoolForPicker.map((a) => a.id));
  };

  const isSideways = rotation === 90 || rotation === 270;
  const printImgTransform = `scale(${scale / 100}) rotate(${rotation}deg)`;

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cetak Label QR Aset"
        className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      >
        <div className="itops-modal-enter w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xl">
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isBatchMode
                  ? `Cetak Label QR Massal (${activeTargets.length} aset)`
                  : `Label Barcode / QR — ${activeTargets[0]?.asset_code}`}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Format stiker fisik <strong>2.30&quot; × 0.94&quot;</strong> (Brother P-touch P900W) · QR dari Serial Number.
              </p>
            </div>
            <button
              type="button"
              disabled={printing}
              onClick={onClose}
              aria-label="Tutup label QR"
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Batch Selector Strip */}
          {isBatchMode && poolAssets.length > 1 && (
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter divisi cetak label"
                    value={divisionFilter}
                    onChange={(e) => setDivisionFilter(e.target.value)}
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  >
                    <option value="ALL">Semua Divisi</option>
                    {divisions.map((div) => (
                      <option key={div} value={div}>
                        {div}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={selectAllFiltered}
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium cursor-pointer"
                  >
                    Pilih Semua ({filteredPoolForPicker.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="min-h-[36px] px-2.5 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Kosongkan
                  </button>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  Terpilih: {selectedIds.length}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {filteredPoolForPicker.map((a) => {
                  const checked = selectedIds.includes(a.id);
                  return (
                    <label
                      key={a.id}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer ${
                        checked
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 font-semibold'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleId(a.id)}
                        className="accent-blue-600"
                      />
                      <span className="font-mono">{a.asset_code}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Scrollable Body: Controls + Preview + Printer Note */}
          <div className="flex-1 overflow-y-auto p-5 bg-slate-100 dark:bg-slate-950 space-y-4">
            {/* Section Title & Print Adjustments (Scale & Rotation) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                  Preview Label Barcode / QR (2.30&quot; × 0.94&quot;)
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Hitam-putih kontras tinggi — QR di kiri, 4 baris info di kanan.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5">
                  <span>Skala</span>
                  <select
                    aria-label="Skala cetak label"
                    value={scale}
                    onChange={(e) => setScale(Number(e.target.value) as PrintScale)}
                    className="bg-transparent font-mono font-semibold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer"
                  >
                    {SCALE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} className="bg-white dark:bg-slate-900">
                        {opt}%
                      </option>
                    ))}
                  </select>
                </label>

                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5">
                  <RotateCw className="w-3.5 h-3.5 text-slate-500" />
                  <span>Rotasi</span>
                  <select
                    aria-label="Rotasi cetak label"
                    value={rotation}
                    onChange={(e) => setRotation(Number(e.target.value) as PrintRotation)}
                    className="bg-transparent font-mono font-semibold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer"
                  >
                    {ROTATION_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} className="bg-white dark:bg-slate-900">
                        {opt}°
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {/* Horizontal 2.30" × 0.94" Sticker Preview */}
            {generating && rendered.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-xs text-slate-500">
                Menyiapkan gambar QR Code beresolusi tinggi...
              </div>
            ) : rendered.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-xs text-slate-500">
                Pilih minimal satu aset untuk menampilkan label QR.
              </div>
            ) : (
              <div
                className={`grid gap-4 ${
                  rendered.length === 1
                    ? 'grid-cols-1 max-w-[440px] mx-auto'
                    : 'grid-cols-1 md:grid-cols-2'
                }`}
              >
                {rendered.map((item) => (
                  <div
                    key={item.asset.id}
                    className="flex flex-col items-center gap-2 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-4"
                  >
                    {/* Exact 2.30" × 0.94" high-contrast B&W sticker preview */}
                    <div className="w-full max-w-[390px] aspect-[230/94] bg-white rounded-[10px] overflow-hidden shadow-xs flex items-center justify-center">
                      <img
                        src={item.stickerUrl}
                        alt={`Preview label ${item.displayCode}`}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="w-full max-w-[390px] flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono truncate">
                        QR: {item.qrValue}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDownloadSingle(item)}
                        className="min-h-[30px] inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>PNG 600 DPI</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Brother P-touch P900W Printer Guidance */}
            <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/80 dark:bg-blue-950/30 px-4 py-3 flex items-start gap-2.5 text-xs text-blue-900 dark:text-blue-200">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
              <div className="space-y-0.5 leading-relaxed">
                <div className="font-semibold">Panduan Cetak Brother P-touch P900W (2.30&quot; × 0.94&quot;)</div>
                <p>
                  Pada dialog cetak browser, pilih printer <strong>Brother P-touch P900W</strong>, atur ukuran media <strong>2.30&quot; × 0.94&quot;</strong> sesuai cartridge pita <strong>TZe / HGe</strong>, atur Margin ke <strong>None / 0</strong>, pilih <strong>Skala: 100% (Default)</strong>, aktifkan <strong>Background graphics</strong>, dan <strong>nonaktifkan Headers and footers</strong>.
                </p>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-start gap-2.5 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
            <button
              type="button"
              disabled={printing}
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              Tutup
            </button>
            {rendered.length === 1 && (
              <button
                type="button"
                disabled={generating}
                onClick={() => handleDownloadSingle(rendered[0])}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Unduh PNG</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handlePrint()}
              disabled={rendered.length === 0 || generating || printing}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>
                {generating
                  ? 'Menyiapkan QR...'
                  : printing
                  ? 'Membuka Print...'
                  : rendered.length > 1
                  ? `Cetak ${rendered.length} Label (2.30" × 0.94")`
                  : 'Cetak Label (2.30" × 0.94")'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Dedicated Print Sheet Portal mounted directly under document.body (fixes blank print pages) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div id="itops-label-print-sheet" ref={printSheetRef} aria-hidden="true">
            {rendered.map((item) => (
              <div key={item.asset.id} className="itops-print-label-page">
                <img
                  src={item.stickerUrl}
                  alt={item.displayCode}
                  style={{
                    width: isSideways ? '0.88in' : '2.24in',
                    height: isSideways ? '2.24in' : '0.88in',
                    objectFit: 'contain',
                    transform: printImgTransform,
                    transformOrigin: 'center center',
                    display: 'block',
                  }}
                />
              </div>
            ))}
          </div>,
          document.body
        )}
    </>
  );
};
