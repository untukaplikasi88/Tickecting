import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowRight,
  ChevronRight,
  Clock,
  Download,
  Image as ImageIcon,
  MessageCircle,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildWhatsAppShareUrl, exportTicketsToCSV, formatDateTimeID } from '../lib/exportUtils';
import { isTicketOpenStatus, isTicketOwnedByUser } from '../lib/rbac';
import { getTicketSlaInfo } from '../lib/ticketSla';
import {
  TICKET_PRIORITIES,
  TICKET_SOURCES,
  TICKET_STATUSES,
  type Ticket,
  type TicketPriority,
  type TicketStatus,
} from '../types';
import { BottomSheet, TicketsSkeleton } from './MotionPrimitives';
import { ResolutionNoteModal } from './ResolutionNoteModal';

type DateRangeFilter = 'today' | '7d' | 'month' | 'all';

interface TicketsViewProps {
  onSelectTicket: (ticketId: string) => void;
  onOpenQuickLog: () => void;
}

const statusStyle = (status: TicketStatus): string => {
  switch (status) {
    case 'Resolved':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'In Progress':
      return 'text-blue-700 dark:text-blue-400';
    case 'Pending':
      return 'text-amber-700 dark:text-amber-400';
    default:
      return 'text-slate-900 dark:text-slate-100';
  }
};

const priorityStyle = (priority: TicketPriority): string => {
  switch (priority) {
    case 'Critical':
      return 'text-red-700 dark:text-red-400 font-semibold';
    case 'Tinggi':
      return 'text-amber-700 dark:text-amber-400 font-semibold';
    case 'Sedang':
      return 'text-slate-700 dark:text-slate-300';
    default:
      return 'text-slate-500 dark:text-slate-400';
  }
};

const nextStatusLabel = (status: TicketStatus): string => {
  switch (status) {
    case 'Open':
      return 'Proses';
    case 'Pending':
      return 'Proses';
    case 'In Progress':
      return 'Selesai';
    default:
      return 'Buka Lagi';
  }
};

