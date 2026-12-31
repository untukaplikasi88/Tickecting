import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Calendar,
  Camera,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileBarChart2,
  FileJson,
  FileSpreadsheet,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Megaphone,
  Moon,
  Package,
  PlusCircle,
  Printer,
  QrCode,
  RefreshCw,
  ScrollText,
  Settings,
  Shield,
  Sun,
  Tags,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  exportBackupJSON,
  exportTicketsToCSV,
  exportTicketsToJSON,
  formatDateTimeID,
} from '../lib/exportUtils';
import { isSafeImageUrl } from '../lib/imageCompress';
import type { Ticket, TicketPriority } from '../types';
import { LightboxModal } from './LightboxModal';
import { PWAInstallButton } from './PWAInstallButton';
import { FloatingActionButton, MobileBottomNav } from './AppNavigation';
import {
  BackToTopButton,
  PullToRefresh,
  ScrollReveal,
  SpotlightTiltCard,
} from './MotionPrimitives';

interface HomeLauncherViewProps {
  onOpenQuickLog: (initialPriority?: TicketPriority) => void;
  onSelectTicket: (ticketId: string) => void;
}

interface MenuTile {
  key: string;
  label: string;
  sublabel: string;
  icon: React.FC<{ className?: string }>;
  iconBg: string;
  badge?: number;
  visible: boolean;
  onClick: () => void;
}

const HANDOVER_STORAGE_KEY = 'it-ops-log-shift-handover';

interface StoredHandover {
  note: string;
  updated_at: string;
  updated_by: string;
}

function readStoredHandover(): StoredHandover {
  try {
    const raw = localStorage.getItem(HANDOVER_STORAGE_KEY);
    if (!raw) return { note: '', updated_at: '', updated_by: '' };
    const parsed = JSON.parse(raw) as Partial<StoredHandover>;
    return {
      note: typeof parsed.note === 'string' ? parsed.note : '',
      updated_at: typeof parsed.updated_at === 'string' ? parsed.updated_at : '',
      updated_by: typeof parsed.updated_by === 'string' ? parsed.updated_by : '',
    };
  } catch {
    return { note: '', updated_at: '', updated_by: '' };
  }
}

function getTimeGreeting(date: Date): string {
  const h = date.getHours();
  if (h >= 4 && h < 11) return 'Selamat Pagi,';
  if (h >= 11 && h < 15) return 'Selamat Siang,';
  if (h >= 15 && h < 18) return 'Selamat Sore,';
  return 'Selamat Malam,';
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'IT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

function formatClockHHMMSS(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function formatDateIDLong(date: Date): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toLocaleDateString('id-ID');
  }
}

function formatMonthYearID(date: Date): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return '';
  }
}

function isTicketOverdueSLA(ticket: Ticket, nowMs: number): boolean {
  if (ticket.status === 'Resolved') return false;
  const refTime = new Date(ticket.started_at || ticket.created_at).getTime();
  if (!Number.isFinite(refTime)) return false;
  const thresholdHours =
    ticket.priority === 'Critical' ? 4 : ticket.priority === 'Tinggi' ? 12 : 24;
  return nowMs - refTime > thresholdHours * 3600000;
}

