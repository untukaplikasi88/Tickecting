import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const SW_UPDATE_INTERVAL_MS = 15 * 60 * 1000;

const ProductionPWAUpdateBanner: React.FC = () => {
  const [reloading, setReloading] = useState(false);
  const cleanupRef = useRef<(() => void) | null>(null);
  const reloadedRef = useRef(false);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      cleanupRef.current?.();
      if (!registration) return;

      const checkUpdate = () => {
        if (document.visibilityState === 'visible') {
          void registration.update().catch(() => {
            // ignore offline / transient update check errors
          });
        }
      };

      const intervalId = window.setInterval(checkUpdate, SW_UPDATE_INTERVAL_MS);
      document.addEventListener('visibilitychange', checkUpdate);

      cleanupRef.current = () => {
        window.clearInterval(intervalId);
        document.removeEventListener('visibilitychange', checkUpdate);
      };
    },
    onRegisterError() {
      // ignore silent registration errors in restricted browser contexts
    },
  });

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const handleReload = () => {
    if (reloading) return;
    setReloading(true);

    const doReloadOnce = () => {
      if (reloadedRef.current) return;
      reloadedRef.current = true;
      window.location.reload();
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', doReloadOnce, { once: true });
    }

    // Safety fallback if controllerchange does not fire promptly
    window.setTimeout(doReloadOnce, 2500);

    void updateServiceWorker(true).catch(() => {
      doReloadOnce();
    });
  };

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] md:bottom-5 left-4 right-4 md:left-auto md:right-5 md:max-w-md z-[60] rounded-2xl border border-emerald-400/50 bg-slate-900 text-white shadow-2xl px-4 py-3 flex items-center justify-between gap-3 print:hidden"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
          <RefreshCw className={`w-4 h-4 ${reloading ? 'animate-spin' : ''}`} />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold leading-tight">Versi baru tersedia — Muat ulang</p>
          <p className="text-[11px] text-slate-300 leading-snug">
            Aktifkan pembaruan terbaru agar tidak menggunakan cache lama.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          disabled={reloading}
          onClick={handleReload}
          className="min-h-[34px] px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-70 text-slate-950 text-xs font-bold whitespace-nowrap cursor-pointer disabled:cursor-wait"
        >
          {reloading ? 'Memuat...' : 'Muat ulang'}
        </button>
        <button
          type="button"
          disabled={reloading}
          onClick={() => setNeedRefresh(false)}
          aria-label="Tutup pemberitahuan pembaruan"
          className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

/**
 * Hanya aktif pada production build karena devOptions SW dimatikan di vite.config.ts
 * agar preview Vite dev tidak pernah terganggu stale service worker.
 */
export const PWAUpdateBanner: React.FC = () => {
  if (import.meta.env.DEV) return null;
  return <ProductionPWAUpdateBanner />;
};
