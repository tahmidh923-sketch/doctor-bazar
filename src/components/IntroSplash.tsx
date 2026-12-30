import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';

interface IntroSplashProps {
  ready: boolean;
  marketName?: string;
}

const AUTO_ENTER_MS = 6000;

export function IntroSplash({ ready, marketName = 'ডাক্তার বাজার' }: IntroSplashProps) {
  const [timeUp, setTimeUp] = useState(false);
  const [fading, setFading] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = prefersReduced ? 1400 : AUTO_ENTER_MS;
    const timer = window.setTimeout(() => setTimeUp(true), delay);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!timeUp || !ready || fading) return;
    setFading(true);
    const timer = window.setTimeout(() => setGone(true), 600);
    return () => window.clearTimeout(timer);
  }, [timeUp, ready, fading]);

  const handleEnterNow = () => {
    if (fading) return;
    setFading(true);
    window.setTimeout(() => setGone(true), 540);
  };

  if (gone) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${marketName} স্বাগতম`}
      className={`intro-backdrop-radial fixed inset-0 z-[9999] flex min-h-dvh flex-col items-center justify-center overflow-y-auto px-5 py-4 text-center transition-opacity duration-[560ms] ease-out sm:py-6 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Subtle golden atmospheric glow centered behind the living logo arch */}
      <div
        aria-hidden="true"
        className="intro-splash-halo pointer-events-none fixed left-1/2 top-[29%] h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full"
      />

      <div className="relative z-10 flex w-full max-w-[360px] flex-col items-center sm:max-w-[500px]">
        {/* Living Arch Emblem Stage — draws from OFF to glowing ON like a motion logo */}
        <div className="intro-emblem-card flex w-full max-w-[272px] flex-col items-center rounded-[26px] border border-[#E5C166]/20 px-4 pb-4 pt-3 shadow-[0_28px_64px_-22px_rgba(0,0,0,0.82)] sm:max-w-[318px] sm:rounded-[28px] sm:px-6 sm:pb-5 sm:pt-4">
          <div className="relative flex h-[156px] w-[166px] items-center justify-center sm:h-[186px] sm:w-[198px]">
            {/* Inner emerald/gold radial bloom behind the banknotes & hands */}
            <div
              aria-hidden="true"
              className="intro-arch-inner-glow pointer-events-none absolute inset-4 rounded-full"
            />

            {/* Feathered user logo artwork — starts dark OFF and gently illuminates to full vivid color */}
            <div className="intro-logo-art-wrap relative z-10 mt-6 flex h-[126px] w-[126px] items-center justify-center sm:mt-7 sm:h-[148px] sm:w-[148px]">
              <img
                src="/dokan-bhara-512.png"
                alt={marketName}
                className="h-full w-full object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.5)]"
              />
            </div>

            {/* Precision SVG Double Pointed Islamic Arch, Comet Sweep & Twinkling Golden Stars */}
            <svg
              aria-hidden="true"
              viewBox="0 0 220 206"
              fill="none"
              className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
            >
              <defs>
                <linearGradient id="introArchGold" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#F8E29A" />
                  <stop offset="48%" stopColor="#DFB85C" />
                  <stop offset="100%" stopColor="#B8892D" />
                </linearGradient>
                <linearGradient id="introCometGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#E5C166" stopOpacity="0" />
                  <stop offset="55%" stopColor="#F5D982" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#FFF7D6" stopOpacity="1" />
                </linearGradient>
              </defs>

              {/* Outer golden arch drawing smoothly from top apex down both sides to base */}
              <path
                pathLength="100"
                d="M110 10 C82 36 28 66 28 122 L28 188 L110 188"
                stroke="url(#introArchGold)"
                strokeWidth="3.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="intro-arch-outer-left"
              />
              <path
                pathLength="100"
                d="M110 10 C138 36 192 66 192 122 L192 188 L110 188"
                stroke="url(#introArchGold)"
                strokeWidth="3.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="intro-arch-outer-right"
              />

              {/* Fine inner golden arch tracing closely inside */}
              <path
                pathLength="100"
                d="M110 21 C86 44 37 72 37 123 L37 179 L110 179"
                stroke="#E8C973"
                strokeWidth="1.45"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="intro-arch-inner-left"
              />
              <path
                pathLength="100"
                d="M110 21 C134 44 183 72 183 123 L183 179 L110 179"
                stroke="#E8C973"
                strokeWidth="1.45"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="intro-arch-inner-right"
              />

              {/* Luminous golden comet arc sweeping over the hands & banknotes */}
              <path
                pathLength="100"
                d="M52 108 C62 56 130 42 164 78"
                stroke="url(#introCometGrad)"
                strokeWidth="2.6"
                strokeLinecap="round"
                className="intro-comet-arc"
              />

              {/* Twinkling 4-point golden stars around the arch crest */}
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

          {/* Title illuminates below the drawn golden arch, matching logo-motion end frame */}
          <p className="intro-emblem-title font-display mt-1 text-[22px] font-bold tracking-wide text-[#F7F3E8] sm:mt-1.5 sm:text-[26px]">
            {marketName}
          </p>

          <div
            aria-hidden="true"
            className="intro-emblem-divider my-1.5 h-px w-36 bg-gradient-to-r from-transparent via-[#E5C166]/85 to-transparent sm:w-44"
          />

          <p className="intro-emblem-sub text-[10.5px] font-semibold tracking-[0.3em] text-[#DFB85C] uppercase sm:text-[11px]">
            Shop Rent
          </p>
          <p className="intro-emblem-sub mt-0.5 text-[10.5px] font-medium text-[#D6E5DE]/88 sm:mt-1 sm:text-[11px]">
            ভাড়া • রসিদ • আযান ও হিসাব
          </p>
        </div>

        {/* Gold Salam Greeting */}
        <h1 className="intro-stagger-1 font-display mt-3.5 text-[21px] font-bold leading-[1.3] text-[#E5C166] drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)] sm:mt-5 sm:text-[27px]">
          আসসালামু আলাইকুম ওয়া রাহমাতুল্লাহ
        </h1>

        {/* Welcome Message */}
        <p className="intro-stagger-2 mt-1.5 text-[15.5px] font-bold leading-snug text-white sm:mt-2 sm:text-[19px]">
          {marketName}{' '}
          <span className="text-[#E5C166]">Shop Rent</span>-এ
          <span className="block">আপনাকে স্বাগতম</span>
        </p>

        {/* Subtitle & Market Address */}
        <p className="intro-stagger-3 mt-1.5 max-w-[30ch] text-[12px] font-medium leading-relaxed text-[#D8E5DF]/90 sm:mt-2 sm:text-[13.5px]">
          মাসিক ভাড়া, বকেয়া, রসিদ, ও মদিনার আযান
          <span className="block text-[#D8E5DF]/78">মৃধারহাট, মুলাদী, বরিশাল</span>
        </p>

        {/* Golden Star Divider */}
        <div
          aria-hidden="true"
          className="intro-stagger-3 my-2 flex w-44 items-center justify-center gap-3 sm:my-3"
        >
          <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#E5C166]/65" />
          <span className="text-xs leading-none text-[#E5C166]">✦</span>
          <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#E5C166]/65" />
        </div>

        {/* Live Status Pill */}
        <div className="intro-stagger-4 inline-flex items-center gap-2 rounded-full border border-[#E5C166]/35 bg-[#042c23] px-3.5 py-1 text-[11.5px] font-semibold text-[#E8C973] shadow-[0_6px_18px_-8px_rgba(0,0,0,0.5)] sm:px-4 sm:py-1.5 sm:text-[12.5px]">
          <span className="h-2 w-2 rounded-full bg-[#22C55E] shadow-[0_0_8px_#22C55E]" />
          <span>ডিজিটাল হিসাব ও অফলাইন আযান — প্রস্তুত</span>
        </div>

        {/* Double-Bordered Golden Enter Button with living golden pulse */}
        <button
          type="button"
          onClick={handleEnterNow}
          className="intro-enter-pulse group mt-3 w-full max-w-[300px] rounded-full border border-[#E5C166]/75 bg-gradient-to-b from-[#E5C166] via-[#D9AF4E] to-[#C89B3B] p-[3px] transition-transform duration-200 hover:scale-[1.015] active:scale-[0.985] sm:mt-4 sm:max-w-[310px]"
        >
          <span className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[#03271f]/55 bg-transparent px-6 py-2 text-[15px] font-bold text-[#03221a] sm:min-h-[50px] sm:py-2.5 sm:text-[16.5px]">
            <span>অ্যাপে প্রবেশ করুন</span>
            <ChevronRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </span>
        </button>

        {/* Smooth Auto-Enter Golden Progress Bar */}
        <div className="intro-stagger-4 mt-2.5 h-[3px] w-full max-w-[290px] overflow-hidden rounded-full bg-white/15 sm:mt-3.5 sm:max-w-[300px]">
          <div
            className="intro-progress-fill h-full w-full rounded-full bg-gradient-to-r from-[#C89B3B] via-[#F2D584] to-[#E5C166]"
            style={{ animationDuration: `${AUTO_ENTER_MS}ms` }}
          />
        </div>

        <p className="intro-stagger-4 mt-1.5 text-[10.5px] font-medium leading-snug text-[#D6E5DE]/80 sm:mt-2 sm:text-[11.5px]">
          বাটনে চাপ দিন — অথবা কয়েক সেকেন্ড অপেক্ষা করুন, নিজে থেকেই খুলে যাবে
        </p>
      </div>
    </div>
  );
}
