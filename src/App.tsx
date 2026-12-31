import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { LoginView } from './components/LoginView';
import { DesktopCursorRing, PasswordRecoveryModal } from './components/MotionPrimitives';
import { PWAUpdateBanner } from './components/PWAUpdateBanner';
import { SplashScreen } from './components/SplashScreen';
import { ToastContainer } from './components/ToastContainer';
import { parseRouteAssetCodeFromLocation } from './lib/assetUrl';
import { subscribeAndroidBackButton } from './lib/nativeBridge';
import type { Asset, TicketPriority } from './types';

const HomeLauncherView = lazy(() =>
  import('./components/HomeLauncherView').then((m) => ({ default: m.HomeLauncherView }))
);
const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const TicketsView = lazy(() =>
  import('./components/TicketsView').then((m) => ({ default: m.TicketsView }))
);
const ReportsView = lazy(() =>
  import('./components/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const AssetReportsView = lazy(() =>
  import('./components/AssetReportsView').then((m) => ({ default: m.AssetReportsView }))
);
const AssetsView = lazy(() =>
  import('./components/AssetsView').then((m) => ({ default: m.AssetsView }))
);
const ScanAssetView = lazy(() =>
  import('./components/ScanAssetView').then((m) => ({ default: m.ScanAssetView }))
);
const AssetScannedDetailView = lazy(() =>
  import('./components/AssetScannedDetailView').then((m) => ({ default: m.AssetScannedDetailView }))
);
const MasterDataView = lazy(() =>
  import('./components/MasterDataView').then((m) => ({ default: m.MasterDataView }))
);
const HistoryView = lazy(() =>
  import('./components/HistoryView').then((m) => ({ default: m.HistoryView }))
);
const UsersView = lazy(() =>
  import('./components/UsersView').then((m) => ({ default: m.UsersView }))
);
const RolesView = lazy(() =>
  import('./components/RolesView').then((m) => ({ default: m.RolesView }))
);
const ShiftScheduleView = lazy(() =>
  import('./components/ShiftScheduleView').then((m) => ({ default: m.ShiftScheduleView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const QuickLogModal = lazy(() =>
  import('./components/QuickLogModal').then((m) => ({ default: m.QuickLogModal }))
);
const TicketDetailDrawer = lazy(() =>
  import('./components/TicketDetailDrawer').then((m) => ({ default: m.TicketDetailDrawer }))
);

const ViewFallback: React.FC<{ fullScreen?: boolean }> = ({ fullScreen = false }) => (
  <div
    className={`flex items-center justify-center text-slate-500 dark:text-slate-400 ${
      fullScreen ? 'min-h-[100dvh] bg-slate-50 dark:bg-slate-950' : 'min-h-[40vh]'
    }`}
  >
    <div className="flex items-center gap-2.5 text-xs font-medium">
      <span
        aria-hidden="true"
        className="w-4 h-4 rounded-full border-2 border-slate-300 dark:border-slate-700 border-t-blue-600 dark:border-t-blue-400 animate-spin"
      />
      <span>Memuat halaman...</span>
    </div>
  </div>
);

const WorkspaceContent: React.FC = () => {
  const {
    appName,
    isInitializing,
    currentUser,
    roleReady,
    isRegularUser,
    isSupervisor,
    activeTab,
    setActiveTab,
    routeAssetCode,
    can,
  } = useApp();
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [quickLogPriority, setQuickLogPriority] = useState<TicketPriority>('Sedang');
  const [quickLogAsset, setQuickLogAsset] = useState<Asset | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [skipSplashOnMount] = useState<boolean>(() =>
    Boolean(parseRouteAssetCodeFromLocation())
  );
  const isAssetScanRoute = skipSplashOnMount || Boolean(routeAssetCode);
  const isAppReady = !isInitializing && (!currentUser || roleReady);

  const openQuickLog = (priority: TicketPriority = 'Sedang') => {
    setQuickLogAsset(null);
    setQuickLogPriority(priority);
    setQuickLogOpen(true);
  };

  const handleReportAssetIssue = (asset: Asset) => {
    setQuickLogAsset(asset);
    setQuickLogPriority('Tinggi');
    setQuickLogOpen(true);
  };

  // Android hardware back button handling for Capacitor APK
  useEffect(() => {
    return subscribeAndroidBackButton(() => {
      if (quickLogOpen) {
        setQuickLogOpen(false);
        setQuickLogAsset(null);
        return true;
      }
      if (selectedTicketId) {
        setSelectedTicketId(null);
        return true;
      }
      if (activeTab !== 'home') {
        setActiveTab('home');
        return true;
      }
      return false;
    });
  }, [activeTab, quickLogOpen, selectedTicketId, setActiveTab]);

  const renderUnauthorized = (label: string) => (
    <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-8 text-center space-y-3">
      <h2 className="text-sm font-bold text-amber-900 dark:text-amber-200">
        Akses Terbatas — {label}
      </h2>
      <p className="text-xs text-amber-800 dark:text-amber-300">
        Role akun Anda saat ini tidak memiliki izin untuk membuka modul ini. Hubungi Admin IT bila diperlukan.
      </p>
      <button
        type="button"
        onClick={() => setActiveTab('home')}
        className="min-h-[38px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
      >
        Kembali ke Menu Utama
      </button>
    </div>
  );

  let mainContent: React.ReactNode;

  if (!isAppReady) {
    mainContent = (
      <div className="min-h-[100dvh] flex items-center justify-center bg-slate-950 text-slate-300 p-6">
        <div className="text-center space-y-2">
          <div className="text-base font-bold tracking-tight text-slate-100">
            {appName}
          </div>
          <p className="text-xs text-slate-400">
            {currentUser && !roleReady ? 'Memverifikasi hak akses akun...' : 'Memuat aplikasi...'}
          </p>
        </div>
      </div>
    );
  } else if (!currentUser) {
    mainContent = (
      <>
        <LoginView />
        <PasswordRecoveryModal />
        <ToastContainer />
      </>
    );
  } else {
    const canOpenReports =
      can('dashboard', 'export') ||
      can('tickets', 'export') ||
      (!isRegularUser && (can('tickets', 'view') || can('dashboard', 'view')));
    const canOpenHistory =
      !isRegularUser && (can('tickets', 'view') || can('dashboard', 'view'));

    mainContent = (
      <>
        {activeTab === 'home' ? (
          <Suspense fallback={<ViewFallback fullScreen />}>
            <HomeLauncherView
              onOpenQuickLog={openQuickLog}
              onSelectTicket={(id) => setSelectedTicketId(id)}
            />
          </Suspense>
        ) : (
          <AppShell onOpenQuickLog={openQuickLog}>
            <Suspense fallback={<ViewFallback />}>
              {activeTab === 'dashboard' &&
                (can('dashboard', 'view') ? (
                  <DashboardView
                    onSelectTicket={(id) => setSelectedTicketId(id)}
                    onGoToTickets={() => setActiveTab('tickets')}
                  />
                ) : (
                  renderUnauthorized('Dashboard')
                ))}
              {activeTab === 'tickets' &&
                (can('tickets', 'view') ? (
                  <TicketsView
                    onSelectTicket={(id) => setSelectedTicketId(id)}
                    onOpenQuickLog={() => openQuickLog('Sedang')}
                  />
                ) : (
                  renderUnauthorized('Daftar Tiket')
                ))}
              {activeTab === 'reports' &&
                (canOpenReports ? (
                  <ReportsView onSelectTicket={(id) => setSelectedTicketId(id)} />
                ) : (
                  renderUnauthorized('Laporan')
                ))}
              {activeTab === 'asset_reports' &&
                (can('asset_reports', 'view') ? (
                  <AssetReportsView onSelectTicket={(id) => setSelectedTicketId(id)} />
                ) : (
                  renderUnauthorized('Laporan Aset')
                ))}
              {activeTab === 'assets' &&
                (can('assets', 'view') ? (
                  <AssetsView
                    onReportAssetIssue={handleReportAssetIssue}
                    onSelectTicket={(id) => setSelectedTicketId(id)}
                    onOpenScanner={() => setActiveTab('scan_asset')}
                  />
                ) : (
                  renderUnauthorized('Master Aset')
                ))}
              {activeTab === 'scan_asset' &&
                (can('scan_asset', 'view') ? (
                  <ScanAssetView
                    onReportAssetIssue={handleReportAssetIssue}
                    onSelectTicket={(id) => setSelectedTicketId(id)}
                    onOpenAssets={() => setActiveTab('assets')}
                  />
                ) : (
                  renderUnauthorized('Scan Aset')
                ))}
              {activeTab === 'asset_detail' &&
                (can('assets', 'view') ||
                can('scan_asset', 'view') ||
                (!isSupervisor && (can('quick_log', 'create') || can('tickets', 'create'))) ? (
                  <AssetScannedDetailView
                    assetCode={routeAssetCode || ''}
                    onReportAssetIssue={handleReportAssetIssue}
                    onSelectTicket={(id) => setSelectedTicketId(id)}
                    onOpenScanner={() => setActiveTab('scan_asset')}
                    onOpenAssets={() => setActiveTab('assets')}
                    onBackHome={() => setActiveTab('home')}
                  />
                ) : (
                  renderUnauthorized('Detail Aset')
                ))}
              {activeTab === 'master_data' &&
                (can('master_data', 'view') ? <MasterDataView /> : renderUnauthorized('Master Data'))}
              {activeTab === 'history' &&
                (canOpenHistory ? (
                  <HistoryView onSelectTicket={(id) => setSelectedTicketId(id)} />
                ) : (
                  renderUnauthorized('Riwayat / Log')
                ))}
              {activeTab === 'users' &&
                (can('users', 'view') ? <UsersView /> : renderUnauthorized('Manajemen User'))}
              {activeTab === 'roles' &&
                (can('roles', 'view') ? <RolesView /> : renderUnauthorized('Hak Akses / Role'))}
              {activeTab === 'shift_schedule' &&
                (can('shift_schedule', 'view') ? <ShiftScheduleView /> : renderUnauthorized('Jadwal Dinas'))}
              {activeTab === 'settings' &&
                (can('settings', 'view') ? <SettingsView /> : renderUnauthorized('Pengaturan & Profil'))}
            </Suspense>
          </AppShell>
        )}

        {quickLogOpen && (
          <Suspense fallback={null}>
            <QuickLogModal
              open={quickLogOpen}
              initialPriority={quickLogPriority}
              initialAsset={quickLogAsset}
              onClose={() => {
                setQuickLogOpen(false);
                setQuickLogAsset(null);
              }}
            />
          </Suspense>
        )}
        {selectedTicketId && (
          <Suspense fallback={null}>
            <TicketDetailDrawer
              ticketId={selectedTicketId}
              onClose={() => setSelectedTicketId(null)}
            />
          </Suspense>
        )}
        <PasswordRecoveryModal />
        <ToastContainer />
        <DesktopCursorRing />
      </>
    );
  }

  return (
    <>
      {mainContent}
      <SplashScreen
        appName={appName}
        subtitle="Ticketing & Asset Operations"
        isReady={isAppReady}
        skip={isAssetScanRoute}
      />
      <PWAUpdateBanner />
    </>
  );
};

export default function App() {
  return (
    <AppProvider>
      <WorkspaceContent />
    </AppProvider>
  );
}
