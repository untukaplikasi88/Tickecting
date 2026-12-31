import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Home,
  ListTodo,
  Package,
  Plus,
  QrCode,
  Settings,
} from 'lucide-react';
import { useApp, type NavTab } from '../context/AppContext';
import { BottomSheet } from './MotionPrimitives';
import type { TicketPriority } from '../types';

const OPEN_SHEET_EVENT = 'itops:open-action-sheet';

/**
 * Mobile/PWA Fixed Bottom Navigation Bar with prominent integrated center FAB
 * Slots: Home · Tiket · [Center: + Log Cepat / Scan QR] · Aset · Setting
 * (hidden on desktop lg+ and print)
 */
export const MobileBottomNav: React.FC<{
  onOpenQuickLog?: (priority?: TicketPriority) => void;
}> = ({ onOpenQuickLog }) => {
  const { activeTab, setActiveTab, tickets, can, roleReady, isRegularUser, isTicketStaff } = useApp();
  const openCount =
    roleReady && isTicketStaff ? tickets.filter((t) => t.status === 'Open').length : 0;

  const canTickets = roleReady && can('tickets', 'view');
  const canHistory = roleReady && !isRegularUser && (can('tickets', 'view') || can('dashboard', 'view'));
  const canAssets = roleReady && can('assets', 'view');
  const canScan = roleReady && can('scan_asset', 'view');
  const canQuickLog = roleReady && can('quick_log', 'create');
  const canSettings = roleReady && can('settings', 'view');

  const ticketTarget: NavTab | null = canTickets ? 'tickets' : canHistory ? 'history' : null;
  const assetTarget: NavTab | null = canAssets ? 'assets' : canScan ? 'scan_asset' : null;
  const canCenterAction = canQuickLog || canScan;

  const handleLogQrAction = () => {
    if (canQuickLog && canScan) {
      window.dispatchEvent(new CustomEvent(OPEN_SHEET_EVENT));
    } else if (canQuickLog && onOpenQuickLog) {
      onOpenQuickLog('Sedang');
    } else if (canQuickLog) {
      window.dispatchEvent(new CustomEvent(OPEN_SHEET_EVENT));
    } else if (canScan) {
      setActiveTab('scan_asset');
    }
  };

  const renderSlotButton = (
    key: string,
    label: string,
    icon: React.FC<{ className?: string }>,
    targetTab: NavTab | null,
    isActive: boolean,
    badge?: number
  ) => {
    if (!targetTab) {
      return <div key={key} className="min-h-[52px]" aria-hidden="true" />;
    }
    const Icon = icon;
    return (
      <button
        key={key}
        type="button"
        onClick={() => setActiveTab(targetTab)}
        aria-current={isActive ? 'page' : undefined}
        className={`relative min-h-[52px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
          isActive
            ? 'text-emerald-700 dark:text-emerald-400'
            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
        }`}
      >
        <div
          className={`relative px-2 py-1 rounded-xl transition-colors ${
            isActive ? 'bg-emerald-500/12 dark:bg-emerald-400/15' : ''
          }`}
        >
          <Icon className="w-5 h-5" />
          {badge !== undefined && badge > 0 && (
            <span className="absolute -top-1 right-0 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-bold font-mono tabular-nums flex items-center justify-center">
              {badge > 99 ? '99+' : badge}
            </span>
          )}
        </div>
        <span className={`text-[10px] leading-none ${isActive ? 'font-bold' : 'font-medium'}`}>
          {label}
        </span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Navigasi bawah mobile"
      className="itops-mobile-nav md:hidden fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md pb-safe shadow-[0_-6px_24px_rgba(15,23,42,0.08)] print:hidden"
    >
      <div className="grid grid-cols-5 items-end max-w-lg mx-auto px-1">
        {renderSlotButton('home', 'Home', Home, 'home', activeTab === 'home')}

        {renderSlotButton(
          'tickets',
          canTickets ? 'Tiket' : 'Histori',
          ListTodo,
          ticketTarget,
          activeTab === 'tickets' || activeTab === 'history',
          openCount
        )}

        {/* Prominent Center Integrated FAB */}
        <div className="flex flex-col items-center justify-end pb-1.5">
          {canCenterAction ? (
            <>
              <button
                type="button"
                onClick={handleLogQrAction}
                aria-label="Aksi cepat IT Ops Log"
                title="Catat Cepat / Scan QR"
                className="itops-fab -mt-6 w-14 h-14 rounded-full bg-gradient-to-br from-[#0f172a] via-[#134e4a] to-emerald-600 hover:brightness-110 active:scale-95 text-white border-4 border-slate-100 dark:border-slate-950 shadow-lg shadow-emerald-950/30 flex items-center justify-center transition-all cursor-pointer"
              >
                <Plus className="w-6 h-6 stroke-[2.5]" />
              </button>
              <span className="mt-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300 leading-none whitespace-nowrap">
                {canQuickLog && canScan ? 'Log / QR' : canQuickLog ? 'Catat' : 'Scan QR'}
              </span>
            </>
          ) : (
            <div className="min-h-[56px]" aria-hidden="true" />
          )}
        </div>

        {renderSlotButton(
          'assets',
          canAssets ? 'Aset' : 'Scan',
          canAssets ? Package : QrCode,
          assetTarget,
          activeTab === 'assets' || activeTab === 'scan_asset' || activeTab === 'asset_reports'
        )}

        {renderSlotButton(
          'settings',
          'Setting',
          Settings,
          canSettings ? 'settings' : null,
          activeTab === 'settings'
        )}
      </div>
    </nav>
  );
};

/**
 * Desktop Floating Action Button + Shared Bottom Sheet quick menu
 * (Desktop lg+ shows floating pill button; Mobile triggers the same BottomSheet via integrated center nav FAB)
 */
export const FloatingActionButton: React.FC<{
  onOpenQuickLog: (priority?: TicketPriority) => void;
}> = ({ onOpenQuickLog }) => {
  const { can, roleReady, setActiveTab, activeTab, reducedMotion } = useApp();
  const [sheetOpen, setSheetOpen] = useState(false);
  const fabRef = React.useRef<HTMLButtonElement>(null);

  const canQuickLog = roleReady && can('quick_log', 'create');
  const canScan = roleReady && can('scan_asset', 'view');

  useEffect(() => {
    const onOpenSheet = () => {
      if (canQuickLog && canScan) {
        setSheetOpen(true);
      } else if (canQuickLog) {
        onOpenQuickLog('Sedang');
      } else if (canScan) {
        setActiveTab('scan_asset');
      }
    };
    window.addEventListener(OPEN_SHEET_EVENT, onOpenSheet);
    return () => window.removeEventListener(OPEN_SHEET_EVENT, onOpenSheet);
  }, [canQuickLog, canScan, onOpenQuickLog, setActiveTab]);

  const hideDesktopButton = activeTab === 'scan_asset';

  if (!canQuickLog && !canScan) return null;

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
      {!hideDesktopButton && (
        <button
          ref={fabRef}
          type="button"
          onMouseMove={handleMagneticMove}
          onMouseLeave={handleMagneticLeave}
          onClick={handlePrimaryClick}
          aria-label="Aksi cepat IT Ops Log"
          title="Catat Cepat / Scan Aset"
          className="itops-fab itops-magnetic hidden md:inline-flex fixed md:left-6 md:bottom-6 z-40 h-14 px-5 rounded-full bg-gradient-to-r from-[#0f172a] via-[#134e4a] to-emerald-600 hover:brightness-110 hover:-translate-y-0.5 active:scale-95 text-white shadow-lg shadow-emerald-950/30 border border-emerald-400/25 items-center gap-2 font-semibold text-sm transition-all cursor-pointer print:hidden"
        >
          <Plus className="w-5 h-5 shrink-0" />
          <span>Log / QR</span>
        </button>
      )}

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
              className="w-full min-h-[56px] flex items-center gap-3.5 px-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-left transition-colors cursor-pointer"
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
              className="w-full min-h-[56px] flex items-center gap-3.5 px-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:bg-cyan-50 dark:hover:bg-cyan-950/30 text-left transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-cyan-600 text-white flex items-center justify-center shrink-0">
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
