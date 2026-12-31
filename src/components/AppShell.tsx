import React, { useEffect, useState } from 'react';
import { ArrowLeft, Moon, Plus, RefreshCw, Sun, WifiOff } from 'lucide-react';
import { useApp, type NavTab } from '../context/AppContext';
import { FloatingActionButton, MobileBottomNav } from './AppNavigation';
import { BackToTopButton, PullToRefresh, subscribeGlobalScroll } from './MotionPrimitives';
import type { TicketPriority } from '../types';

interface AppShellProps {
  onOpenQuickLog: (priority?: TicketPriority) => void;
  children: React.ReactNode;
}

const PAGE_TITLES: Record<NavTab, string> = {
  home: 'Menu Utama',
  dashboard: 'Dashboard',
  tickets: 'Daftar Tiket',
  quick_log: 'Catat Cepat',
  reports: 'Laporan',
  asset_reports: 'Laporan Aset',
  assets: 'Master Aset',
  scan_asset: 'Scan Aset',
  asset_detail: 'Detail Aset',
  master_data: 'Master Data',
  history: 'Riwayat / Log',
  users: 'Manajemen User',
  roles: 'Hak Akses / Role',
  shift_schedule: 'Jadwal Dinas',
  settings: 'Pengaturan & SQL',
};

export const AppShell: React.FC<AppShellProps> = ({ onOpenQuickLog, children }) => {
  const {
    appName,
    effectiveRole,
    isRegularUser,
    roleReady,
    isOnline,
    isRefreshing,
    realtimeStatus,
    offlineQueueCount,
    syncOfflineQueue,
    activeTab,
    setActiveTab,
    can,
    theme,
    toggleTheme,
  } = useApp();
  const [scrolled, setScrolled] = useState(false);
  const isSyncing = isOnline && (isRefreshing || realtimeStatus === 'connecting');

  useEffect(() => {
    return subscribeGlobalScroll((top) => setScrolled(top > 12));
  }, []);

  const isAdmin = effectiveRole?.slug === 'admin_it';
  const currentTitle =
    activeTab === 'settings' && !isAdmin
      ? 'Pengaturan & Profil'
      : activeTab === 'tickets' && isRegularUser
      ? 'Tiket Saya'
      : PAGE_TITLES[activeTab] || appName;

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 print:bg-white print:text-slate-900">
      {/* Sticky Header with smooth scroll elevation transition */}
      <header
        className={`sticky top-0 z-30 pt-safe min-h-14 sm:min-h-16 px-4 sm:px-6 text-white border-b transition-all duration-200 print:hidden ${
          scrolled
            ? 'bg-[#0f172a]/95 dark:bg-slate-950/95 backdrop-blur-md border-emerald-500/20 shadow-md'
            : 'bg-gradient-to-r from-[#0f172a] via-[#152238] to-[#1e293b] border-white/10 shadow-sm'
        }`}
      >
        <div className="h-14 sm:h-16 max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-white/15 bg-white/10 hover:bg-white/15 active:scale-[0.97] text-white text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Kembali ke Menu</span>
              <span className="sm:hidden">Menu</span>
            </button>

            <span className="text-white/30 shrink-0" aria-hidden="true">
              /
            </span>

            <h1 className="text-sm sm:text-lg font-bold tracking-tight truncate text-white">
              {currentTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                !isOnline
                  ? 'border-amber-300/40 bg-amber-500/20 text-amber-100'
                  : isSyncing
                  ? 'border-cyan-300/40 bg-cyan-500/20 text-cyan-100'
                  : 'border-emerald-400/40 bg-emerald-500/20 text-emerald-100'
              }`}
            >
              {isSyncing ? (
                <RefreshCw className="w-3 h-3 animate-spin" />
              ) : (
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    !isOnline ? 'bg-amber-300' : 'bg-emerald-300'
                  }`}
                />
              )}
              <span>
                {!isOnline
                  ? offlineQueueCount > 0
                    ? `Offline (${offlineQueueCount})`
                    : 'Offline'
                  : isSyncing
                  ? 'Syncing'
                  : 'Online'}
              </span>
            </span>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Mode terang' : 'Mode gelap'}
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/10 hover:bg-white/15 active:scale-[0.97] text-white transition-all cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {roleReady && can('quick_log', 'create') && (
              <button
                type="button"
                onClick={() => onOpenQuickLog('Sedang')}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 sm:px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.97] text-slate-950 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Catat Cepat</span>
                <span className="sm:hidden">Catat</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Content Viewport wrapped in Pull to Refresh */}
      <PullToRefresh>
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-[calc(env(safe-area-inset-bottom)+7.5rem)] md:pb-16">
          {!isOnline && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>
                Sedang offline — perubahan{offlineQueueCount > 0 ? ` (${offlineQueueCount} antrean lokal)` : ''} disimpan sementara &amp; otomatis tersinkron saat kembali online.
              </span>
            </div>
          )}
          {isOnline && offlineQueueCount > 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-3.5 py-2.5 text-xs text-blue-900 dark:text-blue-200">
              <span>
                Terdapat <strong>{offlineQueueCount}</strong> aksi offline menunggu sinkronisasi ke server.
              </span>
              <button
                type="button"
                onClick={() => void syncOfflineQueue()}
                className="min-h-[30px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Sinkronkan</span>
              </button>
            </div>
          )}
          <div key={activeTab} className="itops-page-enter">
            {children}
          </div>
        </main>
      </PullToRefresh>

      {/* Mobile Bottom Nav, FAB & Back to Top (all hidden on print) */}
      <BackToTopButton />
      <FloatingActionButton onOpenQuickLog={onOpenQuickLog} />
      <MobileBottomNav />
    </div>
  );
};
