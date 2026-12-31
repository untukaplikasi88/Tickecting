import React, { useEffect, useRef, useState } from 'react';

const SPLASH_SESSION_KEY = 'itops-splash-seen';
const MIN_DISPLAY_MS = 950;
const REDUCED_MIN_DISPLAY_MS = 220;
const EXIT_DURATION_MS = 420;
const REDUCED_EXIT_MS = 120;

interface SplashScreenProps {
  /** Dynamic app name from context (defaults to "IT Ops Log"). */
  appName: string;
  /** Subtitle beneath the app title. */
  subtitle?: string;
  /** True once auth check (and role verification when logged in) is complete. */
  isReady: boolean;
  /** Skip splash completely (e.g., direct QR scan route /asset/:code). */
  skip?: boolean;
  /** Optional callback fired once splash unmounts or is skipped. */
  onDone?: () => void;
}

function readSplashSeen(): boolean {
  try {
    return window.sessionStorage.getItem(SPLASH_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function markSplashSeen(): void {
  try {
    window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
  } catch {
    // Ignore storage errors (private mode / restricted WebView)
  }
}

function prefersReducedMotionActive(): boolean {
  if (typeof window === 'undefined') return false;
  if (document.documentElement.getAttribute('data-reduced-motion') === 'true') {
    return true;
  }
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/**
 * Lightweight CSS/Tailwind Splash Screen / Launcher shown once per tab session
 * on initial app load. Automatically skipped on direct QR scan routes (/asset/:code).
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({
  appName,
  subtitle = 'Ticketing & Asset Management',
  isReady,
  skip = false,
  onDone,
}) => {
  const [phase, setPhase] = useState<'visible' | 'exiting' | 'done'>(() => {
    if (skip || typeof window === 'undefined') return 'done';
    return readSplashSeen() ? 'done' : 'visible';
  });

  const mountTimeRef = useRef<number>(Date.now());
  const exitStartedRef = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  // Immediately bypass if route switches into skip mode (/asset/:code)
  useEffect(() => {
    if (skip && phase !== 'done') {
      markSplashSeen();
      setPhase('done');
    }
  }, [skip, phase]);

  // Notify parent when finished
  useEffect(() => {
    if (phase === 'done') {
      onDoneRef.current?.();
    }
  }, [phase]);

  // Orchestrate exit as soon as auth is ready AND minimum smooth beat has elapsed
  useEffect(() => {
    if (phase !== 'visible' || !isReady || exitStartedRef.current) return;

    const reduced = prefersReducedMotionActive();
    const minMs = reduced ? REDUCED_MIN_DISPLAY_MS : MIN_DISPLAY_MS;
    const elapsed = Date.now() - mountTimeRef.current;
    const waitMs = Math.max(0, minMs - elapsed);

    const startExitTimer = window.setTimeout(() => {
      if (exitStartedRef.current) return;
      exitStartedRef.current = true;
      markSplashSeen();
      setPhase('exiting');
    }, waitMs);

    return () => {
      window.clearTimeout(startExitTimer);
    };
  }, [isReady, phase]);

  // Unmount cleanly after exit fade/zoom transition completes
  useEffect(() => {
    if (phase !== 'exiting') return;
    const exitMs = prefersReducedMotionActive() ? REDUCED_EXIT_MS : EXIT_DURATION_MS;
    const finishTimer = window.setTimeout(() => {
      setPhase('done');
    }, exitMs);
    return () => window.clearTimeout(finishTimer);
  }, [phase]);

  if (phase === 'done') return null;

  const isExiting = phase === 'exiting';
  const displayName = appName?.trim() || 'IT Ops Log';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Memuat ${displayName}`}
      aria-hidden={isExiting}
      className={`itops-splash-root fixed inset-0 z-[120] min-h-[100dvh] w-full flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-slate-950 via-[#0a1430] to-indigo-950 text-slate-50 select-none ${
        isExiting ? 'itops-splash-exit pointer-events-none' : ''
      }`}
      style={{
        paddingTop: 'max(1.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1.5rem, env(safe-area-inset-left))',
        paddingRight: 'max(1.5rem, env(safe-area-inset-right))',
      }}
    >
      {/* Subtle drifting glowing orbs / mesh gradient */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="itops-splash-orb-a absolute -top-24 -left-24 h-72 w-72 sm:h-[26rem] sm:w-[26rem] rounded-full bg-blue-600/25 blur-3xl" />
        <div className="itops-splash-orb-b absolute -bottom-28 -right-24 h-72 w-72 sm:h-[28rem] sm:w-[28rem] rounded-full bg-indigo-500/25 blur-3xl" />
        <div className="itops-splash-orb-c absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-56 w-56 sm:h-80 sm:w-80 rounded-full bg-sky-500/15 blur-3xl" />
        {/* Delicate architectural grid vignette */}
        <div className="itops-splash-grid absolute inset-0 opacity-[0.14]" />
      </div>

      {/* Centerpiece */}
      <div className="relative z-10 flex flex-col items-center text-center max-w-xs sm:max-w-sm">
        {/* Icon with pulse rings & shimmer glow */}
        <div className="relative flex items-center justify-center mb-7">
          <div
            aria-hidden="true"
            className="itops-splash-halo absolute -inset-4 rounded-[2rem] bg-gradient-to-tr from-blue-500/35 via-sky-400/25 to-indigo-500/35 blur-2xl"
          />
          <span
            aria-hidden="true"
            className="itops-splash-ring absolute h-[92px] w-[92px] sm:h-[104px] sm:w-[104px] rounded-[26px] border border-sky-400/40"
          />
          <span
            aria-hidden="true"
            className="itops-splash-ring itops-splash-ring-delay absolute h-[92px] w-[92px] sm:h-[104px] sm:w-[104px] rounded-[26px] border border-indigo-300/30"
          />
          <div className="itops-splash-logo relative h-20 w-20 sm:h-[88px] sm:w-[88px] rounded-[22px] overflow-hidden border border-white/20 bg-slate-900 shadow-[0_18px_50px_rgba(37,99,235,0.38)] ring-1 ring-inset ring-white/10">
            <img
              src="/icon.svg"
              alt=""
              width={88}
              height={88}
              decoding="sync"
              className="h-full w-full object-cover"
            />
            <span aria-hidden="true" className="itops-splash-shimmer pointer-events-none absolute inset-0" />
          </div>
        </div>

        {/* Title & Subtitle */}
        <h1 className="itops-splash-title text-[26px] sm:text-3xl font-bold text-white leading-tight">
          {displayName}
        </h1>
        <p className="itops-splash-subtitle mt-2 text-xs sm:text-[13px] font-medium tracking-wide text-slate-300/85">
          {subtitle}
        </p>

        {/* Sleek thin gradient shimmer progress bar */}
        <div
          aria-hidden="true"
          className="itops-splash-bar-wrap mt-7 w-44 sm:w-52 h-[3px] rounded-full bg-white/10 overflow-hidden"
        >
          <div
            className={`itops-splash-bar h-full rounded-full bg-gradient-to-r from-blue-500 via-sky-300 to-indigo-400 ${
              isReady ? 'itops-splash-bar-ready' : ''
            }`}
          />
        </div>
      </div>
    </div>
  );
};
