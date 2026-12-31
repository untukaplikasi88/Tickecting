import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Printer, X } from 'lucide-react';
import { buildAssetDetailUrl } from '../lib/assetUrl';
import type { Asset } from '../types';

type A4GridLayout = '3x8' | '3x6' | '2x5';

interface LayoutConfig {
  label: string;
  cols: number;
  rows: number;
  perPage: number;
  qrPx: number;
  cellHeightMm: number;
}

const A4_LAYOUTS: Record<A4GridLayout, LayoutConfig> = {
  '3x8': { label: '3 × 8 (24 stiker / A4)', cols: 3, rows: 8, perPage: 24, qrPx: 72, cellHeightMm: 33 },
  '3x6': { label: '3 × 6 (18 stiker / A4)', cols: 3, rows: 6, perPage: 18, qrPx: 88, cellHeightMm: 44 },
  '2x5': { label: '2 × 5 (10 stiker / A4)', cols: 2, rows: 5, perPage: 10, qrPx: 108, cellHeightMm: 53 },
};

interface BulkQRA4PrintModalProps {
  assets: Asset[] | null;
  onClose: () => void;
}

const A4StickerCard: React.FC<{
  asset: Asset;
  layout: LayoutConfig;
  qrDataUrl?: string;
}> = ({ asset, layout, qrDataUrl }) => (
  <div
    style={{
      height: `${layout.cellHeightMm}mm`,
      breakInside: 'avoid',
      pageBreakInside: 'avoid',
    }}
    className="flex items-center gap-2.5 px-2.5 py-2 border border-dashed border-slate-400 rounded-md bg-white text-slate-950 overflow-hidden"
  >
    <div
      style={{ width: `${layout.qrPx}px`, height: `${layout.qrPx}px` }}
      className="shrink-0 bg-white flex items-center justify-center border border-slate-200 rounded p-0.5"
    >
      {qrDataUrl ? (
        <img
          src={qrDataUrl}
          alt={`QR ${asset.asset_code}`}
          className="w-full h-full object-contain"
        />
      ) : (
        <span className="text-[9px] font-mono text-slate-400">QR...</span>
      )}
    </div>
    <div className="min-w-0 flex-1 leading-tight space-y-0.5">
      <div className="text-[11px] font-extrabold font-mono text-slate-950 truncate">
        {asset.asset_code}
      </div>
      <div className="text-[10px] font-bold text-slate-800 line-clamp-2">
        {asset.name}
      </div>
      <div className="text-[9px] font-medium text-slate-600 truncate">
        {asset.division_location || asset.category || 'IT Ops'}
      </div>
      {asset.serial_number && (
        <div className="text-[8px] font-mono text-slate-500 truncate">
          S/N: {asset.serial_number}
        </div>
      )}
    </div>
  </div>
);

/**
 * Mode cetak label QR massal format lembar A4 / stiker print-friendly.
 * Terisolasi penuh dari kalibrasi Brother P-touch P900W & PT-D600.
 */
export const BulkQRA4PrintModal: React.FC<BulkQRA4PrintModalProps> = ({
  assets,
  onClose,
}) => {
  const [layoutKey, setLayoutKey] = useState<A4GridLayout>('3x8');
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [showLocationPrefix, setShowLocationPrefix] = useState(true);

  const layout = A4_LAYOUTS[layoutKey];

  useEffect(() => {
    if (!assets || assets.length === 0) return;
    let cancelled = false;
    const generateAll = async () => {
      const next: Record<string, string> = {};
      for (const a of assets) {
        const url = buildAssetDetailUrl(a);
        try {
          next[a.id] = await QRCode.toDataURL(url, {
            width: 220,
            margin: 1,
            errorCorrectionLevel: 'M',
            color: { dark: '#000000', light: '#ffffff' },
          });
        } catch {
          // ignore individual QR error
        }
      }
      if (!cancelled) setQrMap(next);
    };
    void generateAll();
    return () => {
      cancelled = true;
    };
  }, [assets]);

  useEffect(() => {
    if (!assets) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [assets, onClose]);

  const pages = useMemo(() => {
    if (!assets) return [];
    const out: Asset[][] = [];
    for (let i = 0; i < assets.length; i += layout.perPage) {
      out.push(assets.slice(i, i + layout.perPage));
    }
    return out;
  }, [assets, layout.perPage]);

  if (!assets || assets.length === 0) return null;

  const gridColsClass = layout.cols === 2 ? 'grid-cols-2' : 'grid-cols-3';

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cetak Massal Label QR A4"
      className="fixed inset-0 z-[70] flex flex-col bg-slate-950/70 backdrop-blur-xs print:static print:bg-white print:p-0"
    >
      {/* Dynamic A4 Print CSS */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 8mm;
          }
          body > *:not(#itops-bulk-a4-print-root) {
            display: none !important;
          }
          #itops-bulk-a4-print-root {
            position: static !important;
            display: block !important;
            background: #ffffff !important;
            overflow: visible !important;
          }
          .a4-print-page {
            box-shadow: none !important;
            border: none !important;
            margin: 0 !important;
            padding: 0 !important;
            page-break-after: always;
            break-after: page;
          }
          .a4-print-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>

      {/* Toolbar (hidden on print) */}
      <div className="print:hidden px-4 sm:px-6 py-3 bg-slate-900 text-white border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-bold">
            Cetak Massal Label QR — Lembar A4 / Stiker
          </h2>
          <p className="text-[11px] text-slate-300">
            {assets.length} aset · {pages.length} halaman A4 · Link QR mengarah ke detail aset produksi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={layoutKey}
            onChange={(e) => setLayoutKey(e.target.value as A4GridLayout)}
            aria-label="Pilih tata letak stiker A4"
            className="min-h-[38px] px-2.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
          >
            {(Object.keys(A4_LAYOUTS) as A4GridLayout[]).map((key) => (
              <option key={key} value={key}>
                {A4_LAYOUTS[key].label}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-200 px-2">
            <input
              type="checkbox"
              checked={showLocationPrefix}
              onChange={(e) => setShowLocationPrefix(e.target.checked)}
              className="rounded border-slate-600"
            />
            <span>Header Lokasi</span>
          </label>

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak A4</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau cetak A4"
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Preview Pages */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 print:overflow-visible print:p-0 print:space-y-0">
        {pages.map((pageItems, pIdx) => (
          <div
            key={pIdx}
            className="a4-print-page mx-auto w-full max-w-[210mm] bg-white rounded-xl shadow-xl border border-slate-300 p-4 sm:p-5 space-y-2.5"
          >
            {showLocationPrefix && (
              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 border-b border-slate-200 pb-1 print:mb-1">
                <span>IT Ops Log — Label QR Inventaris Aset</span>
                <span>Halaman {pIdx + 1} / {pages.length}</span>
              </div>
            )}
            <div className={`grid ${gridColsClass} gap-2`}>
              {pageItems.map((asset) => (
                <A4StickerCard
                  key={asset.id}
                  asset={asset}
                  layout={layout}
                  qrDataUrl={qrMap[asset.id]}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  let root = document.getElementById('itops-bulk-a4-print-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'itops-bulk-a4-print-root';
    document.body.appendChild(root);
  }
  return createPortal(modalNode, root);
};
