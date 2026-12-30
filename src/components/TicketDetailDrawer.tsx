import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  ImagePlus,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  formatDateTimeID,
  formatDurationMinutes,
  formatWhatsAppSummary,
} from '../lib/exportUtils';
import { formatBytes, isSafeImageUrl } from '../lib/imageCompress';
import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type PendingAttachmentDraft,
  type Ticket,
  type TicketPriority,
  type TicketStatus,
} from '../types';
import { EvidenceUploader } from './EvidenceUploader';
import { LightboxModal } from './LightboxModal';

interface TicketDetailDrawerProps {
  ticketId: string | null;
  onClose: () => void;
}

const statusTextClass = (status: TicketStatus): string => {
  switch (status) {
    case 'Resolved':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'In Progress':
      return 'text-blue-700 dark:text-blue-400';
    case 'Pending':
      return 'text-amber-700 dark:text-amber-400';
    default:
      return 'text-slate-800 dark:text-slate-200';
  }
};

export const TicketDetailDrawer: React.FC<TicketDetailDrawerProps> = ({
  ticketId,
  onClose,
}) => {
  const {
    tickets,
    history,
    profiles,
    can,
    updateTicket,
    advanceTicketStatus,
    deleteTicket,
    addAttachmentsToTicket,
    deleteAttachment,
    pushToast,
  } = useApp();

  const ticket: Ticket | undefined = tickets.find((t) => t.id === ticketId);
  const ticketHistory = history.filter((h) => h.ticket_id === ticketId);
  const attachments = ticket?.attachments || [];

  const [solution, setSolution] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<TicketStatus>('Open');
  const [priority, setPriority] = useState<TicketPriority>('Sedang');
  const [picId, setPicId] = useState('');
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showAddPhotos, setShowAddPhotos] = useState(false);
  const [newDrafts, setNewDrafts] = useState<PendingAttachmentDraft[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    if (ticket) {
      setSolution(ticket.solution || '');
      setNotes(ticket.notes || '');
      setStatus(ticket.status);
      setPriority(ticket.priority);
      setPicId(ticket.pic_id || '');
      setConfirmDelete(false);
      setShowAddPhotos(false);
      setNewDrafts([]);
    }
  }, [ticket?.id, ticket?.status, ticket?.priority, ticket?.pic_id, ticket?.solution, ticket?.notes]);

  useEffect(() => {
    if (!ticketId) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && lightboxIndex === null && !saving && !uploadingPhotos) {
        onClose();
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [lightboxIndex, onClose, saving, ticketId, uploadingPhotos]);

  if (!ticketId || !ticket) return null;

  const canEdit = can('tickets', 'edit');
  const canDelete = can('tickets', 'delete');

  const handleCopyWA = async () => {
    const text = formatWhatsAppSummary(ticket);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      pushToast('success', 'Ringkasan laporan disalin — siap tempel ke WhatsApp.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      pushToast('error', 'Browser tidak mengizinkan salin otomatis.');
    }
  };

  const handleSaveDetails = async () => {
    const pic = profiles.find((p) => p.id === picId);
    setSaving(true);
    try {
      await updateTicket(ticket.id, {
        status,
        priority,
        notes,
        solution,
        pic_id: pic?.id || null,
        pic_name: pic?.full_name || ticket.pic_name,
        resolved_at:
          status === 'Resolved'
            ? ticket.resolved_at || new Date().toISOString()
            : status === 'Open'
            ? null
            : ticket.resolved_at,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleUploadNewDrafts = async () => {
    if (newDrafts.length === 0) return;
    setUploadingPhotos(true);
    try {
      await addAttachmentsToTicket(ticket.id, newDrafts);
      setNewDrafts([]);
      setShowAddPhotos(false);
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleDeleteTicket = async () => {
    const ok = await deleteTicket(ticket.id);
    if (ok) onClose();
  };

  const nextActionLabel: Record<TicketStatus, string> = {
    Open: 'Mulai Kerjakan',
    Pending: 'Lanjutkan',
    'In Progress': 'Tandai Selesai',
    Resolved: 'Buka Kembali',
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Detail tiket ${ticket.ticket_code}`}
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-xs"
    >
      <div
        className="itops-drawer-enter w-full max-w-2xl h-full flex flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {ticket.ticket_code}
              </span>
              <span aria-hidden="true">·</span>
              <span>{ticket.source}</span>
              <span aria-hidden="true">·</span>
              <span>{ticket.category}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${statusTextClass(ticket.status)}`}>
                {ticket.status}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 leading-snug">
              {ticket.title}
            </h2>
          </div>

          <button
            type="button"
            disabled={saving || uploadingPhotos}
            onClick={onClose}
            aria-label="Tutup detail"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Strip */}
        <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={() => void advanceTicketStatus(ticket)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>{nextActionLabel[ticket.status]}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleCopyWA()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Ringkasan WA</span>
                </>
              )}
            </button>
          </div>

          {canDelete && (
            <div>
              {confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleDeleteTicket()}
                    className="min-h-[34px] px-2.5 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-medium cursor-pointer"
                  >
                    Ya, Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[34px] px-2.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Clean Metadata Summary */}
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 text-xs border-b border-slate-200 dark:border-slate-800 pb-5">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Pelapor</dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                {ticket.reporter_name}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Divisi</dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                {ticket.reporter_division || '-'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Lokasi / Aset</dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                {ticket.location_asset || '-'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Waktu Mulai</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatDateTimeID(ticket.started_at)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Waktu Selesai</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {ticket.resolved_at ? formatDateTimeID(ticket.resolved_at) : '-'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Durasi</dt>
              <dd className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {formatDurationMinutes(ticket.started_at, ticket.resolved_at)}
              </dd>
            </div>
          </dl>

          {/* Editable Controls (for Admin/Teknisi) or Read-Only View */}
          <section className="space-y-3.5 border-b border-slate-200 dark:border-slate-800 pb-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Status Penanganan & Catatan
            </h3>

            {canEdit ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as TicketStatus)}
                      className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
                    >
                      {TICKET_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Prioritas
                    </label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as TicketPriority)}
                      className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
                    >
                      {TICKET_PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      PIC / Teknisi
                    </label>
                    <select
                      value={picId}
                      onChange={(e) => setPicId(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
                    >
                      <option value="">— Belum Ditugaskan —</option>
                      {profiles
                        .filter((p) => p.is_active)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.full_name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Catatan Kendala
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Tindakan / Solusi
                  </label>
                  <textarea
                    rows={3}
                    value={solution}
                    onChange={(e) => setSolution(e.target.value)}
                    placeholder="Catat langkah penyelesaian atau komponen yang diganti..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>

                <div className="flex flex-wrap justify-start gap-2.5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveDetails()}
                    className="min-h-[40px] px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
                  >
                    {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Catatan Kendala
                  </div>
                  <p className="mt-1 whitespace-pre-line">{ticket.notes || '-'}</p>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Tindakan / Solusi
                  </div>
                  <p className="mt-1 whitespace-pre-line">{ticket.solution || '-'}</p>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  PIC: <span className="font-medium text-slate-900 dark:text-slate-100">{ticket.pic_name || '-'}</span> · Prioritas: <span className="font-medium text-slate-900 dark:text-slate-100">{ticket.priority}</span>
                </div>
              </div>
            )}
          </section>

          {/* Attachments Gallery */}
          <section className="space-y-3 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Galeri Bukti Foto & Screenshot WA ({attachments.length})
              </h3>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setShowAddPhotos((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>{showAddPhotos ? 'Tutup Upload' : 'Tambah Bukti'}</span>
                </button>
              )}
            </div>

            {showAddPhotos && canEdit && (
              <div className="space-y-2.5">
                <EvidenceUploader
                  drafts={newDrafts}
                  onChange={setNewDrafts}
                  defaultType="Foto Setelah Perbaikan"
                  compact
                  onError={(m) => pushToast('error', m)}
                />
                {newDrafts.length > 0 && (
                  <div className="flex flex-wrap justify-start gap-2.5">
                    <button
                      type="button"
                      disabled={uploadingPhotos}
                      onClick={() => void handleUploadNewDrafts()}
                      className="min-h-[38px] px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      {uploadingPhotos ? 'Mengunggah...' : `Unggah ${newDrafts.length} Bukti`}
                    </button>
                  </div>
                )}
              </div>
            )}

            {attachments.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                Belum ada foto kerusakan atau screenshot WhatsApp yang dilampirkan.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {attachments.map((att, idx) => {
                  const safeUrl = isSafeImageUrl(att.preview_url) ? att.preview_url : '';
                  return (
                    <div
                      key={att.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950 flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxIndex(idx)}
                        className="relative aspect-[4/3] w-full overflow-hidden group cursor-pointer bg-slate-100 dark:bg-slate-800"
                      >
                        {safeUrl ? (
                          <img
                            src={safeUrl}
                            alt={att.file_name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                            Tanpa pratinjau
                          </div>
                        )}
                        <div className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/40 flex items-center justify-center transition-colors">
                          <ZoomIn className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                      </button>
                      <div className="p-2 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {att.attachment_type}
                          </div>
                          <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                            {formatBytes(att.size_bytes)}
                          </div>
                        </div>
                        {(canDelete || canEdit) && (
                          <button
                            type="button"
                            onClick={() => void deleteAttachment(att)}
                            aria-label={`Hapus ${att.file_name}`}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Ticket History Timeline */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Riwayat Perubahan ({ticketHistory.length})
            </h3>
            {ticketHistory.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Belum ada riwayat perubahan tercatat.
              </p>
            ) : (
              <ol className="space-y-3 divide-y divide-slate-100 dark:divide-slate-800">
                {ticketHistory.map((h) => (
                  <li key={h.id} className="pt-2.5 first:pt-0 text-xs">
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
                      {h.old_value && h.new_value
                        ? ` · ${h.old_value} → ${h.new_value}`
                        : h.new_value
                        ? ` · ${h.new_value}`
                        : ''}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>

      <LightboxModal
        items={attachments.map((a) => ({
          id: a.id,
          url: a.preview_url,
          file_name: a.file_name,
          attachment_type: a.attachment_type,
          size_bytes: a.size_bytes,
        }))}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
        onDelete={
          canDelete || canEdit
            ? (item) => {
                const target = attachments.find((a) => a.id === item.id);
                if (target) {
                  void deleteAttachment(target);
                  setLightboxIndex(null);
                }
              }
            : undefined
        }
      />
    </div>
  );
};
