import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  Copy,
  Image as ImageIcon,
  Loader2,
  Package,
  Printer,
  QrCode,
  RefreshCw,
  Wrench,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getLifecycleBadgeClass,
  getMaintenanceDueStatus,
  resolveAssetDisplayPhoto,
  resolveAssetLifecycleStatus,
} from '../lib/assetPresets';
import { buildAssetDetailUrl, hasRealAssetPhoto } from '../lib/assetUrl';
import { formatDateTimeID } from '../lib/exportUtils';
import { isSafeImageUrl } from '../lib/imageCompress';
import { ASSET_STORAGE_BUCKET, getSupabaseClient } from '../lib/supabase';
import {
  ASSET_CONDITIONS,
  type Asset,
  type AssetCondition,
  type AssetHistory,
} from '../types';
import { AssetQRLabelModal, AssetQRPreview, getAssetQRValue } from './AssetQRLabelModal';
import { LightboxModal, type LightboxItem } from './LightboxModal';
import { AssetsSkeleton } from './MotionPrimitives';

interface AssetScannedDetailViewProps {
  assetCode: string;
  onReportAssetIssue: (asset: Asset) => void;
  onSelectTicket: (ticketId: string) => void;
  onOpenScanner: () => void;
  onOpenAssets: () => void;
  onBackHome: () => void;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const AssetScannedDetailView: React.FC<AssetScannedDetailViewProps> = ({
  assetCode,
  onReportAssetIssue,
  onSelectTicket,
  onOpenScanner,
  onOpenAssets,
  onBackHome,
}) => {
  const {
    assets,
    assetHistory,
    tickets,
    divisions,
    can,
    isTicketStaff,
    isSupervisor,
    currentUser,
    isOnline,
    connectionMode,
    loadingData,
    findAssetByCode,
    changeAssetCondition,
    addAssetScanNote,
    refreshData,
    pushToast,
  } = useApp();

  const [remoteAsset, setRemoteAsset] = useState<Asset | null>(null);
  const [remoteHistory, setRemoteHistory] = useState<AssetHistory[]>([]);
  const [fetchingRemote, setFetchingRemote] = useState(false);
  const [updatingCondition, setUpdatingCondition] = useState(false);
  const [scanNote, setScanNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [copiedField, setCopiedField] = useState<'code' | 'sn' | 'url' | null>(null);
  const [qrModalAsset, setQrModalAsset] = useState<Asset | null>(null);
  const [lightboxItems, setLightboxItems] = useState<LightboxItem[]>([]);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const localMatch = useMemo(() => findAssetByCode(assetCode) || null, [assetCode, findAssetByCode]);

  // Direct Supabase lookup respecting RLS so fresh photos/records resolve cleanly on deep scan URLs
  useEffect(() => {
    const cleanCode = assetCode.trim();
    if (!cleanCode || connectionMode !== 'supabase' || !currentUser) {
      setRemoteAsset(null);
      setRemoteHistory([]);
      setFetchingRemote(false);
      return;
    }

    let cancelled = false;
    setFetchingRemote(true);

    const fetchDirectAsset = async () => {
      try {
        const client = getSupabaseClient();
        let found: Asset | null = null;

        const byCodeRes = await client
          .from('assets')
          .select('*')
          .ilike('asset_code', cleanCode)
          .limit(1)
          .maybeSingle();

        if (!byCodeRes.error && byCodeRes.data) {
          found = byCodeRes.data as Asset;
        } else {
          const bySnRes = await client
            .from('assets')
            .select('*')
            .ilike('serial_number', cleanCode)
            .limit(1)
            .maybeSingle();
          if (!bySnRes.error && bySnRes.data) {
            found = bySnRes.data as Asset;
          } else if (UUID_REGEX.test(cleanCode)) {
            const byIdRes = await client
              .from('assets')
              .select('*')
              .eq('id', cleanCode)
              .limit(1)
              .maybeSingle();
            if (!byIdRes.error && byIdRes.data) {
              found = byIdRes.data as Asset;
            }
          }
        }

        // Safe fallback RPC (migration 009) so role "user" can still open QR card & report issue
        if (!found) {
          try {
            const rpcRes = await client.rpc('lookup_asset_qr_card', { p_code: cleanCode });
            if (!rpcRes.error && Array.isArray(rpcRes.data) && rpcRes.data.length > 0) {
              const row = rpcRes.data[0] as Partial<Asset>;
              found = {
                id: String(row.id || ''),
                asset_code: String(row.asset_code || cleanCode),
                name: String(row.name || 'Perangkat IT'),
                serial_number: String(row.serial_number || ''),
                category: String(row.category || 'Lainnya'),
                division_location: String(row.division_location || ''),
                condition: (row.condition as AssetCondition) || 'Baik',
                lifecycle_status: (row.lifecycle_status as Asset['lifecycle_status']) ?? null,
                purchase_date: row.purchase_date ?? null,
                warranty_until: row.warranty_until ?? null,
                maintenance_interval_days: row.maintenance_interval_days ?? null,
                last_maintenance_at: row.last_maintenance_at ?? null,
                next_maintenance_date: row.next_maintenance_date ?? null,
                maintenance_notes: String(row.maintenance_notes || ''),
                is_archived: Boolean(row.is_archived),
                notes: String(row.notes || ''),
                photo_path: String(row.photo_path || ''),
                photo_url: String(row.photo_url || ''),
                created_by: null,
                created_at: String(row.updated_at || new Date().toISOString()),
                updated_at: String(row.updated_at || new Date().toISOString()),
              };
            }
          } catch {
            // migration 009 RPC may not be applied yet
          }
        }

        if (!found || cancelled) {
          if (!cancelled) {
            setRemoteAsset(null);
            setRemoteHistory([]);
          }
          return;
        }

        if (found.photo_path) {
          const { data: signed } = await client.storage
            .from(ASSET_STORAGE_BUCKET)
            .createSignedUrl(found.photo_path, 60 * 60 * 6);
          if (signed?.signedUrl) {
            found = { ...found, photo_url: signed.signedUrl };
          }
        }

        const histRes = await client
          .from('asset_history')
          .select('*')
          .eq('asset_id', found.id)
          .order('created_at', { ascending: false })
          .limit(50);

        if (!cancelled) {
          setRemoteAsset(found);
          if (!histRes.error && Array.isArray(histRes.data)) {
            setRemoteHistory(histRes.data as AssetHistory[]);
          }
        }
      } catch {
        // Fallback gracefully to localMatch when offline or RLS restricts
      } finally {
        if (!cancelled) setFetchingRemote(false);
      }
    };

    void fetchDirectAsset();
    return () => {
      cancelled = true;
    };
  }, [assetCode, connectionMode, currentUser]);

  const asset = useMemo(() => {
    if (localMatch && remoteAsset && localMatch.id === remoteAsset.id) {
      return {
        ...localMatch,
        ...remoteAsset,
        photo_url: remoteAsset.photo_url || localMatch.photo_url,
      };
    }
    return localMatch || remoteAsset || null;
  }, [localMatch, remoteAsset]);

  const linkedTickets = useMemo(() => {
    if (!asset) return [];
    const codeLower = asset.asset_code.toLowerCase();
    const nameLower = asset.name.toLowerCase();
    return tickets.filter(
      (t) =>
        t.asset_id === asset.id ||
        (t.asset_code && t.asset_code.toLowerCase() === codeLower) ||
        (t.location_asset &&
          (t.location_asset.toLowerCase().includes(codeLower) ||
            (nameLower.length >= 3 && t.location_asset.toLowerCase().includes(nameLower))))
    );
  }, [asset, tickets]);

  const linkedAttachments = useMemo(() => {
    const out: {
      id: string;
      url: string;
      file_name: string;
      attachment_type: string;
    }[] = [];
    for (const t of linkedTickets) {
      for (const att of t.attachments || []) {
        out.push({
          id: att.id,
          url: att.preview_url,
          file_name: `${t.ticket_code} · ${att.file_name}`,
          attachment_type: att.attachment_type,
        });
      }
    }
    return out;
  }, [linkedTickets]);

  const historyList = useMemo(() => {
    if (!asset) return [];
    const fromCtx = assetHistory.filter((h) => h.asset_id === asset.id);
    return fromCtx.length >= remoteHistory.length ? fromCtx : remoteHistory;
  }, [asset, assetHistory, remoteHistory]);

  const divisionNames = useMemo(
    () => divisions.filter((d) => d.is_active).map((d) => d.name),
    [divisions]
  );

  const handleCopy = async (val: string, label: string, field: 'code' | 'sn' | 'url') => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(field);
      pushToast('success', `${label} disalin ke clipboard.`);
      window.setTimeout(() => setCopiedField(null), 1600);
    } catch {
      pushToast('error', `Gagal menyalin ${label}.`);
    }
  };