export const TicketsView: React.FC<TicketsViewProps> = ({
  onSelectTicket,
  onOpenQuickLog,
}) => {
  const {
    tickets,
    profiles,
    ticketCategoryOptions,
    loadingData,
    can,
    advanceTicketStatus,
    isRegularUser,
    isSupervisor,
    isAdmin,
    canChangeTicketStatus,
    currentUser,
  } = useApp();

  const mergedCategories = useMemo(() => {
    const set = new Set<string>(ticketCategoryOptions);
    for (const t of tickets) {
      if (t.category?.trim()) set.add(t.category.trim());
    }
    return Array.from(set);
  }, [ticketCategoryOptions, tickets]);

  const [query, setQuery] = useState('');
  const [dateRange, setDateRange] = useState<DateRangeFilter>('all');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [picFilter, setPicFilter] = useState('ALL');
  const [showArchived, setShowArchived] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [resolvingTicket, setResolvingTicket] = useState<Ticket | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const canAdvanceStatus = canChangeTicketStatus;
  const canCreate = !isSupervisor && (can('quick_log', 'create') || can('tickets', 'create'));
  const canExportCSV = can('tickets', 'export') || can('dashboard', 'export');

  const handleQuickAdvance = (ticket: Ticket) => {
    if (!canAdvanceStatus) return;
    if (ticket.status === 'In Progress') {
      setResolvingTicket(ticket);
      return;
    }
    void advanceTicketStatus(ticket);
  };

  const filtered = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const q = query.trim().toLowerCase();

    return tickets.filter((t) => {
      if (t.is_archived && !(isAdmin && showArchived)) return false;
      if (!t.is_archived && isAdmin && showArchived) return false;
      if (isRegularUser && !isTicketOwnedByUser(t, currentUser?.id)) {
        return false;
      }
      const created = new Date(t.created_at).getTime();
      if (dateRange === 'today' && created < startOfToday) return false;
      if (dateRange === '7d' && created < now.getTime() - 7 * 86400 * 1000) return false;
      if (dateRange === 'month') {
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
        if (created < startOfMonth) return false;
      }

      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
      if (categoryFilter !== 'ALL' && t.category !== categoryFilter) return false;
      if (sourceFilter !== 'ALL' && t.source !== sourceFilter) return false;
      if (!isRegularUser && picFilter !== 'ALL' && (t.pic_id || '') !== picFilter) return false;

      if (q) {
        const haystack = [
          t.ticket_code,
          t.title,
          t.reporter_name,
          t.reporter_division,
          t.location_asset,
          t.asset_code || '',
          t.notes,
          t.solution,
          t.resolution_note || '',
          t.pic_name,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [categoryFilter, currentUser?.id, dateRange, isAdmin, isRegularUser, picFilter, priorityFilter, query, showArchived, sourceFilter, statusFilter, tickets]);

  const archivedCount = useMemo(
    () => tickets.filter((t) => Boolean(t.is_archived)).length,
    [tickets]
  );

  const hasActiveFilter =
    query !== '' ||
    dateRange !== 'all' ||
    statusFilter !== 'ALL' ||
    priorityFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    sourceFilter !== 'ALL' ||
    picFilter !== 'ALL';

  const resetFilters = () => {
    setQuery('');
    setDateRange('all');
    setStatusFilter('ALL');
    setPriorityFilter('ALL');
    setCategoryFilter('ALL');
    setSourceFilter('ALL');
    setPicFilter('ALL');
  };

  return (
    <div className="space-y-5">
      {isRegularUser && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h2 className="text-xs sm:text-sm font-bold text-emerald-950 dark:text-emerald-200">
              Tiket &amp; Permintaan Saya
            </h2>
            <p className="text-[11px] sm:text-xs text-emerald-800 dark:text-emerald-300">
              Anda hanya melihat tiket yang Anda buat. Tiket berstatus Open dapat diedit atau dibatalkan sebelum diproses Tim IT.
            </p>
          </div>
          {canCreate && (
            <button
              type="button"
              onClick={onOpenQuickLog}
              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Tiket</span>
            </button>
          )}
        </div>
      )}

      {/* Search + Date Segmented Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari judul, kode tiket, pelapor, atau kode aset..."
            className="w-full min-h-[42px] pl-10 pr-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 overflow-x-auto shrink-0">
          {(
            [
              { key: 'all', label: 'Semua' },
              { key: 'today', label: 'Hari Ini' },
              { key: '7d', label: '7 Hari' },
              { key: 'month', label: 'Bulan Ini' },
            ] as { key: DateRangeFilter; label: string }[]
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setDateRange(opt.key)}
              className={`min-h-[34px] px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                dateRange === opt.key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mobile Quick Filter Button */}
      <div className="flex lg:hidden items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setFilterSheetOpen(true)}
          className="min-h-[40px] inline-flex items-center gap-2 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>Filter Cepat</span>
          {hasActiveFilter && (
            <span className="w-2 h-2 rounded-full bg-blue-600" aria-hidden="true" />
          )}
        </button>
        {hasActiveFilter && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>

      {/* Desktop Facet Dropdowns */}
      <div className={`hidden lg:grid gap-2.5 ${isRegularUser ? 'grid-cols-4' : 'grid-cols-5'}`}>
        <select
          aria-label="Filter status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-800 dark:text-slate-200"
        >
          <option value="ALL">Semua Status</option>
          {TICKET_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter prioritas"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-800 dark:text-slate-200"
        >
          <option value="ALL">Semua Prioritas</option>
          {TICKET_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter kategori"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-800 dark:text-slate-200"
        >
          <option value="ALL">Semua Kategori</option>
          {mergedCategories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter sumber"
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-800 dark:text-slate-200"
        >
          <option value="ALL">Semua Sumber</option>
          {TICKET_SOURCES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        {!isRegularUser && (
          <select
            aria-label="Filter PIC"
            value={picFilter}
            onChange={(e) => setPicFilter(e.target.value)}
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-800 dark:text-slate-200"
          >
            <option value="ALL">Semua PIC</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Count + Reset + Filtered CSV Export + Admin Archive Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="tabular-nums">
            Menampilkan <strong className="text-slate-900 dark:text-slate-100">{filtered.length}</strong>{' '}
            {showArchived ? 'tiket arsip' : 'tiket'}
          </span>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-medium hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filter</span>
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                showArchived
                  ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>{showArchived ? 'Kembali ke Aktif' : `Tampilkan Arsip (${archivedCount})`}</span>
            </button>
          )}
          {canExportCSV && (
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => exportTicketsToCSV(filtered)}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor CSV ({filtered.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Skeleton / Empty State */}
      {loadingData && tickets.length === 0 ? (
        <TicketsSkeleton />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Tidak ada tiket yang cocok dengan filter saat ini.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {hasActiveFilter
              ? 'Coba ubah kata kunci pencarian atau reset filter untuk melihat seluruh log.'
              : 'Mulai catat laporan telepon, chat WhatsApp, atau maintenance rutin pertama Anda.'}
          </p>
          {canCreate && !hasActiveFilter && (
            <button
              type="button"
              onClick={onOpenQuickLog}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Catat Log Pertama</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Compact Table */}
          <div className="hidden lg:block rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4 whitespace-nowrap">Kode</th>
                    <th className="py-3 px-4">Ringkasan & Pelapor</th>
                    <th className="py-3 px-4 whitespace-nowrap">Kategori / Sumber</th>
                    <th className="py-3 px-4 whitespace-nowrap">Prioritas</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 whitespace-nowrap">PIC</th>
                    <th className="py-3 px-4 whitespace-nowrap">Waktu</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">
                      {canAdvanceStatus ? 'Aksi Cepat' : 'Tindakan'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {filtered.map((t: Ticket) => {
                    const attCount = t.attachments?.length || 0;
                    const sla = t.is_archived ? null : getTicketSlaInfo(t, nowMs);
                    return (
                      <tr
                        key={t.id}
                        onClick={() => onSelectTicket(t.id)}
                        className="itops-interactive-row hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                      >
                        <td className="py-3 px-4 font-mono text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap align-top">
                          <div>{t.ticket_code}</div>
                          {attCount > 0 && (
                            <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                              <ImageIcon className="w-3 h-3" />
                              <span className="tabular-nums">{attCount}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 max-w-md align-top">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                            {t.title}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                            {t.reporter_name}
                            {t.reporter_division ? ` · ${t.reporter_division}` : ''}
                            {t.location_asset ? ` · ${t.location_asset}` : ''}
                          </div>
                          {(sla?.isOverdue || sla?.isWarning || t.is_archived) && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {t.is_archived && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                                  <Archive className="w-2.5 h-2.5" />
                                  Diarsipkan
                                </span>
                              )}
                              {sla && (sla.isOverdue || sla.isWarning) && (
                                <span
                                  title={`Target SLA prioritas ${t.priority}: ${sla.thresholdHours} jam`}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${sla.badgeClass}`}
                                >
                                  <Clock className="w-2.5 h-2.5" />
                                  {sla.badgeLabel}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap align-top">
                          <div className="font-medium">{t.category}</div>
                          <div className="text-slate-500 dark:text-slate-400">{t.source}</div>
                        </td>
                        <td className={`py-3 px-4 text-xs whitespace-nowrap align-top ${priorityStyle(t.priority)}`}>
                          {t.priority}
                        </td>
                        <td className={`py-3 px-4 text-xs font-semibold whitespace-nowrap align-top ${statusStyle(t.status)}`}>
                          <div>{t.status}</div>
                          {sla && !sla.isOverdue && !sla.isWarning && (
                            <div
                              title={`Target SLA prioritas ${t.priority}: ${sla.thresholdHours} jam`}
                              className="mt-0.5 text-[10px] font-mono font-normal text-slate-400"
                            >
                              {sla.agingLabel}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap align-top">
                          {t.pic_name || '-'}
                        </td>
                        <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap align-top">
                          {formatDateTimeID(t.created_at)}
                        </td>
                        <td
                          className="py-3 px-4 text-right whitespace-nowrap align-top"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <a
                              href={buildWhatsAppShareUrl(t)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Bagikan / Update ke WhatsApp"
                              aria-label={`Bagikan ${t.ticket_code} ke WhatsApp`}
                              className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                            {canAdvanceStatus ? (
                              <button
                                type="button"
                                onClick={() => handleQuickAdvance(t)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-blue-500 hover:text-blue-700 dark:hover:text-blue-400 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <span>{nextStatusLabel(t.status)}</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onSelectTicket(t.id)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                              >
                                <span>
                                  {isRegularUser &&
                                  isTicketOwnedByUser(t, currentUser?.id) &&
                                  isTicketOpenStatus(t) &&
                                  (can('tickets', 'edit') || can('tickets', 'delete'))
                                    ? 'Edit / Batal'
                                    : isSupervisor
                                    ? 'Lihat'
                                    : 'Detail'}
                                </span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Touch Cards */}
          <div className="lg:hidden space-y-2.5">
            {filtered.map((t: Ticket) => {
              const attCount = t.attachments?.length || 0;
              const sla = t.is_archived ? null : getTicketSlaInfo(t, nowMs);
              return (
                <div
                  key={t.id}
                  onClick={() => onSelectTicket(t.id)}
                  className="itops-hover-lift rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 active:scale-[0.985] active:bg-slate-50 dark:active:bg-slate-800/70 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0 text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {t.ticket_code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{t.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className={priorityStyle(t.priority)}>{t.priority}</span>
                    </div>
                    <span className={`font-semibold shrink-0 ${statusStyle(t.status)}`}>
                      {t.status}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {t.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {t.reporter_name}
                      {t.reporter_division ? ` (${t.reporter_division})` : ''} · {t.source}
                      {t.location_asset ? ` · ${t.location_asset}` : ''}
                    </p>
                    {(sla || t.is_archived) && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {t.is_archived && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                            <Archive className="w-2.5 h-2.5" />
                            Diarsipkan
                          </span>
                        )}
                        {sla && (
                          <span
                            title={`Target SLA prioritas ${t.priority}: ${sla.thresholdHours} jam`}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${sla.badgeClass}`}
                          >
                            <Clock className="w-2.5 h-2.5" />
                            {sla.badgeLabel}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums min-w-0 truncate">
                      <span>{formatDateTimeID(t.created_at)}</span>
                      {attCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <ImageIcon className="w-3 h-3" />
                            {attCount}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <a
                        href={buildWhatsAppShareUrl(t)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Bagikan / Update ke WhatsApp"
                        aria-label={`Bagikan ${t.ticket_code} ke WhatsApp`}
                        className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                      {canAdvanceStatus && (
                        <button
                          type="button"
                          onClick={() => handleQuickAdvance(t)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <span>{nextStatusLabel(t.status)}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Mobile Bottom Sheet Quick Filter */}
      <BottomSheet
        open={filterSheetOpen}
        title="Filter Cepat Tiket"
        subtitle="Pilih status, kategori, sumber laporan, atau PIC."
        onClose={() => setFilterSheetOpen(false)}
      >
        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="ALL">Semua Status</option>
              {TICKET_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Prioritas
            </label>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="ALL">Semua Prioritas</option>
              {TICKET_PRIORITIES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Kategori
            </label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="ALL">Semua Kategori</option>
              {mergedCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Sumber Laporan
            </label>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="ALL">Semua Sumber</option>
              {TICKET_SOURCES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          {!isRegularUser && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                PIC Teknisi
              </label>
              <select
                value={picFilter}
                onChange={(e) => setPicFilter(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                <option value="ALL">Semua PIC</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>{p.full_name}</option>
                ))}
              </select>
            </div>
          )}
          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                resetFilters();
                setFilterSheetOpen(false);
              }}
              className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              Reset Filter
            </button>
            <button
              type="button"
              onClick={() => setFilterSheetOpen(false)}
              className="flex-1 min-h-[42px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              Terapkan ({filtered.length})
            </button>
          </div>
        </div>
      </BottomSheet>

      <ResolutionNoteModal
        ticket={resolvingTicket}
        onClose={() => setResolvingTicket(null)}
        onConfirm={(target, note) => advanceTicketStatus(target, note)}
      />
    </div>
  );
};
