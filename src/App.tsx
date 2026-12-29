import React, { useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { AssetReportsView } from './components/AssetReportsView';
import { AssetsView } from './components/AssetsView';
import { DashboardView } from './components/DashboardView';
import { HistoryView } from './components/HistoryView';
import { HomeLauncherView } from './components/HomeLauncherView';
import { LoginView } from './components/LoginView';
import { MasterDataView } from './components/MasterDataView';
import { QuickLogModal } from './components/QuickLogModal';
import { ReportsView } from './components/ReportsView';
import { RolesView } from './components/RolesView';
import { ScanAssetView } from './components/ScanAssetView';
import { SettingsView } from './components/SettingsView';
import { TicketDetailDrawer } from './components/TicketDetailDrawer';
import { TicketsView } from './components/TicketsView';
import { ToastContainer } from './components/ToastContainer';
import { UsersView } from './components/UsersView';
import { subscribeAndroidBackButton } from './lib/nativeBridge';
import type { Asset, TicketPriority } from './types';

const WorkspaceContent: React.FC = () => {
  const { isInitializing, currentUser, activeTab, setActiveTab } = useApp();
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [quickLogPriority, setQuickLogPriority] = useState<TicketPriority>('Sedang');
  const [quickLogAsset, setQuickLogAsset] = useState<Asset | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);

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

  if (isInitializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 dark:bg-slate-950 text-slate-700 dark:text-slate-300 p-6">
        <div className="text-center space-y-2">
          <div className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            IT Ops Log
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Memuat aplikasi...
          </p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <LoginView />
        <ToastContainer />
      </>
    );
  }

  return (
    <>
      {activeTab === 'home' ? (
        <HomeLauncherView
          onOpenQuickLog={openQuickLog}
          onSelectTicket={(id) => setSelectedTicketId(id)}
        />
      ) : (
        <AppShell onOpenQuickLog={() => openQuickLog('Sedang')}>
          {activeTab === 'dashboard' && (
            <DashboardView
              onSelectTicket={(id) => setSelectedTicketId(id)}
              onGoToTickets={() => setActiveTab('tickets')}
            />
          )}
          {activeTab === 'tickets' && (
            <TicketsView
              onSelectTicket={(id) => setSelectedTicketId(id)}
              onOpenQuickLog={() => openQuickLog('Sedang')}
            />
          )}
          {activeTab === 'reports' && (
            <ReportsView onSelectTicket={(id) => setSelectedTicketId(id)} />
          )}
          {activeTab === 'asset_reports' && (
            <AssetReportsView onSelectTicket={(id) => setSelectedTicketId(id)} />
          )}
          {activeTab === 'assets' && (
            <AssetsView
              onReportAssetIssue={handleReportAssetIssue}
              onSelectTicket={(id) => setSelectedTicketId(id)}
              onOpenScanner={() => setActiveTab('scan_asset')}
            />
          )}
          {activeTab === 'scan_asset' && (
            <ScanAssetView
              onReportAssetIssue={handleReportAssetIssue}
              onSelectTicket={(id) => setSelectedTicketId(id)}
              onOpenAssets={() => setActiveTab('assets')}
            />
          )}
          {activeTab === 'master_data' && <MasterDataView />}
          {activeTab === 'history' && (
            <HistoryView onSelectTicket={(id) => setSelectedTicketId(id)} />
          )}
          {activeTab === 'users' && <UsersView />}
          {activeTab === 'roles' && <RolesView />}
          {activeTab === 'settings' && <SettingsView />}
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
      <ToastContainer />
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
