import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Camera,
  Copy,
  Database,
  Download,
  Loader2,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  conditionToLifecycleStatus,
  generateAutoAssetCode,
  getLifecycleBadgeClass,
  getMaintenanceDueStatus,
  getPresetSvgDataUrl,
  lifecycleStatusToCondition,
  makePresetToken,
  resolveAssetDisplayPhoto,
  resolveAssetLifecycleStatus,
} from '../lib/assetPresets';
import { exportAssetsToCSV } from '../lib/exportUtils';
import { compressImageFile, formatBytes } from '../lib/imageCompress';
import {
  ASSET_CONDITIONS,
  ASSET_LIFECYCLE_STATUSES,
  type Asset,
  type AssetCategory,
  type AssetCondition,
  type AssetLifecycleStatus,
} from '../types';
import { AssetDetailDrawer } from './AssetDetailDrawer';
import { AssetQRLabelModal, AssetQRPreview, getAssetQRValue } from './AssetQRLabelModal';
import { BulkQRA4PrintModal } from './BulkQRA4PrintModal';
import { LightboxModal, type LightboxItem } from './LightboxModal';
import { AssetsSkeleton } from './MotionPrimitives';

interface AssetsViewProps {
  onReportAssetIssue: (asset: Asset) => void;
  onSelectTicket: (ticketId: string) => void;
  onOpenScanner: () => void;
}

