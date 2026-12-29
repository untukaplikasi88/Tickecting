import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, X } from 'lucide-react';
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
      return;
    }
    let active = true;

    const renderSingleSticker = async (target: Asset): Promise<RenderedLabel> => {
      const qrValue = getAssetQRValue(target);
      const qrUrl = await QRCode.toDataURL(qrValue, {
        width: 420,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#000000', light: '#FFFFFF' },
      });

      // Vertical crisp white sticker card matching clean framed square QR aesthetic
      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 600;
      const ctx = canvas.getContext('2d');
      if (!ctx) return { asset: target, qrValue, qrUrl, stickerUrl: qrUrl };

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Rounded border frame
      const r = 28;
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(16 + r, 16);
      ctx.lineTo(canvas.width - 16 - r, 16);
      ctx.quadraticCurveTo(canvas.width - 16, 16, canvas.width - 16, 16 + r);
      ctx.lineTo(canvas.width - 16, canvas.height - 16 - r);
      ctx.quadraticCurveTo(canvas.width - 16, canvas.height - 16, canvas.width - 16 - r, canvas.height - 16);
      ctx.lineTo(16 + r, canvas.height - 16);
      ctx.quadraticCurveTo(16, canvas.height - 16, 16, canvas.height - 16 - r);
      ctx.lineTo(16, 16 + r);
      ctx.quadraticCurveTo(16, 16, 16 + r, 16);
      ctx.closePath();
      ctx.stroke();

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = qrUrl;
      });

      // Header code
      ctx.fillStyle = '#1D4ED8';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('IT OPS LOG · LABEL ASET', canvas.width / 2, 56);

      // Crisp square QR
      ctx.drawImage(img, 55, 76, 370, 370);

      // Asset Code
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 30px monospace';
      ctx.fillText(target.asset_code, canvas.width / 2, 486);

      // Asset Name
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 20px sans-serif';
      const shortName =
        target.name.length > 30 ? target.name.slice(0, 29) + '…' : target.name;
      ctx.fillText(shortName, canvas.width / 2, 520);

      // Serial Number footer
      ctx.fillStyle = '#64748B';
      ctx.font = '18px monospace';
      ctx.fillText(`S/N: ${qrValue.slice(0, 28)}`, canvas.width / 2, 556);

      return {
        asset: target,
        qrValue,
        qrUrl,
        stickerUrl: canvas.toDataURL('image/png'),
      };
    };

    void Promise.all(activeTargets.map(renderSingleSticker)).then((results) => {
      if (active) setRendered(results);
    });

    return () => {
      active = false;
    };
  }, [activeTargets]);

  useEffect(() => {
    if (initialTargets.length === 0) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [initialTargets.length, onClose]);

  if (initialTargets.length === 0) return null;

  const handleDownloadSingle = (item: RenderedLabel) => {
    const a = document.createElement('a');
    a.href = item.stickerUrl || item.qrUrl;
    a.download = `label-qr-${item.asset.asset_code.toLowerCase()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectAllFiltered = () => {
    setSelectedIds(filteredPoolForPicker.map((a) => a.id));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cetak Label QR Aset"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs print:static print:bg-white print:p-0 print:block"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden print:max-w-none print:max-h-none print:border-0 print:rounded-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 print:hidden">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isBatchMode
                ? `Cetak Label QR Massal (${activeTargets.length} aset)`
                : `Label QR Aset — ${activeTargets[0]?.asset_code}`}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              QR Code berisi <strong>Serial Number</strong> (fallback Kode Aset jika S/N kosong).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup label QR"
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Batch Selector Strip */}
        {isBatchMode && poolAssets.length > 1 && (
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 space-y-2 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter divisi cetak label"
                  value={divisionFilter}
                  onChange={(e) => setDivisionFilter(e.target.value)}
                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="ALL">Semua Divisi</option>
                  {divisions.map((div) => (
                    <option key={div} value={div}>{div}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium cursor-pointer"
                >
                  Pilih Semua ({filteredPoolForPicker.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="min-h-[34px] px-2.5 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  Kosongkan
                </button>
              </div>
              <span className="text-[11px] font-mono text-slate-500">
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

        {/* Printable Label Grid Preview */}
        <div className="flex-1 overflow-y-auto p-5 bg-slate-100 dark:bg-slate-950 print:bg-white print:p-2 print:overflow-visible">
          {rendered.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-slate-500">
              Pilih minimal satu aset untuk menampilkan label QR.
            </div>
          ) : (
            <div
              className={`grid gap-4 print:gap-3 ${
                rendered.length === 1
                  ? 'grid-cols-1 max-w-[280px] mx-auto'
                  : 'grid-cols-2 sm:grid-cols-3 print:grid-cols-3'
              }`}
            >
              {rendered.map((item) => (
                <div
                  key={item.asset.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3 flex flex-col items-center text-center break-inside-avoid print:shadow-none print:border-slate-400"
                >
                  <div className="text-[10px] font-bold tracking-wide text-blue-700 uppercase">
                    IT Ops Log
                  </div>
                  <img
                    src={item.qrUrl}
                    alt={`QR ${item.qrValue}`}
                    className="w-full max-w-[190px] aspect-square object-contain my-1.5"
                  />
                  <div className="font-mono text-xs font-bold text-slate-900">
                    {item.asset.asset_code}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-700 line-clamp-1">
                    {item.asset.name}
                  </div>
                  <div className="font-mono text-[10px] text-slate-500 mt-0.5 break-all">
                    S/N: {item.qrValue}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownloadSingle(item)}
                    className="mt-2 min-h-[30px] inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-200 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer print:hidden"
                  >
                    <Download className="w-3 h-3" />
                    <span>PNG</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 print:hidden">
          {rendered.length === 1 && (
            <button
              type="button"
              onClick={() => handleDownloadSingle(rendered[0])}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Unduh PNG</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            disabled={rendered.length === 0}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{rendered.length > 1 ? `Cetak ${rendered.length} Label (A4)` : 'Cetak Label'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
