import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  FileJson,
  FileSpreadsheet,
  Image as ImageIcon,
  Printer,
  RotateCcw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  exportTicketsToCSV,
  exportTicketsToJSON,
  formatDateTimeID,
  formatDurationMinutes,
} from '../lib/exportUtils';
import { isSafeImageUrl } from '../lib/imageCompress';
import {
  TICKET_SOURCES,
  TICKET_STATUSES,
  type Ticket,
  type TicketAttachment,
} from '../types';
import { LightboxModal } from './LightboxModal';
import { ReportsSkeleton } from './MotionPrimitives';

interface ReportsViewProps {
  onSelectTicket: (ticketId: string) => void;
}

type PeriodPreset =
  | 'today'
  | 'yesterday'
  | 'last7'
  | 'thisMonth'
  | 'lastMonth'
  | 'custom';

const PERIOD_LABELS: { key: PeriodPreset; label: string }[] = [
  { key: 'today', label: 'Hari Ini' },
  { key: 'yesterday', label: 'Kemarin' },
  { key: 'last7', label: '7 Hari Terakhir' },
  { key: 'thisMonth', label: 'Bulan Ini' },
  { key: 'lastMonth', label: 'Bulan Lalu' },
  { key: 'custom', label: 'Custom Rentang' },
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toDateInputValue(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function computeDateRange(
  preset: PeriodPreset,
  customStart: string,
  customEnd: string
): { startMs: number; endMs: number; prevStartMs: number; prevEndMs: number; label: string } {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 24 * 60 * 60 * 1000;

  let start = startOfToday;
  let end = startOfToday + dayMs - 1;
  let label = 'Hari Ini';

  switch (preset) {
    case 'today':
      start = startOfToday;
      end = startOfToday + dayMs - 1;
      label = 'Hari Ini';
      break;
    case 'yesterday':
      start = startOfToday - dayMs;
      end = startOfToday - 1;
      label = 'Kemarin';
      break;
    case 'last7':
      start = startOfToday - 6 * dayMs;
      end = startOfToday + dayMs - 1;
      label = '7 Hari Terakhir';
      break;
    case 'thisMonth': {
      start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
      end = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime() - 1;
      label = now.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
      break;
    }
    case 'lastMonth': {
      const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      start = lm.getTime();
      end = new Date(now.getFullYear(), now.getMonth(), 1).getTime() - 1;
      label = lm.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
      break;
    }
    case 'custom': {
      const parsedStart = customStart ? new Date(`${customStart}T00:00:00`).getTime() : startOfToday - 6 * dayMs;
      const parsedEnd = customEnd ? new Date(`${customEnd}T23:59:59`).getTime() : startOfToday + dayMs - 1;
      start = Math.min(parsedStart, parsedEnd);
      end = Math.max(parsedStart, parsedEnd);
      label = `${customStart || '-'} s/d ${customEnd || '-'}`;
      break;
    }
  }

  const spanMs = Math.max(dayMs, end - start + 1);
  return {
    startMs: start,
    endMs: end,
    prevStartMs: start - spanMs,
    prevEndMs: start - 1,
    label,
  };
}

function avgDurationMinutes(items: Ticket[]): number | null {
  const durations = items
    .filter((t) => t.resolved_at)
    .map((t) => (new Date(t.resolved_at!).getTime() - new Date(t.started_at).getTime()) / 60000)
    .filter((m) => Number.isFinite(m) && m >= 0);
  if (durations.length === 0) return null;
  return Math.round(durations.reduce((acc, v) => acc + v, 0) / durations.length);
}

function formatMinutesCompact(mins: number | null): string {
  if (mins === null) return '-';
  if (mins < 60) return `${mins} mnt`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${hrs} jam` : `${hrs}j ${rem}m`;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ onSelectTicket }) => {
  const {
    tickets,
    attachments,
    profiles,
    assets,
    ticketCategoryOptions,
    divisionOptions,
    loadingData,
    can,
    pushToast,
  } = useApp();

  const [preset, setPreset] = useState<PeriodPreset>('thisMonth');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return toDateInputValue(d);
  });
  const [customEnd, setCustomEnd] = useState(() => toDateInputValue(new Date()));

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [divisionAssetFilter, setDivisionAssetFilter] = useState('ALL');
  const [picFilter, setPicFilter] = useState('ALL');
  const [showThumbnails, setShowThumbnails] = useState(true);
  const [copiedWA, setCopiedWA] = useState(false);

  const [lightboxItems, setLightboxItems] = useState<TicketAttachment[]>([]);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const canExport = can('dashboard', 'export') || can('tickets', 'export');

  const attachmentsByTicket = useMemo(() => {
    const map = new Map<string, TicketAttachment[]>();
    for (const att of attachments) {
      const list = map.get(att.ticket_id) || [];
      list.push(att);
      map.set(att.ticket_id, list);
    }
    return map;
  }, [attachments]);

  const mergedCategoryOptions = useMemo(() => {
    const set = new Set<string>(ticketCategoryOptions);
    for (const t of tickets) {
      if (t.category?.trim()) set.add(t.category.trim());
    }
    return Array.from(set);
  }, [ticketCategoryOptions, tickets]);

  const divisionAndAssetOptions = useMemo(() => {
    const divisions = new Set<string>(divisionOptions);
    for (const t of tickets) {
      if (t.reporter_division?.trim()) divisions.add(t.reporter_division.trim());
    }
    return {
      divisions: Array.from(divisions).sort(),
      assets,
    };
  }, [assets, divisionOptions, tickets]);

  const picOptions = useMemo(() => {
    const names = new Set<string>();
    for (const p of profiles) {
      if (p.full_name?.trim()) names.add(p.full_name.trim());
    }
    for (const t of tickets) {
      if (t.pic_name?.trim()) names.add(t.pic_name.trim());
    }
    return Array.from(names).sort();
  }, [profiles, tickets]);

  const range = useMemo(
    () => computeDateRange(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  const matchesFacetFilters = (t: Ticket): boolean => {
    if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
    if (categoryFilter !== 'ALL' && t.category !== categoryFilter) return false;
    if (sourceFilter !== 'ALL' && t.source !== sourceFilter) return false;
    if (picFilter !== 'ALL' && t.pic_name !== picFilter) return false;
    if (divisionAssetFilter !== 'ALL') {
      if (divisionAssetFilter.startsWith('asset:')) {
        const aid = divisionAssetFilter.slice(6);
        if (t.asset_id !== aid) return false;
      } else if (divisionAssetFilter.startsWith('div:')) {
        const div = divisionAssetFilter.slice(4);
        if ((t.reporter_division || '').trim() !== div) return false;
      }
    }
    return true;
  };

  const filteredTickets = useMemo(() => {
    return tickets
      .filter((t) => {
        const ts = new Date(t.started_at || t.created_at).getTime();
        if (Number.isNaN(ts)) return false;
        return ts >= range.startMs && ts <= range.endMs && matchesFacetFilters(t);
      })
      .map((t) => ({
        ...t,
        attachments: attachmentsByTicket.get(t.id) || t.attachments || [],
      }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tickets, attachmentsByTicket, range, statusFilter, categoryFilter, sourceFilter, divisionAssetFilter, picFilter]);

  const prevPeriodTickets = useMemo(() => {
    return tickets.filter((t) => {
      const ts = new Date(t.started_at || t.created_at).getTime();
      if (Number.isNaN(ts)) return false;
      return ts >= range.prevStartMs && ts <= range.prevEndMs && matchesFacetFilters(t);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tickets, range, statusFilter, categoryFilter, sourceFilter, divisionAssetFilter, picFilter]);

  const kpi = useMemo(() => {
    const total = filteredTickets.length;
    const prevTotal = prevPeriodTickets.length;
    const resolved = filteredTickets.filter((t) => t.status === 'Resolved').length;
    const prevResolved = prevPeriodTickets.filter((t) => t.status === 'Resolved').length;
    const active = total - resolved;
    const critical = filteredTickets.filter((t) => t.priority === 'Critical').length;
    const totalPhotos = filteredTickets.reduce((s, t) => s + (t.attachments?.length || 0), 0);
    const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0;
    const prevResolutionRate = prevTotal > 0 ? Math.round((prevResolved / prevTotal) * 100) : 0;
    const avgMins = avgDurationMinutes(filteredTickets);
    const prevAvgMins = avgDurationMinutes(prevPeriodTickets);

    const byCategory = new Map<string, number>();
    for (const t of filteredTickets) {
      byCategory.set(t.category, (byCategory.get(t.category) || 0) + 1);
    }
    const topCategories = Array.from(byCategory.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    return {
      total,
      totalDelta: total - prevTotal,
      resolved,
      resolutionRate,
      rateDelta: resolutionRate - prevResolutionRate,
      active,
      critical,
      totalPhotos,
      avgMins,
      avgDelta: avgMins !== null && prevAvgMins !== null ? avgMins - prevAvgMins : null,
      topCategories,
    };
  }, [filteredTickets, prevPeriodTickets]);

  const buildWhatsAppRecap = (): string => {
    const lines: string[] = [
      `*REKAP OPERASIONAL IT OPS LOG*`,
      `Periode: ${range.label}`,
      `Total Tiket: ${kpi.total} (${kpi.totalDelta >= 0 ? `+${kpi.totalDelta}` : kpi.totalDelta} vs periode sebelumnya)`,
      `Selesai: ${kpi.resolved} (${kpi.resolutionRate}%) | Aktif: ${kpi.active}`,
      `Prioritas Critical: ${kpi.critical} | Bukti Foto/WA: ${kpi.totalPhotos} file`,
      `Rata-rata Durasi: ${formatMinutesCompact(kpi.avgMins)}`,
    ];

    if (kpi.topCategories.length > 0) {
      lines.push('');
      lines.push('*Kategori Terbanyak:*');
      for (const [cat, count] of kpi.topCategories) {
        lines.push(`- ${cat}: ${count}`);
      }
    }

    if (filteredTickets.length > 0) {
      lines.push('');
      lines.push(`*Ringkasan Tiket (${Math.min(filteredTickets.length, 10)} dari ${filteredTickets.length}):*`);
      for (const t of filteredTickets.slice(0, 10)) {
        lines.push(
          `- [${t.status}] ${t.ticket_code} · ${t.title} (${t.reporter_name}${t.pic_name ? `, PIC: ${t.pic_name}` : ''})`
        );
      }
    }

    return lines.join('\n');
  };

  const handleCopyWA = async () => {
    try {
      await navigator.clipboard.writeText(buildWhatsAppRecap());
      setCopiedWA(true);
      pushToast('success', 'Rekap WhatsApp berhasil disalin ke clipboard.');
      window.setTimeout(() => setCopiedWA(false), 2400);
    } catch {
      pushToast('error', 'Gagal menyalin rekap secara otomatis.');
    }
  };

  const resetFilters = () => {
    setPreset('thisMonth');
    setStatusFilter('ALL');
    setCategoryFilter('ALL');
    setSourceFilter('ALL');
    setDivisionAssetFilter('ALL');
    setPicFilter('ALL');
  };

  const openTicketLightbox = (items: TicketAttachment[], idx: number) => {
    setLightboxItems(items);
    setLightboxIdx(idx);
  };

  if (loadingData && tickets.length === 0) {
    return <ReportsSkeleton />;
  }

  return (
    <div className="space-y-5">
      {/* Header & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:mb-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
            Laporan Operasional IT — {range.label}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Filter per periode, bandingkan tren, cetak PDF, atau salin rekap WhatsApp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => void handleCopyWA()}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            {copiedWA ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedWA ? 'Tersalin!' : 'Salin Rekap WA'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak / PDF</span>
          </button>

          {canExport && (
            <>
              <button
                type="button"
                onClick={() => {
                  exportTicketsToCSV(filteredTickets);
                  pushToast('success', `${filteredTickets.length} baris laporan CSV diunduh.`);
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-medium whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>CSV (Filter)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  exportTicketsToJSON(filteredTickets);
                  pushToast('success', 'Laporan JSON berhasil diunduh.');
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-medium whitespace-nowrap cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>JSON</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters Panel */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3.5 print:hidden">
        {/* Quick Period Selector */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">
            <Calendar className="w-3.5 h-3.5" />
            <span>Periode:</span>
          </span>
          {PERIOD_LABELS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setPreset(item.key)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                preset === item.key
                  ? 'bg-blue-600 text-white font-semibold'
                  : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Custom date inputs */}
        {preset === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md pt-1">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Dari Tanggal
              </label>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Sampai Tanggal
              </label>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
              />
            </div>
          </div>
        )}

        {/* Multi-facet filters */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <select
            aria-label="Filter Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          >
            <option value="ALL">Semua Status</option>
            {TICKET_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            aria-label="Filter Kategori"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          >
            <option value="ALL">Semua Kategori</option>
            {mergedCategoryOptions.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            aria-label="Filter Sumber"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          >
            <option value="ALL">Semua Sumber</option>
            {TICKET_SOURCES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            aria-label="Filter Divisi atau Aset"
            value={divisionAssetFilter}
            onChange={(e) => setDivisionAssetFilter(e.target.value)}
            className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          >
            <option value="ALL">Semua Divisi / Aset</option>
            {divisionAndAssetOptions.divisions.length > 0 && (
              <optgroup label="Divisi">
                {divisionAndAssetOptions.divisions.map((div) => (
                  <option key={`div:${div}`} value={`div:${div}`}>{div}</option>
                ))}
              </optgroup>
            )}
            {divisionAndAssetOptions.assets.length > 0 && (
              <optgroup label="Aset Terdaftar">
                {divisionAndAssetOptions.assets.map((a) => (
                  <option key={`asset:${a.id}`} value={`asset:${a.id}`}>
                    {a.asset_code} · {a.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          <select
            aria-label="Filter PIC Teknisi"
            value={picFilter}
            onChange={(e) => setPicFilter(e.target.value)}
            className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          >
            <option value="ALL">Semua PIC</option>
            {picOptions.map((pic) => (
              <option key={pic} value={pic}>{pic}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showThumbnails}
              onChange={(e) => setShowThumbnails(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
            <span>Tampilkan thumbnail foto &amp; screenshot WA</span>
          </label>

          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Filter</span>
          </button>
        </div>
      </section>

      {/* KPI Summary Cards + Period Comparison */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Total Tiket
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {kpi.total}
          </div>
          <div className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {kpi.totalDelta >= 0 ? (
              <TrendingUp className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            )}
            <span className="font-mono tabular-nums">
              {kpi.totalDelta >= 0 ? `+${kpi.totalDelta}` : kpi.totalDelta}
            </span>
            <span>vs periode lalu</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Tingkat Penyelesaian
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {kpi.resolutionRate}%
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {kpi.resolved} selesai ({kpi.rateDelta >= 0 ? `+${kpi.rateDelta}` : kpi.rateDelta}% delta)
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Belum Selesai / Aktif
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {kpi.active}
          </div>
          <div className="text-[11px] text-red-600 dark:text-red-400 font-semibold font-mono tabular-nums">
            {kpi.critical} Critical · {kpi.totalPhotos} foto bukti
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Rata-rata Durasi
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {formatMinutesCompact(kpi.avgMins)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {kpi.avgDelta === null
              ? 'Belum ada pembanding'
              : kpi.avgDelta <= 0
              ? `${kpi.avgDelta} mnt lebih cepat`
              : `+${kpi.avgDelta} mnt lebih lama`}
          </div>
        </div>
      </section>

      {/* Top Category Strip */}
      {kpi.topCategories.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            Distribusi Terbanyak:
          </span>
          {kpi.topCategories.map(([cat, count]) => (
            <span key={cat} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
              <strong className="text-slate-900 dark:text-slate-100">{cat}</strong>
              <span className="font-mono tabular-nums">({count})</span>
            </span>
          ))}
        </section>
      )}

      {/* Report List */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Daftar Tiket Laporan ({filteredTickets.length})
          </h3>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Dicetak: {new Date().toLocaleDateString('id-ID')}
          </span>
        </div>

        {filteredTickets.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Tidak ada tiket yang sesuai dengan filter dan periode yang dipilih.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredTickets.map((t) => {
              const atts = t.attachments || [];
              return (
                <li key={t.id} className="p-4 sm:px-5 space-y-2.5 break-inside-avoid">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => onSelectTicket(t.id)}
                          className="font-mono font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer print:text-slate-900"
                        >
                          {t.ticket_code}
                        </button>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {t.status}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span
                          className={
                            t.priority === 'Critical'
                              ? 'text-red-600 dark:text-red-400 font-bold'
                              : t.priority === 'Tinggi'
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {t.priority}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {t.category} / {t.source}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectTicket(t.id)}
                        className="block text-left text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
                      >
                        {t.title}
                      </button>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Pelapor: <strong>{t.reporter_name}</strong>
                        {t.reporter_division ? ` (${t.reporter_division})` : ''}
                        {t.location_asset ? ` · Aset: ${t.location_asset}` : ''}
                        {t.pic_name ? ` · PIC: ${t.pic_name}` : ''}
                      </p>
                      {t.solution && (
                        <p className="text-xs text-emerald-800 dark:text-emerald-300">
                          Solusi: {t.solution}
                        </p>
                      )}
                    </div>

                    <div className="sm:text-right shrink-0 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 space-y-0.5">
                      <div>{formatDateTimeID(t.started_at)}</div>
                      {t.resolved_at && (
                        <div className="text-emerald-700 dark:text-emerald-400">
                          Durasi: {formatDurationMinutes(t.started_at, t.resolved_at)}
                        </div>
                      )}
                    </div>
                  </div>

                  {showThumbnails && atts.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {atts.map((att, idx) => {
                        const safe = isSafeImageUrl(att.preview_url) ? att.preview_url : '';
                        return (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() => openTicketLightbox(atts, idx)}
                            className="group relative w-20 h-16 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 cursor-pointer"
                            title={`${att.attachment_type}: ${att.file_name}`}
                          >
                            {safe ? (
                              <img
                                src={safe}
                                alt={att.file_name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-400">
                                Foto
                              </div>
                            )}
                            <span className="absolute inset-x-0 bottom-0 bg-slate-950/70 px-1 py-0.5 text-[9px] text-white truncate">
                              {att.attachment_type}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <LightboxModal
        items={lightboxItems.map((a) => ({
          id: a.id,
          url: a.preview_url,
          file_name: a.file_name,
          attachment_type: a.attachment_type,
          size_bytes: a.size_bytes,
        }))}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={setLightboxIdx}
      />
    </div>
  );
};
