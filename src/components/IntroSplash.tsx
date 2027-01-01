import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { AppLogo } from './AppLogo';

interface IntroSplashProps {
  ready: boolean;
  marketName?: string;
}

const DESKTOP_DURATION_MS = 6000;
const MOBILE_DURATION_MS = 5600;

const OUTER_ARCH_PATH =
  'M 16 322 L 16 148 C 16 78, 78 36, 160 10 C 242 36, 304 78, 304 148 L 304 322 Z';
const INNER_ARCH_PATH =
  'M 30 310 L 30 152 C 30 90, 86 52, 160 28 C 234 52, 290 90, 290 152 L 290 310 Z';

export function IntroSplash({ ready, marketName = 'ডাক্তার বাজার' }: IntroSplashProps) {
  const [dismissed, setDismissed] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );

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
      {/* Rich emerald depth + ambient pulsing golden bloom */}
      <div className="intro-backdrop-radial pointer-events-none absolute inset-0" />
      <div
        aria-hidden="true"
        className="intro-splash-halo intro-halo-animate pointer-events-none absolute top-[41%] left-1/2 h-[480px] w-[480px] -translate-x-1/2 -translate-y-1/2 rounded-full sm:h-[680px] sm:w-[680px]"
      />
      {/* Bright rotating golden sunburst rays behind the center logo */}
      <div
        aria-hidden="true"
        className="intro-golden-rays pointer-events-none absolute top-[41%] left-1/2 h-[430px] w-[430px] sm:h-[620px] sm:w-[620px]"
      />

      <div className="relative flex w-full max-w-[350px] flex-col items-center sm:max-w-[430px]">
        {/* Large centered Mihrab Arch + Orbiting Golden Orbs + Growing Logo Stage */}
        <div className="relative flex h-[270px] w-[256px] items-center justify-center sm:h-[354px] sm:w-[340px]">
          {/* Warm pulsing emerald-gold core glow right behind the logo */}
          <div
            aria-hidden="true"
            className="intro-arch-inner-glow intro-arch-glow-animate pointer-events-none absolute top-[55%] left-1/2 h-[228px] w-[228px] -translate-x-1/2 -translate-y-1/2 rounded-full sm:h-[304px] sm:w-[304px]"
          />

          {/* Orbiting golden ring with TWO bright glowing orbs circling the arch */}
          <div
            aria-hidden="true"
            className="intro-orbit-ring pointer-events-none absolute top-[52%] left-1/2 h-[272px] w-[272px] rounded-full sm:h-[356px] sm:w-[356px]"
          >
            <span className="intro-orbit-orb intro-orbit-orb-top" />
            <span className="intro-orbit-orb intro-orbit-orb-bottom" />
          </div>

          {/* Counter-rotating inner dashed golden halo ring */}
          <div
            aria-hidden="true"
            className="intro-orbit-ring-reverse pointer-events-none absolute top-[52%] left-1/2 h-[238px] w-[238px] rounded-full sm:h-[314px] sm:w-[314px]"
          />

          {/* Double Mihrab Arch SVG with self-drawing lines + continuous bright golden comet */}
          <svg
            viewBox="0 0 320 340"
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="mihrabGold" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFBEB" />
                <stop offset="48%" stopColor="#D4A64A" />
                <stop offset="100%" stopColor="#FDE047" />
              </linearGradient>
              <linearGradient id="mihrabComet" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#FDE047" stopOpacity="0.1" />
                <stop offset="55%" stopColor="#FEF08A" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
              </linearGradient>
            </defs>

            {/* Glowing crest star at the apex & flanking sparkles */}
            <path
              d="M160 -8 L164.5 2.5 L174 6 L164.5 9.5 L160 20 L155.5 9.5 L146 6 L155.5 2.5 Z"
              fill="#FEF08A"
              className="intro-star-apex"
            />
            <circle cx="4" cy="118" r="4" fill="#FDE68A" className="intro-star-side-a" />
            <circle cx="316" cy="124" r="3.6" fill="#99F6E4" className="intro-star-side-b" />

            {/* Soft golden underlay glow (GPU-friendly, zero blur filter lag on phones) */}
            <path
              d={OUTER_ARCH_PATH}
              pathLength={100}
              fill="none"
              stroke="#FCD34D"
              strokeOpacity="0.34"
              strokeWidth="10"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="intro-arch-outer-draw"
              strokeDasharray="100"
              strokeDashoffset="100"
            />

            {/* Main outer golden arch line drawing itself */}
            <path
              d={OUTER_ARCH_PATH}
              pathLength={100}
              fill="none"
              stroke="url(#mihrabGold)"
              strokeWidth="4.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="intro-arch-outer-draw"
              strokeDasharray="100"
              strokeDashoffset="100"
            />

            {/* Inner golden arch line drawing itself */}
            <path
              d={INNER_ARCH_PATH}
              pathLength={100}
              fill="none"
              stroke="#FDE68A"
              strokeOpacity="0.92"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="intro-arch-inner-draw"
              strokeDasharray="100"
              strokeDashoffset="100"
            />

            {/* Continuous traveling golden comet racing around the drawn outer arch */}
            <path
              d={OUTER_ARCH_PATH}
              pathLength={100}
              fill="none"
              stroke="url(#mihrabComet)"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="intro-arch-comet"
              strokeDasharray="22 78"
              strokeDashoffset="0"
            />
          </svg>

          {/* BIG centered logo: grows smoothly from small -> large, keeps breathing gently, ringed by vivid spinning gold light + bright sweeping sheen OVER the logo face */}
          <div className="intro-logo-stage relative mt-11 flex flex-col items-center sm:mt-14">
            <div className="intro-logo-bezel relative flex h-[162px] w-[162px] items-center justify-center overflow-hidden rounded-[32px] p-[5px] shadow-[0_0_54px_-2px_rgba(253,224,71,0.62),0_20px_42px_-10px_rgba(0,0,0,0.65)] sm:h-[216px] sm:w-[216px] sm:rounded-[38px]">
              {/* Bright spinning liquid-gold rim light circling the logo */}
              <div aria-hidden="true" className="intro-logo-ring-spin pointer-events-none" />

              {/* Inner emerald frame holding the large logo + moving golden sheen & shimmer overlay */}
              <div className="relative z-10 flex h-full w-full items-center justify-center overflow-hidden rounded-[27px] bg-[#003E33] p-1.5 sm:rounded-[33px]">
                <AppLogo className="h-full w-full rounded-[22px] sm:rounded-[28px]" />
                {/* Soft rotating golden aura overlaid right across the logo */}
                <div aria-hidden="true" className="intro-logo-overlay-spin pointer-events-none" />
                {/* Bright diagonal golden light beam sweeping continuously across the logo face */}
                <div aria-hidden="true" className="intro-logo-sheen pointer-events-none" />
              </div>
            </div>
          </div>
        </div>

        {/* Brand name appears CLEARLY AFTER the arch draws and logo grows big */}
        <div className="intro-brand-rise mt-2.5 flex flex-col items-center sm:mt-3.5">
          <p className="intro-title-shimmer font-display text-[31px] font-bold leading-tight tracking-tight sm:text-[38px]">
            {marketName}
          </p>
          <p className="mt-0.5 text-[12px] font-semibold tracking-[0.22em] text-[#F3D382] uppercase sm:text-sm">
            Shop Rent
          </p>
          <div
            aria-hidden="true"
            className="intro-divider-line mt-2 h-[1.5px] w-24 rounded-full bg-gradient-to-r from-transparent via-[#F8D980] to-transparent sm:w-28"
          />
        </div>

        <div className="intro-greet-rise mt-3 flex w-full flex-col items-center gap-2 sm:mt-4 sm:gap-2.5">
          <h1 className="text-[18px] font-bold text-[#FDE68A] drop-shadow-[0_0_12px_rgba(253,230,138,0.34)] sm:text-xl">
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
              style={{ animationDuration: `${totalDurationMs}ms` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
