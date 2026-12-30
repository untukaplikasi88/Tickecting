import React, { useEffect, useRef, useState } from 'react';
import { Loader2, MessageSquareText, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { fromLocalDateTimeInput, toLocalDateTimeInput } from '../lib/exportUtils';
import { parseQuickText } from '../lib/smartParse';
import { mapAssetCategoryToTicketCategory } from '../lib/assetPresets';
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
    profiles,
    assets,
    ticketCategoryOptions,
    divisionOptions,
    createTicket,
    pushToast,
    setActiveTab,
  } = useApp();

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
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (open) {
      setStartedAt(toLocalDateTimeInput());
      setPicId(currentUser?.id || profiles[0]?.id || '');
      setPriority(initialPriority);
      if (initialAsset) {
        setAssetId(initialAsset.id);
        setLocationAsset(`${initialAsset.asset_code} — ${initialAsset.name}`);
        setCategory(mapAssetCategoryToTicketCategory(initialAsset.category));
        if (initialAsset.division_location) {
          setReporterDivision(initialAsset.division_location);
        }
      } else {
        setAssetId('');
      }
    }
  }, [open, initialPriority, initialAsset, currentUser?.id, profiles]);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, onClose, submitting]);

  if (!open) return null;

  const activeTechProfiles = profiles.filter((p) => p.is_active);

  const handleSmartParse = () => {
    if (!rawPaste.trim()) {
      pushToast('info', 'Tempel pesan WhatsApp atau catatan telepon terlebih dahulu.');
      return;
    }
    const parsed = parseQuickText(rawPaste);
    if (parsed.title) setTitle(parsed.title);
    if (parsed.source) setSource(parsed.source);
    if (parsed.reporter_name) setReporterName(parsed.reporter_name);
    if (parsed.reporter_division) setReporterDivision(parsed.reporter_division);
    if (parsed.location_asset) setLocationAsset(parsed.location_asset);
    setCategory(parsed.category);
    setPriority(parsed.priority);
    if (!notes.trim()) setNotes(rawPaste.trim());
    if (parsed.suggestedAttachmentType) setDefaultAttType(parsed.suggestedAttachmentType);
    pushToast(
      'success',
      `Terisi otomatis: ${parsed.category} · Prioritas ${parsed.priority}. Periksa lalu simpan.`
    );
  };

  const resetForm = () => {
    setRawPaste('');
    setTitle('');
    setSource('WhatsApp');
    setReporterName('');
    setReporterDivision('');
    setLocationAsset('');
    setAssetId('');
    setCategory('Hardware');
    setPriority('Sedang');
    setStatus('Open');
    setNotes('');
    setSolution('');
    setStartedAt(toLocalDateTimeInput());
    setResolvedAt('');
    setDrafts([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    if (!title.trim()) {
      pushToast('error', 'Judul / Ringkasan wajib diisi.');
      return;
    }
    if (!reporterName.trim()) {
      pushToast('error', 'Nama pelapor wajib diisi.');
      return;
    }
    const selectedPic = profiles.find((p) => p.id === picId);
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const created = await createTicket({
        title,
        source,
        reporter_name: reporterName,
        reporter_division: reporterDivision,
        location_asset: locationAsset,
        asset_id: assetId || null,
        category,
        priority,
        status,
        notes,
        solution,
        started_at: fromLocalDateTimeInput(startedAt),
        resolved_at: resolvedAt ? fromLocalDateTimeInput(resolvedAt) : null,
        pic_id: selectedPic?.id || null,
        pic_name: selectedPic?.full_name || currentUser?.full_name || '',
        attachments: drafts,
      });
      if (created) {
        resetForm();
        onClose();
        setActiveTab('tickets');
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
              Catat Log Operasional IT
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Input cepat laporan telepon, chat WA, maintenance rutin, atau permintaan akses.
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
        <form id="quick-log-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Smart Paste Box */}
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

          {/* Primary fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Judul / Ringkasan Masalah *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Printer kasir macet kertas & hasil cetak bergaris"
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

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

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TicketCategory)}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {(ticketCategoryOptions.includes(category)
                  ? ticketCategoryOptions
                  : [category, ...ticketCategoryOptions]
                ).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nama Pelapor *
              </label>
              <input
                type="text"
                required
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder="Contoh: Bu Rina"
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Divisi Pelapor
              </label>
              <input
                type="text"
                list="quick-log-division-options"
                value={reporterDivision}
                onChange={(e) => setReporterDivision(e.target.value)}
                placeholder="Pilih atau ketik divisi (mis. Akunting)"
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
              <datalist id="quick-log-division-options">
                {divisionOptions.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>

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

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Lokasi / Detail Aset
              </label>
              <input
                type="text"
                value={locationAsset}
                onChange={(e) => setLocationAsset(e.target.value)}
                placeholder="Contoh: Printer Kasir 1, PC Ruang Finance #03"
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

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
                  onChange={(e) => setStartedAt(e.target.value)}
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
                  onChange={(e) => setResolvedAt(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Catatan Kendala
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Detail gejala, kronologi laporan, atau kode error..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tindakan / Solusi (Opsional)
              </label>
              <textarea
                rows={2}
                value={solution}
                onChange={(e) => setSolution(e.target.value)}
                placeholder="Langkah perbaikan yang sudah dilakukan..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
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
