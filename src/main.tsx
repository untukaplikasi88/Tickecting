import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Clear any previously registered service worker (dev-sw.js or stale sw.js)
// on the Vite dev preview origin so previews never serve stale/blank modules.
if (import.meta.env.DEV && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  const DEV_SW_CLEAN_KEY = 'itops-dev-sw-cleaned';
  navigator.serviceWorker
    .getRegistrations()
    .then(async (regs) => {
      if (regs.length === 0) return;
      const hadController = Boolean(navigator.serviceWorker.controller);
      await Promise.all(regs.map((reg) => reg.unregister().catch(() => false)));
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys().catch(() => []);
        await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
      }
      if (hadController) {
        try {
          if (!window.sessionStorage.getItem(DEV_SW_CLEAN_KEY)) {
            window.sessionStorage.setItem(DEV_SW_CLEAN_KEY, '1');
            window.location.reload();
          }
        } catch {
          // ignore storage errors
        }
      }
    })
    .catch(() => {});
}

interface RootErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  RootErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): RootErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Terjadi kesalahan saat merender tampilan.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-900 p-6">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
            <h1 className="text-base font-bold text-slate-900">IT Ops Log — Muat Ulang Diperlukan</h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Tampilan mengalami gangguan sementara ({this.state.errorMessage}). Silakan muat ulang halaman.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <App />
  </RootErrorBoundary>
);
