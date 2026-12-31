import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import { TICKET_FIELD_LIMITS } from '../lib/rbac';
import type { Ticket } from '../types';

interface ResolutionNoteModalProps {
  ticket: Ticket | null;
  onClose: () => void;
  onConfirm: (ticket: Ticket, note: string) => Promise<boolean>;
}

export const ResolutionNoteModal: React.FC<ResolutionNoteModalProps> = ({
  ticket,
  onClose,
  onConfirm,
}) => {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (ticket) {
      setNote((ticket.resolution_note || ticket.solution || '').trim());
      setError(null);
      setSubmitting(false);
      submittingRef.current = false;
      window.setTimeout(() => textareaRef.current?.focus(), 60);
    }
  }, [ticket?.id]);

  useEffect(() => {
    if (!ticket) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [onClose, submitting, ticket]);

  if (!ticket) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;

    const trimmed = note.trim();
    if (!trimmed) {
      setError('Catatan penyelesaian / tindakan yang dilakukan wajib diisi.');
      textareaRef.current?.focus();
      return;
    }
    if (trimmed.length < 3) {
      setError('Catatan penyelesaian minimal 3 karakter.');
      textareaRef.current?.focus();
      return;
    }

    setError(null);
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const ok = await onConfirm(ticket, trimmed);
      if (ok) {
        onClose();
      } else {
        setError('Gagal menyimpan penyelesaian tiket. Periksa koneksi atau pesan kesalahan.');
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
      aria-label="Catatan Penyelesaian Tiket"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
    >
      <div className="itops-modal-enter w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="sm:hidden pt-2.5 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50">
                Tandai Tiket Selesai (Resolved)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                  {ticket.ticket_code}
                </span>{' '}
                · {ticket.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup modal penyelesaian"
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="p-5 space-y-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] sm:pb-5">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="resolution-note-input"
              className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Catatan Penyelesaian / Tindakan yang Dilakukan *
            </label>
            <textarea
              ref={textareaRef}
              id="resolution-note-input"
              rows={4}
              maxLength={TICKET_FIELD_LIMITS.SOLUTION_MAX}
              disabled={submitting}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (error) setError(null);
              }}
              aria-invalid={Boolean(error)}
              placeholder="Jelaskan akar masalah, tindakan perbaikan, komponen yang diganti, atau verifikasi dengan pelapor..."
              className={`w-full px-3.5 py-2.5 rounded-xl border bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 disabled:opacity-60 ${
                error
                  ? 'border-red-500 focus:outline-red-500'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            />
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Wajib diisi agar Pelapor &amp; Supervisor dapat melihat hasil perbaikan.</span>
              <span className="font-mono tabular-nums shrink-0 ml-2">
                {note.length}/{TICKET_FIELD_LIMITS.SOLUTION_MAX}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-start gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>{submitting ? 'Menyimpan...' : 'Simpan & Tandai Selesai'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
