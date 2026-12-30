import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, KeyRound, Loader2, RefreshCw, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

function isPageLevelScroller(el: EventTarget | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el === document.documentElement || el === document.body) return false;
  return el.scrollHeight > el.clientHeight + 20 && el.clientHeight >= window.innerHeight * 0.55;
}

export function getGlobalScrollTop(extraContainer?: HTMLElement | null): number {
  if (typeof window === 'undefined') return 0;
  const rootMax = Math.max(
    window.scrollY || 0,
    document.documentElement?.scrollTop || 0,
    document.body?.scrollTop || 0
  );
  if (extraContainer && extraContainer.scrollTop > rootMax) {
    return extraContainer.scrollTop;
  }
  return rootMax;
}

export function subscribeGlobalScroll(onUpdate: (scrollTop: number) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  let lastScroller: HTMLElement | null = null;
  const handleScroll = (e?: Event) => {
    if (e && isPageLevelScroller(e.target)) {
      lastScroller = e.target;
    }
    onUpdate(getGlobalScrollTop(lastScroller));
  };
  handleScroll();
  window.addEventListener('scroll', handleScroll, { passive: true });
  document.addEventListener('scroll', handleScroll, { capture: true, passive: true });
  return () => {
    window.removeEventListener('scroll', handleScroll);
    document.removeEventListener('scroll', handleScroll, { capture: true });
  };
}

export function scrollPageToTop(behavior: ScrollBehavior): void {
  if (typeof window === 'undefined') return;
  window.scrollTo({ top: 0, behavior });
  if (document.documentElement && document.documentElement.scrollTop > 0) {
    document.documentElement.scrollTo?.({ top: 0, behavior });
  }
  if (document.body && document.body.scrollTop > 0) {
    document.body.scrollTo?.({ top: 0, behavior });
  }
  const scrollables = document.querySelectorAll<HTMLElement>('[data-scroll-container]');
  scrollables.forEach((node) => {
    if (node.scrollTop > 0) node.scrollTo({ top: 0, behavior });
  });
}

function findScrollableAncestor(el: HTMLElement | null): HTMLElement | null {
  let parent = el?.parentElement || null;
  while (parent && parent !== document.body && parent !== document.documentElement) {
    const style = window.getComputedStyle(parent);
    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      parent.scrollHeight > parent.clientHeight + 20 &&
      parent.clientHeight >= window.innerHeight * 0.45
    ) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return null;
}

