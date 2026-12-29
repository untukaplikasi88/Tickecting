import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  HardDrive,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  downloadFile,
  exportBackupJSON,
  validateBackupPayload,
} from '../lib/exportUtils';
import {
  SUPABASE_ASSETS_SQL_MIGRATION,
  SUPABASE_MASTER_DATA_SQL_MIGRATION,
  SUPABASE_REALTIME_HARDENING_SQL_MIGRATION,
  SUPABASE_SQL_MIGRATION,
} from '../lib/sqlMigrationText';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../lib/supabase';
import { PWAInstallButton } from './PWAInstallButton';

export const SettingsView: React.FC = () => {
  const {
    connectionMode,
    connectionDetail,
    supabaseSchemaReady,
    assetsSchemaReady,
    masterDataSchemaReady,
    realtimeStatus,
    offlineQueueCount,
    syncOfflineQueue,
    isOnline,
    retryConnection,
    theme,
    toggleTheme,
    roles,
    currentUser,
    simulatedRoleId,
    setSimulatedRoleId,
    buildBackupPayload,
    importBackupPayload,
    pushToast,
    logout,
  } = useApp();

  const [copiedSQL, setCopiedSQL] = useState(false);
  const [showSQL, setShowSQL] = useState(true);
  const [sqlTab, setSqlTab] = useState<'001' | '002' | '003' | '004'>(
    supabaseSchemaReady && !assetsSchemaReady
      ? '002'
      : supabaseSchemaReady && !masterDataSchemaReady
      ? '004'
      : '004'
  );
  const restoreRef = useRef<HTMLInputElement>(null);

  const activeSqlText =
    sqlTab === '004'
      ? SUPABASE_MASTER_DATA_SQL_MIGRATION
      : sqlTab === '003'
      ? SUPABASE_REALTIME_HARDENING_SQL_MIGRATION
      : sqlTab === '002'
      ? SUPABASE_ASSETS_SQL_MIGRATION
      : SUPABASE_SQL_MIGRATION;
  const activeSqlFilename =
    sqlTab === '004'
      ? '004_master_data_categories_divisions.sql'
      : sqlTab === '003'
      ? '003_realtime_and_hardening.sql'
      : sqlTab === '002'
      ? '002_assets_module.sql'
      : '001_init_it_ops_log.sql';

  const handleCopySQL = async () => {
    try {
      await navigator.clipboard.writeText(activeSqlText);
      setCopiedSQL(true);
      pushToast('success', `Skrip ${activeSqlFilename} berhasil disalin ke clipboard.`);
      window.setTimeout(() => setCopiedSQL(false), 2200);
    } catch {
      pushToast('error', 'Gagal menyalin SQL secara otomatis.');
    }
  };

  const handleDownloadSQL = () => {
    downloadFile(activeSqlText, activeSqlFilename, 'text/sql;charset=utf-8;');
    pushToast('success', `File ${activeSqlFilename} diunduh.`);
  };

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      const valid = validateBackupPayload(json);
      if (!valid) {
        pushToast('error', 'File JSON tidak sesuai format backup IT Ops Log.');
        return;
      }
      await importBackupPayload(valid);
    } catch {
      pushToast('error', 'Gagal membaca file JSON.');
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Connection Status Card */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              {connectionMode === 'supabase' && supabaseSchemaReady ? (
                <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <HardDrive className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              )}
              <span>
                Status Koneksi:{' '}
                {!isOnline
                  ? 'Offline (IndexedDB)'
                  : connectionMode === 'supabase' && supabaseSchemaReady
                  ? 'Terhubung ke Supabase'
                  : 'Mode Demo / Offline (IndexedDB)'}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {connectionDetail}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void retryConnection()}
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Uji Koneksi</span>
          </button>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div>
            <dt className="text-slate-500 dark:text-slate-400">SUPABASE_URL</dt>
            <dd className="mt-1 font-mono break-all text-slate-900 dark:text-slate-100">
              {SUPABASE_URL}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Publishable Key (Public)</dt>
            <dd className="mt-1 font-mono break-all text-slate-900 dark:text-slate-100">
              {SUPABASE_PUBLISHABLE_KEY.slice(0, 22)}...{SUPABASE_PUBLISHABLE_KEY.slice(-6)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Sinkronisasi Realtime</dt>
            <dd className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
              {realtimeStatus === 'connected'
                ? 'Aktif (web & HP)'
                : realtimeStatus === 'connecting'
                ? 'Menyambungkan...'
                : 'Tidak aktif / Offline'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Antrean Offline</dt>
            <dd className="mt-1 flex items-center gap-2 font-mono font-semibold text-slate-900 dark:text-slate-100">
              <span>{offlineQueueCount} item</span>
              {offlineQueueCount > 0 && isOnline && (
                <button
                  type="button"
                  onClick={() => void syncOfflineQueue()}
                  className="text-[11px] font-sans font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Sinkronkan
                </button>
              )}
            </dd>
          </div>
        </dl>
      </section>

      {/* Mobile-friendly preferences & Role Simulator */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Preferensi & Pengujian UI
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Tema Tampilan
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {theme === 'dark' ? 'Gelap (ramah ruang server)' : 'Terang (ramah luar ruangan)'}
              </div>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}</span>
            </button>
          </div>

          {connectionMode === 'demo_offline' && (
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Simulasi Ganti Role
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Uji menu dinamis secara instan
                </div>
              </div>
              <select
                value={simulatedRoleId || currentUser?.role_id || ''}
                onChange={(e) => setSimulatedRoleId(e.target.value || null)}
                className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => {
                exportBackupJSON(buildBackupPayload());
                pushToast('success', 'Backup JSON lokal diunduh.');
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Backup JSON</span>
            </button>
            <input
              ref={restoreRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => void handleRestore(e)}
            />
            <button
              type="button"
              onClick={() => restoreRef.current?.click()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Restore JSON Lokal</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar Sesi</span>
          </button>
        </div>
      </section>

      {/* SQL Migration Viewer */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Skrip SQL Migration Supabase + RLS + Storage
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Buka Supabase Dashboard → SQL Editor → New Query → Tempel lalu klik Run.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowSQL((v) => !v)}
              className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
            >
              {showSQL ? 'Sembunyikan' : 'Tampilkan'}
            </button>
            <button
              type="button"
              onClick={() => void handleCopySQL()}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              {copiedSQL ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedSQL ? 'Tersalin' : 'Salin SQL'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSQL}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>.SQL</span>
            </button>
          </div>
        </div>

        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSqlTab('001')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              sqlTab === '001'
                ? 'bg-blue-600 text-white'
                : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            Migrasi 001 · Tabel Utama
          </button>
          <button
            type="button"
            onClick={() => setSqlTab('002')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              sqlTab === '002'
                ? 'bg-blue-600 text-white'
                : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            Migrasi 002 · Aset &amp; Scan QR
            {!assetsSchemaReady && supabaseSchemaReady ? ' (Baru)' : ''}
          </button>
          <button
            type="button"
            onClick={() => setSqlTab('003')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              sqlTab === '003'
                ? 'bg-blue-600 text-white'
                : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            Migrasi 003 · Realtime &amp; RLS
          </button>
          <button
            type="button"
            onClick={() => setSqlTab('004')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              sqlTab === '004'
                ? 'bg-blue-600 text-white'
                : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            Migrasi 004 · Master Data
            {!masterDataSchemaReady && supabaseSchemaReady ? ' (Baru)' : ''}
          </button>
        </div>

        {showSQL && (
          <pre className="max-h-[420px] overflow-auto p-4 bg-slate-950 text-slate-100 font-mono text-[11px] leading-relaxed">
            <code>{activeSqlText}</code>
          </pre>
        )}
      </section>
    </div>
  );
};
