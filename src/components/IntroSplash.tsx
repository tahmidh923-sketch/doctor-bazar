import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';

interface IntroSplashProps {
  ready: boolean;
  marketName?: string;
}

const AUTO_ENTER_MS = 5000;

export function IntroSplash({ ready, marketName = 'ডাক্তার বাজার' }: IntroSplashProps) {
  const [timeUp, setTimeUp] = useState(false);
  const [fading, setFading] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = prefersReduced ? 1200 : AUTO_ENTER_MS;
    const timer = window.setTimeout(() => setTimeUp(true), delay);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!timeUp || !ready || fading) return;
    setFading(true);
    const timer = window.setTimeout(() => setGone(true), 560);
    return () => window.clearTimeout(timer);
  }, [timeUp, ready, fading]);

  const handleEnterNow = () => {
    if (fading) return;
    setFading(true);
    window.setTimeout(() => setGone(true), 480);
  };

  if (gone) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${marketName} স্বাগতম`}
      className={`intro-backdrop-radial fixed inset-0 z-[9999] flex min-h-dvh flex-col items-center justify-center overflow-y-auto px-5 py-4 text-center transition-opacity duration-[520ms] ease-out sm:py-6 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Subtle emerald/gold glow behind the velvet logo stage */}
      <div
        aria-hidden="true"
        className="intro-splash-halo pointer-events-none fixed left-1/2 top-[30%] h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full"
      />

      <div className="relative z-10 flex w-full max-w-[360px] flex-col items-center sm:max-w-[460px]">
        {/* Borderless Velvet Emerald Stage Card matching reference video proportions */}
        <div className="intro-video-stage flex w-full max-w-[292px] flex-col items-center rounded-[22px] px-5 pb-5 pt-4 sm:max-w-[336px] sm:rounded-[24px] sm:px-6 sm:pb-6 sm:pt-5">
          {/* Double Golden Pointed Islamic Arch with silhouette-to-light logo & persistent sweeping arc */}
          <div className="relative flex h-[178px] w-[190px] items-center justify-center sm:h-[208px] sm:w-[222px]">
            <div
              aria-hidden="true"
              className="intro-arch-inner-glow pointer-events-none absolute inset-4 rounded-full"
            />

            {/* Feathered user logo artwork — turns ON from dark silhouette to crisp vivid full color */}
            <div className="intro-logo-art-wrap relative z-10 mt-7 flex h-[132px] w-[132px] items-center justify-center sm:mt-8 sm:h-[154px] sm:w-[154px]">
              <img
                src="/dokan-bhara-512.png"
                alt={marketName}
                className="h-full w-full object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.48)]"
              />
            </div>

            <svg
              aria-hidden="true"
              viewBox="0 0 220 206"
              fill="none"
              className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
            >
              <defs>
                <linearGradient id="introArchGold" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#F8E29A" />
                  <stop offset="52%" stopColor="#DFB85C" />
                  <stop offset="100%" stopColor="#C19337" />
                </linearGradient>
                <linearGradient id="introArcSweep" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#DFB85C" />
                  <stop offset="65%" stopColor="#F5D982" />
                  <stop offset="100%" stopColor="#FFF5CC" />
                </linearGradient>
              </defs>

              {/* Bold outer golden Islamic mihrab drawn clockwise: top curve → right → bottom → left */}
              <path
                pathLength="100"
                d="M110 12 C142 42 196 74 196 128 L196 186 L24 186 L24 128 C24 74 78 42 110 12 Z"
                stroke="url(#introArchGold)"
                strokeWidth="4"
                strokeLinecap="square"
                strokeLinejoin="miter"
                className="intro-arch-outer-cw"
              />

              {/* Fine inner golden Islamic arch drawn closely inside */}
              <path
                pathLength="100"
                d="M110 23 C138 50 186 79 186 128 L186 177 L34 177 L34 128 C34 79 82 50 110 23 Z"
                stroke="#E8C973"
                strokeWidth="1.5"
                strokeLinecap="square"
                strokeLinejoin="miter"
                className="intro-arch-inner-cw"
              />

              {/* Persistent golden sweeping arc curving cleanly inside the arch & staying lit */}
              <path
                pathLength="100"
                d="M60 108 C66 64 114 52 149 74"
                stroke="url(#introArcSweep)"
                strokeWidth="3.2"
                strokeLinecap="round"
                className="intro-comet-arc"
              />

              {/* Sparkling golden 4-point star centered directly at the sweeping arc tip */}
              <path
                d="M149 66.5 L151 72 L156.5 74 L151 76 L149 81.5 L147 76 L141.5 74 L147 72 Z"
                fill="#FFF1B8"
                className="intro-star-top"
              />
              {/* Subtle accent stars matching reference emblem balance */}
              <path
                d="M110 33 L111.5 37.5 L116 39 L111.5 40.5 L110 45 L108.5 40.5 L104 39 L108.5 37.5 Z"
                fill="#F5D982"
                className="intro-star-left"
              />
              <path
                d="M68 60.5 L69.1 63.7 L72.3 64.8 L69.1 65.9 L68 69.1 L66.9 65.9 L63.7 64.8 L66.9 63.7 Z"
                fill="#F5D982"
                className="intro-star-right"
              />
            </svg>
          </div>

          {/* Big brand name & small Shop Rent directly beneath the golden arch */}
          <p className="intro-emblem-title font-display mt-2.5 text-[26px] font-bold leading-tight tracking-wide text-[#F7F3E8] sm:mt-3 sm:text-[31px]">
            {marketName}
          </p>

          <div
            aria-hidden="true"
            className="intro-emblem-divider my-1.5 h-px w-36 bg-gradient-to-r from-transparent via-[#E5C166]/85 to-transparent sm:my-2 sm:w-44"
          />

          <p className="intro-emblem-sub text-[11.5px] font-semibold tracking-[0.28em] text-[#DFB85C] sm:text-[12.5px]">
            Shop Rent
          </p>
        </div>

        {/* Golden Salam */}
        <h1 className="intro-stagger-1 font-display mt-4 text-[22px] font-bold leading-snug text-[#E5C166] drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)] sm:mt-5 sm:text-[26px]">
          আসসালামু আলাইকুম
        </h1>

        {/* Welcome message */}
        <p className="intro-stagger-2 mt-1.5 text-[15.5px] font-bold leading-snug text-white sm:text-[18.5px]">
          {marketName}{' '}
          <span className="text-[#E5C166]">Shop Rent</span>-এ আপনাকে স্বাগতম
        </p>

        {/* Golden Enter Button */}
        <button
          type="button"
          onClick={handleEnterNow}
          className="intro-enter-pulse group mt-4 w-full max-w-[290px] rounded-full border border-[#E5C166]/75 bg-gradient-to-b from-[#E5C166] via-[#D9AF4E] to-[#C89B3B] p-[3px] transition-transform duration-200 hover:scale-[1.015] active:scale-[0.985] sm:mt-6 sm:max-w-[306px]"
        >
          <span className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full border border-[#03271f]/55 bg-transparent px-6 py-2 text-[15.5px] font-bold text-[#03221a] sm:min-h-[52px] sm:py-2.5 sm:text-[16.5px]">
            <span>অ্যাপে প্রবেশ করুন</span>
            <ChevronRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </span>
        </button>

        {/* Golden Progress Bar filling left → right */}
        <div
          aria-hidden="true"
          className="intro-stagger-4 mt-3.5 h-[4px] w-full max-w-[280px] overflow-hidden rounded-full bg-white/15 sm:mt-4 sm:max-w-[296px]"
        >
          <div
            className="intro-progress-fill h-full w-full rounded-full bg-gradient-to-r from-[#C89B3B] via-[#F2D584] to-[#E5C166]"
            style={{ animationDuration: `${AUTO_ENTER_MS}ms` }}
          />
        </div>
      </div>
    </div>
  );
}
