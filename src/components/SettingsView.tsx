import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Loader2,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  Type,
  Upload,
  UserRound,
  Zap,
} from 'lucide-react';
import { DEFAULT_APP_NAME, useApp } from '../context/AppContext';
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
  SUPABASE_USERNAME_AUTH_SQL_MIGRATION,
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
    reducedMotion,
    toggleReducedMotion,
    roles,
    currentUser,
    can,
    appName,
    updateAppName,
    updateSelfProfile,
    completePasswordRecovery,
    simulatedRoleId,
    setSimulatedRoleId,
    buildBackupPayload,
    importBackupPayload,
    pushToast,
    logout,
  } = useApp();

  const canEditSettings = can('settings', 'edit');

  // App Name form state
  const [appNameDraft, setAppNameDraft] = useState(appName);
  const [savingAppName, setSavingAppName] = useState(false);
  const savingAppNameRef = useRef(false);
  const [appNameFeedback, setAppNameFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setAppNameDraft(appName);
  }, [appName]);

  // Self Profile form state
  const [profileName, setProfileName] = useState(currentUser?.full_name || '');
  const [profilePhone, setProfilePhone] = useState(currentUser?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const savingProfileRef = useRef(false);
  const [profileFeedback, setProfileFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setProfileName(currentUser?.full_name || '');
    setProfilePhone(currentUser?.phone || '');
  }, [currentUser?.full_name, currentUser?.phone]);

  // Self Password Change form state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const savingPasswordRef = useRef(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [copiedSQL, setCopiedSQL] = useState(false);
  const [showSQL, setShowSQL] = useState(true);
  const [sqlTab, setSqlTab] = useState<'001' | '002' | '003' | '004' | '005'>('005');
  const restoreRef = useRef<HTMLInputElement>(null);

  const handleSaveAppName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSettings || savingAppNameRef.current) return;
    setAppNameFeedback(null);
    savingAppNameRef.current = true;
    setSavingAppName(true);
    try {
      const res = await updateAppName(appNameDraft);
      setAppNameFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
    } finally {
      savingAppNameRef.current = false;
      setSavingAppName(false);
    }
  };

  const handleResetAppName = async () => {
    if (!canEditSettings || savingAppNameRef.current) return;
    setAppNameFeedback(null);
    setAppNameDraft(DEFAULT_APP_NAME);
    savingAppNameRef.current = true;
    setSavingAppName(true);
    try {
      const res = await updateAppName(DEFAULT_APP_NAME);
      setAppNameFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
    } finally {
      savingAppNameRef.current = false;
      setSavingAppName(false);
    }
  };

  const handleSaveSelfProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfileRef.current) return;
    setProfileFeedback(null);
    savingProfileRef.current = true;
    setSavingProfile(true);
    try {
      const res = await updateSelfProfile({ full_name: profileName, phone: profilePhone });
      setProfileFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
    } finally {
      savingProfileRef.current = false;
      setSavingProfile(false);
    }
  };

  const handleSaveSelfPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingPasswordRef.current) return;
    setPasswordFeedback(null);
    if (newPassword.length < 6) {
      setPasswordFeedback({ type: 'err', text: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    if (newPassword === '123456') {
      setPasswordFeedback({
        type: 'err',
        text: 'Demi keamanan, pilih kata sandi baru yang berbeda dari kata sandi default.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ type: 'err', text: 'Konfirmasi kata sandi tidak cocok.' });
      return;
    }
    savingPasswordRef.current = true;
    setSavingPassword(true);
    try {
      const res = await completePasswordRecovery(newPassword);
      if (res.ok) {
        setNewPassword('');
        setConfirmPassword('');
        setPasswordFeedback({
          type: 'ok',
          text: 'Kata sandi baru berhasil disimpan dan status wajib ganti sandi dinonaktifkan.',
        });
      } else {
        setPasswordFeedback({ type: 'err', text: res.message });
      }
    } finally {
      savingPasswordRef.current = false;
      setSavingPassword(false);
    }
  };

  const activeSqlText =
    sqlTab === '005'
      ? SUPABASE_USERNAME_AUTH_SQL_MIGRATION
      : sqlTab === '004'
      ? SUPABASE_MASTER_DATA_SQL_MIGRATION
      : sqlTab === '003'
      ? SUPABASE_REALTIME_HARDENING_SQL_MIGRATION
      : sqlTab === '002'
      ? SUPABASE_ASSETS_SQL_MIGRATION
      : SUPABASE_SQL_MIGRATION;
  const activeSqlFilename =
    sqlTab === '005'
      ? '005_username_auth_and_password_reset.sql'
      : sqlTab === '004'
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
      {/* Pengaturan Aplikasi (Nama Aplikasi) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-start gap-2.5">
          <Type className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Pengaturan Aplikasi
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ubah nama aplikasi yang tampil di halaman Login, Header, dan judul tab browser.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveAppName} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="flex-1 min-w-0">
              <label
                htmlFor="settings-app-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Nama Aplikasi
              </label>
              <input
                id="settings-app-name"
                type="text"
                maxLength={48}
                disabled={!canEditSettings || savingAppName}
                value={appNameDraft}
                onChange={(e) => setAppNameDraft(e.target.value)}
                placeholder="contoh: IT Ops Log"
                required
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 disabled:opacity-60"
              />
            </div>
            {canEditSettings && (
              <div className="flex items-end gap-2 shrink-0">
                <button
                  type="submit"
                  disabled={savingAppName}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  {savingAppName && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{savingAppName ? 'Memproses...' : 'Simpan Nama'}</span>
                </button>
                <button
                  type="button"
                  disabled={savingAppName || appName === DEFAULT_APP_NAME}
                  onClick={() => void handleResetAppName()}
                  className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                >
                  Reset
                </button>
              </div>
            )}
          </div>
          {!canEditSettings && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Hanya Admin IT yang dapat mengubah nama aplikasi.
            </p>
          )}
          {appNameFeedback && (
            <div
              role={appNameFeedback.type === 'err' ? 'alert' : 'status'}
              className={`rounded-lg border px-3 py-2 text-xs ${
                appNameFeedback.type === 'err'
                  ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200'
                  : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              {appNameFeedback.text}
            </div>
          )}
        </form>
      </section>

      {/* Edit Profil Diri & Ganti Kata Sandi Mandiri */}
      {currentUser && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Edit Profil Diri */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-start gap-2.5">
              <UserRound className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Edit Profil Diri
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {currentUser.username || currentUser.email}
                  {currentUser.division ? ` · ${currentUser.division}` : ''}
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveSelfProfile} className="space-y-3">
              <div>
                <label
                  htmlFor="settings-profile-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Nama Lengkap *
                </label>
                <input
                  id="settings-profile-name"
                  type="text"
                  required
                  minLength={2}
                  disabled={savingProfile}
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60"
                />
              </div>
              <div>
                <label
                  htmlFor="settings-profile-phone"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  No. HP / WhatsApp
                </label>
                <input
                  id="settings-profile-phone"
                  type="tel"
                  disabled={savingProfile}
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="contoh: 081234567890"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 tabular-nums disabled:opacity-60"
                />
              </div>
              {profileFeedback && (
                <div
                  role={profileFeedback.type === 'err' ? 'alert' : 'status'}
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    profileFeedback.type === 'err'
                      ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200'
                      : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                  }`}
                >
                  {profileFeedback.text}
                </div>
              )}
              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
                >
                  {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{savingProfile ? 'Memproses...' : 'Simpan Profil'}</span>
                </button>
              </div>
            </form>
          </section>

          {/* Ganti Kata Sandi Mandiri */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-start gap-2.5">
              <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Ganti Kata Sandi Mandiri
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Perbarui kata sandi akun Anda dan nonaktifkan penanda wajib ganti sandi.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveSelfPassword} className="space-y-3">
              <div>
                <label
                  htmlFor="settings-new-password"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Kata Sandi Baru *
                </label>
                <div className="relative">
                  <input
                    id="settings-new-password"
                    type={showNewPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    disabled={savingPassword}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full min-h-[42px] pl-3.5 pr-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60"
                  />
                  <button
                    type="button"
                    disabled={savingPassword}
                    onClick={() => setShowNewPw((v) => !v)}
                    aria-label={showNewPw ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-40 cursor-pointer"
                  >
                    {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label
                  htmlFor="settings-confirm-password"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Ulangi Kata Sandi Baru *
                </label>
                <input
                  id="settings-confirm-password"
                  type={showNewPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  disabled={savingPassword}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang kata sandi baru"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60"
                />
              </div>
              {passwordFeedback && (
                <div
                  role={passwordFeedback.type === 'err' ? 'alert' : 'status'}
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    passwordFeedback.type === 'err'
                      ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200'
                      : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                  }`}
                >
                  {passwordFeedback.text}
                </div>
              )}
              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
                >
                  {savingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{savingPassword ? 'Memproses...' : 'Perbarui Kata Sandi'}</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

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

        {/* Visual Effects & Performance Toggle */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <Zap className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Mode Hemat Animasi / Kurangi Gerakan
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  Matikan transisi &amp; animasi tambahan agar tetap ringan dan nyaman di HP lama.
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={reducedMotion}
              onClick={toggleReducedMotion}
              aria-label="Aktifkan atau matikan mode hemat animasi"
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                reducedMotion ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                  reducedMotion ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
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
          <button
            type="button"
            onClick={() => setSqlTab('005')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              sqlTab === '005'
                ? 'bg-blue-600 text-white'
                : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            Migrasi 005 · Username Auth (Baru)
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
