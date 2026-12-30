import React, { useState } from 'react';
import {
  Camera,
  FileBarChart2,
  Home,
  ListTodo,
  Package,
  Plus,
  QrCode,
  AlertTriangle,
} from 'lucide-react';
import { useApp, type NavTab } from '../context/AppContext';
import { BottomSheet } from './MotionPrimitives';
import type { TicketPriority } from '../types';

/** Fixed mobile/PWA bottom navigation for core modules (hidden on desktop & print) */
export const MobileBottomNav: React.FC = () => {
  const { activeTab, setActiveTab, tickets, can } = useApp();
  const openCount = tickets.filter((t) => t.status === 'Open').length;

  const allItems: Array<{
    tab: NavTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
    visible: boolean;
  }> = [
    { tab: 'home', label: 'Menu', icon: Home, visible: true },
    {
      tab: 'tickets',
      label: 'Tiket',
      icon: ListTodo,
      badge: openCount > 0 ? openCount : undefined,
      visible: can('tickets', 'view'),
    },
    {
      tab: 'scan_asset',
      label: 'Scan',
      icon: QrCode,
      visible: can('scan_asset', 'view'),
    },
    {
      tab: 'assets',
      label: 'Aset',
      icon: Package,
      visible: can('assets', 'view'),
    },
    {
      tab: 'reports',
      label: 'Laporan',
      icon: FileBarChart2,
      visible: can('dashboard', 'export') || can('tickets', 'export') || can('tickets', 'view'),
    },
  ];
  const items = allItems.filter((i) => i.visible);

  return (
    <nav
      aria-label="Navigasi bawah mobile"
      className="itops-mobile-nav lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md pb-safe shadow-[0_-4px_20px_rgba(15,23,42,0.06)] print:hidden"
    >
      <div className="grid grid-flow-col auto-cols-fr max-w-lg mx-auto px-1">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive =
            activeTab === item.tab ||
            (item.tab === 'reports' && activeTab === 'asset_reports');
          return (
            <button
              key={item.tab}
              type="button"
              onClick={() => setActiveTab(item.tab)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative min-h-[58px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                isActive
                  ? 'text-blue-700 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <div
                className={`relative px-3 py-1 rounded-full transition-colors ${
                  isActive ? 'bg-blue-100/90 dark:bg-blue-950/70' : ''
                }`}
              >
                <Icon className="w-5 h-5" />
                {item.badge !== undefined && (
                  <span className="absolute -top-1 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-bold font-mono tabular-nums flex items-center justify-center">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </div>
              <span className={`text-[10px] leading-none ${isActive ? 'font-bold' : 'font-medium'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

/** Floating Action Button with Bottom Sheet quick menu on mobile (safe spacing above Bottom Nav) */
export const FloatingActionButton: React.FC<{
  onOpenQuickLog: (priority?: TicketPriority) => void;
}> = ({ onOpenQuickLog }) => {
  const { can, setActiveTab, activeTab, reducedMotion } = useApp();
  const [sheetOpen, setSheetOpen] = useState(false);
  const fabRef = React.useRef<HTMLButtonElement>(null);

  const canQuickLog = can('quick_log', 'create');
  const canScan = can('scan_asset', 'view');

  if ((!canQuickLog && !canScan) || activeTab === 'scan_asset') return null;

  const handleMagneticMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (
      reducedMotion ||
      typeof window === 'undefined' ||
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches ||
      !fabRef.current
    ) {
      return;
    }
    const rect = fabRef.current.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.16;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.16;
    fabRef.current.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
  };

  const handleMagneticLeave = () => {
    if (!fabRef.current) return;
    fabRef.current.style.transform = '';
  };

  const handlePrimaryClick = () => {
    if (canQuickLog && canScan) {
      setSheetOpen(true);
    } else if (canQuickLog) {
      onOpenQuickLog('Sedang');
    } else {
      setActiveTab('scan_asset');
    }
  };

  return (
    <>
      <button
        ref={fabRef}
        type="button"
        onMouseMove={handleMagneticMove}
        onMouseLeave={handleMagneticLeave}
        onClick={handlePrimaryClick}
        aria-label="Aksi cepat IT Ops Log"
        title="Catat Cepat / Scan Aset"
        className="itops-fab itops-magnetic fixed right-4 lg:right-6 bottom-[82px] lg:bottom-6 z-40 h-14 px-4 lg:px-5 rounded-full bg-blue-600 hover:bg-blue-700 hover:-translate-y-0.5 active:scale-95 text-white shadow-lg shadow-blue-600/30 inline-flex items-center gap-2 font-semibold text-sm transition-all cursor-pointer print:hidden"
      >
        <Plus className="w-5 h-5 shrink-0" />
        <span className="hidden sm:inline">Aksi Cepat</span>
      </button>

      <BottomSheet
        open={sheetOpen}
        title="Aksi Cepat Operasional"
        subtitle="Pilih tindakan cepat tanpa kembali ke menu utama."
        onClose={() => setSheetOpen(false)}
      >
        <div className="space-y-2.5">
          {canQuickLog && (
            <button
              type="button"
              onClick={() => {
                setSheetOpen(false);
                onOpenQuickLog('Sedang');
              }}
              className="w-full min-h-[56px] flex items-center gap-3.5 px-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-left transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Camera className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Catat Cepat Log IT
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Foto kamera HP atau tempel screenshot WA
                </div>
              </div>
            </button>
          )}

          {canQuickLog && (
            <button
              type="button"
              onClick={() => {
                setSheetOpen(false);
                onOpenQuickLog('Critical');
              }}
              className="w-full min-h-[56px] flex items-center gap-3.5 px-4 rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/50 text-left transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-red-900 dark:text-red-200">
                  Lapor Gangguan Critical
                </div>
                <div className="text-xs text-red-700/80 dark:text-red-300/80">
                  Buka form dengan prioritas darurat otomatis
                </div>
              </div>
            </button>
          )}

          {canScan && (
            <button
              type="button"
              onClick={() => {
                setSheetOpen(false);
                setActiveTab('scan_asset');
              }}
              className="w-full min-h-[56px] flex items-center gap-3.5 px-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:bg-orange-50 dark:hover:bg-orange-950/30 text-left transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Scan QR / Barcode Aset
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Cek spesifikasi, kondisi &amp; riwayat perangkat
                </div>
              </div>
            </button>
          )}
        </div>
      </BottomSheet>
    </>
  );
};
