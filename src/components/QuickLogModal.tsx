import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, Loader2, MessageSquareText, Sparkles, WifiOff, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDateTimeID, fromLocalDateTimeInput, toLocalDateTimeInput } from '../lib/exportUtils';
import { parseQuickText } from '../lib/smartParse';
import { mapAssetCategoryToTicketCategory } from '../lib/assetPresets';
import { findPotentialDuplicateTickets, suggestPriorityForTicket } from '../lib/ticketSla';
import {
  TICKET_FIELD_LIMITS,
  validateTicketFields,
  type TicketValidationErrors,
  type TicketValidationField,
} from '../lib/rbac';
import {
  TICKET_PRIORITIES,
  TICKET_SOURCES,
  TICKET_STATUSES,
  type Asset,
  type AttachmentType,
  type PendingAttachmentDraft,
  type TicketCategory,
  type TicketPriority,
  type TicketSource,
  type TicketStatus,
} from '../types';
import { EvidenceUploader } from './EvidenceUploader';

interface QuickLogModalProps {
  open: boolean;
  initialPriority?: TicketPriority;
  initialAsset?: Asset | null;
  onClose: () => void;
}

export const QuickLogModal: React.FC<QuickLogModalProps> = ({
  open,
  initialPriority = 'Sedang',
  initialAsset = null,
  onClose,
}) => {
  const {
    currentUser,
    isRegularUser,
    isTicketStaff,
    can,
    profiles,
    assets,
    tickets,
    isOnline,
    ticketCategoryOptions,
    divisionOptions,
    createTicket,
    pushToast,
    setActiveTab,
  } = useApp();

  const canLinkAssets = !isRegularUser && can('assets', 'view');

  const [rawPaste, setRawPaste] = useState('');
  const [title, setTitle] = useState('');
  const [source, setSource] = useState<TicketSource>('WhatsApp');
  const [reporterName, setReporterName] = useState('');
  const [reporterDivision, setReporterDivision] = useState('');
  const [locationAsset, setLocationAsset] = useState('');
  const [assetId, setAssetId] = useState<string>('');
  const [category, setCategory] = useState<TicketCategory>('Hardware');
  const [priority, setPriority] = useState<TicketPriority>('Sedang');
  const [status, setStatus] = useState<TicketStatus>('Open');
  const [notes, setNotes] = useState('');
  const [solution, setSolution] = useState('');
  const [startedAt, setStartedAt] = useState(() => toLocalDateTimeInput());
  const [resolvedAt, setResolvedAt] = useState('');
  const [picId, setPicId] = useState<string>(currentUser?.id || '');
  const [drafts, setDrafts] = useState<PendingAttachmentDraft[]>([]);
  const [defaultAttType, setDefaultAttType] = useState<AttachmentType>('Foto Masalah');
  const [fieldErrors, setFieldErrors] = useState<TicketValidationErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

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
    if (open) {
      setStartedAt(toLocalDateTimeInput());
      setPriority(initialPriority);
      setFieldErrors({});
      setFormError(null);
      if (isRegularUser) {
        setStatus('Open');
        setSource('Internal');
        setPicId('');
        setResolvedAt('');
        setSolution('');
        setReporterName(currentUser?.full_name || '');
        setReporterDivision(currentUser?.division || '');
      } else {
        setPicId(currentUser?.id || profiles[0]?.id || '');
      }
      if (initialAsset) {
        setAssetId(initialAsset.id);
        const locationParts = [
          `${initialAsset.asset_code} — ${initialAsset.name}`,
          initialAsset.division_location ? `(${initialAsset.division_location})` : '',
        ]
          .filter(Boolean)
          .join(' ');
        setLocationAsset(locationParts);
        setCategory(mapAssetCategoryToTicketCategory(initialAsset.category));
        if (initialAsset.division_location) {
          setReporterDivision(initialAsset.division_location);
        }
      } else {
        setAssetId('');
      }
    }
  }, [open, initialPriority, initialAsset, currentUser?.id, currentUser?.full_name, currentUser?.division, isRegularUser, profiles]);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, onClose, submitting]);

  const selectedLinkedAsset = useMemo(
    () =>
      (assetId ? assets.find((a) => a.id === assetId) : undefined) ||
      initialAsset ||
      null,
    [assetId, assets, initialAsset]
  );

  const prioritySuggestion = useMemo(
    () =>
      suggestPriorityForTicket({
        category,
        title,
        notes,
        asset: selectedLinkedAsset,
      }),
    [category, notes, selectedLinkedAsset, title]
  );

  const potentialDuplicates = useMemo(
    () =>
      findPotentialDuplicateTickets({
        tickets,
        title,
        assetId: selectedLinkedAsset?.id || null,
        assetCode: selectedLinkedAsset?.asset_code || null,
        locationAsset,
      }),
    [locationAsset, selectedLinkedAsset?.asset_code, selectedLinkedAsset?.id, tickets, title]
  );

  if (!open) return null;

  const activeTechProfiles = profiles.filter((p) => p.is_active);

  const handleSmartParse = () => {
    if (!rawPaste.trim()) {
      pushToast('info', 'Tempel pesan WhatsApp atau catatan telepon terlebih dahulu.');
      return;
    }
    const parsed = parseQuickText(rawPaste);
    if (parsed.title) {
      setTitle(parsed.title);
      clearFieldError('title');
    }
    if (parsed.source) setSource(parsed.source);
    if (parsed.reporter_name) {
      setReporterName(parsed.reporter_name);
      clearFieldError('reporter_name');
    }
    if (parsed.reporter_division) setReporterDivision(parsed.reporter_division);
    if (parsed.location_asset) setLocationAsset(parsed.location_asset);
    setCategory(parsed.category);
    clearFieldError('category');
    setPriority(parsed.priority);
    if (!notes.trim()) {
      setNotes(rawPaste.trim());
      clearFieldError('notes');
    }
    if (parsed.suggestedAttachmentType) setDefaultAttType(parsed.suggestedAttachmentType);
    pushToast(
      'success',
      `Terisi otomatis: ${parsed.category} · Prioritas ${parsed.priority}. Periksa lalu simpan.`
    );
  };

  const resetForm = () => {
    setRawPaste('');
    setTitle('');
    setSource(isRegularUser ? 'Internal' : 'WhatsApp');
    setReporterName(isRegularUser ? currentUser?.full_name || '' : '');
    setReporterDivision(isRegularUser ? currentUser?.division || '' : '');
    setLocationAsset('');
    setAssetId('');
    setCategory(ticketCategoryOptions[0] || 'Hardware');
    setPriority('Sedang');
    setStatus('Open');
    setNotes('');
    setSolution('');
    setStartedAt(toLocalDateTimeInput());
    setResolvedAt('');
    setDrafts([]);
    setFieldErrors({});
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;

    const effectiveStartedIso = fromLocalDateTimeInput(startedAt);
    const effectiveResolvedIso =
      !isRegularUser && resolvedAt ? fromLocalDateTimeInput(resolvedAt) : null;

    const validation = validateTicketFields(
      {
        title,
        category,
        reporter_name: reporterName,
        reporter_division: reporterDivision,
        location_asset: locationAsset,
        notes,
        solution: isRegularUser ? '' : solution,
        started_at: effectiveStartedIso,
        resolved_at: effectiveResolvedIso,
      },
      { requireReporter: true, requireNotes: isRegularUser }
    );

    if (!validation.valid) {
      setFieldErrors(validation.errors);
      setFormError(validation.firstError || 'Mohon lengkapi kolom wajib dengan benar.');
      return;
    }

    if (isTicketStaff && status === 'Resolved' && !solution.trim()) {
      setFieldErrors({
        solution: 'Catatan penyelesaian / tindakan yang dilakukan wajib diisi untuk status Resolved.',
      });
      setFormError('Catatan penyelesaian wajib diisi sebelum menyimpan tiket berstatus Resolved.');
      return;
    }

    setFieldErrors({});
    setFormError(null);
    const selectedPic = !isRegularUser ? profiles.find((p) => p.id === picId) : undefined;
    const effectiveAssetId = (canLinkAssets ? assetId : initialAsset?.id) || initialAsset?.id || null;
    const linkedAssetObj =
      (effectiveAssetId ? assets.find((a) => a.id === effectiveAssetId) : undefined) ||
      initialAsset ||
      null;
    const effectiveAssetCode = linkedAssetObj?.asset_code || null;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const created = await createTicket({
        title: title.trim(),
        source,
        reporter_name: reporterName.trim(),
        reporter_division: reporterDivision.trim(),
        location_asset: locationAsset.trim(),
        asset_id: effectiveAssetId,
        asset_code: effectiveAssetCode,
        category: category.trim(),
        priority,
        status: isRegularUser ? 'Open' : status,
        notes: notes.trim(),
        solution: isRegularUser ? '' : solution.trim(),
        resolution_note: isRegularUser ? '' : solution.trim(),
        started_at: effectiveStartedIso,
        resolved_at: effectiveResolvedIso,
        pic_id: isRegularUser ? null : selectedPic?.id || null,
        pic_name: isRegularUser ? '' : selectedPic?.full_name || currentUser?.full_name || '',
        attachments: drafts,
      });
      if (created) {
        resetForm();
        onClose();
        setActiveTab('tickets');
      } else {
        setFormError('Gagal menyimpan tiket. Periksa koneksi atau pesan kesalahan yang tampil.');
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Catat Log IT Baru"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
    >
      <div
        className="itops-modal-enter w-full sm:max-w-3xl max-h-[94vh] sm:max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
              {isRegularUser ? 'Buat Tiket / Permintaan Baru' : 'Catat Log Operasional IT'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isRegularUser
                ? 'Status awal otomatis Open. Tim IT akan menindaklanjuti laporan Anda.'
                : 'Input cepat laporan telepon, chat WA, maintenance rutin, atau permintaan akses.'}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup form"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form */}
        <form
          id="quick-log-form"
          noValidate
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 py-4 space-y-5"
        >
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {!isOnline && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
              <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Mode offline: tiket akan masuk antrean lokal &amp; otomatis tersinkron ke server saat koneksi kembali online.
              </span>
            </div>
          )}

          {initialAsset && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-950 dark:text-emerald-200 space-y-0.5">
              <div className="font-semibold">
                Laporan Terhubung ke Aset:{' '}
                <span className="font-mono">{initialAsset.asset_code}</span>
              </div>
              <div className="text-[11px] text-emerald-800 dark:text-emerald-300">
                {initialAsset.name}
                {initialAsset.division_location ? ` · ${initialAsset.division_location}` : ''}
              </div>
            </div>
          )}

          {potentialDuplicates.length > 0 && (
            <div
              role="note"
              className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-200 space-y-1.5"
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Terdeteksi {potentialDuplicates.length} tiket Open serupa dalam 24 jam terakhir</span>
              </div>
              <ul className="space-y-1 pl-5 list-disc text-[11px] text-amber-900 dark:text-amber-200/90">
                {potentialDuplicates.map((dup) => (
                  <li key={dup.id} className="leading-snug">
                    <div>
                      <span className="font-mono font-semibold">{dup.ticket_code}</span> — {dup.title}
                    </div>
                    <div className="text-[10px] text-amber-800/85 dark:text-amber-300/85">
                      {dup.status} · {dup.priority} · {formatDateTimeID(dup.created_at)}
                      {!isRegularUser && dup.reporter_name ? ` · ${dup.reporter_name}` : ''}
                    </div>
                  </li>
                ))}
              </ul>
              <p className="text-[10px] text-amber-800/80 dark:text-amber-300/80">
                Peringatan ini bersifat opsional — Anda tetap dapat melanjutkan pengiriman bila memang laporan berbeda.
              </p>
            </div>
          )}

          {prioritySuggestion && prioritySuggestion.priority !== priority && (
            <div className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/70 dark:bg-blue-950/30 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-950 dark:text-blue-200">
              <div className="flex items-start gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <span>
                  Saran prioritas otomatis: <strong>{prioritySuggestion.priority}</strong>{' '}
                  <span className="text-blue-800/80 dark:text-blue-300/80">
                    ({prioritySuggestion.reason})
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPriority(prioritySuggestion.priority)}
                className="min-h-[30px] px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold whitespace-nowrap cursor-pointer"
              >
                Terapkan {prioritySuggestion.priority}
              </button>
            </div>
          )}

          {/* Smart Paste Box (Staff / Admin IT only) */}
          {!isRegularUser && (
            <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="smart-paste-box"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-900 dark:text-blue-200"
                >
                  <MessageSquareText className="w-4 h-4 shrink-0" />
                  <span>Paste Chat WA / Catatan Telepon</span>
                </label>
                <button
                  type="button"
                  onClick={handleSmartParse}
                  className="min-h-[34px] px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Isi Otomatis
                </button>
              </div>
              <textarea
                id="smart-paste-box"
                rows={2}
                value={rawPaste}
                onChange={(e) => setRawPaste(e.target.value)}
                placeholder='Contoh: "Bu Rina WA: komputer akunting mati total dari tadi pagi"'
                className="w-full px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-900 bg-white dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>
          )}

          {/* Primary fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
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
                placeholder="Contoh: Printer kasir macet kertas & hasil cetak bergaris"
                className={`w-full min-h-[42px] px-3 rounded-lg border bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 ${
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

            {!isRegularUser && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Sumber Laporan
                </label>
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value as TicketSource)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                >
                  {TICKET_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Kategori *
              </label>
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as TicketCategory);
                  clearFieldError('category');
                }}
                aria-invalid={Boolean(fieldErrors.category)}
                className={`w-full min-h-[42px] px-3 rounded-lg border bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 ${
                  fieldErrors.category
                    ? 'border-red-500 focus:outline-red-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                <option value="">— Pilih Kategori —</option>
                {(category && !ticketCategoryOptions.includes(category)
                  ? [category, ...ticketCategoryOptions]
                  : ticketCategoryOptions
                ).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {fieldErrors.category && (
                <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                  {fieldErrors.category}
                </p>
              )}
            </div>

            {isRegularUser && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Prioritas
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TicketPriority)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                >
                  {TICKET_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nama Pelapor *
              </label>
              <input
                type="text"
                maxLength={TICKET_FIELD_LIMITS.REPORTER_MAX}
                value={reporterName}
                onChange={(e) => {
                  setReporterName(e.target.value);
                  clearFieldError('reporter_name');
                }}
                aria-invalid={Boolean(fieldErrors.reporter_name)}
                placeholder="Contoh: Bu Rina"
                className={`w-full min-h-[42px] px-3 rounded-lg border bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 ${
                  fieldErrors.reporter_name
                    ? 'border-red-500 focus:outline-red-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {fieldErrors.reporter_name && (
                <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                  {fieldErrors.reporter_name}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Divisi Pelapor
              </label>
              <input
                type="text"
                maxLength={TICKET_FIELD_LIMITS.DIVISION_MAX}
                list="quick-log-division-options"
                value={reporterDivision}
                onChange={(e) => {
                  setReporterDivision(e.target.value);
                  clearFieldError('reporter_division');
                }}
                placeholder="Pilih atau ketik divisi (mis. Akunting)"
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
              <datalist id="quick-log-division-options">
                {divisionOptions.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
              {fieldErrors.reporter_division && (
                <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                  {fieldErrors.reporter_division}
                </p>
              )}
            </div>

            {canLinkAssets && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Perangkat / Aset Terkait (Opsional)
                </label>
                <select
                  value={assetId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setAssetId(nextId);
                    const found = assets.find((a) => a.id === nextId);
                    if (found) {
                      setLocationAsset(`${found.asset_code} — ${found.name}`);
                      setCategory(mapAssetCategoryToTicketCategory(found.category));
                      clearFieldError('category');
                      if (!reporterDivision.trim() && found.division_location) {
                        setReporterDivision(found.division_location);
                      }
                    }
                  }}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="">— Tanpa Tautan Aset —</option>
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.asset_code} · {a.name}
                      {a.division_location ? ` (${a.division_location})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={canLinkAssets ? '' : 'sm:col-span-2'}>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Lokasi / Detail Perangkat
              </label>
              <input
                type="text"
                maxLength={TICKET_FIELD_LIMITS.LOCATION_MAX}
                value={locationAsset}
                onChange={(e) => {
                  setLocationAsset(e.target.value);
                  clearFieldError('location_asset');
                }}
                placeholder="Contoh: Printer Kasir 1, PC Ruang Finance #03"
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
              {fieldErrors.location_asset && (
                <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                  {fieldErrors.location_asset}
                </p>
              )}
            </div>

            {!isRegularUser && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Prioritas
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TicketPriority)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  >
                    {TICKET_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TicketStatus)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  >
                    {TICKET_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    PIC / Teknisi
                  </label>
                  <select
                    value={picId}
                    onChange={(e) => setPicId(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="">— Belum Ditugaskan —</option>
                    {activeTechProfiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name} ({p.division || 'IT'})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:col-span-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Waktu Mulai
                    </label>
                    <input
                      type="datetime-local"
                      value={startedAt}
                      onChange={(e) => {
                        setStartedAt(e.target.value);
                        clearFieldError('resolved_at');
                      }}
                      className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Waktu Selesai (Opsional)
                    </label>
                    <input
                      type="datetime-local"
                      value={resolvedAt}
                      onChange={(e) => {
                        setResolvedAt(e.target.value);
                        clearFieldError('resolved_at');
                      }}
                      aria-invalid={Boolean(fieldErrors.resolved_at)}
                      className={`w-full min-h-[42px] px-3 rounded-lg border bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 ${
                        fieldErrors.resolved_at
                          ? 'border-red-500 focus:outline-red-500'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    />
                    {fieldErrors.resolved_at && (
                      <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                        {fieldErrors.resolved_at}
                      </p>
                    )}
                  </div>
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {isRegularUser ? 'Deskripsi / Catatan Kendala *' : 'Catatan Kendala'}
              </label>
              <textarea
                rows={isRegularUser ? 3 : 2}
                maxLength={TICKET_FIELD_LIMITS.NOTES_MAX}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  clearFieldError('notes');
                }}
                aria-invalid={Boolean(fieldErrors.notes)}
                placeholder="Detail gejala, kronologi laporan, atau kode error..."
                className={`w-full px-3 py-2 rounded-lg border bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 ${
                  fieldErrors.notes
                    ? 'border-red-500 focus:outline-red-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                {fieldErrors.notes ? (
                  <span className="font-medium text-red-600 dark:text-red-400">
                    {fieldErrors.notes}
                  </span>
                ) : (
                  <span className="text-slate-400">
                    {isRegularUser ? `Minimal ${TICKET_FIELD_LIMITS.NOTES_MIN} karakter` : 'Opsional'}
                  </span>
                )}
                <span className="font-mono tabular-nums text-slate-400 shrink-0">
                  {notes.length}/{TICKET_FIELD_LIMITS.NOTES_MAX}
                </span>
              </div>
            </div>

            {!isRegularUser && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {status === 'Resolved'
                    ? 'Catatan Penyelesaian / Tindakan *'
                    : 'Tindakan / Solusi (Opsional)'}
                </label>
                <textarea
                  rows={2}
                  maxLength={TICKET_FIELD_LIMITS.SOLUTION_MAX}
                  value={solution}
                  onChange={(e) => {
                    setSolution(e.target.value);
                    clearFieldError('solution');
                  }}
                  aria-invalid={Boolean(fieldErrors.solution)}
                  placeholder="Langkah perbaikan yang sudah dilakukan..."
                  className={`w-full px-3 py-2 rounded-lg border bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 ${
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
          </div>

          {/* Evidence Uploader */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Bukti Foto & Screenshot WhatsApp ({drafts.length})
            </h3>
            <EvidenceUploader
              drafts={drafts}
              onChange={setDrafts}
              defaultType={defaultAttType}
              listenGlobalPaste={open}
              onError={(msg) => pushToast('error', msg)}
            />
          </div>
        </form>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-start gap-2.5 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            form="quick-log-form"
            disabled={submitting}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? 'Memproses...' : 'Simpan Log IT'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
