import React, { useRef, useState } from 'react';
import { ClipboardList, Eye, EyeOff, Loader2, Moon, QrCode, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { normalizeUsername } from '../lib/authHelpers';

export const LoginView: React.FC = () => {
  const { appName, theme, toggleTheme, loginWithSupabase, routeAssetCode } = useApp();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const submittingRef = useRef(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setErrorMsg('');

    const cleanUsername = normalizeUsername(username);
    if (!cleanUsername || !password) {
      setErrorMsg('Username dan kata sandi wajib diisi.');
      setShakeKey((k) => k + 1);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await loginWithSupabase(cleanUsername, password);
      if (!res.ok) {
        setErrorMsg(res.message);
        setShakeKey((k) => k + 1);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden bg-slate-100 dark:bg-[#080e1c] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Subtle Ambient Light Orbs */}
      <div
        aria-hidden="true"
        className="itops-ambient-orb pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="itops-orb-float absolute -top-28 -left-24 h-80 w-80 sm:h-[420px] sm:w-[420px] rounded-full bg-blue-400/25 dark:bg-blue-600/20 blur-3xl" />
        <div className="itops-orb-float-alt absolute -bottom-32 -right-24 h-80 w-80 sm:h-[440px] sm:w-[440px] rounded-full bg-indigo-400/20 dark:bg-indigo-500/18 blur-3xl" />
        <div className="itops-orb-float absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-72 w-72 sm:h-96 sm:w-96 rounded-full bg-sky-300/15 dark:bg-slate-700/15 blur-3xl" />
      </div>

      {/* Subtle Theme Toggle */}
      <div className="absolute top-4 right-4 z-10">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-300/70 dark:border-white/12 bg-white/65 dark:bg-slate-900/55 backdrop-blur-md text-slate-700 dark:text-slate-200 hover:bg-white/90 dark:hover:bg-slate-800/75 transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      {/* Centered Glassmorphism Login Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12 itops-page-enter">
        <div
          key={shakeKey > 0 ? `shake-${shakeKey}` : 'idle'}
          className={`w-full max-w-[392px] rounded-2xl border border-white/70 dark:border-white/12 bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl p-7 sm:p-8 shadow-[0_20px_55px_rgba(15,23,42,0.12)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.55)] ${
            shakeKey > 0 ? 'itops-shake' : ''
          }`}
        >
          {/* Logo & Dynamic App Name */}
          <div className="flex flex-col items-center text-center mb-7">
            <div
              data-splash-logo-target="true"
              className="w-12 h-12 rounded-2xl bg-slate-900 dark:bg-blue-600/90 border border-white/20 flex items-center justify-center text-white mb-3.5 shadow-sm"
            >
              <ClipboardList className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
              {appName}
            </h1>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {routeAssetCode
                ? 'Masuk untuk membuka detail & foto aset hasil scan QR'
                : 'Masuk menggunakan username akun Anda'}
            </p>
          </div>

          {routeAssetCode && (
            <div
              role="status"
              className="mb-4 rounded-xl border border-emerald-500/35 bg-emerald-50/85 dark:bg-emerald-950/45 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200"
            >
              <QrCode className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <div className="min-w-0">
                <div className="font-semibold">Tautan Scan QR Aset Terdeteksi</div>
                <p className="mt-0.5 text-[11px] text-emerald-800/90 dark:text-emerald-200/85 break-all">
                  Kode: <strong className="font-mono">{routeAssetCode}</strong>. Setelah login, Anda akan diarahkan langsung ke halaman detail aset ini.
                </p>
              </div>
            </div>
          )}

          {/* Login Form (Username-based, no self-signup or demo) */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Username
              </label>
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                disabled={submitting}
                value={username}
                onChange={(e) => setUsername(e.target.value.replace(/\s+/g, '').toLowerCase())}
                placeholder="contoh: budi.santoso"
                required
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300/80 dark:border-white/12 bg-white/80 dark:bg-slate-950/60 backdrop-blur-sm text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/70 disabled:opacity-60"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  disabled={submitting}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  required
                  className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl border border-slate-300/80 dark:border-white/12 bg-white/80 dark:bg-slate-950/60 backdrop-blur-sm text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/70 disabled:opacity-60"
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-red-300/80 dark:border-red-800/60 bg-red-50/90 dark:bg-red-950/50 backdrop-blur-sm px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 leading-relaxed"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] mt-1 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-all shadow-sm cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{submitting ? 'Memproses...' : 'Masuk'}</span>
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-600 dark:text-slate-400">
            Hubungi Admin IT jika belum memiliki akun.
          </p>
        </div>
      </main>
    </div>
  );
};