  const handleConditionChange = async (next: AssetCondition) => {
    if (!asset || next === asset.condition) return;
    setUpdatingCondition(true);
    try {
      const ok = await changeAssetCondition(asset, next);
      if (ok) {
        setRemoteAsset((prev) =>
          prev && prev.id === asset.id
            ? { ...prev, condition: next, updated_at: new Date().toISOString() }
            : prev
        );
      }
    } finally {
      setUpdatingCondition(false);
    }
  };

  const canCreateTicket =
    !isSupervisor && (can('quick_log', 'create') || can('tickets', 'create'));
  const canViewAssetTicketHistory = isTicketStaff || isSupervisor;
  const canEditAsset = can('assets', 'edit') || can('scan_asset', 'edit');
  const canOpenAssets = can('assets', 'view');
  const canOpenScan = can('scan_asset', 'view');

  if (!asset && (loadingData || fetchingRemote)) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-blue-400 shrink-0" />
          <span>
            Memuat detail aset <strong className="font-mono">{assetCode}</strong> dari server...
          </span>
        </div>
        <AssetsSkeleton />
      </div>
    );
  }

  if (!asset) {
    return (
      <section className="rounded-2xl border border-red-200 dark:border-red-900/70 bg-white dark:bg-slate-900 p-6 sm:p-8 text-center space-y-4 shadow-sm">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 flex items-center justify-center text-red-600 dark:text-red-400">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Aset Tidak Ditemukan
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Kode <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{assetCode}</span>{' '}
            tidak ditemukan pada data aset yang dapat diakses akun Anda, atau belum terdaftar di Master Aset.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Menu</span>
          </button>
          {canOpenScan && (
            <button
              type="button"
              onClick={onOpenScanner}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              <span>Buka Scanner QR</span>
            </button>
          )}
          {canOpenAssets && (
            <button
              type="button"
              onClick={onOpenAssets}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Package className="w-4 h-4" />
              <span>Master Aset</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  const photoSrc = resolveAssetDisplayPhoto(asset);
  const hasUploadedPhoto = hasRealAssetPhoto(asset);
  const qrUrlValue = getAssetQRValue(asset) || buildAssetDetailUrl(asset);
  const lifecycleStatus = resolveAssetLifecycleStatus(asset);
  const maintDue = getMaintenanceDueStatus(asset);

  const handleSaveScanNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanNote.trim() || savingNote) return;
    setSavingNote(true);
    try {
      const ok = await addAssetScanNote({ asset, note: scanNote });
      if (ok) setScanNote('');
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Main Scanned Asset Hero & Details Card */}
      <section
        aria-label={`Detail aset ${asset.asset_code}`}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm"
      >
        {/* Top Banner */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#0f172a] via-[#132a42] to-[#134e4a] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/12 border border-white/15 font-semibold text-[11px]">
                <QrCode className="w-3 h-3" />
                <span>Detail Aset via Scan QR</span>
              </span>
              <span className="font-mono font-bold text-emerald-300">{asset.asset_code}</span>
              <button
                type="button"
                onClick={() => void handleCopy(asset.asset_code, 'Kode Aset', 'code')}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-semibold cursor-pointer"
              >
                {copiedField === 'code' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedField === 'code' ? 'Tersalin' : 'Salin'}</span>
              </button>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-white leading-snug">
              {asset.name}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void refreshData()}
              aria-label="Segarkan data aset"
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${fetchingRemote ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
            {canOpenScan && (
              <button
                type="button"
                onClick={onOpenScanner}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Scan Lain</span>
              </button>
            )}
          </div>
        </div>

        {/* Photo + QR + Metadata Body */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Photo + QR Preview */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-3 content-start">
            <button
              type="button"
              onClick={() => {
                setLightboxItems([
                  {
                    id: `detail-photo-${asset.id}`,
                    url: photoSrc,
                    file_name: `${asset.asset_code} · ${asset.name}`,
                    attachment_type: hasUploadedPhoto ? 'Foto Aset' : 'Placeholder Kategori',
                  },
                ]);
                setLightboxIdx(0);
              }}
              aria-label="Perbesar foto aset"
              className="relative aspect-square rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 group cursor-pointer"
            >
              <img
                src={photoSrc}
                alt={asset.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-1.5 left-1.5 right-1.5 rounded-lg bg-slate-950/75 px-2 py-0.5 text-[10px] font-medium text-white truncate text-center">
                {hasUploadedPhoto ? 'Foto Fisik Aset' : 'Placeholder (Belum Ada Foto)'}
              </span>
              <span className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/30 flex items-center justify-center transition-colors">
                <ZoomIn className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
              </span>
            </button>

            <div className="flex flex-col">
              <AssetQRPreview
                value={qrUrlValue}
                size={180}
                className="w-full aspect-square"
                onClick={(dataUrl) => {
                  setLightboxItems([
                    {
                      id: `detail-qr-${asset.id}`,
                      url: dataUrl,
                      file_name: `${asset.asset_code}${asset.serial_number ? ` · S/N: ${asset.serial_number}` : ''}`,
                      attachment_type: 'Label QR',
                    },
                  ]);
                  setLightboxIdx(0);
                }}
              />
            </div>

            <div className="col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
              <div className="min-w-0">
                <div className="font-mono font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {asset.asset_code} · S/N: {asset.serial_number || '-'}
                </div>
                <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {qrUrlValue}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy(qrUrlValue, 'Tautan QR Aset', 'url')}
                className="min-h-[28px] inline-flex items-center gap-1 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0 cursor-pointer"
              >
                {copiedField === 'url' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedField === 'url' ? 'Tersalin' : 'Salin URL'}</span>
              </button>
            </div>
          </div>

          {/* Right: Complete Info & Quick Actions */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Status Siklus Hidup &amp; Kondisi
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-md border text-xs font-bold ${getLifecycleBadgeClass(lifecycleStatus)}`}
                    >
                      {lifecycleStatus}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      ({asset.condition})
                    </span>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {asset.category}
                </span>
              </div>

              {(maintDue || asset.maintenance_notes || asset.last_maintenance_at) && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-3.5 py-2.5 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Maintenance Berkala
                    </span>
                    {maintDue && (
                      <span className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${maintDue.className}`}>
                        {maintDue.label}
                      </span>
                    )}
                  </div>
                  {asset.last_maintenance_at && (
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Terakhir: {asset.last_maintenance_at}
                      {asset.maintenance_interval_days ? ` · Tiap ${asset.maintenance_interval_days} hari` : ''}
                    </div>
                  )}
                  {asset.maintenance_notes && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {asset.maintenance_notes}
                    </p>
                  )}
                </div>
              )}

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-xs">
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Serial Number (S/N)</dt>
                  <dd className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono font-semibold text-slate-900 dark:text-slate-100 break-all">
                    <span>{asset.serial_number || '—'}</span>
                    {asset.serial_number && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(asset.serial_number, 'Serial Number', 'sn')}
                        className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-sans font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
                      >
                        {copiedField === 'sn' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedField === 'sn' ? 'Tersalin' : 'Salin'}</span>
                      </button>
                    )}
                  </dd>
                </div>

                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Divisi / Lokasi</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                    {asset.division_location || '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Tanggal Pembelian</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {asset.purchase_date || '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Masa Garansi s/d</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {asset.warranty_until || '—'}
                  </dd>
                </div>

                <div className="sm:col-span-2">
                  <dt className="text-slate-500 dark:text-slate-400">Catatan Aset</dt>
                  <dd className="mt-0.5 text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                    {asset.notes || 'Tidak ada catatan tambahan.'}
                  </dd>
                </div>

                <div className="sm:col-span-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  Diperbarui: {formatDateTimeID(asset.updated_at)}
                </div>
              </dl>
            </div>

            {/* Quick Action Buttons (left-aligned with flex-wrap & safe spacing) */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-start gap-2.5">
                {canCreateTicket && (
                  <button
                    type="button"
                    onClick={() => onReportAssetIssue(asset)}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white text-xs font-semibold transition-all cursor-pointer"
                  >
                    <Wrench className="w-4 h-4 shrink-0" />
                    <span>Laporkan Masalah</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setQrModalAsset(asset)}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 active:scale-[0.98] text-xs font-semibold text-slate-800 dark:text-slate-100 transition-all cursor-pointer"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>Cetak Ulang Label</span>
                </button>

                {canOpenAssets && (
                  <button
                    type="button"
                    onClick={onOpenAssets}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Package className="w-4 h-4 shrink-0" />
                    <span>Semua Aset</span>
                  </button>
                )}
              </div>

              {canEditAsset && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                      <span>Ubah Kondisi Cepat:</span>
                      <select
                        aria-label="Ubah kondisi aset"
                        disabled={updatingCondition}
                        value={asset.condition}
                        onChange={(e) => void handleConditionChange(e.target.value as AssetCondition)}
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      >
                        {ASSET_CONDITIONS.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <form onSubmit={handleSaveScanNote} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={scanNote}
                      onChange={(e) => setScanNote(e.target.value)}
                      placeholder={
                        isOnline
                          ? 'Catat hasil cek/scan lapangan...'
                          : 'Offline: catatan scan masuk antrean lokal...'
                      }
                      className="flex-1 min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={!scanNote.trim() || savingNote}
                      className="min-h-[38px] px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      Simpan Catatan
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Linked Ticket Evidence Gallery (Admin IT, Teknisi, Supervisor only) */}
      {canViewAssetTicketHistory && linkedAttachments.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Galeri Foto &amp; Lampiran Terkait ({linkedAttachments.length})</span>
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {linkedAttachments.map((att, idx) => {
              const safeUrl = isSafeImageUrl(att.url) ? att.url : '';
              return (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => {
                    setLightboxItems(linkedAttachments);
                    setLightboxIdx(idx);
                  }}
                  className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 group cursor-pointer"
                >
                  {safeUrl ? (
                    <img
                      src={safeUrl}
                      alt={att.file_name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[11px] text-slate-400">
                      Foto Lampiran
                    </div>
                  )}
                  <span className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/35 flex items-center justify-center transition-colors">
                    <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Linked Tickets (Admin IT, Teknisi, Supervisor only) & Asset Change History */}
      {(canViewAssetTicketHistory || canOpenAssets) && (
        <div
          className={`grid grid-cols-1 gap-4 ${
            canViewAssetTicketHistory && canOpenAssets ? 'lg:grid-cols-2' : ''
          }`}
        >
          {canViewAssetTicketHistory && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Riwayat Tiket Aset ({linkedTickets.length})
              </h3>
              {linkedTickets.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Belum ada tiket perbaikan atau laporan masalah yang terhubung ke aset ini.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  {linkedTickets.map((t) => (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() => onSelectTicket(t.id)}
                        className="itops-interactive-row w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                            {t.ticket_code}
                          </span>
                          <span className="font-semibold text-slate-600 dark:text-slate-300">
                            {t.status} · {t.priority}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {t.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          PIC: {t.pic_name || '-'} · {formatDateTimeID(t.created_at)}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {canOpenAssets && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Riwayat Perubahan Aset ({historyList.length})
              </h3>
              {historyList.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Belum ada catatan perubahan status atau informasi aset.
                </p>
              ) : (
                <ol className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {historyList.map((h) => (
                    <li key={h.id} className="py-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {h.action}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                          {formatDateTimeID(h.created_at)}
                        </span>
                      </div>
                      <div className="mt-0.5 text-slate-600 dark:text-slate-400">
                        Oleh {h.actor_name}
                        {h.old_value && h.new_value ? ` · ${h.old_value} → ${h.new_value}` : ''}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          )}
        </div>
      )}

      <AssetQRLabelModal
        asset={qrModalAsset}
        allAssets={assets}
        divisions={divisionNames}
        onClose={() => setQrModalAsset(null)}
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
