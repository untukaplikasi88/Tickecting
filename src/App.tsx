import React, { useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { AssetReportsView } from './components/AssetReportsView';
import { AssetScannedDetailView } from './components/AssetScannedDetailView';
import { AssetsView } from './components/AssetsView';
import { DashboardView } from './components/DashboardView';
import { HistoryView } from './components/HistoryView';
import { HomeLauncherView } from './components/HomeLauncherView';
import { LoginView } from './components/LoginView';
import { MasterDataView } from './components/MasterDataView';
import { DesktopCursorRing, PasswordRecoveryModal } from './components/MotionPrimitives';
import { QuickLogModal } from './components/QuickLogModal';
import { PWAUpdateBanner } from './components/PWAUpdateBanner';
import { ReportsView } from './components/ReportsView';
import { RolesView } from './components/RolesView';
import { ScanAssetView } from './components/ScanAssetView';
import { SettingsView } from './components/SettingsView';
import { ShiftScheduleView } from './components/ShiftScheduleView';
import { SplashScreen } from './components/SplashScreen';
import { TicketDetailDrawer } from './components/TicketDetailDrawer';
import { TicketsView } from './components/TicketsView';
import { ToastContainer } from './components/ToastContainer';
import { UsersView } from './components/UsersView';
import { parseRouteAssetCodeFromLocation } from './lib/assetUrl';
import { subscribeAndroidBackButton } from './lib/nativeBridge';
import type { Asset, TicketPriority } from './types';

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
          <HomeLauncherView
            onOpenQuickLog={openQuickLog}
            onSelectTicket={(id) => setSelectedTicketId(id)}
          />
        ) : (
          <AppShell onOpenQuickLog={openQuickLog}>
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
          </AppShell>
        )}

        <QuickLogModal
          open={quickLogOpen}
          initialPriority={quickLogPriority}
          initialAsset={quickLogAsset}
          onClose={() => {
            setQuickLogOpen(false);
            setQuickLogAsset(null);
          }}
        />
        <TicketDetailDrawer
          ticketId={selectedTicketId}
          onClose={() => setSelectedTicketId(null)}
        />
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
        subtitle="Ticketing & Asset Management"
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