export const HomeLauncherView: React.FC<HomeLauncherViewProps> = ({
  onOpenQuickLog,
  onSelectTicket,
}) => {
  const {
    appName,
    currentUser,
    effectiveRole,
    isRegularUser,
    isTicketStaff,
    roleReady,
    connectionMode,
    realtimeStatus,
    offlineQueueCount,
    isOnline,
    isRefreshing,
    tickets,
    history,
    attachments,
    can,
    setActiveTab,
    refreshData,
    theme,
    toggleTheme,
    logout,
    buildBackupPayload,
    pushToast,
  } = useApp();

  const isAdminIT = effectiveRole?.slug === 'admin_it';
  const isSyncing = isOnline && (isRefreshing || realtimeStatus === 'connecting');

  const [now, setNow] = useState<Date>(() => new Date());
  const [notifOpen, setNotifOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [handoverNote, setHandoverNote] = useState<StoredHandover>(() => readStoredHandover());
  const notifRef = useRef<HTMLDivElement>(null);

  // Realtime 1-second digital clock
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Refresh handover snapshot on mount
  useEffect(() => {
    setHandoverNote(readStoredHandover());
  }, []);

  useEffect(() => {
    if (!exportOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [exportOpen]);

  useEffect(() => {
    if (!notifOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [notifOpen]);

  const metrics = useMemo(() => {
    const nowMs = now.getTime();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();

    const active = tickets.filter((t) => t.status !== 'Resolved');
    const openCount = tickets.filter((t) => t.status === 'Open').length;
    const criticalOrHigh = active.filter(
      (t) => t.priority === 'Critical' || t.priority === 'Tinggi'
    );
    const criticalOnly = active.filter((t) => t.priority === 'Critical');

    const monthTickets = tickets.filter((t) => {
      const d = new Date(t.created_at);
      return d.getFullYear() === curYear && d.getMonth() === curMonth;
    });

    const monthOpen = monthTickets.filter((t) => t.status === 'Open').length;
    const monthInProgress = monthTickets.filter(
      (t) => t.status === 'In Progress' || t.status === 'Pending'
    ).length;
    const monthResolved = monthTickets.filter((t) => t.status === 'Resolved').length;
    const monthOverdueSLA = monthTickets.filter((t) => isTicketOverdueSLA(t, nowMs)).length;

    return {
      activeCount: active.length,
      openCount,
      criticalOrHighCount: criticalOrHigh.length,
      criticalCount: criticalOnly.length,
      notifCount: criticalOnly.length > 0 ? criticalOnly.length : openCount,
      monthOpen,
      monthInProgress,
      monthResolved,
      monthOverdueSLA,
      alertTickets: [
        ...criticalOrHigh,
        ...active.filter((t) => t.priority !== 'Critical' && t.priority !== 'Tinggi'),
      ].slice(0, 6),
    };
  }, [now, tickets]);

  const ticketMap = useMemo(() => new Map(tickets.map((t) => [t.id, t])), [tickets]);

  const nearestQueue = useMemo(() => {
    const rank: Record<TicketPriority, number> = {
      Critical: 0,
      Tinggi: 1,
      Sedang: 2,
      Rendah: 3,
    };
    return tickets
      .filter((t) => t.status !== 'Resolved')
      .sort((a, b) => rank[a.priority] - rank[b.priority])
      .slice(0, 4);
  }, [tickets]);

  const recentAttachments = useMemo(() => attachments.slice(0, 6), [attachments]);
  const recentHistory = useMemo(() => history.slice(0, 5), [history]);

  const displayName =
    currentUser?.full_name || currentUser?.email?.split('@')[0] || 'Pengguna';
  const roleLabel = effectiveRole?.name || currentUser?.role_name || 'IT Staff';
  const divisionRoleText = currentUser?.division
    ? `${currentUser.division} · ${roleLabel}`
    : roleLabel;

  const syncLabel = !isOnline
    ? offlineQueueCount > 0
      ? `${offlineQueueCount} antrean lokal`
      : 'Penyimpanan IndexedDB'
    : connectionMode === 'supabase'
    ? realtimeStatus === 'connected'
      ? 'Supabase Realtime'
      : 'Supabase Sync'
    : 'Mode Demo Lokal';

  const canCreateQuickLog = roleReady && can('quick_log', 'view') && can('quick_log', 'create');
  const canExport = roleReady && (can('dashboard', 'export') || can('tickets', 'export'));
  const canViewHistory =
    roleReady && !isRegularUser && (can('tickets', 'view') || can('dashboard', 'view'));
  const canTickets = roleReady && can('tickets', 'view');
  const canScan = roleReady && can('scan_asset', 'view');
  const canSettings = roleReady && can('settings', 'view');

  const openAuditLogFromHome = () => {
    setActiveTab('settings');
    window.setTimeout(() => {
      document.getElementById('audit-log-panel')?.scrollIntoView({ behavior: 'smooth' });
    }, 150);
  };

  // Core 4-column Icon Menu Grid (strictly role-guarded)
  const primaryMenuTiles: MenuTile[] = [
    {
      key: 'tickets',
      label: isRegularUser ? 'Tiket Saya' : 'Tiket',
      sublabel: isRegularUser ? 'Permintaan saya' : 'Antrean kerja',
      icon: ListTodo,
      iconBg: 'bg-slate-800 dark:bg-slate-700 text-cyan-300',
      badge: isTicketStaff && metrics.openCount > 0 ? metrics.openCount : undefined,
      visible: canTickets,
      onClick: () => setActiveTab('tickets'),
    },
    {
      key: 'assets',
      label: 'Aset',
      sublabel: 'Inventaris IT',
      icon: Package,
      iconBg: 'bg-emerald-600 text-white',
      visible: roleReady && can('assets', 'view'),
      onClick: () => setActiveTab('assets'),
    },
    {
      key: 'asset_reports',
      label: 'Cetak Label',
      sublabel: 'QR Brother 2.3"',
      icon: Printer,
      iconBg: 'bg-cyan-700 text-white',
      visible: roleReady && can('asset_reports', 'view'),
      onClick: () => setActiveTab('asset_reports'),
    },
    {
      key: 'shift_schedule',
      label: 'Jadwal Dinas',
      sublabel: 'Rotasi shift 6 mgg',
      icon: Calendar,
      iconBg: 'bg-indigo-600 text-white',
      visible: roleReady && can('shift_schedule', 'view'),
      onClick: () => setActiveTab('shift_schedule'),
    },
    {
      key: 'master_data',
      label: 'Master Data',
      sublabel: 'Divisi & kategori',
      icon: Tags,
      iconBg: 'bg-teal-700 text-white',
      visible: roleReady && can('master_data', 'view'),
      onClick: () => setActiveTab('master_data'),
    },
    {
      key: 'users',
      label: 'Manajemen User',
      sublabel: 'Akun & reset',
      icon: Users,
      iconBg: 'bg-indigo-700 text-white',
      visible: roleReady && isAdminIT && can('users', 'view'),
      onClick: () => setActiveTab('users'),
    },
    {
      key: 'audit_log',
      label: 'Audit Log',
      sublabel: 'Jejak admin',
      icon: ScrollText,
      iconBg: 'bg-slate-700 dark:bg-slate-600 text-emerald-300',
      visible: roleReady && isAdminIT && canSettings,
      onClick: openAuditLogFromHome,
    },
    {
      key: 'export_csv',
      label: 'Ekspor CSV',
      sublabel: 'Unduh laporan',
      icon: FileSpreadsheet,
      iconBg: 'bg-emerald-700 text-white',
      visible: canExport,
      onClick: () => setExportOpen(true),
    },
    {
      key: 'settings',
      label: isAdminIT ? 'Pengaturan' : 'Profil & Tema',
      sublabel: isAdminIT ? 'SQL & sistem' : 'Akun & tampilan',
      icon: Settings,
      iconBg: 'bg-slate-800 dark:bg-slate-700 text-slate-100',
      visible: canSettings,
      onClick: () => setActiveTab('settings'),
    },
  ].filter((t) => t.visible);

  // Preserved operational shortcuts from earlier launcher (never lose any existing feature)
  const secondaryMenuTiles: MenuTile[] = [
    {
      key: 'quick_log',
      label: 'Catat Cepat',
      sublabel: 'Kamera & WA',
      icon: PlusCircle,
      iconBg: 'bg-emerald-600 text-white',
      visible: canCreateQuickLog,
      onClick: () => onOpenQuickLog('Sedang'),
    },
    {
      key: 'dashboard',
      label: 'Dashboard',
      sublabel: 'Grafik & KPI',
      icon: LayoutDashboard,
      iconBg: 'bg-slate-800 dark:bg-slate-700 text-emerald-300',
      visible: roleReady && can('dashboard', 'view'),
      onClick: () => setActiveTab('dashboard'),
    },
    {
      key: 'reports',
      label: 'Laporan',
      sublabel: 'Periode & WA',
      icon: FileBarChart2,
      iconBg: 'bg-teal-700 text-white',
      visible: canExport || canViewHistory,
      onClick: () => setActiveTab('reports'),
    },
    {
      key: 'scan_asset',
      label: 'Scan Aset',
      sublabel: 'QR & barcode',
      icon: QrCode,
      iconBg: 'bg-cyan-700 text-white',
      visible: canScan,
      onClick: () => setActiveTab('scan_asset'),
    },
    {
      key: 'history',
      label: 'Riwayat / Log',
      sublabel: 'Catatan shift',
      icon: History,
      iconBg: 'bg-slate-700 dark:bg-slate-600 text-cyan-300',
      visible: canViewHistory,
      onClick: () => setActiveTab('history'),
    },
    {
      key: 'roles',
      label: 'Hak Akses',
      sublabel: 'Izin modul',
      icon: Shield,
      iconBg: 'bg-amber-600 text-white',
      visible: roleReady && isAdminIT && can('roles', 'view'),
      onClick: () => setActiveTab('roles'),
    },
  ].filter((t) => t.visible);

  const handleManualSync = async () => {
    try {
      await refreshData();
      pushToast('success', 'Data berhasil disinkronkan.');
    } catch {
      pushToast('error', 'Gagal menyinkronkan data.');
    }
  };

  // Announcement / Shift Handover copy
  const latestShiftLog = recentHistory[0];
  const announcementTitle = handoverNote.note
    ? 'Handover Shift Tim IT'
    : metrics.criticalCount > 0
    ? `${metrics.criticalCount} Tiket Critical Perlu Penanganan Segera`
    : 'Pengumuman & Status Operasional IT';
  const announcementBody = handoverNote.note
    ? handoverNote.note
    : latestShiftLog
    ? `${latestShiftLog.actor_name}: ${latestShiftLog.action}${
        latestShiftLog.new_value ? ` (${latestShiftLog.new_value})` : ''
      }`
    : 'Belum ada catatan serah-terima shift baru. Pantau antrean aktif dan pastikan SLA tetap terjaga.';

  return (
    <PullToRefresh>
      <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-[calc(env(safe-area-inset-bottom)+7.5rem)] md:pb-16">
        {/* 1. Deep Slate Super-App Hero Header (#0f172a -> #1e293b) with subtle Emerald/Cyan glow */}
        <header className="relative overflow-hidden bg-gradient-to-br from-[#0f172a] via-[#152238] to-[#1e293b] text-white pt-safe border-b border-emerald-500/20">
          {/* GPU-only Ambient Orbs */}
          <div
            aria-hidden="true"
            className="itops-ambient-orb itops-orb-float pointer-events-none absolute -top-20 -right-14 w-64 h-64 rounded-full bg-emerald-500/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="itops-ambient-orb itops-orb-float-alt pointer-events-none absolute -bottom-16 -left-12 w-56 h-56 rounded-full bg-cyan-500/12 blur-3xl"
          />

          <div className="relative z-10 max-w-5xl lg:max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-16 sm:pt-5 sm:pb-20">
            {/* Top Bar: Left Greeting + Right Avatar/Notif/Theme/Logout */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-emerald-300/95">
                  {getTimeGreeting(now)}
                </p>
                <h1 className="mt-0.5 text-base sm:text-xl font-bold tracking-tight text-white truncate">
                  {displayName}
                </h1>
                <p className="mt-0.5 text-[11px] sm:text-xs text-slate-300 truncate">
                  {divisionRoleText} · {appName}
                </p>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {/* Notification Bell Popover */}
                <div className="relative" ref={notifRef}>
                  <button
                    type="button"
                    onClick={() => setNotifOpen((v) => !v)}
                    aria-label="Notifikasi tiket aktif"
                    title="Notifikasi"
                    className="relative min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full border border-white/15 bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                  >
                    <Bell className="w-4 h-4" />
                    {metrics.notifCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center border-2 border-[#0f172a]">
                        {metrics.notifCount > 99 ? '99+' : metrics.notifCount}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl z-50 overflow-hidden">
                      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                        <span className="text-xs font-bold">
                          Perlu Perhatian ({metrics.activeCount})
                        </span>
                        <button
                          type="button"
                          onClick={() => setNotifOpen(false)}
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      {metrics.alertTickets.length === 0 ? (
                        <div className="p-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                          Tidak ada tiket aktif yang menunggu.
                        </div>
                      ) : (
                        <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                          {metrics.alertTickets.map((t) => (
                            <li key={t.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setNotifOpen(false);
                                  onSelectTicket(t.id);
                                }}
                                className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              >
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                                    {t.ticket_code}
                                  </span>
                                  <span
                                    className={
                                      t.priority === 'Critical'
                                        ? 'text-red-600 dark:text-red-400 font-bold'
                                        : t.priority === 'Tinggi'
                                        ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                        : 'text-slate-500 dark:text-slate-400'
                                    }
                                  >
                                    {t.priority} · {t.status}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-xs font-medium truncate">
                                  {t.title}
                                </div>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>

                {/* Theme Toggle */}
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full border border-white/15 bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>

                {/* Round Initials Avatar */}
                {canSettings ? (
                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    title={`${displayName} · Buka Profil`}
                    aria-label="Profil akun"
                    className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 font-bold text-xs flex items-center justify-center hover:bg-emerald-500/30 transition-colors cursor-pointer shrink-0"
                  >
                    {getInitials(displayName)}
                  </button>
                ) : (
                  <div
                    title={displayName}
                    aria-label={`Akun ${displayName}`}
                    className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 font-bold text-xs flex items-center justify-center shrink-0 select-none"
                  >
                    {getInitials(displayName)}
                  </div>
                )}

                {/* Logout */}
                <button
                  type="button"
                  onClick={() => void logout()}
                  aria-label="Keluar"
                  title="Keluar"
                  className="min-h-[40px] min-w-[40px] sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/10 hover:bg-rose-500/25 hover:border-rose-400/40 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span className="hidden lg:inline">Keluar</span>
                </button>
              </div>
            </div>

            {/* Center Digital Clock & Indonesian Date */}
            <div className="mt-5 sm:mt-6 flex flex-col items-center text-center">
              <div
                aria-label="Waktu saat ini"
                className="text-4xl sm:text-5xl font-bold font-mono tabular-nums tracking-tight text-white"
              >
                {formatClockHHMMSS(now)}
              </div>
              <p className="mt-1.5 text-xs sm:text-sm font-medium text-cyan-200/90">
                {formatDateIDLong(now)}
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <div className="hidden sm:block">
                  <PWAInstallButton compact onHeaderDark alwaysShow label="Instal App" />
                </div>
                {canCreateQuickLog && metrics.criticalCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onOpenQuickLog('Critical')}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-semibold border border-rose-300/30 transition-colors cursor-pointer"
                  >
                    <span>{metrics.criticalCount} Tiket Critical Aktif</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Main Content Container (Overlaps Hero cleanly on mobile & bounded cleanly on desktop) */}
        <main className="itops-page-enter relative z-10 max-w-5xl lg:max-w-6xl mx-auto px-4 sm:px-6 -mt-10 sm:-mt-12 space-y-4 sm:space-y-5">
          {/* 2. Floating Overlapping Announcement / Handover Card */}
          <section
            aria-label="Pengumuman dan handover tim IT"
            className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-md shadow-slate-950/10"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/12 dark:bg-emerald-500/15 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <Megaphone className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                      {announcementTitle}
                    </h2>
                    {handoverNote.updated_at && (
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        · {formatDateTimeID(handoverNote.updated_at)}
                        {handoverNote.updated_by ? ` (${handoverNote.updated_by})` : ''}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                    {announcementBody}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {can('dashboard', 'view') ? (
                  <button
                    type="button"
                    onClick={() => setActiveTab('dashboard')}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap cursor-pointer"
                  >
                    <span>Handover</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                ) : canTickets ? (
                  <button
                    type="button"
                    onClick={() => setActiveTab('tickets')}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap cursor-pointer"
                  >
                    <span>Tiket</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                ) : null}
              </div>
            </div>
          </section>

          {/* Desktop 2-Column Top Grid: Dual Quick Cards + Monthly Recap 4-Col Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* 3. Kartu Aksi Cepat 2 Kolom (Jam Masuk / Pulang style) */}
            <section
              aria-label="Status koneksi dan pintasan cepat"
              className="lg:col-span-5 grid grid-cols-2 gap-3"
            >
              {/* Left Card: Connection Status + Manual Resync */}
              <button
                type="button"
                onClick={() => void handleManualSync()}
                title="Ketuk untuk sinkronisasi ulang data"
                className="itops-hover-lift rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm hover:border-emerald-400/60 dark:hover:border-emerald-500/40 active:scale-[0.98] transition-all text-left flex flex-col justify-between gap-2.5 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Status Koneksi
                  </span>
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      !isOnline
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        : isSyncing
                        ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-400'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {!isOnline ? (
                      <WifiOff className="w-4 h-4" />
                    ) : isSyncing ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Wifi className="w-4 h-4" />
                    )}
                  </span>
                </div>

                <div>
                  <div
                    className={`text-base sm:text-lg font-bold tracking-tight ${
                      !isOnline
                        ? 'text-amber-700 dark:text-amber-400'
                        : isSyncing
                        ? 'text-cyan-700 dark:text-cyan-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {!isOnline
                      ? offlineQueueCount > 0
                        ? `Antre (${offlineQueueCount})`
                        : 'Offline'
                      : isSyncing
                      ? 'Syncing'
                      : 'Online'}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {syncLabel}
                  </p>
                </div>
              </button>

              {/* Right Card: Quick Shortcut (Scan QR Aset / Buat Tiket Baru) */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-[#0f172a] to-[#1e293b] text-white p-4 shadow-sm flex flex-col justify-between gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-cyan-200/90">
                    Pintasan Cepat
                  </span>
                  <QrCode className="w-4 h-4 text-emerald-300 shrink-0" />
                </div>

                <div className="space-y-1.5">
                  {canCreateQuickLog && (
                    <button
                      type="button"
                      onClick={() => onOpenQuickLog('Sedang')}
                      className="w-full min-h-[34px] px-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 text-xs font-bold flex items-center justify-between gap-1.5 transition-all cursor-pointer"
                    >
                      <span className="truncate">Buat Tiket Baru</span>
                      <PlusCircle className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  )}

                  {canScan && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('scan_asset')}
                      className={`w-full min-h-[32px] px-2.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-1.5 transition-all cursor-pointer ${
                        canCreateQuickLog
                          ? 'bg-white/10 hover:bg-white/20 text-white border border-white/15'
                          : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold'
                      }`}
                    >
                      <span className="truncate">Scan QR Aset</span>
                      <QrCode className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  )}

                  {!canCreateQuickLog && !canScan && (
                    canTickets || canSettings ? (
                      <button
                        type="button"
                        onClick={() => setActiveTab(canTickets ? 'tickets' : 'settings')}
                        className="w-full min-h-[36px] px-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center justify-between gap-1.5 cursor-pointer"
                      >
                        <span className="truncate">{canTickets ? (isRegularUser ? 'Tiket Saya' : 'Daftar Tiket') : 'Profil'}</span>
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    ) : null
                  )}
                </div>
              </div>
            </section>

            {/* 4. Kartu Rekap 4 Kolom (Tiket Bulan Ini) */}
            {(canTickets || (roleReady && can('dashboard', 'view'))) && (
              <section
                aria-label="Rekap tiket bulan ini"
                className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                      {isRegularUser ? 'Rekap Tiket Saya Bulan Ini' : 'Rekap Tiket Bulan Ini'}
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatMonthYearID(now)} · Ketuk angka untuk tinjau detail
                    </p>
                  </div>
                  {canTickets && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('tickets')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
                    >
                      <span>{isRegularUser ? 'Tiket Saya' : 'Daftar Tiket'}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-4 gap-2 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab(canTickets ? 'tickets' : 'dashboard')}
                    className="itops-hover-lift rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 hover:bg-cyan-50/60 dark:hover:bg-cyan-950/30 hover:border-cyan-300/60 dark:hover:border-cyan-700/50 active:scale-[0.98] p-2.5 sm:p-3 text-center transition-all cursor-pointer"
                  >
                    <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-cyan-700 dark:text-cyan-400">
                      {metrics.monthOpen}
                    </div>
                    <div className="mt-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Open
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab(canTickets ? 'tickets' : 'dashboard')}
                    className="itops-hover-lift rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 hover:bg-amber-50/60 dark:hover:bg-amber-950/30 hover:border-amber-300/60 dark:hover:border-amber-700/50 active:scale-[0.98] p-2.5 sm:p-3 text-center transition-all cursor-pointer"
                  >
                    <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                      {metrics.monthInProgress}
                    </div>
                    <div className="mt-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Proses
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab(canTickets ? 'tickets' : 'dashboard')}
                    className="itops-hover-lift rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30 hover:border-emerald-300/60 dark:hover:border-emerald-700/50 active:scale-[0.98] p-2.5 sm:p-3 text-center transition-all cursor-pointer"
                  >
                    <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {metrics.monthResolved}
                    </div>
                    <div className="mt-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Selesai
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab(canTickets ? 'tickets' : 'dashboard')}
                    title="Tiket aktif bulan ini yang melewati ambang SLA (Critical >4j, Tinggi >12j, Sedang/Rendah >24j)"
                    className="itops-hover-lift rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 hover:bg-rose-50/60 dark:hover:bg-rose-950/30 hover:border-rose-300/60 dark:hover:border-rose-700/50 active:scale-[0.98] p-2.5 sm:p-3 text-center transition-all cursor-pointer"
                  >
                    <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-rose-700 dark:text-rose-400">
                      {metrics.monthOverdueSLA}
                    </div>
                    <div className="mt-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      Lewat SLA
                    </div>
                  </button>
                </div>
              </section>
            )}
          </div>

          {/* 5. Grid Menu Ikon 4 Kolom (Super-App Style, Strictly RBAC-Gated) */}
          <section
            aria-label="Menu utama aplikasi"
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Menu Utama
              </h2>
              <div className="sm:hidden">
                <PWAInstallButton compact alwaysShow label="Instal App" />
              </div>
            </div>

            <nav aria-label="Navigasi menu utama" className="grid grid-cols-4 gap-2.5 sm:gap-4">
              {primaryMenuTiles.map((tile) => {
                const Icon = tile.icon;
                return (
                  <button
                    key={tile.key}
                    type="button"
                    onClick={tile.onClick}
                    className="itops-hover-lift group relative flex flex-col items-center justify-start text-center p-2.5 sm:p-4 rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-emerald-300/70 dark:hover:border-emerald-500/40 active:scale-[0.97] shadow-xs transition-all cursor-pointer min-h-[96px] sm:min-h-[116px]"
                  >
                    <div className="relative">
                      <div
                        className={`w-11 h-11 sm:w-13 sm:h-13 rounded-2xl flex items-center justify-center shadow-sm transition-transform duration-150 group-hover:-translate-y-0.5 ${tile.iconBg}`}
                      >
                        <Icon className="w-5 h-5 sm:w-6 sm:h-6" />
                      </div>
                      {tile.badge !== undefined && (
                        <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center border-2 border-white dark:border-slate-900">
                          {tile.badge > 99 ? '99+' : tile.badge}
                        </span>
                      )}
                    </div>
                    <span className="mt-2 text-[11px] sm:text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight line-clamp-2">
                      {tile.label}
                    </span>
                    <span className="hidden sm:block mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate max-w-full">
                      {tile.sublabel}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Secondary Permitted Modules (Preserves Dashboard, Laporan, Scan Aset, Riwayat, Hak Akses without losing any route) */}
            {secondaryMenuTiles.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Modul Analitik &amp; Operasional Lainnya
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-3">
                  {secondaryMenuTiles.map((tile) => {
                    const Icon = tile.icon;
                    return (
                      <button
                        key={tile.key}
                        type="button"
                        onClick={tile.onClick}
                        className="itops-hover-lift group flex flex-col sm:flex-row items-center sm:justify-start justify-center gap-1.5 sm:gap-2.5 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/30 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-700 active:scale-[0.97] transition-all cursor-pointer text-center sm:text-left"
                      >
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${tile.iconBg}`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 leading-tight truncate max-w-full">
                          {tile.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* 6. Operational Spotlight Carousel (Preserved SpotlightTiltCard + Swipe Snap) */}
          <section aria-label="Informasi operasional">
            <div className="itops-snap-strip flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1 md:grid md:grid-cols-2 md:gap-4 md:overflow-visible">
              {/* Banner 1: High Priority Queue */}
              <SpotlightTiltCard className="snap-start shrink-0 w-[88%] sm:w-[70%] md:w-auto rounded-2xl bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-rose-950 text-white p-5 flex flex-col justify-between gap-4 shadow-sm border border-rose-500/20 itops-hover-lift">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-rose-300">
                    Prioritas Operasional
                  </div>
                  <h3 className="text-base sm:text-lg font-bold leading-snug">
                    {metrics.criticalOrHighCount > 0
                      ? `${metrics.criticalOrHighCount} Tiket Prioritas Tinggi Menunggu`
                      : 'Semua Tiket Prioritas Tinggi Terkendali'}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {metrics.criticalOrHighCount > 0
                      ? 'Segera tinjau dan perbarui status penanganan agar SLA layanan kantor tetap terjaga.'
                      : 'Tidak ada gangguan Critical atau Tinggi yang masih terbuka saat ini.'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {canTickets && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('tickets')}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-white text-slate-900 text-xs font-semibold hover:bg-rose-50 active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
                    >
                      <span>{isRegularUser ? 'Tiket Saya' : 'Tinjau Antrean'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </SpotlightTiltCard>

              {/* Banner 2: Daily Recap & WA Screenshot Tips */}
              <SpotlightTiltCard className="snap-start shrink-0 w-[88%] sm:w-[70%] md:w-auto rounded-2xl bg-gradient-to-br from-[#0f172a] via-[#134e4a] to-[#0f766e] text-white p-5 flex flex-col justify-between gap-4 shadow-sm border border-emerald-400/20 itops-hover-lift">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-emerald-200">
                    Tips Rekap Harian
                  </div>
                  <h3 className="text-base sm:text-lg font-bold leading-snug">
                    Tempel Chat &amp; Bukti Screenshot WA
                  </h3>
                  <p className="text-xs text-emerald-50/90 leading-relaxed">
                    Gunakan tombol <strong>Ctrl+V</strong> di form Catat Cepat untuk melampirkan screenshot WA atau kamera HP. Gambar dikompresi otomatis sebelum diunggah.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {canCreateQuickLog ? (
                    <button
                      type="button"
                      onClick={() => onOpenQuickLog('Sedang')}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-white text-slate-900 text-xs font-semibold hover:bg-emerald-50 active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Catat Bukti Sekarang</span>
                    </button>
                  ) : canExport ? (
                    <button
                      type="button"
                      onClick={() => setExportOpen(true)}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-white text-slate-900 text-xs font-semibold hover:bg-emerald-50 active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Rekap Laporan</span>
                    </button>
                  ) : null}
                </div>
              </SpotlightTiltCard>
            </div>
            <p className="mt-1.5 text-center text-[10px] text-slate-400 md:hidden">
              Geser kartu ke samping untuk info lainnya
            </p>
          </section>

          {/* 7. Bottom Section: Antrean Terdekat & Lampiran Terbaru */}
          {(canTickets || (roleReady && can('dashboard', 'view'))) && (
          <ScrollReveal>
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Card A: Antrean Terdekat */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
                <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {isRegularUser ? 'Tiket Aktif Saya' : 'Antrean Terdekat'}
                  </h2>
                  {canTickets && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('tickets')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
                    >
                      <span>Semua</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {nearestQueue.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Tidak ada tiket aktif. Semua pekerjaan telah selesai.
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {nearestQueue.map((t) => (
                      <li key={t.id}>
                        <button
                          type="button"
                          onClick={() => onSelectTicket(t.id)}
                          className="w-full text-left px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                                {t.ticket_code}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  t.priority === 'Critical'
                                    ? 'text-red-600 dark:text-red-400 font-semibold'
                                    : t.priority === 'Tinggi'
                                    ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                    : ''
                                }
                              >
                                {t.priority}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{t.category}</span>
                            </div>
                            <div className="mt-0.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {t.title}
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-semibold shrink-0 whitespace-nowrap ${
                              t.status === 'In Progress'
                                ? 'text-cyan-700 dark:text-cyan-400'
                                : t.status === 'Pending'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {t.status}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Card B: Lampiran Terbaru */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm flex flex-col">
                <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Lampiran Terbaru
                  </h2>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {attachments.length} file
                  </span>
                </div>

                {recentAttachments.length === 0 ? (
                  <div className="flex-1 p-6 flex flex-col items-center justify-center text-center gap-2 text-slate-500 dark:text-slate-400">
                    <ImageIcon className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                    <p className="text-xs">
                      Belum ada foto kerusakan atau screenshot WA yang diunggah.
                    </p>
                  </div>
                ) : (
                  <div className="p-4 grid grid-cols-3 gap-2.5">
                    {recentAttachments.map((att, idx) => {
                      const safeUrl = isSafeImageUrl(att.preview_url) ? att.preview_url : '';
                      return (
                        <button
                          key={att.id}
                          type="button"
                          onClick={() => setLightboxIndex(idx)}
                          className="group relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 cursor-pointer"
                          aria-label={`Lihat ${att.file_name}`}
                        >
                          {safeUrl ? (
                            <img
                              src={safeUrl}
                              alt={att.file_name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover transition-transform duration-150 group-hover:scale-105"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-400">
                              Gambar
                            </div>
                          )}
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 to-transparent px-1.5 py-1 text-left">
                            <span className="block text-[10px] font-medium text-white truncate">
                              {att.attachment_type}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </ScrollReveal>
          )}

          {/* 8. Update Operasional / Catatan Shift */}
          {(canViewHistory || canTickets) && (
          <ScrollReveal>
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isRegularUser ? 'Aktivitas Tiket Saya' : 'Update Operasional / Catatan Shift'}
                </h2>
                {canViewHistory && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('history')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
                  >
                    <span>Lihat semua</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {recentHistory.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Belum ada aktivitas terbaru yang tercatat.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentHistory.map((h) => {
                    const ticket = ticketMap.get(h.ticket_id);
                    return (
                      <li key={h.id}>
                        <button
                          type="button"
                          onClick={() => {
                            if (ticket) onSelectTicket(ticket.id);
                          }}
                          disabled={!ticket}
                          className="itops-interactive-row w-full text-left px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-4 cursor-pointer disabled:cursor-default"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                              {ticket && (
                                <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                  {ticket.ticket_code}
                                </span>
                              )}
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {h.action}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                              {h.actor_name}
                              {h.old_value && h.new_value
                                ? ` · ${h.old_value} → ${h.new_value}`
                                : ''}
                              {ticket ? ` · ${ticket.title}` : ''}
                            </p>
                          </div>
                          <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0 whitespace-nowrap">
                            {formatDateTimeID(h.created_at)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </ScrollReveal>
          )}
        </main>

        {/* Export Laporan Modal (Backup Lengkap strictly Admin IT) */}
        {exportOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Export Laporan"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          >
            <div className="itops-modal-enter w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Export Laporan{isAdminIT ? ' & Backup' : ''}
                </h3>
                <button
                  type="button"
                  onClick={() => setExportOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    exportTicketsToCSV(tickets);
                    pushToast('success', 'Laporan CSV berhasil diunduh.');
                    setExportOpen(false);
                  }}
                  className="w-full min-h-[46px] flex items-center gap-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left cursor-pointer"
                >
                  <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Unduh CSV (Excel)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tickets.length} baris tiket operasional
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    exportTicketsToJSON(tickets);
                    pushToast('success', 'Laporan JSON berhasil diunduh.');
                    setExportOpen(false);
                  }}
                  className="w-full min-h-[46px] flex items-center gap-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left cursor-pointer"
                >
                  <FileJson className="w-5 h-5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Unduh JSON
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Struktur data lengkap per tiket
                    </div>
                  </div>
                </button>

                {isAdminIT && (
                  <button
                    type="button"
                    onClick={() => {
                      exportBackupJSON(buildBackupPayload());
                      pushToast('success', 'File backup lengkap berhasil diunduh.');
                      setExportOpen(false);
                    }}
                    className="w-full min-h-[46px] flex items-center gap-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left cursor-pointer"
                  >
                    <Download className="w-5 h-5 text-slate-700 dark:text-slate-300 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Backup Lengkap Lokal
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Tiket, riwayat, user, dan role
                      </div>
                    </div>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Attachment Lightbox */}
        <LightboxModal
          items={recentAttachments.map((a) => ({
            id: a.id,
            url: a.preview_url,
            file_name: a.file_name,
            attachment_type: a.attachment_type,
            size_bytes: a.size_bytes,
          }))}
          activeIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onChangeIndex={setLightboxIndex}
        />

        <BackToTopButton />
        <FloatingActionButton onOpenQuickLog={onOpenQuickLog} />
        <MobileBottomNav onOpenQuickLog={onOpenQuickLog} />
      </div>
    </PullToRefresh>
  );
};
