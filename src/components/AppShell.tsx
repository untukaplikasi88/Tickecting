import React from 'react';
import { ArrowLeft, Moon, Plus, Sun, WifiOff } from 'lucide-react';
import { useApp, type NavTab } from '../context/AppContext';

interface AppShellProps {
  onOpenQuickLog: () => void;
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
  master_data: 'Master Data',
  history: 'Riwayat / Log',
  users: 'Manajemen User',
  roles: 'Hak Akses / Role',
  settings: 'Pengaturan & SQL',
};

export const AppShell: React.FC<AppShellProps> = ({ onOpenQuickLog, children }) => {
  const { isOnline, activeTab, setActiveTab, can, theme, toggleTheme } = useApp();

  const currentTitle = PAGE_TITLES[activeTab] || 'IT Ops Log';

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 print:bg-white print:text-slate-900">
      {/* Consistent Branded Header matching Home Hub */}
      <header className="sticky top-0 z-30 pt-safe min-h-14 sm:min-h-16 px-4 sm:px-6 bg-gradient-to-r from-blue-700 to-indigo-800 dark:from-slate-900 dark:to-blue-950 text-white border-b border-white/10 shadow-sm print:hidden">
        <div className="h-14 sm:h-16 max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Kembali ke Menu</span>
              <span className="sm:hidden">Menu</span>
            </button>

            <span className="text-white/35 shrink-0" aria-hidden="true">
              /
            </span>

            <h1 className="text-sm sm:text-lg font-bold tracking-tight truncate text-white">
              {currentTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Mode terang' : 'Mode gelap'}
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {can('quick_log', 'create') && (
              <button
                type="button"
                onClick={onOpenQuickLog}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 sm:px-4 rounded-xl bg-white text-blue-800 dark:bg-blue-600 dark:text-white hover:bg-blue-50 dark:hover:bg-blue-500 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Catat Cepat</span>
                <span className="sm:hidden">Catat</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Content Viewport */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-10">
        {!isOnline && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Sedang offline — perubahan disimpan sementara di penyimpanan lokal IndexedDB.</span>
          </div>
        )}
        {children}
      </main>
    </div>
  );
};
