import { useEffect, useRef, useState } from 'react';
import { AppLogo } from './AppLogo';

interface IntroSplashProps {
  ready: boolean;
  marketName?: string;
}

const DESKTOP_DURATION_MS = 4800;
const MOBILE_DURATION_MS = 4700;

// Exact silhouette of the real app logo's rounded border and Madinah/Mihrab ogee arch (0 0 100 100 space)
const LOGO_ARCH_PATH =
  'M 25.5 74.8 L 25.5 47.5 C 25.5 31.8, 38.8 23.6, 50 12.6 C 61.2 23.6, 74.5 31.8, 74.5 47.5 L 74.5 74.8 Z';

const LOGO_ARCH_LEFT_PATH =
  'M 50 74.8 L 25.5 74.8 L 25.5 47.5 C 25.5 31.8, 38.8 23.6, 50 12.6';

const LOGO_ARCH_RIGHT_PATH =
  'M 50 74.8 L 74.5 74.8 L 74.5 47.5 C 74.5 31.8, 61.2 23.6, 50 12.6';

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
    dismissTimerRef.current = window.setTimeout(() => setDismissed(true), 460);
  };

  useEffect(() => {
    const syncViewport = () => setIsMobileViewport(window.innerWidth < 640);
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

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
      aria-label={marketName}
      data-testid="intro-splash"
      data-started="true"
      onClick={dismissNow}
      className={`intro-safe-screen fixed inset-0 z-[120] flex cursor-pointer items-center justify-center overflow-hidden bg-[#002821] px-4 transition-opacity duration-[460ms] ease-out ${
        fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Calm, deep emerald ambient canvas */}
      <div aria-hidden="true" className="intro-l4-canvas pointer-events-none absolute inset-0" />
      <div aria-hidden="true" className="intro-l4-aura pointer-events-none" />

      {/* Centered Logo Stage — ZERO visible text, pure 4-stage Google-smooth reveal */}
      <div className="intro-l4-stage relative h-[216px] w-[216px] sm:h-[268px] sm:w-[268px]">
        <svg
          viewBox="0 0 100 100"
          className="h-full w-full overflow-visible"
          role="img"
          aria-label={`${marketName} লোগো`}
        >
          <defs>
            <clipPath id="introL4SquircleClip">
              <rect x="0.8" y="0.8" width="98.4" height="98.4" rx="23.5" ry="23.5" />
            </clipPath>

            <radialGradient id="introL4BgGrad" cx="50%" cy="46%" r="64%">
              <stop offset="0%" stopColor="#00735D" />
              <stop offset="52%" stopColor="#005242" />
              <stop offset="100%" stopColor="#00352B" />
            </radialGradient>

            <radialGradient id="introL4InnerSpot" cx="50%" cy="52%" r="36%">
              <stop offset="0%" stopColor="#0D8C70" stopOpacity="0.62" />
              <stop offset="70%" stopColor="#006652" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#004D3E" stopOpacity="0" />
            </radialGradient>

            <linearGradient id="introL4RimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#D1FAE5" stopOpacity="0.92" />
              <stop offset="48%" stopColor="#34D399" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#FDE68A" stopOpacity="0.82" />
            </linearGradient>

            <linearGradient id="introL4GoldStroke" x1="15%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="#FFFBEB" />
              <stop offset="38%" stopColor="#F7D57E" />
              <stop offset="76%" stopColor="#D4A143" />
              <stop offset="100%" stopColor="#FDE68A" />
            </linearGradient>

            <linearGradient id="introL4Skin" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFE4D8" />
              <stop offset="100%" stopColor="#F7C3B0" />
            </linearGradient>

            <linearGradient id="introL4CashTop" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#8AD66E" />
              <stop offset="100%" stopColor="#4F9F46" />
            </linearGradient>

            <linearGradient id="introL4SleeveLeft" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#067355" />
              <stop offset="100%" stopColor="#024232" />
            </linearGradient>

            <linearGradient id="introL4SleeveRight" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#DCE6EE" />
            </linearGradient>

            <linearGradient id="introL4GoldCuff" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFF3B8" />
              <stop offset="50%" stopColor="#D9A441" />
              <stop offset="100%" stopColor="#A6741D" />
            </linearGradient>
          </defs>

          {/* STAGE 1: Rounded shape outline softly turns & draws ON */}
          <rect
            x="1.2"
            y="1.2"
            width="97.6"
            height="97.6"
            rx="23.2"
            ry="23.2"
            fill="#00231C"
            stroke="none"
            className="intro-l4-shell-base"
          />

          {/* Clipped interior for Stage 2, Stage 3, and Stage 4 */}
          <g clipPath="url(#introL4SquircleClip)">
            {/* STAGE 2: Rich emerald-teal color blooms smoothly outward from center */}
            <g className="intro-l4-color-bloom">
              <circle cx="50" cy="50" r="72" fill="url(#introL4BgGrad)" />
              <circle cx="50" cy="51" r="29" fill="url(#introL4InnerSpot)" />
            </g>

            {/* STAGE 3: Golden Madinah / Mihrab dome arch draws smoothly from apex downward */}
            <g className="intro-l4-arch-group">
              {/* Soft golden underglow */}
              <path
                d={LOGO_ARCH_PATH}
                pathLength={100}
                fill="none"
                stroke="#FDE047"
                strokeOpacity="0.24"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="100"
                className="intro-l4-arch-glow"
              />
              {/* Left symmetrical half drawing from bottom-up / apex-out */}
              <path
                d={LOGO_ARCH_LEFT_PATH}
                pathLength={100}
                fill="none"
                stroke="url(#introL4GoldStroke)"
                strokeWidth="1.15"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="100"
                className="intro-l4-arch-draw"
              />
              {/* Right symmetrical half drawing smoothly together */}
              <path
                d={LOGO_ARCH_RIGHT_PATH}
                pathLength={100}
                fill="none"
                stroke="url(#introL4GoldStroke)"
                strokeWidth="1.15"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="100"
                className="intro-l4-arch-draw"
              />
              {/* Apex crest star & flanking sparkles */}
              <path
                d="M 50 15.8 L 50.6 18 L 52.8 18.6 L 50.6 19.2 L 50 21.4 L 49.4 19.2 L 47.2 18.6 L 49.4 18 Z"
                fill="#FEF08A"
                className="intro-l4-star intro-l4-star-1"
              />
              <path
                d="M 36.8 27.6 L 37.15 28.7 L 38.25 29.05 L 37.15 29.4 L 36.8 30.5 L 36.45 29.4 L 35.35 29.05 L 36.45 28.7 Z"
                fill="#FDE68A"
                className="intro-l4-star intro-l4-star-2"
              />
              <path
                d="M 68.4 68.2 L 68.85 69.5 L 70.15 69.9 L 68.85 70.3 L 68.4 71.6 L 67.95 70.3 L 66.65 69.9 L 67.95 69.5 Z"
                fill="#FDE68A"
                className="intro-l4-star intro-l4-star-3"
              />
            </g>

            {/* STAGE 4A: Left receiving hand glides smoothly in from the left */}
            <g className="intro-l4-hand-left">
              {/* Emerald sleeve */}
              <path
                d="M 11.8 66.5 C 14.5 62.4, 18.4 59.8, 21.2 57.6 L 30.6 70.6 L 21.6 78.8 C 16 76.2, 12.2 72.5, 11.8 66.5 Z"
                fill="url(#introL4SleeveLeft)"
                stroke="#112A32"
                strokeWidth="0.95"
                strokeLinejoin="round"
              />
              {/* Crisp white inner cuff edge */}
              <path
                d="M 20.8 57.8 L 30.3 70.6 L 28.4 72.1 L 19.2 59.2 Z"
                fill="#F8FAFC"
                stroke="#112A32"
                strokeWidth="0.85"
                strokeLinejoin="round"
              />
              {/* Receiving palm & fingers */}
              <path
                d="M 22 61.2 C 25.2 56, 28.6 53.2, 33.4 53.4 C 37.5 53.6, 40.6 55.6, 41.2 57.4 C 42.6 55.8, 45.2 56.2, 47.2 57.4 C 48.8 56.2, 51.4 57.4, 53 59.6 C 53.2 61.8, 49.4 64.5, 44.5 66.2 C 38.8 68.1, 33.8 66.6, 31 65.5 L 27.6 69.2 Z"
                fill="url(#introL4Skin)"
                stroke="#112A32"
                strokeWidth="0.95"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Palm & finger contour lines */}
              <path
                d="M 32.5 57.8 C 36.4 58.2, 40.8 59.4, 44.6 59.8 M 38.2 63.4 C 42.6 64.2, 46.8 63.2, 49.8 61.2"
                fill="none"
                stroke="#112A32"
                strokeWidth="0.7"
                strokeLinecap="round"
                opacity="0.8"
              />
            </g>

            {/* STAGE 4B: Right giving hand + green cash stack glides smoothly in from the right */}
            <g className="intro-l4-hand-right">
              {/* Green Taka banknote stack */}
              <path
                d="M 36.2 44.6 L 51.2 45.2 L 58.5 51.4 L 51.5 51.6 L 44.2 46.8 L 36.2 45.9 Z"
                fill="#1E6B38"
                stroke="#112A32"
                strokeWidth="0.85"
                strokeLinejoin="round"
              />
              <path
                d="M 36.2 42.5 L 51.2 42.2 L 60.2 47.2 L 52.2 49.8 L 43.8 44.9 L 36.2 44.2 Z"
                fill="#449940"
                stroke="#112A32"
                strokeWidth="0.85"
                strokeLinejoin="round"
              />
              <path
                d="M 36.2 40 C 42.2 39.2, 47.4 38, 51.4 38.4 L 60.6 43.6 L 52.5 47.6 C 46.8 43.5, 41.8 42.4, 36.2 42 Z"
                fill="url(#introL4CashTop)"
                stroke="#112A32"
                strokeWidth="0.9"
                strokeLinejoin="round"
              />
              <ellipse cx="49.2" cy="42.1" rx="3.4" ry="1.9" fill="#9EE580" opacity="0.55" />

              {/* Giving hand */}
              <path
                d="M 73.5 45.5 C 68.5 41.2, 62.5 39.4, 57.2 41.5 C 53.6 43, 53.2 45.8, 56.2 46.6 C 58.5 47.2, 61.5 46, 63.6 47.2 C 63.4 48.8, 60.8 50, 56.8 50.6 C 53.4 51.2, 53.2 54.4, 56.6 55.2 C 54.2 56.2, 54.6 59.5, 58.6 60.2 C 63 61, 69 60.4, 73.4 58.8 Z"
                fill="url(#introL4Skin)"
                stroke="#112A32"
                strokeWidth="0.95"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Knuckle shadow details */}
              <path
                d="M 55.4 53.1 C 58.2 53.3, 60.8 52.8, 62.4 51.9 M 56.8 57.4 C 59.8 57.8, 62.4 57.2, 64 56"
                fill="none"
                stroke="#112A32"
                strokeWidth="0.7"
                strokeLinecap="round"
                opacity="0.82"
              />
              {/* Gold cuff trim */}
              <path
                d="M 72.4 44.8 L 76.2 44.8 L 74.8 61.1 L 71 60.4 Z"
                fill="url(#introL4GoldCuff)"
                stroke="#112A32"
                strokeWidth="0.85"
                strokeLinejoin="round"
              />
              {/* White sleeve */}
              <path
                d="M 76.2 45.2 L 88.2 46.4 L 87.2 63.2 L 74.8 61.2 Z"
                fill="url(#introL4SleeveRight)"
                stroke="#112A32"
                strokeWidth="0.95"
                strokeLinejoin="round"
              />
            </g>
          </g>

          {/* STAGE 1 stroke outline sitting cleanly on top so the rounded shape draws smoothly */}
          <rect
            x="1.2"
            y="1.2"
            width="97.6"
            height="97.6"
            rx="23.2"
            ry="23.2"
            pathLength={100}
            fill="none"
            stroke="url(#introL4RimGrad)"
            strokeWidth="1.45"
            strokeLinecap="round"
            strokeDasharray="100"
            className="intro-l4-shell-draw"
          />
        </svg>

        {/* Seamless crossfade into the REAL pixel-exact /app-logo.jpg right as hands meet */}
        <div className="intro-l4-final-logo pointer-events-none absolute inset-0 overflow-hidden rounded-[23.5%]">
          <AppLogo className="h-full w-full rounded-[23.5%] ring-0" />
          {/* Gentle diagonal golden light sweep across the finished logo */}
          <div aria-hidden="true" className="intro-l4-sheen" />
        </div>
      </div>
    </div>
  );
}
