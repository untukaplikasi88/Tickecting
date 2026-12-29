import React, { useMemo, useRef } from 'react';
import {
  ArrowRight,
  Download,
  FileJson,
  FileSpreadsheet,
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

export const DashboardView: React.FC<DashboardViewProps> = ({
  onSelectTicket,
  onGoToTickets,
}) => {
  const {
    tickets,
    ticketCategoryOptions,
    can,
    theme,
    buildBackupPayload,
    importBackupPayload,
    pushToast,
    connectionMode,
  } = useApp();

  const restoreInputRef = useRef<HTMLInputElement>(null);
  const canExport = can('dashboard', 'export');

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
