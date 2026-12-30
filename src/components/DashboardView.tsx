import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ClipboardCheck,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  Save,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import {
  exportBackupJSON,
  exportTicketsToCSV,
  exportTicketsToJSON,
  formatDateTimeID,
  validateBackupPayload,
} from '../lib/exportUtils';
import { TICKET_SOURCES } from '../types';

interface DashboardViewProps {
  onSelectTicket: (ticketId: string) => void;
  onGoToTickets: () => void;
}

const HANDOVER_STORAGE_KEY = 'it-ops-log-shift-handover';

interface ShiftHandoverState {
  note: string;
  updated_at: string;
  updated_by: string;
}

function loadShiftHandover(): ShiftHandoverState {
  try {
    const raw = localStorage.getItem(HANDOVER_STORAGE_KEY);
    if (!raw) return { note: '', updated_at: '', updated_by: '' };
    const parsed = JSON.parse(raw) as Partial<ShiftHandoverState>;
    return {
      note: typeof parsed.note === 'string' ? parsed.note : '',
      updated_at: typeof parsed.updated_at === 'string' ? parsed.updated_at : '',
      updated_by: typeof parsed.updated_by === 'string' ? parsed.updated_by : '',
    };
  } catch {
    return { note: '', updated_at: '', updated_by: '' };
  }
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onSelectTicket,
  onGoToTickets,
}) => {
  const {
    tickets,
    ticketCategoryOptions,
    currentUser,
    appName,
    can,
    theme,
    buildBackupPayload,
    importBackupPayload,
    pushToast,
    connectionMode,
  } = useApp();

  const restoreInputRef = useRef<HTMLInputElement>(null);
  const canExport = can('dashboard', 'export');

  const [handoverSaved, setHandoverSaved] = useState<ShiftHandoverState>(() => loadShiftHandover());
  const [handoverDraft, setHandoverDraft] = useState<string>(() => loadShiftHandover().note);
  const [copiedHandover, setCopiedHandover] = useState(false);

  const kpis = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    const todayCount = tickets.filter(
      (t) => new Date(t.created_at).getTime() >= startOfToday
    ).length;
    const openPendingCount = tickets.filter(
      (t) => t.status === 'Open' || t.status === 'Pending' || t.status === 'In Progress'
    ).length;
    const resolvedTickets = tickets.filter((t) => t.status === 'Resolved');

    const durations: number[] = [];
    for (const t of resolvedTickets) {
      if (t.resolved_at) {
        const diffMin =
          (new Date(t.resolved_at).getTime() - new Date(t.started_at).getTime()) / 60000;
        if (Number.isFinite(diffMin) && diffMin >= 0) durations.push(diffMin);
      }
    }
    const avgMinutes =
      durations.length > 0
        ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
        : 0;

    let avgLabel = '-';
    if (durations.length > 0) {
      if (avgMinutes < 60) avgLabel = `${avgMinutes} mnt`;
      else {
        const hrs = Math.floor(avgMinutes / 60);
        const rem = avgMinutes % 60;
        avgLabel = rem === 0 ? `${hrs} jam` : `${hrs}j ${rem}m`;
      }
    }

    return {
      todayCount,
      openPendingCount,
      resolvedCount: resolvedTickets.length,
      avgLabel,
      totalCount: tickets.length,
    };
  }, [tickets]);

  const categoryData = useMemo(() => {
    const cats = new Set<string>(ticketCategoryOptions);
    for (const t of tickets) {
      if (t.category?.trim()) cats.add(t.category.trim());
    }
    const counts = new Map<string, number>();
    for (const cat of cats) counts.set(cat, 0);
    for (const t of tickets) counts.set(t.category, (counts.get(t.category) || 0) + 1);
    return Array.from(cats).map((name) => ({
      name,
      jumlah: counts.get(name) || 0,
    }));
  }, [ticketCategoryOptions, tickets]);

  const sourceData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const src of TICKET_SOURCES) counts.set(src, 0);
    for (const t of tickets) counts.set(t.source, (counts.get(t.source) || 0) + 1);
    return TICKET_SOURCES.map((name) => ({
      name,
      jumlah: counts.get(name) || 0,
    }));
  }, [tickets]);

  const activeTickets = useMemo(() => {
    const rank = { Critical: 0, Tinggi: 1, Sedang: 2, Rendah: 3 };
    return tickets
      .filter((t) => t.status !== 'Resolved')
      .sort((a, b) => rank[a.priority] - rank[b.priority])
      .slice(0, 5);
  }, [tickets]);

  const divisionOpenSummary = useMemo(() => {
    const map = new Map<string, { division: string; open: number; highCritical: number }>();
    for (const t of tickets) {
      if (t.status === 'Resolved') continue;
      const div = (t.reporter_division || 'Tanpa Divisi').trim() || 'Tanpa Divisi';
      const entry = map.get(div) || { division: div, open: 0, highCritical: 0 };
      entry.open += 1;
      if (t.priority === 'Critical' || t.priority === 'Tinggi') {
        entry.highCritical += 1;
      }
      map.set(div, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.highCritical - a.highCritical || b.open - a.open);
  }, [tickets]);

  const handleSaveHandover = () => {
    const next: ShiftHandoverState = {
      note: handoverDraft.trim(),
      updated_at: new Date().toISOString(),
      updated_by: currentUser?.full_name || currentUser?.username || 'Staff IT',
    };
    try {
      localStorage.setItem(HANDOVER_STORAGE_KEY, JSON.stringify(next));
      setHandoverSaved(next);
      pushToast('success', 'Catatan serah-terima shift disimpan.');
    } catch {
      pushToast('error', 'Gagal menyimpan catatan serah-terima ke penyimpanan lokal.');
    }
  };

  const handleCopyHandoverWA = async () => {
    const lines = [
      `*Serah-Terima Shift — ${appName}*`,
      `Waktu: ${formatDateTimeID(new Date().toISOString())}`,
      `Tiket Aktif: ${kpis.openPendingCount} | Selesai: ${kpis.resolvedCount} | Avg SLA: ${kpis.avgLabel}`,
    ];
    if (divisionOpenSummary.length > 0) {
      lines.push('', '*Tiket Terbuka per Divisi:*');
      for (const row of divisionOpenSummary.slice(0, 6)) {
        const urgent = row.highCritical > 0 ? ` (${row.highCritical} Tinggi/Critical)` : '';
        lines.push(`- ${row.division}: ${row.open}${urgent}`);
      }
    }
    const noteText = handoverDraft.trim() || handoverSaved.note;
    if (noteText) {
      lines.push('', '*Catatan Shift:*', noteText);
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedHandover(true);
      pushToast('success', 'Ringkasan serah-terima disalin untuk WhatsApp.');
      window.setTimeout(() => setCopiedHandover(false), 1800);
    } catch {
      pushToast('error', 'Gagal menyalin ringkasan ke clipboard.');
    }
  };

  const axisColor = theme === 'dark' ? '#94A3B8' : '#475569';
  const gridColor = theme === 'dark' ? '#1E293B' : '#E2E8F0';
  const tooltipStyle = {
    backgroundColor: theme === 'dark' ? '#0F172A' : '#FFFFFF',
    borderColor: theme === 'dark' ? '#334155' : '#CBD5E1',
    color: theme === 'dark' ? '#F8FAFC' : '#0F172A',
    fontSize: '12px',
    borderRadius: '8px',
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const valid = validateBackupPayload(parsed);
      if (!valid) {
        pushToast('error', 'Format file backup tidak valid untuk IT Ops Log.');
        return;
      }
      await importBackupPayload(valid);
    } catch {
      pushToast('error', 'Gagal membaca file backup JSON.');
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" aria-label="Ringkasan KPI">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Log Hari Ini
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {kpis.todayCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Total keseluruhan: {kpis.totalCount}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Open / Pending
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
            {kpis.openPendingCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Termasuk sedang dikerjakan
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Selesai (Resolved)
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {kpis.resolvedCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {kpis.totalCount > 0
              ? `${Math.round((kpis.resolvedCount / kpis.totalCount) * 100)}% tingkat selesai`
              : 'Belum ada data'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Rata-rata Penyelesaian
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {kpis.avgLabel}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Dari tiket yang sudah selesai
          </div>
        </div>
      </section>

      {/* Export & Local Backup Toolbar */}
      {canExport && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Ekspor & Cadangan Data
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Unduh laporan dalam format CSV (Excel) atau JSON, serta simpan backup lokal.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                exportTicketsToCSV(tickets);
                pushToast('success', 'Laporan CSV berhasil diunduh.');
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Ekspor CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                exportTicketsToJSON(tickets);
                pushToast('success', 'Laporan JSON berhasil diunduh.');
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap cursor-pointer"
            >
              <FileJson className="w-4 h-4 shrink-0" />
              <span>Ekspor JSON</span>
            </button>
            <button
              type="button"
              onClick={() => {
                exportBackupJSON(buildBackupPayload());
                pushToast('success', 'Backup lengkap lokal berhasil diunduh.');
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Backup</span>
            </button>
            {connectionMode === 'demo_offline' && (
              <>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => void handleRestoreFile(e)}
                />
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>Restore Lokal</span>
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {/* Quick Handover & SLA Indicator */}
      <section
        aria-label="Ringkasan SLA divisi dan serah-terima shift"
        className="grid grid-cols-1 lg:grid-cols-2 gap-4"
      >
        {/* Tiket Terbuka per Divisi */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                SLA &amp; Tiket Terbuka per Divisi
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Distribusi antrean aktif (Open, In Progress, Pending)
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs font-bold text-slate-700 dark:text-slate-300">
              {kpis.openPendingCount} aktif
            </span>
          </div>

          {divisionOpenSummary.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-700 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
              Seluruh divisi bersih — tidak ada tiket terbuka saat ini.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
              {divisionOpenSummary.map((row) => {
                const ratio = kpis.openPendingCount > 0 ? Math.round((row.open / kpis.openPendingCount) * 100) : 0;
                return (
                  <li key={row.division} className="py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {row.division}
                      </span>
                      <div className="flex items-center gap-2 shrink-0 tabular-nums font-mono">
                        {row.highCritical > 0 && (
                          <span className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                            {row.highCritical} prioritas tinggi
                          </span>
                        )}
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {row.open}
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          row.highCritical > 0 ? 'bg-red-500' : 'bg-blue-600'
                        }`}
                        style={{ width: `${Math.max(ratio, 8)}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Quick Handover Shift Note */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3 flex flex-col">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <ClipboardCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                <span>Catatan Serah-Terima Shift</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Ringkasan cepat antar-shift IT (tersimpan lokal di browser ini)
              </p>
            </div>
          </div>

          <textarea
            rows={4}
            value={handoverDraft}
            onChange={(e) => setHandoverDraft(e.target.value)}
            placeholder="Contoh: Printer kasir lt. 1 menunggu toner besok pagi; router gudang sudah restart dan stabil."
            className="w-full flex-1 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />

          {handoverSaved.updated_at && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Terakhir disimpan: {formatDateTimeID(handoverSaved.updated_at)}
              {handoverSaved.updated_by ? ` · ${handoverSaved.updated_by}` : ''}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-start gap-2.5">
            <button
              type="button"
              onClick={handleSaveHandover}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Catatan</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyHandoverWA()}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              {copiedHandover ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedHandover ? 'Tersalin' : 'Salin Ringkasan WA'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Jumlah Tiket per Kategori
          </h2>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={{ stroke: gridColor }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: theme === 'dark' ? '#1E293B' : '#F1F5F9' }} />
                <Bar dataKey="jumlah" name="Tiket" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Jumlah Tiket per Sumber Laporan
          </h2>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sourceData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={{ stroke: gridColor }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: theme === 'dark' ? '#1E293B' : '#F1F5F9' }} />
                <Bar dataKey="jumlah" name="Tiket" fill="#0F766E" radius={[4, 4, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Active / Priority Queue */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Antrean Aktif Prioritas Tertinggi
          </h2>
          <button
            type="button"
            onClick={onGoToTickets}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
          >
            <span>Lihat Semua</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {activeTickets.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Seluruh tiket saat ini sudah selesai. Tidak ada antrean terbuka.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {activeTickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTicket(t.id)}
                className="w-full text-left px-4 sm:px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {t.ticket_code}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{t.category}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        t.priority === 'Critical'
                          ? 'text-red-700 dark:text-red-400 font-semibold'
                          : t.priority === 'Tinggi'
                          ? 'text-amber-700 dark:text-amber-400 font-semibold'
                          : ''
                      }
                    >
                      {t.priority}
                    </span>
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {t.title}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                    {t.reporter_name} · PIC: {t.pic_name || '-'}
                  </div>
                </div>
                <div className="flex sm:flex-col sm:items-end gap-2 sm:gap-0.5 shrink-0 text-xs">
                  <span
                    className={`font-semibold ${
                      t.status === 'In Progress'
                        ? 'text-blue-700 dark:text-blue-400'
                        : t.status === 'Pending'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {t.status}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                    {formatDateTimeID(t.created_at)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
