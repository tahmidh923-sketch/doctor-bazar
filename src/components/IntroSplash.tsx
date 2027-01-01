import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { AppLogo } from './AppLogo';

interface IntroSplashProps {
  ready: boolean;
  marketName?: string;
}

const DESKTOP_DURATION_MS = 5200;
const MOBILE_DURATION_MS = 4600;

const OUTER_ARCH_PATH =
  'M 22 318 L 22 152 C 22 86, 80 42, 160 12 C 240 42, 298 86, 298 152 L 298 318 Z';
const INNER_ARCH_PATH =
  'M 38 304 L 38 156 C 38 97, 89 58, 160 32 C 231 58, 282 97, 282 156 L 282 304 Z';

export function IntroSplash({ ready, marketName = 'ডাক্তার বাজার' }: IntroSplashProps) {
  const [dismissed, setDismissed] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );
  const [archLengths, setArchLengths] = useState<{ outer: number; inner: number }>({
    outer: 1020,
    inner: 900,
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

  // Measure real SVG path lengths so the arch draw completes accurately on every browser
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

  // Auto-dismiss cleanly once the animation completes AND the app reports ready
  useEffect(() => {
    if (dismissed) return;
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
  }, [dismissed, totalDurationMs]);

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
      data-started="true"
      className={`intro-safe-screen fixed inset-0 z-[120] flex flex-col items-center justify-center overflow-hidden bg-[#004A3D] px-4 text-center transition-opacity duration-[420ms] ease-out sm:px-5 ${
        fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Rich emerald depth + ambient golden bloom */}
      <div className="intro-backdrop-radial pointer-events-none absolute inset-0" />
      <div
        aria-hidden="true"
        className="intro-splash-halo intro-halo-animate pointer-events-none absolute top-[40%] left-1/2 h-[440px] w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full sm:h-[640px] sm:w-[640px]"
      />
      {/* Rotating soft golden rays behind the center logo */}
      <div
        aria-hidden="true"
        className="intro-golden-rays pointer-events-none absolute top-[40%] left-1/2 h-[400px] w-[400px] sm:h-[580px] sm:w-[580px]"
      />

      <div className="relative flex w-full max-w-[340px] flex-col items-center sm:max-w-[400px]">
        {/* Large centered Mihrab Arch + Rotating Golden Light + Growing Logo Stage */}
        <div className="relative flex h-[252px] w-[240px] items-center justify-center sm:h-[312px] sm:w-[298px]">
          {/* Warm pulsing emerald-gold core glow right behind the logo */}
          <div
            aria-hidden="true"
            className="intro-arch-inner-glow intro-arch-glow-animate pointer-events-none absolute top-[57%] left-1/2 h-[214px] w-[214px] -translate-x-1/2 -translate-y-1/2 rounded-full sm:h-[268px] sm:w-[268px]"
          />

          {/* Orbiting dashed golden halo ring framing the outer arch */}
          <div
            aria-hidden="true"
            className="intro-orbit-ring pointer-events-none absolute top-[54%] left-1/2 h-[260px] w-[260px] rounded-full sm:h-[324px] sm:w-[324px]"
          />

          {/* Double Mihrab Arch SVG with self-drawing lines + looping golden light comet */}
          <svg
            viewBox="0 0 320 336"
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="mihrabGold" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFF5C4" />
                <stop offset="48%" stopColor="#D4A64A" />
                <stop offset="100%" stopColor="#F8D980" />
              </linearGradient>
              <linearGradient id="mihrabComet" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.18" />
                <stop offset="60%" stopColor="#FFF7D6" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
              </linearGradient>
            </defs>

            {/* Decorative glowing crest star at the apex & flanking sparkles */}
            <path
              d="M160 -6 L163.8 2.8 L172 6 L163.8 9.2 L160 18 L156.2 9.2 L148 6 L156.2 2.8 Z"
              fill="#FDE68A"
              className="intro-star-apex"
            />
            <circle cx="8" cy="122" r="3.6" fill="#FDE68A" className="intro-star-side-a" />
            <circle cx="312" cy="128" r="3.2" fill="#99F6E4" className="intro-star-side-b" />

            {/* Soft golden underlay glow (GPU-friendly, no heavy SVG blur filter on phones) */}
            <path
              d={OUTER_ARCH_PATH}
              fill="none"
              stroke="#F8D980"
              strokeOpacity="0.28"
              strokeWidth="8.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="intro-arch-outer-draw"
              style={{
                strokeDasharray: archLengths.outer,
                strokeDashoffset: archLengths.outer,
              }}
            />

            {/* Main outer golden arch line drawing itself */}
            <path
              ref={outerPathRef}
              d={OUTER_ARCH_PATH}
              fill="none"
              stroke="url(#mihrabGold)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="intro-arch-outer-draw"
              style={{
                strokeDasharray: archLengths.outer,
                strokeDashoffset: archLengths.outer,
              }}
            />

            {/* Inner golden arch line drawing itself */}
            <path
              ref={innerPathRef}
              d={INNER_ARCH_PATH}
              fill="none"
              stroke="#F3D382"
              strokeOpacity="0.9"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="intro-arch-inner-draw"
              style={{
                strokeDasharray: archLengths.inner,
                strokeDashoffset: archLengths.inner,
              }}
            />

            {/* Continuous traveling golden light comet racing around the drawn arch */}
            <path
              d={OUTER_ARCH_PATH}
              pathLength={100}
              fill="none"
              stroke="url(#mihrabComet)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="intro-arch-comet"
              style={{
                strokeDasharray: '18 82',
                strokeDashoffset: 0,
              }}
            />
          </svg>

          {/* Large centered logo: gradually grows in, keeps breathing gently, ringed by spinning gold light + diagonal sheen */}
          <div className="intro-logo-stage relative mt-10 flex flex-col items-center sm:mt-12">
            <div className="intro-logo-bezel relative flex h-[142px] w-[142px] items-center justify-center overflow-hidden rounded-[28px] p-[3.5px] shadow-[0_0_44px_-4px_rgba(248,217,128,0.52),0_18px_36px_-10px_rgba(0,0,0,0.62)] sm:h-[178px] sm:w-[178px] sm:rounded-[32px]">
              {/* Spinning liquid-gold rim light */}
              <div aria-hidden="true" className="intro-logo-ring-spin pointer-events-none" />

              {/* Crisp emerald inner frame holding the large logo + sweeping sheen */}
              <div className="relative z-10 flex h-full w-full items-center justify-center overflow-hidden rounded-[26.5px] bg-[#003E33] p-1.5 sm:rounded-[30.5px]">
                <AppLogo className="h-full w-full rounded-[22px] sm:rounded-[25px]" />
                {/* Diagonal golden light beam sweeping continuously over the logo face */}
                <div aria-hidden="true" className="intro-logo-sheen pointer-events-none" />
              </div>
            </div>
          </div>
        </div>

        {/* Brand name appears AFTER the arch draws and logo grows in */}
        <div className="intro-brand-rise mt-2 flex flex-col items-center sm:mt-3">
          <p className="intro-title-shimmer font-display text-[30px] font-bold leading-tight tracking-tight sm:text-[36px]">
            {marketName}
          </p>
          <p className="mt-0.5 text-[12px] font-semibold tracking-[0.2em] text-[#F3D382] uppercase sm:text-sm">
            Shop Rent
          </p>
          <div
            aria-hidden="true"
            className="intro-divider-line mt-2 h-[1.5px] w-24 rounded-full bg-gradient-to-r from-transparent via-[#F8D980] to-transparent sm:w-28"
          />
        </div>

        <div className="intro-greet-rise mt-3 flex w-full flex-col items-center gap-2 sm:mt-4 sm:gap-2.5">
          <h1 className="text-[18px] font-bold text-[#FDE68A] drop-shadow-[0_0_12px_rgba(253,230,138,0.32)] sm:text-xl">
            আসসালামু আলাইকুম
          </h1>
          <p className="text-[12px] font-medium text-[#CCFBF1]/95 sm:text-xs">
            {marketName} Shop Rent-এ আপনাকে স্বাগতম
          </p>

          <button
            type="button"
            onClick={dismissNow}
            className="intro-enter-pulse mt-1 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-[#F2CF7E]/80 bg-[#D4A64A] px-5 py-2.5 text-[13.5px] font-bold text-[#05332A] shadow-md transition-transform hover:bg-[#E2B75B] active:scale-[0.98] sm:px-6 sm:text-sm"
          >
            <span>অ্যাপে প্রবেশ করুন</span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>

          <div className="mt-1 h-1.5 w-44 overflow-hidden rounded-full bg-white/15 sm:mt-1.5 sm:w-48">
            <div
              className="intro-progress-bar h-full w-full origin-left rounded-full bg-gradient-to-r from-[#C8963E] via-[#F6D379] to-[#FFF0B8]"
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
