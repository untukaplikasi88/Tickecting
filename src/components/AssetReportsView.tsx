import React, { useMemo, useState } from 'react';
import {
  Calendar,
  FileJson,
  FileSpreadsheet,
  Image as ImageIcon,
  Printer,
  QrCode,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getConditionTextClass, resolveAssetDisplayPhoto } from '../lib/assetPresets';
import {
  exportAssetsToCSV,
  exportAssetsToJSON,
  formatDateTimeID,
} from '../lib/exportUtils';
import { ASSET_CONDITIONS, type Asset } from '../types';
import {
  AssetQRLabelModal,
  AssetQRPreview,
  getAssetQRValue,
} from './AssetQRLabelModal';
import { LightboxModal, type LightboxItem } from './LightboxModal';
import { ReportsSkeleton } from './MotionPrimitives';

type DateFilterMode = 'all' | 'purchase_date' | 'created_at' | 'repair_period';

interface AssetReportsViewProps {
  onSelectTicket?: (ticketId: string) => void;
}

export const AssetReportsView: React.FC<AssetReportsViewProps> = () => {
  const {
    assets,
    tickets,
    assetCategoryOptions,
    divisionOptions,
    loadingData,
    can,
    pushToast,
  } = useApp();

  const [dateMode, setDateMode] = useState<DateFilterMode>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [divisionFilter, setDivisionFilter] = useState('ALL');
  const [conditionFilter, setConditionFilter] = useState('ALL');
  const [showPhoto, setShowPhoto] = useState(true);
  const [showQR, setShowQR] = useState(true);

  const [batchQRTargets, setBatchQRTargets] = useState<Asset[] | null>(null);
  const [lightboxItems, setLightboxItems] = useState<LightboxItem[]>([]);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const canExport =
    can('asset_reports', 'export') ||
    can('assets', 'export') ||
    can('dashboard', 'export');

  const mergedCategories = useMemo(() => {
    const set = new Set<string>(assetCategoryOptions);
    for (const a of assets) {
      if (a.category?.trim()) set.add(a.category.trim());
    }
    return Array.from(set).sort();
  }, [assetCategoryOptions, assets]);

  const mergedDivisions = useMemo(() => {
    const set = new Set<string>(divisionOptions);
    for (const a of assets) {
      if (a.division_location?.trim()) set.add(a.division_location.trim());
    }
    return Array.from(set).sort();
  }, [assets, divisionOptions]);

  const startMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
  const endMs = dateTo ? new Date(`${dateTo}T23:59:59`).getTime() : null;

  const ticketsByAssetInPeriod = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of assets) {
      const codeLower = a.asset_code.toLowerCase();
      const matched = tickets.filter((t) => {
        const linked =
          t.asset_id === a.id ||
          (t.location_asset && t.location_asset.toLowerCase().includes(codeLower));
        if (!linked) return false;
        if (dateMode === 'repair_period' && (startMs !== null || endMs !== null)) {
          const ts = new Date(t.started_at || t.created_at).getTime();
          if (Number.isNaN(ts)) return false;
          if (startMs !== null && ts < startMs) return false;
          if (endMs !== null && ts > endMs) return false;
        }
        return true;
      });
      map.set(a.id, matched.length);
    }
    return map;
  }, [assets, tickets, dateMode, startMs, endMs]);

  const filteredAssets = useMemo(() => {
    return assets.filter((a) => {
      if (categoryFilter !== 'ALL' && a.category !== categoryFilter) return false;
      if (conditionFilter !== 'ALL' && a.condition !== conditionFilter) return false;
      if (
        divisionFilter !== 'ALL' &&
        !(a.division_location || '').toLowerCase().includes(divisionFilter.toLowerCase())
      ) {
        return false;
      }

      if (dateMode === 'purchase_date' && (startMs !== null || endMs !== null)) {
        if (!a.purchase_date) return false;
        const ts = new Date(`${a.purchase_date}T12:00:00`).getTime();
        if (Number.isNaN(ts)) return false;
        if (startMs !== null && ts < startMs) return false;
        if (endMs !== null && ts > endMs) return false;
      } else if (dateMode === 'created_at' && (startMs !== null || endMs !== null)) {
        const ts = new Date(a.created_at).getTime();
        if (Number.isNaN(ts)) return false;
        if (startMs !== null && ts < startMs) return false;
        if (endMs !== null && ts > endMs) return false;
      } else if (dateMode === 'repair_period' && (startMs !== null || endMs !== null)) {
        if ((ticketsByAssetInPeriod.get(a.id) || 0) === 0) return false;
      }
      return true;
    });
  }, [
    assets,
    categoryFilter,
    conditionFilter,
    dateMode,
    divisionFilter,
    endMs,
    startMs,
    ticketsByAssetInPeriod,
  ]);

  const kpi = useMemo(() => {
    const total = filteredAssets.length;
    const baik = filteredAssets.filter((a) => a.condition === 'Baik').length;
    const perbaikan = filteredAssets.filter((a) => a.condition === 'Perlu Perbaikan').length;
    const rusak = filteredAssets.filter((a) => a.condition === 'Rusak Berat').length;
    const spareRetired = filteredAssets.filter(
      (a) => a.condition === 'Cadangan/Spare' || a.condition === 'Retired'
    ).length;
    const totalTickets = filteredAssets.reduce(
      (sum, a) => sum + (ticketsByAssetInPeriod.get(a.id) || 0),
      0
    );
    return {
      total,
      baik,
      baikPct: total > 0 ? Math.round((baik / total) * 100) : 0,
      needAttention: perbaikan + rusak,
      perbaikan,
      rusak,
      spareRetired,
      totalTickets,
    };
  }, [filteredAssets, ticketsByAssetInPeriod]);

  const resetFilters = () => {
    setDateMode('all');
    setDateFrom('');
    setDateTo('');
    setCategoryFilter('ALL');
    setDivisionFilter('ALL');
    setConditionFilter('ALL');
  };

  const openPhotoLightbox = (asset: Asset) => {
    setLightboxItems([
      {
        id: `photo-${asset.id}`,
        url: resolveAssetDisplayPhoto(asset),
        file_name: `${asset.asset_code} · ${asset.name}`,
        attachment_type: 'Foto Aset',
      },
    ]);
    setLightboxIdx(0);
  };

  const openQRLightbox = (asset: Asset, dataUrl: string) => {
    const qrValue = getAssetQRValue(asset);
    setLightboxItems([
      {
        id: `qr-${asset.id}`,
        url: dataUrl,
        file_name: `${asset.asset_code} · S/N: ${qrValue}`,
        attachment_type: 'Label QR',
      },
    ]);
    setLightboxIdx(0);
  };

  const dateModeLabel: Record<DateFilterMode, string> = {
    all: 'Semua Waktu',
    purchase_date: 'Tanggal Pembelian',
    created_at: 'Tanggal Input',
    repair_period: 'Periode Riwayat Perbaikan',
  };

  if (loadingData && assets.length === 0) {
    return <ReportsSkeleton />;
  }

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:mb-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
            Laporan Aset IT ({filteredAssets.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Rekap perangkat berdasarkan periode, kategori, divisi, kondisi, dan riwayat perbaikan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            disabled={filteredAssets.length === 0}
            onClick={() => setBatchQRTargets(filteredAssets)}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Cetak QR Massal</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak / PDF</span>
          </button>

          {canExport && (
            <>
              <button
                type="button"
                onClick={() => {
                  exportAssetsToCSV(filteredAssets, ticketsByAssetInPeriod);
                  pushToast('success', `${filteredAssets.length} baris laporan aset CSV diunduh.`);
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-medium whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>CSV (Filter)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  exportAssetsToJSON(filteredAssets);
                  pushToast('success', 'Laporan aset JSON berhasil diunduh.');
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-medium whitespace-nowrap cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>JSON</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters Panel */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3.5 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">
            <Calendar className="w-3.5 h-3.5" />
            <span>Acuan Tanggal:</span>
          </span>
          {(Object.keys(dateModeLabel) as DateFilterMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setDateMode(mode)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                dateMode === mode
                  ? 'bg-blue-600 text-white font-semibold'
                  : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              {dateModeLabel[mode]}
            </button>
          ))}
        </div>

        {dateMode !== 'all' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Dari Tanggal
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Sampai Tanggal
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <select
            aria-label="Filter kategori aset"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
          >
            <option value="ALL">Semua Kategori Aset</option>
            {mergedCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter divisi atau lokasi"
            value={divisionFilter}
            onChange={(e) => setDivisionFilter(e.target.value)}
            className="min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
          >
            <option value="ALL">Semua Divisi / Lokasi</option>
            {mergedDivisions.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter kondisi aset"
            value={conditionFilter}
            onChange={(e) => setConditionFilter(e.target.value)}
            className="min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
          >
            <option value="ALL">Semua Kondisi</option>
            {ASSET_CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showPhoto}
                onChange={(e) => setShowPhoto(e.target.checked)}
                className="accent-blue-600"
              />
              <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
              <span>Preview Foto Aset</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showQR}
                onChange={(e) => setShowQR(e.target.checked)}
                className="accent-blue-600"
              />
              <QrCode className="w-3.5 h-3.5 text-slate-500" />
              <span>Preview QR Code (S/N)</span>
            </label>
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Filter</span>
          </button>
        </div>
      </section>

      {/* KPI Summary */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Aset</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {kpi.total}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 truncate">{dateModeLabel[dateMode]}</div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Kondisi Baik</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {kpi.baik}
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-emerald-700/80 dark:text-emerald-400/80">
            {kpi.baikPct}% dari total
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Perlu Perbaikan / Rusak
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-red-700 dark:text-red-400">
            {kpi.needAttention}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
            {kpi.perbaikan} perbaikan · {kpi.rusak} rusak
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Cadangan / Retired
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400">
            {kpi.spareRetired}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Siap / non-operasional</div>
        </div>

        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Tiket Perbaikan
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {kpi.totalTickets}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {dateMode === 'repair_period' ? 'Pada rentang dipilih' : 'Seluruh histori terkait'}
          </div>
        </div>
      </section>

      {/* Printable Table */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden print:border-slate-400">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Rincian Daftar Aset ({filteredAssets.length})
          </h3>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Dicetak: {new Date().toLocaleDateString('id-ID')}
          </span>
        </div>

        {filteredAssets.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Tidak ada aset yang cocok dengan filter yang dipilih.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {(showPhoto || showQR) && <th className="py-3 px-4 whitespace-nowrap">Visual</th>}
                  <th className="py-3 px-4 whitespace-nowrap">Kode &amp; S/N</th>
                  <th className="py-3 px-4">Nama Aset</th>
                  <th className="py-3 px-4 whitespace-nowrap">Kategori</th>
                  <th className="py-3 px-4 whitespace-nowrap">Divisi / Lokasi</th>
                  <th className="py-3 px-4 whitespace-nowrap">Kondisi</th>
                  <th className="py-3 px-4 whitespace-nowrap">Tgl Beli / Input</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Tiket</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredAssets.map((a) => {
                  const tCount = ticketsByAssetInPeriod.get(a.id) || 0;
                  const qrValue = getAssetQRValue(a);
                  return (
                    <tr key={a.id} className="align-top break-inside-avoid">
                      {(showPhoto || showQR) && (
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2 shrink-0">
                            {showPhoto && (
                              <button
                                type="button"
                                onClick={() => openPhotoLightbox(a)}
                                className="w-16 h-14 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0 cursor-pointer"
                                title="Perbesar foto aset"
                              >
                                <img
                                  src={resolveAssetDisplayPhoto(a)}
                                  alt={a.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            )}
                            {showQR && (
                              <div className="w-14 h-14 shrink-0">
                                <AssetQRPreview
                                  value={qrValue}
                                  size={80}
                                  className="w-full h-full p-1 rounded-xl"
                                  onClick={(url) => openQRLightbox(a, url)}
                                />
                              </div>
                            )}
                          </div>
                        </td>
                      )}
                      <td className="py-3 px-4 font-mono whitespace-nowrap">
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {a.asset_code}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          S/N: {a.serial_number || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4 min-w-[180px]">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {a.name}
                        </div>
                        {a.notes && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                            {a.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {a.category}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {a.division_location || '—'}
                      </td>
                      <td className={`py-3 px-4 font-semibold whitespace-nowrap ${getConditionTextClass(a.condition)}`}>
                        {a.condition}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-400">
                        <div>Beli: {a.purchase_date || '—'}</div>
                        <div className="text-[10px] text-slate-400">
                          {formatDateTimeID(a.created_at)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                        {tCount}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <AssetQRLabelModal
        assets={batchQRTargets || undefined}
        allAssets={assets}
        divisions={mergedDivisions}
        onClose={() => setBatchQRTargets(null)}
      />

      <LightboxModal
        items={lightboxItems}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={setLightboxIdx}
      />
    </div>
  );
};
