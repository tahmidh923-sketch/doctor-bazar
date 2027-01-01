import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { AppLogo } from './AppLogo';

interface IntroSplashProps {
  ready: boolean;
  marketName?: string;
}

const DESKTOP_DURATION_MS = 4600;
const MOBILE_DURATION_MS = 3900;

const OUTER_ARCH_PATH =
  'M 42 224 L 42 122 C 42 74, 72 42, 110 18 C 148 42, 178 74, 178 122 L 178 224 Z';
const INNER_ARCH_PATH =
  'M 54 214 L 54 126 C 54 84, 80 56, 110 34 C 140 56, 166 84, 166 126 L 166 214 Z';

export function IntroSplash({ ready, marketName = 'ডাক্তার বাজার' }: IntroSplashProps) {
  const [dismissed, setDismissed] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [started, setStarted] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );
  const [archLengths, setArchLengths] = useState<{ outer: number; inner: number }>({
    outer: 640,
    inner: 560,
  });

  const outerPathRef = useRef<SVGPathElement | null>(null);
  const innerPathRef = useRef<SVGPathElement | null>(null);
  const readyRef = useRef(ready);
  const fadingRef = useRef(false);
  const dismissTimerRef = useRef<number | null>(null);
  readyRef.current = ready;

  const totalDurationMs = isMobileViewport ? MOBILE_DURATION_MS : DESKTOP_DURATION_MS;

  const dismissNow = () => {
    if (fadingRef.current || dismissed) return;
    fadingRef.current = true;
    setFadingOut(true);
    dismissTimerRef.current = window.setTimeout(() => setDismissed(true), 420);
  };

  useEffect(() => {
    const syncViewport = () => setIsMobileViewport(window.innerWidth < 640);
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

  // Measure real SVG path lengths once so stroke draw works identically on iOS Safari & Android WebView
  useEffect(() => {
    try {
      const outer = outerPathRef.current?.getTotalLength();
      const inner = innerPathRef.current?.getTotalLength();
      if (outer && inner && Number.isFinite(outer) && Number.isFinite(inner)) {
        setArchLengths({ outer: Math.ceil(outer), inner: Math.ceil(inner) });
      }
    } catch {
      // Fallback lengths remain valid
    }
  }, []);

  // Wait for two painted frames before starting animations so cold mobile loads never skip frame 0
  useEffect(() => {
    if (dismissed) return;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setStarted(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [dismissed]);

  // Auto-dismiss cleanly once the animation completes AND the app reports ready
  useEffect(() => {
    if (!started || dismissed) return;
    let elapsedDone = false;
    let checkId = 0;

    const timer = window.setTimeout(() => {
      elapsedDone = true;
      if (readyRef.current) {
        dismissNow();
      } else {
        checkId = window.setInterval(() => {
          if (readyRef.current && elapsedDone) {
            window.clearInterval(checkId);
            dismissNow();
          }
        }, 120);
      }
    }, totalDurationMs);

    return () => {
      window.clearTimeout(timer);
      if (checkId) window.clearInterval(checkId);
    };
  }, [started, dismissed, totalDurationMs]);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  if (dismissed) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${marketName} স্বাগতম`}
      data-testid="intro-splash"
      data-started={started ? 'true' : 'false'}
      className={`intro-safe-screen fixed inset-0 z-[120] flex flex-col items-center justify-center overflow-hidden bg-[#004A3D] px-4 text-center transition-opacity duration-[420ms] ease-out sm:px-5 ${
        fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Rich emerald depth + ambient golden light bloom visible immediately on entry */}
      <div className="intro-backdrop-radial pointer-events-none absolute inset-0" />
      <div
        aria-hidden="true"
        className={`intro-splash-halo pointer-events-none absolute top-[38%] left-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full sm:h-[560px] sm:w-[560px] ${
          started ? 'intro-halo-animate' : 'opacity-45 scale-90'
        }`}
      />

      <div className="relative flex w-full max-w-[320px] flex-col items-center sm:max-w-[340px]">
        {/* Responsive Mihrab Arch Stage (compact & sharp on small phones, grand on desktop) */}
        <div className="relative flex h-[192px] w-[176px] items-center justify-center sm:h-[240px] sm:w-[220px]">
          {/* Inner warm golden-emerald light beam behind the logo */}
          <div
            aria-hidden="true"
            className={`intro-arch-inner-glow pointer-events-none absolute top-[54%] left-1/2 h-[155px] w-[142px] -translate-x-1/2 -translate-y-1/2 rounded-full sm:h-[205px] sm:w-[186px] ${
              started ? 'intro-arch-glow-animate' : 'opacity-25 scale-90'
            }`}
          />

          {/* Subtle golden twinkling stars framing the arch */}
          <svg
            viewBox="0 0 220 240"
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="mihrabGold" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFF0B8" />
                <stop offset="48%" stopColor="#D4A64A" />
                <stop offset="100%" stopColor="#F8D980" />
              </linearGradient>
              <filter id="mihrabGoldGlow" x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="2.6" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Decorative glowing crest star at the apex */}
            <path
              d="M110 3 L112.4 8.6 L118 11 L112.4 13.4 L110 19 L107.6 13.4 L102 11 L107.6 8.6 Z"
              fill="#FDE68A"
              className={started ? 'intro-star-apex' : 'opacity-0'}
            />
            <circle
              cx="26"
              cy="86"
              r="2.4"
              fill="#FDE68A"
              className={started ? 'intro-star-side-a' : 'opacity-0'}
            />
            <circle
              cx="194"
              cy="90"
              r="2.2"
              fill="#99F6E4"
              className={started ? 'intro-star-side-b' : 'opacity-0'}
            />

            {/* Outer & Inner golden mihrab arch stroke draws (measured lengths for mobile compatibility) */}
            <path
              ref={outerPathRef}
              d={OUTER_ARCH_PATH}
              fill="none"
              stroke="url(#mihrabGold)"
              strokeWidth="3.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              filter="url(#mihrabGoldGlow)"
              className={started ? 'intro-arch-outer-draw' : ''}
              style={
                {
                  strokeDasharray: archLengths.outer,
                  strokeDashoffset: archLengths.outer,
                  '--arch-len': `${archLengths.outer}`,
                } as React.CSSProperties
              }
            />
            <path
              ref={innerPathRef}
              d={INNER_ARCH_PATH}
              fill="none"
              stroke="#F3D382"
              strokeOpacity="0.92"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={started ? 'intro-arch-inner-draw' : ''}
              style={
                {
                  strokeDasharray: archLengths.inner,
                  strokeDashoffset: archLengths.inner,
                  '--arch-len': `${archLengths.inner}`,
                } as React.CSSProperties
              }
            />
          </svg>

          <div
            className={`relative mt-7 flex flex-col items-center sm:mt-9 ${
              started ? 'intro-logo-pop' : 'opacity-0 scale-85'
            }`}
          >
            <div className="flex h-[82px] w-[82px] items-center justify-center rounded-2xl border-2 border-[#F3D382]/85 bg-[#003E33]/85 p-1.5 shadow-[0_0_28px_-4px_rgba(248,217,128,0.45),0_12px_28px_-8px_rgba(0,0,0,0.55)] sm:h-24 sm:w-24">
              <AppLogo className="h-full w-full rounded-xl" />
            </div>
          </div>
        </div>

        <div
          className={`mt-1.5 flex flex-col items-center sm:mt-2 ${
            started ? 'intro-brand-rise' : 'opacity-0 translate-y-2'
          }`}
        >
          <p className="intro-title-shimmer font-display text-[27px] font-bold leading-tight tracking-tight sm:text-[32px]">
            {marketName}
          </p>
          <p className="mt-0.5 text-[12px] font-semibold tracking-[0.18em] text-[#F3D382] uppercase sm:text-sm">
            Shop Rent
          </p>
          <div
            aria-hidden="true"
            className={`mt-2 h-[1.5px] w-24 rounded-full bg-gradient-to-r from-transparent via-[#F8D980] to-transparent sm:w-28 ${
              started ? 'intro-divider-line' : 'opacity-0 scale-x-0'
            }`}
          />
        </div>

        <div
          className={`mt-3.5 flex w-full flex-col items-center gap-2.5 sm:mt-5 sm:gap-3 ${
            started ? 'intro-greet-rise' : 'opacity-0 translate-y-2'
          }`}
        >
          <h1 className="text-[19px] font-bold text-[#FDE68A] drop-shadow-[0_0_12px_rgba(253,230,138,0.32)] sm:text-xl">
            আসসালামু আলাইকুম
          </h1>
          <p className="text-[12px] font-medium text-[#CCFBF1]/95 sm:text-xs">
            {marketName} Shop Rent-এ আপনাকে স্বাগতম
          </p>

          <button
            type="button"
            onClick={dismissNow}
            className={`mt-1 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-[#F2CF7E]/80 bg-[#D4A64A] px-5 py-2.5 text-[13.5px] font-bold text-[#05332A] shadow-md transition-transform hover:bg-[#E2B75B] active:scale-[0.98] sm:px-6 sm:text-sm ${
              started ? 'intro-enter-pulse' : ''
            }`}
          >
            <span>অ্যাপে প্রবেশ করুন</span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>

          <div className="mt-1.5 h-1.5 w-44 overflow-hidden rounded-full bg-white/15 sm:mt-2 sm:w-48">
            <div
              className={`h-full w-full origin-left rounded-full bg-gradient-to-r from-[#C8963E] via-[#F6D379] to-[#FFF0B8] ${
                started ? 'intro-progress-bar' : 'scale-x-0'
              }`}
              style={
                {
                  '--intro-total': `${totalDurationMs}ms`,
                } as React.CSSProperties
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
}
