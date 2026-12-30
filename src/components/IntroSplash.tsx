import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';

interface IntroSplashProps {
  ready: boolean;
  marketName?: string;
}

const AUTO_ENTER_MS = 4800;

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
      {/* Subtle golden glow centered behind the Islamic mihrab arch */}
      <div
        aria-hidden="true"
        className="intro-splash-halo pointer-events-none fixed left-1/2 top-[30%] h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full"
      />

      <div className="relative z-10 flex w-full max-w-[360px] flex-col items-center sm:max-w-[460px]">
        {/* Clockwise Islamic Mihrab Arch Stage */}
        <div className="relative flex h-[194px] w-[206px] items-center justify-center sm:h-[222px] sm:w-[236px]">
          {/* Soft inner emerald/gold bloom behind the logo once arch closes */}
          <div
            aria-hidden="true"
            className="intro-arch-inner-glow pointer-events-none absolute inset-4 rounded-full"
          />

          {/* Feathered logo artwork — blooms gently inside after the arch is drawn */}
          <div className="intro-logo-art-wrap relative z-10 mt-6 flex h-[142px] w-[142px] items-center justify-center sm:mt-7 sm:h-[164px] sm:w-[164px]">
            <img
              src="/dokan-bhara-512.png"
              alt={marketName}
              className="h-full w-full object-contain drop-shadow-[0_12px_26px_rgba(0,0,0,0.5)]"
            />
          </div>

          {/* Single continuous clockwise golden mihrab path: top curve → right → bottom → left */}
          <svg
            aria-hidden="true"
            viewBox="0 0 220 206"
            fill="none"
            className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
          >
            <defs>
              <linearGradient id="introArchGold" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#F8E29A" />
                <stop offset="50%" stopColor="#DFB85C" />
                <stop offset="100%" stopColor="#B8892D" />
              </linearGradient>
              <linearGradient id="introCometGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#E5C166" stopOpacity="0" />
                <stop offset="55%" stopColor="#F5D982" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#FFF7D6" stopOpacity="1" />
              </linearGradient>
            </defs>

            {/* Outer bold golden Islamic mihrab drawn clockwise */}
            <path
              pathLength="100"
              d="M64 46 C84 26 98 16 110 10 C138 36 192 66 192 122 L192 188 L28 188 L28 122 C28 92 43 66 64 46 Z"
              stroke="url(#introArchGold)"
              strokeWidth="3.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="intro-arch-outer-cw"
            />

            {/* Fine inner golden mihrab tracing clockwise right inside */}
            <path
              pathLength="100"
              d="M68 51 C86 33 99 25 110 21 C134 44 183 72 183 123 L183 179 L37 179 L37 123 C37 95 50 70 68 51 Z"
              stroke="#E8C973"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="intro-arch-inner-cw"
            />

            {/* Luminous golden light sweep gliding across the top of the emblem */}
            <path
              pathLength="100"
              d="M52 108 C62 56 130 42 164 78"
              stroke="url(#introCometGrad)"
              strokeWidth="2.5"
              strokeLinecap="round"
              className="intro-comet-arc"
            />

            {/* Subtle twinkling golden 4-point stars */}
            <path
              d="M110 29 L111.7 34.3 L117 36 L111.7 37.7 L110 43 L108.3 37.7 L103 36 L108.3 34.3 Z"
              fill="#FDE8A2"
              className="intro-star-top"
            />
            <path
              d="M66 56 L67.1 59.4 L70.5 60.5 L67.1 61.6 L66 65 L64.9 61.6 L61.5 60.5 L64.9 59.4 Z"
              fill="#F5D982"
              className="intro-star-left"
            />
            <path
              d="M158 164 L159 166.9 L161.9 167.9 L159 168.9 L158 171.8 L157 168.9 L154.1 167.9 L157 166.9 Z"
              fill="#F5D982"
              className="intro-star-right"
            />
          </svg>
        </div>

        {/* Brand name large + Shop Rent small */}
        <p className="intro-emblem-title font-display mt-3 text-[29px] font-bold leading-tight tracking-wide text-[#F7F3E8] sm:mt-4 sm:text-[34px]">
          {marketName}
        </p>

        <div
          aria-hidden="true"
          className="intro-emblem-divider my-1.5 h-px w-36 bg-gradient-to-r from-transparent via-[#E5C166]/85 to-transparent sm:my-2 sm:w-44"
        />

        <p className="intro-emblem-sub text-[12px] font-semibold tracking-[0.28em] text-[#DFB85C] sm:text-[13px]">
          Shop Rent
        </p>

        {/* Golden Salam */}
        <h1 className="intro-stagger-1 font-display mt-5 text-[23px] font-bold leading-snug text-[#E5C166] drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)] sm:mt-6 sm:text-[27px]">
          আসসালামু আলাইকুম
        </h1>

        {/* Welcome line */}
        <p className="intro-stagger-2 mt-1.5 text-[16px] font-bold leading-snug text-white sm:text-[18.5px]">
          {marketName}{' '}
          <span className="text-[#E5C166]">Shop Rent</span>-এ আপনাকে স্বাগতম
        </p>

        {/* Golden Enter Button */}
        <button
          type="button"
          onClick={handleEnterNow}
          className="intro-enter-pulse group mt-6 w-full max-w-[290px] rounded-full border border-[#E5C166]/75 bg-gradient-to-b from-[#E5C166] via-[#D9AF4E] to-[#C89B3B] p-[3px] transition-transform duration-200 hover:scale-[1.015] active:scale-[0.985] sm:mt-7 sm:max-w-[306px]"
        >
          <span className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full border border-[#03271f]/55 bg-transparent px-6 py-2 text-[15.5px] font-bold text-[#03221a] sm:min-h-[52px] sm:py-2.5 sm:text-[16.5px]">
            <span>অ্যাপে প্রবেশ করুন</span>
            <ChevronRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </span>
        </button>

        {/* Golden Progress Bar filling left → right */}
        <div
          aria-hidden="true"
          className="intro-stagger-4 mt-4 h-[4px] w-full max-w-[280px] overflow-hidden rounded-full bg-white/15 sm:mt-5 sm:max-w-[296px]"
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
