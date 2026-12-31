import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  Check,
  Copy,
  Edit3,
  Image as ImageIcon,
  QrCode,
  Send,
  Trash2,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getLifecycleBadgeClass,
  getMaintenanceDueStatus,
  resolveAssetDisplayPhoto,
  resolveAssetLifecycleStatus,
} from '../lib/assetPresets';
import { formatDateTimeID } from '../lib/exportUtils';
import { isSafeImageUrl } from '../lib/imageCompress';
import {
  ASSET_CONDITIONS,
  type Asset,
  type AssetCondition,
} from '../types';
import { AssetQRPreview, getAssetQRValue } from './AssetQRLabelModal';
import { LightboxModal, type LightboxItem } from './LightboxModal';

interface AssetDetailDrawerProps {
  assetId: string | null;
  onClose: () => void;
  onEdit: (asset: Asset) => void;
  onOpenQR: (asset: Asset) => void;
  onReportIssue: (asset: Asset) => void;
  onSelectTicket: (ticketId: string) => void;
}

export const AssetDetailDrawer: React.FC<AssetDetailDrawerProps> = ({
  assetId,
  onClose,
  onEdit,
  onOpenQR,
  onReportIssue,
  onSelectTicket,
}) => {
  const {
    assets,
    assetHistory,
    tickets,
    can,
    isAdmin,
    isOnline,
    changeAssetCondition,
    deleteAsset,
    archiveAsset,
    restoreAsset,
    addAssetScanNote,
    pushToast,
  } = useApp();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [scanNote, setScanNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [copiedField, setCopiedField] = useState<'code' | 'sn' | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [customLightboxItems, setCustomLightboxItems] = useState<LightboxItem[] | null>(null);
  const [customLightboxIdx, setCustomLightboxIdx] = useState<number | null>(null);

  const handleCopyValue = async (val: string, label: string, field: 'code' | 'sn') => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(field);
      pushToast('success', `${label} (${val}) disalin.`);
      window.setTimeout(() => setCopiedField(null), 1600);
    } catch {
      pushToast('error', `Gagal menyalin ${label}.`);
    }
  };

  useEffect(() => {
    if (!assetId) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && lightboxIdx === null && customLightboxIdx === null) {
        onClose();
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [assetId, customLightboxIdx, lightboxIdx, onClose]);

  const asset = assets.find((a) => a.id === assetId);

  const linkedTickets = useMemo(() => {
    if (!asset) return [];
    const codeLower = asset.asset_code.toLowerCase();
    const nameLower = asset.name.toLowerCase();
    return tickets.filter(
      (t) =>
        t.asset_id === asset.id ||
        (t.location_asset &&
          (t.location_asset.toLowerCase().includes(codeLower) ||
            t.location_asset.toLowerCase().includes(nameLower)))
    );
  }, [asset, tickets]);

  const linkedAttachments = useMemo(() => {
    const out: {
      id: string;
      url: string;
      file_name: string;
      attachment_type: string;
      size_bytes: number;
    }[] = [];
    for (const t of linkedTickets) {
      for (const att of t.attachments || []) {
        out.push({
          id: att.id,
          url: att.preview_url,
          file_name: `${t.ticket_code} · ${att.file_name}`,
          attachment_type: att.attachment_type,
          size_bytes: att.size_bytes,
        });
      }
    }
    return out;
  }, [linkedTickets]);

  const historyList = useMemo(
    () => (asset ? assetHistory.filter((h) => h.asset_id === asset.id) : []),
    [asset, assetHistory]
  );

  if (!assetId || !asset) return null;

  const photoSrc = resolveAssetDisplayPhoto(asset);
  const lifecycleStatus = resolveAssetLifecycleStatus(asset);
  const maintDue = getMaintenanceDueStatus(asset);
  const hasLinkedTickets = linkedTickets.length > 0;
  const canEdit = can('assets', 'edit') || can('scan_asset', 'edit');
  const canDelete = can('assets', 'delete');
  const canLog = can('quick_log', 'create');

  const handleDelete = async () => {
    const ok = await deleteAsset(asset.id);
    if (ok) onClose();
  };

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
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Detail aset ${asset.asset_code}`}
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-xs"
    >
      <div
        className="itops-drawer-enter w-full max-w-2xl h-full flex flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                {asset.asset_code}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyValue(asset.asset_code, 'Kode Aset', 'code')}
                aria-label="Salin kode aset"
                title="Salin kode aset"
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
              >
                {copiedField === 'code' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedField === 'code' ? 'Tersalin' : 'Salin'}</span>
              </button>
              <span aria-hidden="true">·</span>
              <span>{asset.category}</span>
              <span aria-hidden="true">·</span>
              <span
                className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${getLifecycleBadgeClass(lifecycleStatus)}`}
              >
                {lifecycleStatus}
              </span>
              {asset.is_archived && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                  <Archive className="w-2.5 h-2.5" />
                  Diarsipkan
                </span>
              )}
            </div>
            <h2 className="mt-0.5 text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 leading-snug">
              {asset.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail aset"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Strip */}
        <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {canLog && (
              <button
                type="button"
                onClick={() => onReportIssue(asset)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Catat Gangguan Aset Ini</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenQR(asset)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Label QR</span>
            </button>
            {can('assets', 'edit') && (
              <button
                type="button"
                onClick={() => onEdit(asset)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              asset.is_archived ? (
                <button
                  type="button"
                  onClick={() => void restoreAsset(asset.id)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                >
                  <ArchiveRestore className="w-3.5 h-3.5" />
                  <span>Pulihkan</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await archiveAsset(asset.id);
                    if (ok) onClose();
                  }}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-xs font-semibold text-amber-800 dark:text-amber-300 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Arsipkan</span>
                </button>
              )
            )}
            {canDelete && !hasLinkedTickets && (
              confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    className="min-h-[34px] px-2.5 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-medium cursor-pointer"
                  >
                    Ya, Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[34px] px-2.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[36px] inline-flex items-center gap-1 px-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Photo & Specs */}
          <section className="grid grid-cols-1 sm:grid-cols-12 gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div className="sm:col-span-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCustomLightboxItems([
                    {
                      id: `asset-photo-${asset.id}`,
                      url: photoSrc,
                      file_name: `${asset.asset_code} · ${asset.name}`,
                      attachment_type: 'Foto Aset',
                    },
                  ]);
                  setCustomLightboxIdx(0);
                }}
                aria-label="Perbesar foto aset"
                className="relative aspect-square w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 group cursor-pointer"
              >
                <img
                  src={photoSrc}
                  alt={asset.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <span className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/35 flex items-center justify-center transition-colors">
                  <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                </span>
              </button>
              <div className="flex flex-col items-center">
                <AssetQRPreview
                  value={getAssetQRValue(asset)}
                  size={160}
                  className="w-full aspect-square"
                  onClick={(dataUrl) => {
                    setCustomLightboxItems([
                      {
                        id: `asset-qr-${asset.id}`,
                        url: dataUrl,
                        file_name: `${asset.asset_code}${asset.serial_number ? ` · S/N: ${asset.serial_number}` : ''}`,
                        attachment_type: 'Label QR',
                      },
                    ]);
                    setCustomLightboxIdx(0);
                  }}
                />
              </div>
              <div className="col-span-2 text-center font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {asset.asset_code} · S/N: {asset.serial_number || '-'}
              </div>
            </div>

            <div className="sm:col-span-7 space-y-3">
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Serial Number (S/N)</dt>
                  <dd className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono font-medium text-slate-900 dark:text-slate-100 break-all">
                    <span>{asset.serial_number || '-'}</span>
                    {asset.serial_number && (
                      <button
                        type="button"
                        onClick={() => void handleCopyValue(asset.serial_number, 'Serial Number', 'sn')}
                        aria-label="Salin serial number"
                        title="Salin serial number"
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
                  <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                    {asset.division_location || '-'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Tanggal Pembelian</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {asset.purchase_date || '-'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Masa Garansi s/d</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {asset.warranty_until || '-'}
                  </dd>
                </div>
              </dl>

              {canEdit && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Ubah Kondisi Cepat
                  </label>
                  <select
                    value={asset.condition}
                    onChange={(e) =>
                      void changeAssetCondition(asset, e.target.value as AssetCondition)
                    }
                    className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
                  >
                    {ASSET_CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {asset.notes && (
                <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {asset.notes}
                </div>
              )}
            </div>
          </section>

          {hasLinkedTickets && canDelete && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
              Aset ini memiliki <strong>{linkedTickets.length} riwayat tiket</strong> sehingga dilindungi dari hapus permanen. Gunakan tombol <strong>Arsipkan</strong> (Admin IT) atau ubah status menjadi <strong>Rusak/Dihapuskan</strong>.
            </div>
          )}

          {/* Maintenance Schedule Card */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Jadwal &amp; Catatan Maintenance Berkala</span>
              </h3>
              {maintDue && (
                <span className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${maintDue.className}`}>
                  {maintDue.label}
                </span>
              )}
            </div>
            <dl className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Interval</dt>
                <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                  {asset.maintenance_interval_days ? `${asset.maintenance_interval_days} hari` : '-'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Terakhir</dt>
                <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                  {asset.last_maintenance_at || '-'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Berikutnya</dt>
                <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                  {asset.next_maintenance_date || '-'}
                </dd>
              </div>
            </dl>
            {asset.maintenance_notes && (
              <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line border-t border-slate-200 dark:border-slate-800 pt-2">
                {asset.maintenance_notes}
              </p>
            )}
            {canEdit && (
              <form onSubmit={handleSaveScanNote} className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <input
                  type="text"
                  value={scanNote}
                  onChange={(e) => setScanNote(e.target.value)}
                  placeholder={isOnline ? 'Tambah catatan inspeksi / maintenance...' : 'Offline: catatan akan masuk antrean lokal...'}
                  className="flex-1 min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
                <button
                  type="submit"
                  disabled={!scanNote.trim() || savingNote}
                  className="min-h-[36px] inline-flex items-center gap-1 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  <Send className="w-3 h-3" />
                  <span>Simpan</span>
                </button>
              </form>
            )}
          </section>

          {/* Linked Tickets */}
          <section className="space-y-3 border-b border-slate-200 dark:border-slate-800 pb-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Riwayat Gangguan &amp; Tiket ({linkedTickets.length})
            </h3>
            {linkedTickets.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Belum ada tiket gangguan yang terhubung ke aset ini.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                {linkedTickets.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => onSelectTicket(t.id)}
                      className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                          {t.ticket_code}
                        </span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {t.status} · {t.priority}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100">
                        {t.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        PIC: {t.pic_name || '-'} · {formatDateTimeID(t.created_at)}
                        {(t.attachments?.length || 0) > 0 && ` · ${t.attachments?.length} bukti`}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Linked WA / Photo Evidence */}
          {linkedAttachments.length > 0 && (
            <section className="space-y-3 border-b border-slate-200 dark:border-slate-800 pb-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4" />
                <span>Bukti Foto &amp; Screenshot WA Sebelumnya ({linkedAttachments.length})</span>
              </h3>
              <div className="grid grid-cols-3 gap-2.5">
                {linkedAttachments.map((att, idx) => {
                  const safeUrl = isSafeImageUrl(att.url) ? att.url : '';
                  return (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => setLightboxIdx(idx)}
                      className="relative aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 group cursor-pointer"
                    >
                      {safeUrl ? (
                        <img
                          src={safeUrl}
                          alt={att.file_name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-400">
                          Gambar
                        </div>
                      )}
                      <div className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/40 flex items-center justify-center transition-colors">
                        <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Asset History */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Riwayat Perubahan Aset ({historyList.length})
            </h3>
            {historyList.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Belum ada riwayat perubahan kondisi.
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
        </div>
      </div>

      <LightboxModal
        items={customLightboxItems || linkedAttachments}
        activeIndex={customLightboxItems ? customLightboxIdx : lightboxIdx}
        onClose={() => {
          setCustomLightboxIdx(null);
          setCustomLightboxItems(null);
          setLightboxIdx(null);
        }}
        onChangeIndex={(i) => {
          if (customLightboxItems) setCustomLightboxIdx(i);
          else setLightboxIdx(i);
        }}
      />
    </div>
  );
};
