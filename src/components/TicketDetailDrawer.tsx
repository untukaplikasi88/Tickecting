import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ImagePlus,
  Loader2,
  MessageCircle,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildWhatsAppShareUrl,
  formatDateTimeID,
  formatDurationMinutes,
  formatWhatsAppSummary,
} from '../lib/exportUtils';
import { formatBytes, isSafeImageUrl } from '../lib/imageCompress';
import { getTicketSlaInfo } from '../lib/ticketSla';
import {
  TICKET_FIELD_LIMITS,
  isTicketOpenStatus,
  isTicketOwnedByUser,
  validateTicketFields,
  type TicketValidationErrors,
  type TicketValidationField,
} from '../lib/rbac';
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
import { ResolutionNoteModal } from './ResolutionNoteModal';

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
    currentUser,
    isRegularUser,
    isSupervisor,
    isAdmin,
    canChangeTicketStatus,
    tickets,
    history,
    profiles,
    ticketCategoryOptions,
    divisionOptions,
    can,
    updateTicket,
    advanceTicketStatus,
    deleteTicket,
    archiveTicket,
    restoreTicket,
    addAttachmentsToTicket,
    deleteAttachment,
    pushToast,
  } = useApp();

  const ticket: Ticket | undefined = tickets.find((t) => t.id === ticketId);
  const ticketHistory = history.filter((h) => h.ticket_id === ticketId);
  const attachments = ticket?.attachments || [];

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [reporterDivision, setReporterDivision] = useState('');
  const [locationAsset, setLocationAsset] = useState('');
  const [solution, setSolution] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<TicketStatus>('Open');
  const [priority, setPriority] = useState<TicketPriority>('Sedang');
  const [picId, setPicId] = useState('');
  const [fieldErrors, setFieldErrors] = useState<TicketValidationErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showAddPhotos, setShowAddPhotos] = useState(false);
  const [newDrafts, setNewDrafts] = useState<PendingAttachmentDraft[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [resolutionModalOpen, setResolutionModalOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!ticketId) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, [ticketId]);

  const clearFieldError = (field: TicketValidationField) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (formError) setFormError(null);
  };

  useEffect(() => {
    if (ticket) {
      setTitle(ticket.title || '');
      setCategory(ticket.category || '');
      setReporterDivision(ticket.reporter_division || '');
      setLocationAsset(ticket.location_asset || '');
      setSolution(ticket.resolution_note || ticket.solution || '');
      setNotes(ticket.notes || '');
      setStatus(ticket.status);
      setPriority(ticket.priority);
      setPicId(ticket.pic_id || '');
      setFieldErrors({});
      setFormError(null);
      setConfirmDelete(false);
      setShowAddPhotos(false);
      setNewDrafts([]);
    }
  }, [
    ticket?.id,
    ticket?.title,
    ticket?.category,
    ticket?.reporter_division,
    ticket?.location_asset,
    ticket?.status,
    ticket?.priority,
    ticket?.pic_id,
    ticket?.solution,
    ticket?.resolution_note,
    ticket?.notes,
  ]);

  useEffect(() => {
    if (!ticketId) return;
    const onEsc = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        lightboxIndex === null &&
        !resolutionModalOpen &&
        !saving &&
        !deleting &&
        !uploadingPhotos
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [deleting, lightboxIndex, onClose, resolutionModalOpen, saving, ticketId, uploadingPhotos]);

  if (!ticketId || !ticket) return null;

  const isOwner = isTicketOwnedByUser(ticket, currentUser?.id);
  const isOpen = isTicketOpenStatus(ticket);
  const canProcessStatus = canChangeTicketStatus;
  const canEditOwnFields =
    isRegularUser &&
    isOwner &&
    can('tickets', 'edit') &&
    isOpen;
  const canEditAny = canProcessStatus || canEditOwnFields;
  const canDelete = isSupervisor
    ? false
    : isRegularUser
    ? isOwner && can('tickets', 'delete') && isOpen
    : can('tickets', 'delete');
  const canManageAttachments = canProcessStatus || canEditOwnFields;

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
    if (!canEditAny || savingRef.current) return;

    const validation = validateTicketFields(
      {
        title,
        category,
        reporter_name: ticket.reporter_name,
        reporter_division: reporterDivision,
        location_asset: locationAsset,
        notes,
        solution: canProcessStatus ? solution : '',
      },
      { requireReporter: false, requireNotes: isRegularUser }
    );
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      setFormError(validation.firstError || 'Periksa kembali kolom yang masih kosong.');
      return;
    }

    if (canProcessStatus && status === 'Resolved' && !solution.trim()) {
      setFieldErrors({
        solution:
          'Catatan penyelesaian / tindakan yang dilakukan wajib diisi sebelum menandai tiket Resolved.',
      });
      setFormError('Catatan penyelesaian wajib diisi sebelum mengubah status ke Resolved.');
      return;
    }

    setFieldErrors({});
    setFormError(null);
    savingRef.current = true;
    setSaving(true);
    try {
      if (isRegularUser) {
        const ok = await updateTicket(ticket.id, {
          title: title.trim(),
          category: category.trim(),
          reporter_division: reporterDivision.trim(),
          location_asset: locationAsset.trim(),
          priority,
          notes: notes.trim(),
        });
        if (!ok) {
          setFormError('Gagal menyimpan perubahan tiket.');
        }
      } else {
        const pic = profiles.find((p) => p.id === picId);
        const ok = await updateTicket(ticket.id, {
          title: title.trim(),
          category: category.trim(),
          reporter_division: reporterDivision.trim(),
          location_asset: locationAsset.trim(),
          status,
          priority,
          notes: notes.trim(),
          solution: solution.trim(),
          resolution_note: solution.trim(),
          pic_id: pic?.id || null,
          pic_name: pic?.full_name || '',
          resolved_at:
            status === 'Resolved'
              ? ticket.resolved_at || new Date().toISOString()
              : status === 'Open'
              ? null
              : ticket.resolved_at,
        });
        if (!ok) {
          setFormError('Gagal menyimpan perubahan tiket.');
        }
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleUploadNewDrafts = async () => {
    if (newDrafts.length === 0 || !canManageAttachments) return;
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
    if (!canDelete || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    try {
      const ok = await deleteTicket(ticket.id);
      if (ok) onClose();
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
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
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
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
              {ticket.is_archived && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                  <Archive className="w-3 h-3" />
                  Diarsipkan
                </span>
              )}
              {(() => {
                const sla = ticket.is_archived ? null : getTicketSlaInfo(ticket, nowMs);
                if (!sla) return null;
                return (
                  <span
                    title={`Target SLA prioritas ${ticket.priority}: ${sla.thresholdHours} jam`}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${sla.badgeClass}`}
                  >
                    <Clock className="w-3 h-3" />
                    {sla.badgeLabel}
                  </span>
                );
              })()}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 leading-snug">
              {ticket.title}
            </h2>
          </div>

          <button
            type="button"
            disabled={saving || deleting || uploadingPhotos}
            onClick={onClose}
            aria-label="Tutup detail"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Strip */}
        <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {canProcessStatus && (
              <button
                type="button"
                disabled={saving || deleting}
                onClick={() => {
                  if (ticket.status === 'In Progress') {
                    setResolutionModalOpen(true);
                  } else {
                    void advanceTicketStatus(ticket);
                  }
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>{nextActionLabel[ticket.status]}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <a
              href={buildWhatsAppShareUrl(ticket)}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Bagikan / Update ke WA</span>
            </a>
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
                  <span>Salin</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              ticket.is_archived ? (
                <button
                  type="button"
                  onClick={() => void restoreTicket(ticket.id)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                >
                  <ArchiveRestore className="w-3.5 h-3.5" />
                  <span>Pulihkan</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await archiveTicket(ticket.id);
                    if (ok) onClose();
                  }}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-xs font-semibold text-amber-800 dark:text-amber-300 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Arsipkan</span>
                </button>
              )
            )}
            {canDelete && (
              <div>
                {confirmDelete ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleDeleteTicket()}
                      className="min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-md bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-medium cursor-pointer"
                    >
                      {deleting && <Loader2 className="w-3 h-3 animate-spin" />}
                      <span>{deleting ? 'Menghapus...' : isRegularUser ? 'Ya, Batalkan' : 'Ya, Hapus'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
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
                    <span>{isRegularUser ? 'Batalkan / Hapus' : 'Hapus'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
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
                {ticket.asset_code ? (
                  <span className="font-mono font-semibold text-blue-700 dark:text-blue-400 mr-1.5">
                    {ticket.asset_code}
                  </span>
                ) : null}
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

          {/* Highlighted Resolution Note for Reporter, Supervisor & IT */}
          {(ticket.resolution_note || ticket.solution) && (
            <section className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Catatan Penyelesaian / Tindakan Tim IT</span>
              </div>
              <p className="text-sm text-emerald-950 dark:text-emerald-100 whitespace-pre-line leading-relaxed">
                {ticket.resolution_note || ticket.solution}
              </p>
              {ticket.resolved_at && (
                <div className="text-[11px] font-mono tabular-nums text-emerald-800/80 dark:text-emerald-300/80">
                  Diselesaikan {formatDateTimeID(ticket.resolved_at)}
                  {ticket.pic_name ? ` oleh ${ticket.pic_name}` : ''}
                </div>
              )}
            </section>
          )}

          {/* Editable Controls (Staff/Admin full OR Regular user own Open/Pending fields only) */}
          <section className="space-y-3.5 border-b border-slate-200 dark:border-slate-800 pb-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {canEditOwnFields ? 'Edit Tiket Saya' : 'Status Penanganan & Catatan'}
            </h3>

            {isSupervisor && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300">
                Mode baca saja (Supervisor / Viewer). Hanya Admin IT dan Teknisi / Staff IT yang dapat mengubah status, isi tiket, atau menghapus tiket.
              </div>
            )}

            {isRegularUser && !canEditOwnFields && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                {!isOpen
                  ? `Tiket ini sudah berstatus ${ticket.status} sehingga dikunci oleh sistem (tidak dapat diedit, dibatalkan, atau dihapus lagi).`
                  : 'Anda hanya dapat melihat detail tiket ini.'}
              </div>
            )}

            {canEditAny ? (
              <div className="space-y-3">
                {formError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Judul / Ringkasan Masalah *
                  </label>
                  <input
                    type="text"
                    maxLength={TICKET_FIELD_LIMITS.TITLE_MAX}
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      clearFieldError('title');
                    }}
                    aria-invalid={Boolean(fieldErrors.title)}
                    className={`w-full min-h-[40px] px-3 rounded-lg border bg-white dark:bg-slate-950 text-xs sm:text-sm ${
                      fieldErrors.title
                        ? 'border-red-500 focus:outline-red-500'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  {fieldErrors.title && (
                    <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                      {fieldErrors.title}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Kategori *
                    </label>
                    <select
                      value={category}
                      onChange={(e) => {
                        setCategory(e.target.value);
                        clearFieldError('category');
                      }}
                      className={`w-full min-h-[40px] px-2.5 rounded-lg border bg-white dark:bg-slate-950 text-xs sm:text-sm ${
                        fieldErrors.category
                          ? 'border-red-500 focus:outline-red-500'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {(category && !ticketCategoryOptions.includes(category)
                        ? [category, ...ticketCategoryOptions]
                        : ticketCategoryOptions
                      ).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Divisi
                    </label>
                    <input
                      type="text"
                      maxLength={TICKET_FIELD_LIMITS.DIVISION_MAX}
                      list="drawer-division-options"
                      value={reporterDivision}
                      onChange={(e) => setReporterDivision(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
                    />
                    <datalist id="drawer-division-options">
                      {divisionOptions.map((d) => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Lokasi / Perangkat
                    </label>
                    <input
                      type="text"
                      maxLength={TICKET_FIELD_LIMITS.LOCATION_MAX}
                      value={locationAsset}
                      onChange={(e) => setLocationAsset(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className={`grid grid-cols-1 gap-3 ${canProcessStatus ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                  {canProcessStatus ? (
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
                  ) : (
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Status Saat Ini (Hanya Tim IT)
                      </label>
                      <div className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/70 flex items-center text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
                        {ticket.status}
                      </div>
                    </div>
                  )}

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

                  {canProcessStatus && (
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
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    {isRegularUser ? 'Deskripsi / Catatan Kendala *' : 'Catatan Kendala'}
                  </label>
                  <textarea
                    rows={3}
                    maxLength={TICKET_FIELD_LIMITS.NOTES_MAX}
                    value={notes}
                    onChange={(e) => {
                      setNotes(e.target.value);
                      clearFieldError('notes');
                    }}
                    aria-invalid={Boolean(fieldErrors.notes)}
                    className={`w-full px-3 py-2 rounded-lg border bg-white dark:bg-slate-950 text-sm ${
                      fieldErrors.notes
                        ? 'border-red-500 focus:outline-red-500'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  {fieldErrors.notes && (
                    <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                      {fieldErrors.notes}
                    </p>
                  )}
                </div>

                {canProcessStatus && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      {status === 'Resolved'
                        ? 'Catatan Penyelesaian / Tindakan *'
                        : 'Catatan Penyelesaian / Tindakan'}
                    </label>
                    <textarea
                      rows={3}
                      maxLength={TICKET_FIELD_LIMITS.SOLUTION_MAX}
                      value={solution}
                      onChange={(e) => {
                        setSolution(e.target.value);
                        clearFieldError('solution');
                      }}
                      aria-invalid={Boolean(fieldErrors.solution)}
                      placeholder="Catat langkah penyelesaian atau komponen yang diganti..."
                      className={`w-full px-3 py-2 rounded-lg border bg-white dark:bg-slate-950 text-sm ${
                        fieldErrors.solution
                          ? 'border-red-500 focus:outline-red-500'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    />
                    {fieldErrors.solution && (
                      <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                        {fieldErrors.solution}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap justify-start gap-2.5">
                  <button
                    type="button"
                    disabled={saving || deleting}
                    onClick={() => void handleSaveDetails()}
                    className="min-h-[40px] inline-flex items-center gap-2 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
                  >
                    {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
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
                    Catatan Penyelesaian / Solusi
                  </div>
                  <p className="mt-1 whitespace-pre-line">
                    {ticket.resolution_note || ticket.solution || '-'}
                  </p>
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
              {canManageAttachments && (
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

            {showAddPhotos && canManageAttachments && (
              <div className="space-y-2.5">
                <EvidenceUploader
                  drafts={newDrafts}
                  onChange={setNewDrafts}
                  defaultType={isRegularUser ? 'Foto Masalah' : 'Foto Setelah Perbaikan'}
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
                        {canManageAttachments && (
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
                    {h.note && (
                      <div className="mt-1 rounded-lg border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 px-2.5 py-1.5 text-[11px] text-emerald-900 dark:text-emerald-200 whitespace-pre-line">
                        {h.note}
                      </div>
                    )}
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
          canManageAttachments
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

      <ResolutionNoteModal
        ticket={resolutionModalOpen ? ticket : null}
        onClose={() => setResolutionModalOpen(false)}
        onConfirm={(target, note) => advanceTicketStatus(target, note)}
      />
    </div>
  );
};
