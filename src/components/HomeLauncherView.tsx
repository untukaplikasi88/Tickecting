import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Camera,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Download,
  FileBarChart2,
  FileJson,
  FileSpreadsheet,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Moon,
  Package,
  PlusCircle,
  QrCode,
  Settings,
  Shield,
  Sun,
  Tags,
  Users,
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
import type { TicketPriority } from '../types';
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

export const HomeLauncherView: React.FC<HomeLauncherViewProps> = ({
  onOpenQuickLog,
  onSelectTicket,
}) => {
  const {
    appName,
    currentUser,
    effectiveRole,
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
    theme,
    toggleTheme,
    logout,
    buildBackupPayload,
    pushToast,
  } = useApp();
  const isSyncing = isOnline && (isRefreshing || realtimeStatus === 'connecting');

  const [notifOpen, setNotifOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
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
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const active = tickets.filter((t) => t.status !== 'Resolved');
    const openCount = tickets.filter((t) => t.status === 'Open').length;
    const criticalOrHigh = active.filter(
      (t) => t.priority === 'Critical' || t.priority === 'Tinggi'
    );
    const criticalOnly = active.filter((t) => t.priority === 'Critical');
    const resolvedToday = tickets.filter(
      (t) =>
        t.status === 'Resolved' &&
        t.resolved_at &&
        new Date(t.resolved_at).getTime() >= startOfToday
    ).length;

    return {
      activeCount: active.length,
      openCount,
      criticalOrHighCount: criticalOrHigh.length,
      criticalCount: criticalOnly.length,
      notifCount: criticalOnly.length > 0 ? criticalOnly.length : openCount,
      resolvedToday,
      alertTickets: [...criticalOrHigh, ...active.filter((t) => t.priority !== 'Critical' && t.priority !== 'Tinggi')].slice(0, 6),
    };
  }, [tickets]);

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
  const syncLabel = !isOnline
    ? offlineQueueCount > 0
      ? `Offline · ${offlineQueueCount} antre`
      : 'Offline · IndexedDB'
    : connectionMode === 'supabase'
    ? realtimeStatus === 'connected'
      ? 'Supabase Realtime'
      : 'Supabase Sync'
    : 'Mode Demo Lokal';

  const canCreateQuickLog = can('quick_log', 'view') && can('quick_log', 'create');
  const canExport = can('dashboard', 'export') || can('tickets', 'export');
  const canViewHistory = can('tickets', 'view') || can('dashboard', 'view');

  const menuTiles: MenuTile[] = [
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
      key: 'tickets',
      label: 'Daftar Tiket',
      sublabel: 'List & filter',
      icon: ListTodo,
      iconBg: 'bg-indigo-600 text-white',
      badge: metrics.openCount > 0 ? metrics.openCount : undefined,
      visible: can('tickets', 'view'),
      onClick: () => setActiveTab('tickets'),
    },
    {
      key: 'dashboard',
      label: 'Dashboard',
      sublabel: 'Grafik & KPI',
      icon: LayoutDashboard,
      iconBg: 'bg-blue-600 text-white',
      visible: can('dashboard', 'view'),
      onClick: () => setActiveTab('dashboard'),
    },
    {
      key: 'reports',
      label: 'Laporan',
      sublabel: 'Periode & WA',
      icon: FileBarChart2,
      iconBg: 'bg-teal-600 text-white',
      visible: canExport || canViewHistory,
      onClick: () => setActiveTab('reports'),
    },
    {
      key: 'assets',
      label: 'Master Aset',
      sublabel: 'Data perangkat',
      icon: Package,
      iconBg: 'bg-cyan-600 text-white',
      visible: can('assets', 'view'),
      onClick: () => setActiveTab('assets'),
    },
    {
      key: 'scan_asset',
      label: 'Scan Aset',
      sublabel: 'QR & barcode',
      icon: QrCode,
      iconBg: 'bg-orange-600 text-white',
      visible: can('scan_asset', 'view'),
      onClick: () => setActiveTab('scan_asset'),
    },
    {
      key: 'asset_reports',
      label: 'Laporan Aset',
      sublabel: 'Filter & cetak QR',
      icon: ClipboardCheck,
      iconBg: 'bg-fuchsia-600 text-white',
      visible: can('asset_reports', 'view'),
      onClick: () => setActiveTab('asset_reports'),
    },
    {
      key: 'history',
      label: 'Riwayat / Log',
      sublabel: 'Catatan shift',
      icon: History,
      iconBg: 'bg-sky-600 text-white',
      visible: canViewHistory,
      onClick: () => setActiveTab('history'),
    },
    {
      key: 'master_data',
      label: 'Master Data',
      sublabel: 'Kategori & divisi',
      icon: Tags,
      iconBg: 'bg-rose-600 text-white',
      visible: can('master_data', 'view'),
      onClick: () => setActiveTab('master_data'),
    },
    {
      key: 'users',
      label: 'Manajemen User',
      sublabel: 'Akun & role',
      icon: Users,
      iconBg: 'bg-violet-600 text-white',
      visible: can('users', 'view'),
      onClick: () => setActiveTab('users'),
    },
    {
      key: 'roles',
      label: 'Hak Akses',
      sublabel: 'Izin modul',
      icon: Shield,
      iconBg: 'bg-amber-600 text-white',
      visible: can('roles', 'view'),
      onClick: () => setActiveTab('roles'),
    },
    {
      key: 'settings',
      label: effectiveRole?.slug === 'admin_it' ? 'Pengaturan' : 'Profil & Tema',
      sublabel: effectiveRole?.slug === 'admin_it' ? 'SQL, audit & backup' : 'Akun & tampilan',
      icon: Settings,
      iconBg: 'bg-slate-700 dark:bg-slate-600 text-white',
      visible: can('settings', 'view') || Boolean(currentUser),
      onClick: () => setActiveTab('settings'),
    },
  ].filter((item) => item.visible);

  return (
    <PullToRefresh>
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-[calc(env(safe-area-inset-bottom)+6rem)] lg:pb-16">
      {/* 1. Truly Sticky Branded Top Header */}
      <header
        className={`sticky top-0 z-30 pt-safe text-white transition-all duration-200 ${
          scrolled
            ? 'bg-blue-800/95 dark:bg-slate-900/95 backdrop-blur-md shadow-md border-b border-white/15'
            : 'bg-gradient-to-r from-blue-700 via-blue-700 to-indigo-800 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950 border-b border-white/5'
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-3.5 pb-3.5 sm:pt-4 sm:pb-4 flex items-center justify-between gap-3">
          {/* Left: Brand + Role + Connection */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-base sm:text-lg font-bold tracking-tight whitespace-nowrap truncate">
                  {appName}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                    !isOnline
                      ? 'bg-amber-500/25 border-amber-300/40 text-amber-100'
                      : isSyncing
                      ? 'bg-sky-500/25 border-sky-300/40 text-sky-100'
                      : 'bg-emerald-500/20 border-emerald-300/40 text-emerald-100'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      !isOnline ? 'bg-amber-300' : isSyncing ? 'bg-sky-300' : 'bg-emerald-300'
                    }`}
                  />
                  {!isOnline ? 'Offline' : isSyncing ? 'Syncing' : 'Online'}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-blue-100/90 dark:text-slate-300 truncate">
                {roleLabel} · {syncLabel}
              </p>
            </div>
          </div>

          {/* Right: Notification, Install, Theme, Critical Quick Action, Logout */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Notification Bell Popover */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifikasi tiket aktif"
                className="relative min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {metrics.notifCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center border-2 border-blue-700 dark:border-slate-900">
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

            {/* PWA Install Button */}
            <div className="hidden sm:block">
              <PWAInstallButton compact onHeaderDark alwaysShow label="Instal App" />
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Quick Critical Ticket CTA */}
            {canCreateQuickLog && (
              <button
                type="button"
                onClick={() => onOpenQuickLog('Critical')}
                title="Catat tiket prioritas Critical"
                className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 rounded-xl bg-red-600 hover:bg-red-500 active:scale-[0.97] border border-red-400/50 text-white text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">Critical</span>
              </button>
            )}

            {/* Logout */}
            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Keluar"
              title="Keluar"
              className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Overlapping gradient band preserving super-app hero curvature */}
      <div
        aria-hidden="true"
        className="h-14 bg-gradient-to-r from-blue-700 via-blue-700 to-indigo-800 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950 border-b border-white/10"
      />

      {/* Main Content Overlapping Header */}
      <main className="itops-page-enter relative z-10 max-w-6xl mx-auto px-4 sm:px-6 -mt-10 space-y-5">
        {/* 2. Greeting & Summary Strip */}
        <section
          aria-label="Ringkasan hari ini"
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50 truncate">
              Halo, {displayName}
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {roleLabel}
              {currentUser?.division ? ` · ${currentUser.division}` : ''}
              {metrics.criticalCount > 0 && (
                <span className="text-red-600 dark:text-red-400 font-semibold">
                  {' '}
                  · {metrics.criticalCount} Critical perlu tindakan
                </span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-5 sm:gap-6 shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('tickets')}
              className="text-left sm:text-right cursor-pointer group"
            >
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                Tiket Aktif
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                {metrics.activeCount}
              </div>
            </button>

            <div className="w-px h-9 bg-slate-200 dark:bg-slate-800" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="text-left sm:text-right cursor-pointer group"
            >
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                Selesai Hari Ini
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {metrics.resolvedToday}
              </div>
            </button>
          </div>
        </section>

        {/* 3. Framed Menu Grid Card (Role-Based) */}
        <section
          aria-label="Menu utama aplikasi"
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-sm"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Menu Utama
            </h2>
            <div className="sm:hidden">
              <PWAInstallButton compact alwaysShow label="Instal App" />
            </div>
          </div>

          <div
            className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4"
            role="navigation"
            aria-label="Navigasi menu utama"
          >
            {menuTiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <button
                  key={tile.key}
                  type="button"
                  onClick={tile.onClick}
                  className="group relative flex flex-col items-center justify-start text-center p-3 sm:p-4 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:-translate-y-0.5 active:scale-[0.97] transition-all cursor-pointer min-h-[108px] sm:min-h-[120px]"
                >
                  <div className="relative">
                    <div
                      className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shadow-sm transition-transform duration-150 group-hover:-translate-y-0.5 ${tile.iconBg}`}
                    >
                      <Icon className="w-6 h-6 sm:w-7 sm:h-7" />
                    </div>
                    {tile.badge !== undefined && (
                      <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center border-2 border-white dark:border-slate-900">
                        {tile.badge > 99 ? '99+' : tile.badge}
                      </span>
                    )}
                  </div>
                  <span className="mt-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                    {tile.label}
                  </span>
                  <span className="hidden sm:block mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                    {tile.sublabel}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 4. Operational Info Banner / Carousel (Scroll Snap on mobile) */}
        <section aria-label="Informasi operasional">
          <div className="itops-snap-strip flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1 md:grid md:grid-cols-2 md:gap-4 md:overflow-visible">
            {/* Banner 1: High Priority Queue */}
            <SpotlightTiltCard className="snap-start shrink-0 w-[88%] sm:w-[70%] md:w-auto rounded-2xl bg-gradient-to-br from-rose-600 via-red-600 to-amber-600 dark:from-rose-900 dark:via-red-900 dark:to-amber-900 text-white p-5 flex flex-col justify-between gap-4 shadow-sm itops-hover-lift">
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-rose-100">
                  Prioritas Operasional
                </div>
                <h3 className="text-base sm:text-lg font-bold leading-snug">
                  {metrics.criticalOrHighCount > 0
                    ? `${metrics.criticalOrHighCount} Tiket Prioritas Tinggi Menunggu`
                    : 'Semua Tiket Prioritas Tinggi Terkendali'}
                </h3>
                <p className="text-xs text-rose-100/90 leading-relaxed">
                  {metrics.criticalOrHighCount > 0
                    ? 'Segera tinjau dan perbarui status penanganan agar SLA layanan kantor tetap terjaga.'
                    : 'Tidak ada gangguan Critical atau Tinggi yang masih terbuka saat ini.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('tickets')}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-white text-red-700 text-xs font-semibold hover:bg-rose-50 active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
                >
                  <span>Tinjau Antrean</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </SpotlightTiltCard>

            {/* Banner 2: Daily Recap & WA Screenshot Tips */}
            <SpotlightTiltCard className="snap-start shrink-0 w-[88%] sm:w-[70%] md:w-auto rounded-2xl bg-gradient-to-br from-slate-900 via-blue-900 to-teal-800 dark:from-slate-800 dark:via-blue-950 dark:to-teal-950 text-white p-5 flex flex-col justify-between gap-4 shadow-sm itops-hover-lift">
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-sky-200">
                  Tips Rekap Harian
                </div>
                <h3 className="text-base sm:text-lg font-bold leading-snug">
                  Tempel Chat &amp; Bukti Screenshot WA
                </h3>
                <p className="text-xs text-sky-100/90 leading-relaxed">
                  Gunakan tombol <strong>Ctrl+V</strong> di form Catat Cepat untuk melampirkan screenshot WA atau kamera HP. Gambar dikompresi otomatis sebelum diunggah.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {canCreateQuickLog ? (
                  <button
                    type="button"
                    onClick={() => onOpenQuickLog('Sedang')}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-white text-slate-900 text-xs font-semibold hover:bg-sky-50 active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Catat Bukti Sekarang</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setExportOpen(true)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-white text-slate-900 text-xs font-semibold hover:bg-sky-50 active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Rekap Laporan</span>
                  </button>
                )}
              </div>
            </SpotlightTiltCard>
          </div>
          <p className="mt-1.5 text-center text-[10px] text-slate-400 md:hidden">
            Geser kartu ke samping untuk info lainnya
          </p>
        </section>

        {/* 5. Bottom Section: 2 Compact Cards Side-by-Side */}
        <ScrollReveal>
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Card A: Antrean Terdekat */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Antrean Terdekat
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('tickets')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
              >
                <span>Semua</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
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
                            ? 'text-blue-700 dark:text-blue-400'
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

        {/* Full-Width List: Update Operasional / Catatan Shift */}
        <ScrollReveal>
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Update Operasional / Catatan Shift
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              <span>Lihat semua</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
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
                            <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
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
      </main>

      {/* Export Laporan Modal */}
      {exportOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Export Laporan"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Export Laporan &amp; Backup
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
                <FileJson className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Unduh JSON
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Struktur data lengkap per tiket
                  </div>
                </div>
              </button>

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
      <MobileBottomNav />
    </div>
    </PullToRefresh>
  );
};