export const AssetsView: React.FC<AssetsViewProps> = ({
  onReportAssetIssue,
  onSelectTicket,
  onOpenScanner,
}) => {
  const {
    assets,
    tickets,
    assetCategoryOptions,
    divisionOptions,
    can,
    isAdmin,
    connectionMode,
    assetsSchemaReady,
    loadingData,
    saveAsset,
    setActiveTab,
    pushToast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [lifecycleFilter, setLifecycleFilter] = useState('ALL');
  const [divisionFilter, setDivisionFilter] = useState('ALL');
  const [showArchived, setShowArchived] = useState(false);

  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [qrAsset, setQrAsset] = useState<Asset | null>(null);
  const [batchQRAssets, setBatchQRAssets] = useState<Asset[] | null>(null);
  const [bulkA4Assets, setBulkA4Assets] = useState<Asset[] | null>(null);
  const [lightboxItems, setLightboxItems] = useState<LightboxItem[]>([]);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);

  // Form states
  const [assetCode, setAssetCode] = useState('');
  const [name, setName] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [category, setCategory] = useState<AssetCategory>('Printer');
  const [divisionLocation, setDivisionLocation] = useState('');
  const [condition, setCondition] = useState<AssetCondition>('Baik');
  const [lifecycleStatus, setLifecycleStatus] = useState<AssetLifecycleStatus>('Aktif');
  const [purchaseDate, setPurchaseDate] = useState('');
  const [warrantyUntil, setWarrantyUntil] = useState('');
  const [maintenanceIntervalDays, setMaintenanceIntervalDays] = useState('');
  const [lastMaintenanceAt, setLastMaintenanceAt] = useState('');
  const [nextMaintenanceDate, setNextMaintenanceDate] = useState('');
  const [maintenanceNotes, setMaintenanceNotes] = useState('');
  const [notes, setNotes] = useState('');
  const [photoMode, setPhotoMode] = useState<'preset' | 'upload'>('preset');
  const [presetCat, setPresetCat] = useState<AssetCategory>('Printer');
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoMime, setPhotoMime] = useState('');
  const [photoFileName, setPhotoFileName] = useState('');
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoStats, setPhotoStats] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const canCreate = can('assets', 'create');
  const canExportCSV = can('assets', 'export') || can('asset_reports', 'export');

  const suggestCode = (cat: AssetCategory): string =>
    generateAutoAssetCode(cat, assets);

  const duplicateAsset = useMemo(() => {
    const normalized = assetCode.trim().toUpperCase();
    if (!normalized) return null;
    return (
      assets.find(
        (a) =>
          a.asset_code.trim().toUpperCase() === normalized &&
          a.id !== editing?.id
      ) || null
    );
  }, [assetCode, assets, editing?.id]);

  // Rev 1: Close modal with Escape key only when not saving
  useEffect(() => {
    if (!formOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) setFormOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [formOpen, saving]);

  const openCreate = () => {
    setEditing(null);
    const initCat: AssetCategory = assetCategoryOptions[0] || 'Printer';
    setCategory(initCat);
    setPresetCat(initCat);
    setAssetCode(suggestCode(initCat));
    setName('');
    setSerialNumber('');
    setDivisionLocation('');
    setCondition('Baik');
    setLifecycleStatus('Aktif');
    setPurchaseDate('');
    setWarrantyUntil('');
    setMaintenanceIntervalDays('');
    setLastMaintenanceAt('');
    setNextMaintenanceDate('');
    setMaintenanceNotes('');
    setNotes('');
    setPhotoMode('preset');
    setPhotoBlob(null);
    setPhotoPreview('');
    setPhotoStats('');
    setFormOpen(true);
  };

  const openEdit = (asset: Asset) => {
    setSelectedAssetId(null);
    setEditing(asset);
    setAssetCode(asset.asset_code);
    setName(asset.name);
    setSerialNumber(asset.serial_number);
    setCategory(asset.category);
    setDivisionLocation(asset.division_location);
    setCondition(asset.condition);
    setLifecycleStatus(resolveAssetLifecycleStatus(asset));
    setPurchaseDate(asset.purchase_date || '');
    setWarrantyUntil(asset.warranty_until || '');
    setMaintenanceIntervalDays(
      asset.maintenance_interval_days != null ? String(asset.maintenance_interval_days) : ''
    );
    setLastMaintenanceAt(asset.last_maintenance_at || '');
    setNextMaintenanceDate(asset.next_maintenance_date || '');
    setMaintenanceNotes(asset.maintenance_notes || '');
    setNotes(asset.notes);
    setPhotoBlob(null);
    setPhotoStats('');
    if (asset.photo_url.startsWith('preset:') || !asset.photo_url) {
      setPhotoMode('preset');
      setPresetCat(
        (asset.photo_url.replace('preset:', '') as AssetCategory) || asset.category
      );
      setPhotoPreview('');
    } else {
      setPhotoMode('upload');
      setPhotoPreview(asset.photo_url);
    }
    setFormOpen(true);
  };

  const handlePhotoFile = async (file: File) => {
    try {
      const res = await compressImageFile(file);
      setPhotoMode('upload');
      setPhotoBlob(res.blob);
      setPhotoMime(res.mime_type);
      setPhotoFileName(res.file_name);
      setPhotoPreview(res.preview_url);
      const savedPct =
        res.original_size_bytes > 0
          ? Math.round(((res.original_size_bytes - res.size_bytes) / res.original_size_bytes) * 100)
          : 0;
      const pctSuffix = savedPct > 0 ? ` (-${savedPct}%)` : '';
      setPhotoStats(
        `${formatBytes(res.original_size_bytes)} → ${formatBytes(res.size_bytes)}${pctSuffix}`
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memproses foto aset.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    const cleanedCode = assetCode.trim().toUpperCase();
    if (!cleanedCode) {
      pushToast('error', 'Kode Aset wajib diisi atau klik Auto Generate.');
      return;
    }
    if (duplicateAsset) {
      pushToast(
        'error',
        `Kode Aset "${cleanedCode}" sudah dipakai oleh "${duplicateAsset.name}". Gunakan kode unik lain.`
      );
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const parsedInterval = maintenanceIntervalDays.trim()
        ? Math.max(0, parseInt(maintenanceIntervalDays.trim(), 10) || 0)
        : null;
      const saved = await saveAsset({
        id: editing?.id,
        asset_code: cleanedCode,
        name,
        serial_number: serialNumber,
        category,
        division_location: divisionLocation,
        condition,
        lifecycle_status: lifecycleStatus,
        purchase_date: purchaseDate || null,
        warranty_until: warrantyUntil || null,
        maintenance_interval_days: parsedInterval,
        last_maintenance_at: lastMaintenanceAt || null,
        next_maintenance_date: nextMaintenanceDate || null,
        maintenance_notes: maintenanceNotes,
        notes,
        preset_photo_token: photoMode === 'preset' ? makePresetToken(presetCat) : undefined,
        photo_blob: photoMode === 'upload' ? photoBlob : null,
        photo_mime: photoMime,
        photo_file_name: photoFileName,
      });
      if (saved) setFormOpen(false);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const activeAssets = useMemo(() => assets.filter((a) => !a.is_archived), [assets]);
  const archivedCount = useMemo(() => assets.filter((a) => Boolean(a.is_archived)).length, [assets]);

  const summary = useMemo(() => {
    return {
      total: activeAssets.length,
      aktif: activeAssets.filter((a) => resolveAssetLifecycleStatus(a) === 'Aktif').length,
      perbaikan: activeAssets.filter((a) => resolveAssetLifecycleStatus(a) === 'Dalam Perbaikan').length,
      spare: activeAssets.filter((a) => resolveAssetLifecycleStatus(a) === 'Cadangan/Spare').length,
      rusak: activeAssets.filter((a) => resolveAssetLifecycleStatus(a) === 'Rusak/Dihapuskan').length,
    };
  }, [activeAssets]);

  const ticketCountByAsset = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of assets) {
      const codeLower = a.asset_code.toLowerCase();
      const c = tickets.filter(
        (t) =>
          t.asset_id === a.id ||
          (t.location_asset && t.location_asset.toLowerCase().includes(codeLower))
      ).length;
      counts.set(a.id, c);
    }
    return counts;
  }, [assets, tickets]);

  const allCategoryChoices = useMemo(() => {
    const set = new Set<string>(assetCategoryOptions);
    for (const a of assets) {
      if (a.category?.trim()) set.add(a.category.trim());
    }
    return Array.from(set);
  }, [assetCategoryOptions, assets]);

  const allDivisionChoices = useMemo(() => {
    const set = new Set<string>(divisionOptions);
    for (const a of assets) {
      if (a.division_location?.trim()) set.add(a.division_location.trim());
    }
    return Array.from(set).sort();
  }, [assets, divisionOptions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets.filter((a) => {
      if (a.is_archived && !(isAdmin && showArchived)) return false;
      if (!a.is_archived && isAdmin && showArchived) return false;
      if (categoryFilter !== 'ALL' && a.category !== categoryFilter) return false;
      if (lifecycleFilter !== 'ALL' && resolveAssetLifecycleStatus(a) !== lifecycleFilter) {
        return false;
      }
      if (
        divisionFilter !== 'ALL' &&
        !(a.division_location || '').toLowerCase().includes(divisionFilter.toLowerCase())
      ) {
        return false;
      }
      if (q) {
        const hay = [
          a.asset_code,
          a.name,
          a.serial_number,
          a.division_location,
          a.notes,
          a.maintenance_notes || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [assets, categoryFilter, divisionFilter, isAdmin, lifecycleFilter, query, showArchived]);

  return (
    <div className="space-y-5">
      {/* Migration 002 Notice if Supabase table not yet created */}
      {connectionMode === 'supabase' && !assetsSchemaReady && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-start gap-2.5">
            <Database className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Tabel <strong>assets</strong> belum terdeteksi di Supabase. Data aset sementara disimpan lokal. Jalankan skrip <strong>Migrasi 002 (Aset)</strong> di menu Pengaturan &amp; SQL untuk sinkronisasi penuh.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="min-h-[36px] px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Buka SQL Migrasi
          </button>
        </div>
      )}

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Aset</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{summary.total}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Aktif</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {summary.aktif}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Dalam Perbaikan</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
            {summary.perbaikan}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Cadangan/Spare</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400">
            {summary.spare}
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Rusak/Dihapuskan</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-red-700 dark:text-red-400">
            {summary.rusak}
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari kode aset, nama perangkat, serial number, atau lokasi..."
            className="w-full min-h-[42px] pl-10 pr-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter kategori aset"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm"
          >
            <option value="ALL">Semua Kategori</option>
            {allCategoryChoices.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={divisionFilter}
            onChange={(e) => setDivisionFilter(e.target.value)}
            aria-label="Filter divisi aset"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm"
          >
            <option value="ALL">Semua Divisi</option>
            {allDivisionChoices.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={lifecycleFilter}
            onChange={(e) => setLifecycleFilter(e.target.value)}
            aria-label="Filter status siklus hidup aset"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm"
          >
            <option value="ALL">Semua Status</option>
            {ASSET_LIFECYCLE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => setBatchQRAssets(filtered)}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-50 text-xs sm:text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
          >
            <QrCode className="w-4 h-4 shrink-0" />
            <span>Label Brother</span>
          </button>

          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => setBulkA4Assets(filtered)}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-50 text-xs sm:text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>Cetak Stiker A4</span>
          </button>

          {canExportCSV && (
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => exportAssetsToCSV(filtered, ticketCountByAsset)}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-50 text-xs sm:text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>CSV ({filtered.length})</span>
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className={`min-h-[42px] inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer ${
                showArchived
                  ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <Archive className="w-4 h-4 shrink-0" />
              <span>{showArchived ? 'Aktif' : `Arsip (${archivedCount})`}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenScanner}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
          >
            <QrCode className="w-4 h-4 shrink-0" />
            <span>Scan</span>
          </button>

          {canCreate && (
            <button
              type="button"
              onClick={openCreate}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Tambah Aset</span>
            </button>
          )}
        </div>
      </div>

      {/* Asset Cards Grid */}
      {loadingData && assets.length === 0 ? (
        <AssetsSkeleton />
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Tidak ada data aset yang sesuai.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tambahkan perangkat IT baru untuk mulai melacak histori gangguan dan label QR.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((asset) => {
            const photoSrc = resolveAssetDisplayPhoto(asset);
            const tCount = ticketCountByAsset.get(asset.id) || 0;
            const lcStatus = resolveAssetLifecycleStatus(asset);
            const maintDue = getMaintenanceDueStatus(asset);
            return (
              <div
                key={asset.id}
                onClick={() => setSelectedAssetId(asset.id)}
                className="itops-hover-lift rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-md active:scale-[0.985] transition-all cursor-pointer"
              >
                <div className="aspect-[16/10] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden border-b border-slate-100 dark:border-slate-800">
                  <img
                    src={photoSrc}
                    alt={asset.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200 truncate">
                      {asset.asset_code}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold whitespace-nowrap shrink-0 ${getLifecycleBadgeClass(lcStatus)}`}
                    >
                      {lcStatus}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                    {asset.name}
                  </h3>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {asset.category}
                    {asset.division_location ? ` · ${asset.division_location}` : ''}
                  </div>
                  {asset.serial_number && (
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      S/N: {asset.serial_number}
                    </div>
                  )}
                  {(asset.is_archived || maintDue) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {asset.is_archived && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                          <Archive className="w-2.5 h-2.5" />
                          Arsip
                        </span>
                      )}
                      {maintDue && (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${maintDue.className}`}>
                          <Wrench className="w-2.5 h-2.5" />
                          {maintDue.label}
                        </span>
                      )}
                    </div>
                  )}

                  <div
                    className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {tCount} riwayat tiket
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          const txt = asset.serial_number || asset.asset_code;
                          try {
                            await navigator.clipboard.writeText(txt);
                            pushToast('success', `${asset.serial_number ? 'S/N' : 'Kode Aset'} (${txt}) disalin.`);
                          } catch {
                            pushToast('error', 'Gagal menyalin ke clipboard.');
                          }
                        }}
                        aria-label={`Salin ${asset.serial_number ? 'S/N' : 'kode'} ${asset.asset_code}`}
                        title={asset.serial_number ? `Salin S/N: ${asset.serial_number}` : `Salin Kode: ${asset.asset_code}`}
                        className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setQrAsset(asset)}
                        className="min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Label QR</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Asset Modal */}
      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs sm:p-4"
        >
          <div className="itops-modal-enter w-full sm:max-w-2xl max-h-[94vh] sm:max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editing ? `Edit Aset ${editing.asset_code}` : 'Tambah Aset Baru'}
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => setFormOpen(false)}
                aria-label="Tutup form aset"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              id="asset-master-form"
              onSubmit={handleSave}
              className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kategori
                  </label>
                  <select
                    value={category}
                    onChange={(e) => {
                      const nextCat = e.target.value as AssetCategory;
                      setCategory(nextCat);
                      if (!editing) {
                        setAssetCode(suggestCode(nextCat));
                        setPresetCat(nextCat);
                      }
                    }}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    {allCategoryChoices.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kode Aset (Unik) *
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      required
                      value={assetCode}
                      onChange={(e) => setAssetCode(e.target.value.toUpperCase())}
                      placeholder="AST-PRN-2026-001"
                      aria-invalid={Boolean(duplicateAsset)}
                      className={`flex-1 min-w-0 min-h-[42px] px-3 rounded-lg border bg-white dark:bg-slate-950 text-sm font-mono uppercase ${
                        duplicateAsset
                          ? 'border-red-500 dark:border-red-500 focus:outline-red-500'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setAssetCode(suggestCode(category))}
                      title="Buat kode aset otomatis sesuai kategori & tahun"
                      className="min-h-[42px] inline-flex items-center gap-1 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Auto Generate</span>
                    </button>
                  </div>
                  {duplicateAsset ? (
                    <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                      Kode sudah dipakai oleh &ldquo;{duplicateAsset.name}&rdquo;. Silakan ubah manual atau klik Auto Generate.
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Bisa ketik manual atau klik <strong>Auto Generate</strong> (tetap bisa diedit).
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nama Aset / Perangkat *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Epson LQ-2190 Dot Matrix Kasir 1"
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Serial Number (S/N)
                  </label>
                  <input
                    type="text"
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value)}
                    placeholder="Contoh: SN-EPS-2190-8821"
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Status Siklus Hidup
                  </label>
                  <select
                    value={lifecycleStatus}
                    onChange={(e) => {
                      const nextLc = e.target.value as AssetLifecycleStatus;
                      setLifecycleStatus(nextLc);
                      setCondition(lifecycleStatusToCondition(nextLc));
                    }}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    {ASSET_LIFECYCLE_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Detail Kondisi Teknis
                  </label>
                  <select
                    value={condition}
                    onChange={(e) => {
                      const nextCond = e.target.value as AssetCondition;
                      setCondition(nextCond);
                      setLifecycleStatus(conditionToLifecycleStatus(nextCond));
                    }}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    {ASSET_CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Divisi / Lokasi
                  </label>
                  <input
                    type="text"
                    list="asset-division-options"
                    value={divisionLocation}
                    onChange={(e) => setDivisionLocation(e.target.value)}
                    placeholder="Pilih atau ketik divisi / lokasi (mis. Finance / Kasir)"
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                  <datalist id="asset-division-options">
                    {allDivisionChoices.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tanggal Pembelian (Opsional)
                  </label>
                  <input
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Garansi Berlaku s/d (Opsional)
                  </label>
                  <input
                    type="date"
                    value={warrantyUntil}
                    onChange={(e) => setWarrantyUntil(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                  />
                </div>

                <div className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3.5 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <Wrench className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Jadwal &amp; Catatan Maintenance Berkala (Opsional)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Interval (Hari)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={maintenanceIntervalDays}
                        onChange={(e) => setMaintenanceIntervalDays(e.target.value)}
                        placeholder="mis. 90"
                        className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Maintenance Terakhir
                      </label>
                      <input
                        type="date"
                        value={lastMaintenanceAt}
                        onChange={(e) => setLastMaintenanceAt(e.target.value)}
                        className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Jadwal Berikutnya
                      </label>
                      <input
                        type="date"
                        value={nextMaintenanceDate}
                        onChange={(e) => setNextMaintenanceDate(e.target.value)}
                        className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Catatan Maintenance
                    </label>
                    <input
                      type="text"
                      value={maintenanceNotes}
                      onChange={(e) => setMaintenanceNotes(e.target.value)}
                      placeholder="Contoh: Bersihkan head printer, cek kipas & paste termal..."
                      className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Catatan Spesifikasi / Tambahan
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Spesifikasi, alamat IP statis, atau riwayat pemindahan..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
              </div>

              {/* Photo Section: Camera Upload OR Category Preset */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Foto Aset
                  </span>
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setPhotoMode('preset')}
                      className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                        photoMode === 'preset'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Pilih dari Kategori
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoMode('upload')}
                      className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                        photoMode === 'upload'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Foto Kamera / Upload
                    </button>
                  </div>
                </div>

                {photoMode === 'preset' ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3">
                      <div className="sm:col-span-8 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setLightboxItems([
                              {
                                id: 'draft-preset-photo',
                                url: getPresetSvgDataUrl(presetCat),
                                file_name: `${assetCode || 'Aset Baru'} · Ilustrasi ${presetCat}`,
                                attachment_type: 'Foto Aset',
                              },
                            ]);
                            setLightboxIdx(0);
                          }}
                          className="w-24 aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white shrink-0 cursor-pointer"
                        >
                          <img
                            src={getPresetSvgDataUrl(presetCat)}
                            alt={presetCat}
                            className="w-full h-full object-cover"
                          />
                        </button>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            Preview Foto &amp; QR Code Detail Aset
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            QR mengarah otomatis ke halaman detail aset ({assetCode.trim() || 'kode aset'}).
                          </p>
                        </div>
                      </div>
                      <div className="sm:col-span-4 flex flex-col items-center">
                        <div className="w-24 h-24">
                          <AssetQRPreview
                            value={getAssetQRValue({
                              asset_code: assetCode.trim(),
                              serial_number: serialNumber.trim(),
                            })}
                            size={120}
                            className="w-full h-full p-1.5"
                            onClick={(url) => {
                              setLightboxItems([
                                {
                                  id: 'draft-qr-preview',
                                  url,
                                  file_name: `${assetCode.trim() || 'Aset'}${serialNumber.trim() ? ` · S/N: ${serialNumber.trim()}` : ''}`,
                                  attachment_type: 'Label QR',
                                },
                              ]);
                              setLightboxIdx(0);
                            }}
                          />
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {allCategoryChoices.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setPresetCat(cat)}
                          className={`rounded-xl border overflow-hidden text-left transition-all cursor-pointer ${
                            presetCat === cat
                              ? 'border-blue-600 ring-2 ring-blue-500/30'
                              : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                          }`}
                        >
                          <img
                            src={getPresetSvgDataUrl(cat)}
                            alt={cat}
                            className="w-full aspect-[4/3] object-cover"
                          />
                          <div className="px-2 py-1 text-[10px] font-semibold text-center text-slate-700 dark:text-slate-200 truncate">
                            {cat}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const src = photoPreview || getPresetSvgDataUrl(category);
                          setLightboxItems([
                            {
                              id: 'draft-upload-photo',
                              url: src,
                              file_name: photoFileName || `${assetCode || 'Aset'} · Foto`,
                              attachment_type: 'Foto Aset',
                            },
                          ]);
                          setLightboxIdx(0);
                        }}
                        className="w-24 aspect-square rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 cursor-pointer"
                        aria-label="Perbesar preview foto aset"
                      >
                        <img
                          src={photoPreview || getPresetSvgDataUrl(category)}
                          alt="Pratinjau foto aset"
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <div className="w-24 h-24">
                        <AssetQRPreview
                          value={getAssetQRValue({
                            asset_code: assetCode.trim(),
                            serial_number: serialNumber.trim(),
                          })}
                          size={120}
                          className="w-full h-full p-1.5"
                          onClick={(url) => {
                            setLightboxItems([
                              {
                                id: 'draft-qr-preview-upload',
                                url,
                                file_name: `${assetCode.trim() || 'Aset'}${serialNumber.trim() ? ` · S/N: ${serialNumber.trim()}` : ''}`,
                                attachment_type: 'Label QR',
                              },
                            ]);
                            setLightboxIdx(0);
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex-1 space-y-2">
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Foto otomatis di-resize &amp; dikompresi (maks. 1280px, WebP/JPEG ~78%, orientasi EXIF terjaga) sebelum disimpan ke <code className="font-mono">asset-photos</code>.
                        {photoStats && (
                          <span className="block mt-0.5 font-mono text-emerald-700 dark:text-emerald-400">
                            Ukuran: {photoStats}
                          </span>
                        )}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <input
                          ref={cameraRef}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handlePhotoFile(f);
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => cameraRef.current?.click()}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium cursor-pointer"
                        >
                          <Camera className="w-4 h-4" />
                          <span>Kamera HP</span>
                        </button>
                        <input
                          ref={fileRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handlePhotoFile(f);
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => fileRef.current?.click()}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium cursor-pointer"
                        >
                          <Upload className="w-4 h-4" />
                          <span>Pilih File</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </form>

            <div className="flex flex-wrap items-center justify-start gap-2.5 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
              <button
                type="button"
                disabled={saving}
                onClick={() => setFormOpen(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium disabled:opacity-40 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                form="asset-master-form"
                disabled={saving || Boolean(duplicateAsset)}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {saving ? 'Memproses...' : editing ? 'Simpan Perubahan' : 'Simpan Aset'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Drawer & QR Modal */}
      <AssetDetailDrawer
        assetId={selectedAssetId}
        onClose={() => setSelectedAssetId(null)}
        onEdit={openEdit}
        onOpenQR={(a) => setQrAsset(a)}
        onReportIssue={onReportAssetIssue}
        onSelectTicket={onSelectTicket}
      />
      <AssetQRLabelModal
        asset={batchQRAssets ? null : qrAsset}
        assets={batchQRAssets || undefined}
        allAssets={assets}
        divisions={allDivisionChoices}
        onClose={() => {
          setQrAsset(null);
          setBatchQRAssets(null);
        }}
      />
      <BulkQRA4PrintModal
        assets={bulkA4Assets}
        onClose={() => setBulkA4Assets(null)}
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