/** Bottom Sheet Drawer (mobile-ergonomic, swipe-to-dismiss ONLY when !locked, no backdrop click close) */
export const BottomSheet: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  locked?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ open, title, subtitle, locked = false, onClose, children }) => {
  const { reducedMotion } = useApp();
  const [dragY, setDragY] = useState(0);
  const startYRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      setDragY(0);
      return;
    }
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !locked) onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [locked, onClose, open]);

  if (!open) return null;

  const handleDragStart = (e: React.TouchEvent) => {
    if (locked) return;
    startYRef.current = e.touches[0].clientY;
  };
  const handleDragMove = (e: React.TouchEvent) => {
    if (locked || startYRef.current === null) return;
    const delta = e.touches[0].clientY - startYRef.current;
    setDragY(delta > 0 ? Math.min(240, delta) : 0);
  };
  const handleDragCancel = () => {
    startYRef.current = null;
    setDragY(0);
  };
  const handleDragEnd = () => {
    if (locked || startYRef.current === null) return;
    startYRef.current = null;
    if (dragY > 88) {
      setDragY(0);
      onClose();
    } else {
      setDragY(0);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/60 backdrop-blur-xs print:hidden"
    >
      <div
        className="w-full max-w-lg max-h-[86vh] flex flex-col rounded-t-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden itops-sheet-enter pb-safe"
        style={
          !locked && dragY > 0 && !reducedMotion
            ? { transform: `translateY(${dragY}px)`, transition: 'none' }
            : undefined
        }
      >
        <div
          onTouchStart={handleDragStart}
          onTouchMove={handleDragMove}
          onTouchEnd={handleDragEnd}
          onTouchCancel={handleDragCancel}
          className="pt-3 pb-2.5 px-5 border-b border-slate-100 dark:border-slate-800 select-none touch-none"
        >
          <div className="mx-auto w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mb-3" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                {title}
              </h3>
              {subtitle && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={locked}
              onClick={onClose}
              aria-label="Tutup panel"
              className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
};

function canUseFinePointer(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

/** Spotlight + subtle 3D Tilt wrapper (desktop hover tracking + mobile touch/press parity without blocking scroll) */
export const SpotlightTiltCard: React.FC<{
  className?: string;
  children: React.ReactNode;
}> = ({ className = '', children }) => {
  const { reducedMotion } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const resetTimerRef = useRef<number | null>(null);

  const resetPressAndTilt = () => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    if (!ref.current) return;
    ref.current.removeAttribute('data-pressed');
    ref.current.style.transform = '';
  };

  useEffect(() => {
    const onGlobalRelease = () => resetPressAndTilt();
    window.addEventListener('pointerup', onGlobalRelease, { passive: true });
    window.addEventListener('pointercancel', onGlobalRelease, { passive: true });
    return () => {
      window.removeEventListener('pointerup', onGlobalRelease);
      window.removeEventListener('pointercancel', onGlobalRelease);
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reducedMotion || !canUseFinePointer() || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const rx = ((y / rect.height) - 0.5) * -3.5;
    const ry = ((x / rect.width) - 0.5) * 3.5;
    ref.current.style.setProperty('--spot-x', `${x}px`);
    ref.current.style.setProperty('--spot-y', `${y}px`);
    ref.current.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
  };

  const handleLeave = () => {
    resetPressAndTilt();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    ref.current.style.setProperty('--spot-x', `${x}px`);
    ref.current.style.setProperty('--spot-y', `${y}px`);
    ref.current.setAttribute('data-pressed', 'true');

    if (e.pointerType !== 'mouse') {
      const rx = ((y / Math.max(1, rect.height)) - 0.5) * -2.2;
      const ry = ((x / Math.max(1, rect.width)) - 0.5) * 2.2;
      ref.current.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(0.985)`;
    }

    if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(resetPressAndTilt, 650);
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      onPointerDown={handlePointerDown}
      onPointerUp={resetPressAndTilt}
      onPointerCancel={resetPressAndTilt}
      className={`itops-spotlight-card itops-tilt-card ${className}`}
    >
      {children}
    </div>
  );
};

/** IntersectionObserver-based Scroll Reveal (supports window & scroll wrappers; instant visible on reduced motion / print) */
export const ScrollReveal: React.FC<{
  className?: string;
  children: React.ReactNode;
}> = ({ className = '', children }) => {
  const { reducedMotion } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setVisible(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const scrollRoot = findScrollableAncestor(el);
    const checkViewportOverlap = () => {
      const rect = el.getBoundingClientRect();
      const rootBottom = scrollRoot
        ? scrollRoot.getBoundingClientRect().bottom
        : window.innerHeight || document.documentElement.clientHeight;
      if (rect.top <= rootBottom + 60) {
        setVisible(true);
        return true;
      }
      return false;
    };

    if (checkViewportOverlap()) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { root: scrollRoot, threshold: 0.01, rootMargin: '60px 0px' }
    );
    observer.observe(el);

    // Safety fallback so mobile cards never stay invisible if observer misses a layout shift
    const safetyTimer = window.setTimeout(() => {
      checkViewportOverlap();
    }, 1200);

    return () => {
      observer.disconnect();
      window.clearTimeout(safetyTimer);
    };
  }, [reducedMotion]);

  return (
    <div
      ref={ref}
      className={`itops-reveal ${visible ? 'is-visible' : ''} ${className}`}
    >
      {children}
    </div>
  );
};

/** Subtle desktop-only custom pointer ring (auto-disabled on touch, reduced motion, and print) */
export const DesktopCursorRing: React.FC = () => {
  const { reducedMotion } = useApp();
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reducedMotion || !canUseFinePointer()) return;
    const onMove = (e: MouseEvent) => {
      if (!ringRef.current) return;
      ringRef.current.style.transform = `translate3d(${e.clientX - 12}px, ${e.clientY - 12}px, 0)`;
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [reducedMotion]);

  if (reducedMotion) return null;
  return <div ref={ringRef} aria-hidden="true" className="itops-cursor-ring" />;
};

/** Pull to Refresh wrapper (triggers Supabase resync when pulled down at top of page) */
export const PullToRefresh: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { refreshData, isRefreshing, reducedMotion, pushToast } = useApp();
  const [pullPx, setPullPx] = useState(0);
  const startYRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const threshold = 74;

  const handleTouchStart = (e: React.TouchEvent) => {
    if (isRefreshing) return;
    const scroller = findScrollableAncestor(containerRef.current);
    if (getGlobalScrollTop(scroller) <= 2) {
      startYRef.current = e.touches[0].clientY;
    } else {
      startYRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startYRef.current === null || isRefreshing) return;
    const scroller = findScrollableAncestor(containerRef.current);
    if (getGlobalScrollTop(scroller) > 2) {
      startYRef.current = null;
      setPullPx(0);
      return;
    }
    const delta = e.touches[0].clientY - startYRef.current;
    if (delta > 12) {
      setPullPx(Math.min(110, (delta - 12) * 0.55));
    } else {
      setPullPx(0);
    }
  };

  const handleTouchCancel = () => {
    startYRef.current = null;
    setPullPx(0);
  };

  const handleTouchEnd = async () => {
    if (startYRef.current === null) return;
    startYRef.current = null;
    if (pullPx >= threshold && !isRefreshing) {
      setPullPx(54);
      try {
        await refreshData();
        pushToast('success', 'Data berhasil disinkronkan.');
      } catch {
        pushToast('error', 'Gagal menyinkronkan data.');
      } finally {
        setPullPx(0);
      }
    } else {
      setPullPx(0);
    }
  };

  const showIndicator = pullPx > 14 || isRefreshing;

  return (
    <div
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => void handleTouchEnd()}
      onTouchCancel={handleTouchCancel}
      className="relative"
    >
      {showIndicator && (
        <div
          className="itops-ptr fixed left-1/2 -translate-x-1/2 top-16 z-40 pointer-events-none"
          style={
            reducedMotion
              ? undefined
              : {
                  transform: `translate(-50%, ${Math.min(36, Math.round(pullPx * 0.45))}px)`,
                }
          }
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3.5 py-1.5 shadow-lg text-xs font-medium text-slate-700 dark:text-slate-200 backdrop-blur-xs">
            {isRefreshing ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 animate-spin" />
                <span>Menyinkronkan...</span>
              </>
            ) : pullPx >= threshold ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Lepas untuk menyegarkan</span>
              </>
            ) : (
              <>
                <ArrowDown className="w-3.5 h-3.5 text-slate-500" />
                <span>Tarik untuk menyegarkan</span>
              </>
            )}
          </div>
        </div>
      )}
      {children}
    </div>
  );
};

/** Back to Top button (reads window & wrapper scroll on desktop/mobile, positioned cleanly above FAB) */
export const BackToTopButton: React.FC = () => {
  const { reducedMotion } = useApp();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    return subscribeGlobalScroll((top) => setVisible(top > 360));
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => scrollPageToTop(reducedMotion ? 'auto' : 'smooth')}
      aria-label="Kembali ke atas"
      title="Kembali ke atas"
      className="itops-back-to-top fixed right-4 lg:right-6 bottom-[96px] lg:bottom-[88px] z-30 min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-full border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 shadow-md hover:bg-slate-100 dark:hover:bg-slate-800 hover:-translate-y-0.5 active:scale-95 transition-all backdrop-blur-xs cursor-pointer print:hidden"
    >
      <ArrowUp className="w-4 h-4" />
    </button>
  );
};

/** Shimmer Skeleton Components for Tickets, Assets, Reports, Users */
export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`itops-skeleton rounded-lg ${className}`} aria-hidden="true" />
);

export const TicketsSkeleton: React.FC = () => (
  <div className="space-y-3" aria-busy="true" aria-label="Memuat daftar tiket">
    {[0, 1, 2, 3, 4].map((i) => (
      <div
        key={i}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-3">
          <SkeletonBlock className="h-3.5 w-32" />
          <SkeletonBlock className="h-3.5 w-16" />
        </div>
        <SkeletonBlock className="h-4 w-3/4" />
        <div className="flex items-center justify-between gap-3 pt-1">
          <SkeletonBlock className="h-3 w-44" />
          <SkeletonBlock className="h-7 w-20 rounded-md" />
        </div>
      </div>
    ))}
  </div>
);

export const AssetsSkeleton: React.FC = () => (
  <div
    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
    aria-busy="true"
    aria-label="Memuat data aset"
  >
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <div
        key={i}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
      >
        <SkeletonBlock className="aspect-[16/10] w-full rounded-none" />
        <div className="p-4 space-y-2.5">
          <div className="flex justify-between">
            <SkeletonBlock className="h-3.5 w-24" />
            <SkeletonBlock className="h-3.5 w-16" />
          </div>
          <SkeletonBlock className="h-4 w-4/5" />
          <SkeletonBlock className="h-3 w-1/2" />
        </div>
      </div>
    ))}
  </div>
);

export const ReportsSkeleton: React.FC = () => (
  <div className="space-y-4" aria-busy="true" aria-label="Memuat laporan">
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2"
        >
          <SkeletonBlock className="h-3 w-20" />
          <SkeletonBlock className="h-7 w-14" />
        </div>
      ))}
    </div>
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
      <SkeletonBlock className="h-4 w-48" />
      <SkeletonBlock className="h-32 w-full" />
    </div>
  </div>
);

export const UsersSkeleton: React.FC = () => (
  <div
    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800"
    aria-busy="true"
    aria-label="Memuat daftar user"
  >
    {[0, 1, 2, 3].map((i) => (
      <div key={i} className="p-4 flex items-center justify-between gap-4">
        <div className="space-y-2 flex-1">
          <SkeletonBlock className="h-4 w-40" />
          <SkeletonBlock className="h-3 w-52" />
        </div>
        <SkeletonBlock className="h-8 w-28 rounded-lg" />
      </div>
    ))}
  </div>
);

/** Password Recovery & Forced Change Modal (triggers on recovery link or must_change_password) */
export const PasswordRecoveryModal: React.FC = () => {
  const {
    appName,
    passwordRecoveryActive,
    passwordChangeForced,
    completePasswordRecovery,
    dismissPasswordRecovery,
    logout,
  } = useApp();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isOpen = passwordRecoveryActive || passwordChangeForced;

  useEffect(() => {
    if (!isOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving && !passwordChangeForced) dismissPasswordRecovery();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [dismissPasswordRecovery, isOpen, passwordChangeForced, saving]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    setFeedback(null);
    if (newPassword.length < 6) {
      setFeedback({ type: 'err', text: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    if (newPassword === '123456') {
      setFeedback({
        type: 'err',
        text: 'Demi keamanan, pilih kata sandi baru yang berbeda dari kata sandi default.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'err', text: 'Konfirmasi kata sandi tidak cocok.' });
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const res = await completePasswordRecovery(newPassword);
      if (res.ok) {
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setFeedback({ type: 'err', text: res.message });
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Wajib Ganti Kata Sandi"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
    >
      <div className="itops-modal-enter w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>{passwordChangeForced ? 'Wajib Ganti Kata Sandi' : 'Atur Kata Sandi Baru'}</span>
          </div>
          {!passwordChangeForced && (
            <button
              type="button"
              disabled={saving}
              onClick={dismissPasswordRecovery}
              aria-label="Tutup dialog ganti kata sandi"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {passwordChangeForced
              ? 'Akun Anda menggunakan kata sandi default dari Admin IT. Demi keamanan, segera buat kata sandi baru sebelum melanjutkan.'
              : `Sesi pemulihan terverifikasi. Masukkan kata sandi baru untuk akun ${appName} Anda.`}
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Kata Sandi Baru *
            </label>
            <div className="relative">
              <input
                type={showPw ? 'text' : 'password'}
                required
                minLength={6}
                disabled={saving}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full min-h-[40px] pl-3 pr-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm disabled:opacity-60"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 disabled:opacity-40 cursor-pointer"
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Ulangi Kata Sandi Baru *
            </label>
            <input
              type={showPw ? 'text' : 'password'}
              required
              minLength={6}
              disabled={saving}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ketik ulang kata sandi baru"
              className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm disabled:opacity-60"
            />
          </div>
          {feedback && (
            <div
              role={feedback.type === 'err' ? 'alert' : 'status'}
              className={`rounded-lg border p-2.5 text-xs ${
                feedback.type === 'err'
                  ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200'
                  : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              {feedback.text}
            </div>
          )}
          <div className="flex flex-wrap justify-start gap-2.5 pt-1">
            {passwordChangeForced ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => void logout()}
                className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Keluar
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={dismissPasswordRecovery}
                className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Batal
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{saving ? 'Memproses...' : 'Simpan Kata Sandi'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
