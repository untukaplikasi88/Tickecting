import React, { useEffect, useRef, useState } from 'react';

export type SplashPreset =
  | 'scale-fade'
  | 'logo-draw'
  | 'circular-reveal'
  | 'liquid-fill'
  | 'shared-element'
  | 'curtain';

/**
 * Ubah konstanta ini untuk mengganti gaya transisi SplashScreen default:
 * 'scale-fade' | 'logo-draw' | 'circular-reveal' | 'liquid-fill' | 'shared-element' | 'curtain'
 */
export const DEFAULT_SPLASH_PRESET: SplashPreset = 'liquid-fill';

const SPLASH_SESSION_KEY = 'itops-splash-seen';
const MIN_DISPLAY_MS = 980;
const REDUCED_MIN_DISPLAY_MS = 180;
const REDUCED_EXIT_MS = 160;

const EXIT_DURATION_BY_PRESET: Record<SplashPreset, number> = {
  'scale-fade': 480,
  'logo-draw': 460,
  'circular-reveal': 620,
  'liquid-fill': 560,
  'shared-element': 560,
  curtain: 540,
};

interface SplashScreenProps {
  /** Dynamic app name from context (defaults to "IT Ops Log"). */
  appName: string;
  /** Subtitle beneath the app title. */
  subtitle?: string;
  /** True once auth check (and role verification when logged in) is complete. */
  isReady: boolean;
  /** Skip splash completely (e.g., direct QR scan route /asset/:code). */
  skip?: boolean;
  /** Optional preset override (defaults to DEFAULT_SPLASH_PRESET). */
  preset?: SplashPreset;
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

/** Crisp inline SVG brand emblem matching /public/icon.svg for 60fps stroke & fill animation */
const BrandEmblemSvg: React.FC<{ drawMode?: boolean; className?: string }> = ({
  drawMode = false,
  className = 'w-11 h-11',
}) => {
  if (drawMode) {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        {/* Solid fill fades in cleanly after strokes finish drawing */}
        <g className="itops-draw-fill">
          <rect x="12" y="11" width="40" height="44" rx="6" fill="#2563EB" />
          <rect x="16" y="16" width="32" height="35" rx="3.5" fill="#0F172A" />
          <rect x="23" y="7" width="18" height="7" rx="2.5" fill="#60A5FA" />
          <rect x="21" y="23" width="22" height="3.8" rx="1.9" fill="#F8FAFC" />
          <rect x="21" y="31" width="17.5" height="3.8" rx="1.9" fill="#F8FAFC" />
          <rect x="21" y="39" width="13" height="3.8" rx="1.9" fill="#F8FAFC" />
          <circle cx="41" cy="41" r="3.2" fill="#22C55E" />
        </g>

        {/* Self-drawing blueprint strokes */}
        <rect
          x="12"
          y="11"
          width="40"
          height="44"
          rx="6"
          pathLength={100}
          stroke="#60A5FA"
          strokeWidth="2.2"
          className="itops-draw-stroke"
        />
        <rect
          x="23"
          y="7"
          width="18"
          height="7"
          rx="2.5"
          pathLength={100}
          stroke="#BAE6FD"
          strokeWidth="2"
          className="itops-draw-stroke itops-draw-stroke-delay-1"
        />
        <path
          d="M21 25H43M21 33H38.5M21 41H34"
          pathLength={100}
          stroke="#F8FAFC"
          strokeWidth="2.4"
          strokeLinecap="round"
          className="itops-draw-stroke itops-draw-stroke-delay-2"
        />
        <circle
          cx="41"
          cy="41"
          r="3.2"
          pathLength={100}
          stroke="#4ADE80"
          strokeWidth="2"
          className="itops-draw-stroke itops-draw-stroke-delay-3"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="12" y="11" width="40" height="44" rx="6" fill="#2563EB" />
      <rect x="16" y="16" width="32" height="35" rx="3.5" fill="#0F172A" />
      <rect x="23" y="7" width="18" height="7" rx="2.5" fill="#60A5FA" />
      <rect x="21" y="23" width="22" height="3.8" rx="1.9" fill="#F8FAFC" />
      <rect x="21" y="31" width="17.5" height="3.8" rx="1.9" fill="#F8FAFC" />
      <rect x="21" y="39" width="13" height="3.8" rx="1.9" fill="#F8FAFC" />
      <circle cx="41" cy="41" r="3.2" fill="#22C55E" />
    </svg>
  );
};

/**
 * Lightweight 60fps CSS/SVG/Tailwind Splash Screen / Launcher with 6 selectable
 * transition presets into Login. Shown once per tab session via sessionStorage
 * and bypassed automatically on QR scan routes (/asset/:code).
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({
  appName,
  subtitle = 'Ticketing & Asset Operations',
  isReady,
  skip = false,
  preset = DEFAULT_SPLASH_PRESET,
  onDone,
}) => {
  const [phase, setPhase] = useState<'visible' | 'exiting' | 'done'>(() => {
    if (skip || typeof window === 'undefined') return 'done';
    return readSplashSeen() ? 'done' : 'visible';
  });

  const [sharedTransform, setSharedTransform] = useState<string>('translate3d(0, 0, 0) scale(1)');
  const [sharedFade, setSharedFade] = useState<number>(1);
  const logoRef = useRef<HTMLDivElement | null>(null);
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

  // Orchestrate exit as soon as auth is ready AND minimum beat has elapsed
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

      if (preset === 'shared-element' && !reduced) {
        const sourceEl = logoRef.current;
        const targetEl = document.querySelector('[data-splash-logo-target="true"]');
        if (sourceEl && targetEl) {
          const s = sourceEl.getBoundingClientRect();
          const t = targetEl.getBoundingClientRect();
          const dx = t.left + t.width / 2 - (s.left + s.width / 2);
          const dy = t.top + t.height / 2 - (s.top + s.height / 2);
          const scale = Math.max(0.45, Math.min(1, t.width / Math.max(1, s.width)));
          setSharedTransform(`translate3d(${dx}px, ${dy}px, 0) scale(${scale})`);
          setSharedFade(0.05);
        } else {
          // Graceful upward glide when redirecting straight into authenticated workspace
          setSharedTransform('translate3d(0, -140px, 0) scale(0.58)');
          setSharedFade(0);
        }
      }

      setPhase('exiting');
    }, waitMs);

    return () => {
      window.clearTimeout(startExitTimer);
    };
  }, [isReady, phase, preset]);

  // Unmount cleanly after preset exit transition completes
  useEffect(() => {
    if (phase !== 'exiting') return;
    const exitMs = prefersReducedMotionActive()
      ? REDUCED_EXIT_MS
      : EXIT_DURATION_BY_PRESET[preset];
    const finishTimer = window.setTimeout(() => {
      setPhase('done');
    }, exitMs);
    return () => window.clearTimeout(finishTimer);
  }, [phase, preset]);

  if (phase === 'done') return null;

  const isExiting = phase === 'exiting';
  const displayName = appName?.trim() || 'IT Ops Log';

  // Choose exit animation class for full-layer presets
  const rootExitClass = (() => {
    if (!isExiting) return '';
    switch (preset) {
      case 'scale-fade':
        return 'itops-splash-exit-scale-fade pointer-events-none';
      case 'logo-draw':
        return 'itops-splash-exit-logo-draw pointer-events-none';
      case 'circular-reveal':
        return 'itops-splash-exit-circular-reveal pointer-events-none';
      case 'liquid-fill':
        return 'itops-splash-exit-liquid-fill pointer-events-none';
      case 'curtain':
        return 'itops-splash-exit-curtain pointer-events-none';
      case 'shared-element':
        return 'pointer-events-none';
      default:
        return 'itops-splash-exit pointer-events-none';
    }
  })();

  const isShared = preset === 'shared-element';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Memuat ${displayName}`}
      aria-hidden={isExiting}
      data-splash-preset={preset}
      className={`itops-splash-root fixed inset-0 z-[120] min-h-[100dvh] w-full flex flex-col items-center justify-center overflow-hidden text-slate-50 select-none ${
        isShared ? 'bg-transparent' : 'bg-gradient-to-br from-slate-950 via-[#0a1430] to-indigo-950'
      } ${rootExitClass}`}
      style={{
        paddingTop: 'max(1.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1.5rem, env(safe-area-inset-left))',
        paddingRight: 'max(1.5rem, env(safe-area-inset-right))',
      }}
    >
      {/* For shared-element preset, backdrop fades independently so the logo stays sharp while gliding */}
      {isShared && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 bg-gradient-to-br from-slate-950 via-[#0a1430] to-indigo-950 ${
            isExiting ? 'itops-splash-shared-bg-exit' : ''
          }`}
        />
      )}

      {/* Subtle ambient orbs & architectural grid */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden ${
          isShared && isExiting ? 'itops-splash-shared-bg-exit' : ''
        }`}
      >
        <div className="itops-splash-orb-a absolute -top-24 -left-24 h-72 w-72 sm:h-[26rem] sm:w-[26rem] rounded-full bg-blue-600/25 blur-3xl" />
        <div className="itops-splash-orb-b absolute -bottom-28 -right-24 h-72 w-72 sm:h-[28rem] sm:w-[28rem] rounded-full bg-indigo-500/25 blur-3xl" />
        <div className="itops-splash-orb-c absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-56 w-56 sm:h-80 sm:w-80 rounded-full bg-sky-500/15 blur-3xl" />
        <div className="itops-splash-grid absolute inset-0 opacity-[0.14]" />
      </div>

      {/* Liquid-fill curved bottom wave crest revealed during upward sweep */}
      {preset === 'liquid-fill' && isExiting && (
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          className="pointer-events-none absolute -bottom-[72px] left-0 w-full h-[74px] text-indigo-950"
        >
          <path
            d="M0,0 L1440,0 L1440,42 C1120,120 720,-18 360,72 C180,114 60,64 0,40 Z"
            fill="currentColor"
          />
        </svg>
      )}

      {/* Circular-reveal glowing accent ring synchronized with aperture opening */}
      {preset === 'circular-reveal' && isExiting && (
        <span
          aria-hidden="true"
          className="itops-circular-burst-ring pointer-events-none absolute top-1/2 left-1/2 h-24 w-24 rounded-full border-4 border-sky-400/75"
        />
      )}

      {/* Centerpiece */}
      <div className="relative z-10 flex flex-col items-center text-center max-w-xs sm:max-w-sm">
        {/* Preset-specific Emblem / Logo */}
        {preset === 'curtain' ? (
          <div className="mb-4 overflow-hidden">
            <span className="itops-curtain-line inline-flex items-center gap-2 px-3 py-1 rounded-full border border-sky-400/35 bg-sky-500/15 text-[11px] font-mono font-semibold uppercase tracking-[0.2em] text-sky-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              IT Ops
            </span>
          </div>
        ) : (
          <div className="relative flex items-center justify-center mb-6">
            <div
              aria-hidden="true"
              className={`itops-splash-halo absolute -inset-4 rounded-[2rem] bg-gradient-to-tr from-blue-500/35 via-sky-400/25 to-indigo-500/35 blur-2xl ${
                isShared && isExiting ? 'itops-splash-shared-copy-exit' : ''
              }`}
            />
            {preset !== 'liquid-fill' && (
              <>
                <span
                  aria-hidden="true"
                  className={`itops-splash-ring absolute h-[96px] w-[96px] sm:h-[106px] sm:w-[106px] rounded-[28px] border border-sky-400/40 ${
                    isShared && isExiting ? 'itops-splash-shared-copy-exit' : ''
                  }`}
                />
                <span
                  aria-hidden="true"
                  className={`itops-splash-ring itops-splash-ring-delay absolute h-[96px] w-[96px] sm:h-[106px] sm:w-[106px] rounded-[28px] border border-indigo-300/30 ${
                    isShared && isExiting ? 'itops-splash-shared-copy-exit' : ''
                  }`}
                />
              </>
            )}

            <div
              ref={logoRef}
              style={
                isShared
                  ? {
                      transform: sharedTransform,
                      opacity: sharedFade,
                    }
                  : undefined
              }
              className={`relative h-[84px] w-[84px] sm:h-[92px] sm:w-[92px] rounded-[24px] overflow-hidden border border-white/20 bg-slate-900 shadow-[0_18px_50px_rgba(37,99,235,0.42)] ring-1 ring-inset ring-white/10 flex items-center justify-center ${
                isShared ? 'itops-splash-shared-logo' : 'itops-splash-logo'
              }`}
            >
              {preset === 'liquid-fill' ? (
                <>
                  {/* Animated rising dual liquid wave layer */}
                  <div
                    aria-hidden="true"
                    className={`itops-liquid-level absolute inset-0 ${
                      isReady ? 'itops-liquid-level-ready' : ''
                    }`}
                  >
                    <svg
                      viewBox="0 0 200 24"
                      preserveAspectRatio="none"
                      className="itops-wave-a absolute -top-[10px] left-0 w-[200%] h-5 text-sky-400/70"
                    >
                      <path
                        d="M0,12 Q25,2 50,12 T100,12 T150,12 T200,12 L200,24 L0,24 Z"
                        fill="currentColor"
                      />
                    </svg>
                    <svg
                      viewBox="0 0 200 24"
                      preserveAspectRatio="none"
                      className="itops-wave-b absolute -top-[8px] left-0 w-[200%] h-5 text-blue-600"
                    >
                      <path
                        d="M0,14 Q25,22 50,14 T100,14 T150,14 T200,14 L200,24 L0,24 Z"
                        fill="currentColor"
                      />
                    </svg>
                    <div className="absolute inset-0 bg-gradient-to-t from-blue-700 via-blue-600 to-sky-400" />
                    <span
                      className="itops-liquid-bubble absolute bottom-2 left-4 w-2 h-2 rounded-full bg-white/50"
                      style={{ animationDelay: '0s' }}
                    />
                    <span
                      className="itops-liquid-bubble absolute bottom-1 left-1/2 w-1.5 h-1.5 rounded-full bg-emerald-200/70"
                      style={{ animationDelay: '0.45s' }}
                    />
                    <span
                      className="itops-liquid-bubble absolute bottom-3 right-4 w-2.5 h-2.5 rounded-full bg-white/35"
                      style={{ animationDelay: '0.8s' }}
                    />
                  </div>
                  {/* Crisp IT Ops badge centered over liquid fill */}
                  <div className="relative z-10 flex flex-col items-center justify-center leading-none">
                    <span className="text-[19px] sm:text-[21px] font-black tracking-tight text-white drop-shadow-sm">
                      IT
                    </span>
                    <span className="mt-0.5 text-[10px] font-mono font-bold uppercase tracking-[0.22em] text-sky-100/95">
                      Ops
                    </span>
                  </div>
                  <span
                    aria-hidden="true"
                    className="itops-splash-shimmer pointer-events-none absolute inset-0"
                  />
                </>
              ) : (
                <>
                  <BrandEmblemSvg drawMode={preset === 'logo-draw'} className="w-12 h-12 sm:w-14 sm:h-14" />
                  <span
                    aria-hidden="true"
                    className="itops-splash-shimmer pointer-events-none absolute inset-0"
                  />
                </>
              )}
            </div>

            {/* Subtle IT Ops accent badge for non-liquid/non-curtain presets */}
            {preset !== 'liquid-fill' && (
              <span
                className={`absolute -bottom-2.5 px-2.5 py-0.5 rounded-full border border-sky-400/40 bg-slate-950/90 text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-sky-300 shadow-sm ${
                  isShared && isExiting ? 'itops-splash-shared-copy-exit' : ''
                }`}
              >
                IT Ops
              </span>
            )}
          </div>
        )}

        {/* Title & Subtitle */}
        <div className={`overflow-hidden ${isShared && isExiting ? 'itops-splash-shared-copy-exit' : ''}`}>
          <h1
            className={`font-bold text-white leading-tight ${
              preset === 'curtain'
                ? 'itops-curtain-line text-4xl sm:text-5xl tracking-tight'
                : 'itops-splash-title text-[26px] sm:text-3xl'
            }`}
          >
            {displayName}
          </h1>
        </div>
        <div className={`overflow-hidden ${isShared && isExiting ? 'itops-splash-shared-copy-exit' : ''}`}>
          <p
            className={`mt-2 text-xs sm:text-[13px] font-medium tracking-wide text-slate-300/85 ${
              preset === 'curtain'
                ? 'itops-curtain-line itops-curtain-line-delay'
                : 'itops-splash-subtitle'
            }`}
          >
            {subtitle}
          </p>
        </div>

        {/* Sleek thin gradient shimmer progress bar */}
        <div
          aria-hidden="true"
          className={`itops-splash-bar-wrap mt-7 w-44 sm:w-52 h-[3px] rounded-full bg-white/10 overflow-hidden ${
            isShared && isExiting ? 'itops-splash-shared-copy-exit' : ''
          }`}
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
