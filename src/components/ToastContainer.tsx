import React, { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useApp, type ToastMessage } from '../context/AppContext';

const SwipeableToast: React.FC<{
  toast: ToastMessage;
  onDismiss: (id: string) => void;
}> = ({ toast, onDismiss }) => {
  const [offsetX, setOffsetX] = useState(0);
  const startXRef = useRef<number | null>(null);

  const icon =
    toast.type === 'success' ? (
      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
    ) : toast.type === 'error' ? (
      <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
    ) : (
      <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
    );

  const handleStart = (x: number) => {
    startXRef.current = x;
  };
  const handleMove = (x: number) => {
    if (startXRef.current === null) return;
    setOffsetX(x - startXRef.current);
  };
  const handleEnd = () => {
    if (startXRef.current === null) return;
    startXRef.current = null;
    if (Math.abs(offsetX) > 72) {
      onDismiss(toast.id);
    } else {
      setOffsetX(0);
    }
  };

  const opacity = Math.max(0.25, 1 - Math.abs(offsetX) / 180);

  return (
    <div
      onTouchStart={(e) => handleStart(e.touches[0].clientX)}
      onTouchMove={(e) => handleMove(e.touches[0].clientX)}
      onTouchEnd={handleEnd}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && (e.target as HTMLElement).closest('button')) return;
        handleStart(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.buttons === 1) handleMove(e.clientX);
      }}
      onPointerUp={handleEnd}
      onPointerCancel={handleEnd}
      style={{
        transform: offsetX !== 0 ? `translateX(${offsetX}px)` : undefined,
        opacity,
        transition: startXRef.current !== null ? 'none' : 'transform 0.18s ease, opacity 0.18s ease',
      }}
      className="pointer-events-auto touch-pan-y select-none flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 shadow-lg"
    >
      <div className="mt-0.5">{icon}</div>
      <p className="flex-1 text-xs sm:text-sm leading-snug">{toast.text}</p>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Tutup notifikasi"
        className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-[86px] lg:bottom-5 right-4 z-[65] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none print:hidden"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <SwipeableToast key={toast.id} toast={toast} onDismiss={dismissToast} />
      ))}
    </div>
  );
};
