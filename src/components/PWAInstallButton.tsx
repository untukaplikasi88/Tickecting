import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface Props {
  compact?: boolean;
  fullWidth?: boolean;
  onHeaderDark?: boolean;
  alwaysShow?: boolean;
  label?: string;
}

export const PWAInstallButton: React.FC<Props> = ({
  compact = false,
  fullWidth = false,
  onHeaderDark = false,
  alwaysShow = false,
  label = 'Instal App',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [showGuide]);

  if (isInstalled) return null;
  if (!alwaysShow && !isInstallable && !isIOS) return null;

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else {
      setShowGuide(true);
    }
  };

  const buttonClasses = onHeaderDark
    ? 'border border-white/25 bg-white/10 hover:bg-white/20 text-white'
    : 'border border-blue-600/20 bg-blue-600 hover:bg-blue-700 text-white';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${buttonClasses} ${
          compact
            ? 'px-3 py-1.5 text-xs font-medium min-h-[38px]'
            : 'px-4 py-2 text-sm font-medium min-h-[42px]'
        } ${fullWidth ? 'w-full' : ''}`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{label}</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Panduan instalasi aplikasi"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
        >
          <div
            className="itops-modal-enter w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-slate-900 dark:text-slate-100"
          >
            <div className="flex items-start justify-between gap-4">
              <h3 className="text-base font-bold">
                {isIOS ? 'Pasang di iPhone / iPad' : 'Pasang IT Ops Log (PWA)'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Tutup panduan"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside leading-relaxed">
                <li>Ketuk tombol <strong>Bagikan (Share)</strong> di toolbar bawah Safari.</li>
                <li>Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama</strong>.</li>
                <li>Ketuk <strong>Tambah</strong> untuk membuka aplikasi layar penuh.</li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside leading-relaxed">
                <li>Buka menu browser (ikon titik tiga di kanan atas Chrome / Edge).</li>
                <li>Pilih <strong>Instal aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong>.</li>
                <li>IT Ops Log akan berjalan seperti aplikasi native dengan cache offline.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[42px] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
};
