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
    const timer = window.setTimeout(() => setGone(true), 580);
    return () => window.clearTimeout(timer);
  }, [timeUp, ready, fading]);

  const handleEnterNow = () => {
    if (fading) return;
    setFading(true);
    window.setTimeout(() => setGone(true), 520);
  };

  if (gone) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${marketName} স্বাগতম`}
      className={`fixed inset-0 z-[9999] flex min-h-dvh flex-col items-center justify-center overflow-y-auto bg-[#03271f] bg-gradient-to-b from-[#074134] via-[#03271f] to-[#021914] px-5 py-4 text-center transition-opacity duration-[560ms] ease-out sm:py-6 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Subtle golden atmospheric glow behind emblem card */}
      <div
        aria-hidden="true"
        className="intro-splash-halo pointer-events-none fixed left-1/2 top-[30%] h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full"
      />

      <div className="relative z-10 flex w-full max-w-[360px] flex-col items-center sm:max-w-[480px]">
        {/* Emblem Card — gently wakes up from OFF to glowing ON */}
        <div className="intro-emblem-card flex w-full max-w-[260px] flex-col items-center rounded-[26px] border border-[#E5C166]/25 bg-gradient-to-b from-[#063a2f] to-[#022019] px-5 pb-4 pt-4 shadow-[0_26px_60px_-20px_rgba(0,0,0,0.75)] sm:max-w-[310px] sm:rounded-[28px] sm:px-7 sm:pb-6 sm:pt-6">
          <img
            src="/dokan-bhara-512.png"
            alt={marketName}
            className="intro-splash-logo h-20 w-20 rounded-[24%] object-contain shadow-[0_14px_34px_-10px_rgba(0,0,0,0.65)] sm:h-28 sm:w-28"
          />

          <p className="font-display mt-2.5 text-[21px] font-bold tracking-wide text-[#F7F3E8] sm:mt-3.5 sm:text-[26px]">
            {marketName}
          </p>

          <div
            aria-hidden="true"
            className="my-1.5 h-px w-32 bg-gradient-to-r from-transparent via-[#E5C166]/80 to-transparent sm:my-2 sm:w-36"
          />

          <p className="text-[10.5px] font-semibold tracking-[0.28em] text-[#DFB85C] uppercase sm:text-[11px]">
            Shop Rent
          </p>
          <p className="mt-1 text-[10.5px] font-medium text-[#D6E5DE]/85 sm:mt-1.5 sm:text-[11px]">
            ভাড়া • রসিদ • আযান ও হিসাব
          </p>
        </div>

        {/* Gold Salam Greeting */}
        <h1 className="intro-stagger-1 font-display mt-4 text-[21px] font-bold leading-[1.3] text-[#E5C166] drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)] sm:mt-6 sm:text-[27px]">
          আসসালামু আলাইকুম ওয়া রাহমাতুল্লাহ
        </h1>

        {/* Welcome Message */}
        <p className="intro-stagger-2 mt-2 text-[16px] font-bold leading-snug text-white sm:mt-2.5 sm:text-[19px]">
          {marketName}{' '}
          <span className="text-[#E5C166]">Shop Rent</span>-এ
          <span className="block">আপনাকে স্বাগতম</span>
        </p>

        {/* Subtitle & Market Address */}
        <p className="intro-stagger-3 mt-1.5 max-w-[30ch] text-[12px] font-medium leading-relaxed text-[#D8E5DF]/90 sm:mt-2 sm:text-[13.5px]">
          মাসিক ভাড়া, বকেয়া, রসিদ ও মদিনার আযান
          <span className="block text-[#D8E5DF]/78">মৃধারহাট, মুলাদী, বরিশাল</span>
        </p>

        {/* Golden Star Divider */}
        <div
          aria-hidden="true"
          className="intro-stagger-3 my-2.5 flex w-44 items-center justify-center gap-3 sm:my-4"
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

        {/* Double-Bordered Golden Enter Button */}
        <button
          type="button"
          onClick={handleEnterNow}
          className="intro-stagger-4 group mt-3.5 w-full max-w-[300px] rounded-full border border-[#E5C166]/75 bg-gradient-to-b from-[#E5C166] via-[#D9AF4E] to-[#C89B3B] p-[3px] shadow-[0_14px_34px_-12px_rgba(229,193,102,0.55)] transition-transform duration-200 hover:scale-[1.015] active:scale-[0.985] sm:mt-5 sm:max-w-[310px]"
        >
          <span className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[#03271f]/55 bg-transparent px-6 py-2 text-[15px] font-bold text-[#03221a] sm:min-h-[52px] sm:py-2.5 sm:text-[16.5px]">
            <span>অ্যাপে প্রবেশ করুন</span>
            <ChevronRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </span>
        </button>

        {/* Smooth Auto-Enter Golden Progress Bar */}
        <div className="intro-stagger-4 mt-3 h-[3px] w-full max-w-[290px] overflow-hidden rounded-full bg-white/15 sm:mt-4 sm:max-w-[300px]">
          <div
            className="intro-progress-fill h-full w-full rounded-full bg-gradient-to-r from-[#C89B3B] via-[#F2D584] to-[#E5C166]"
            style={{ animationDuration: `${AUTO_ENTER_MS}ms` }}
          />
        </div>

        <p className="intro-stagger-4 mt-2 text-[10.5px] font-medium leading-snug text-[#D6E5DE]/80 sm:mt-2.5 sm:text-[11.5px]">
          বাটনে চাপ দিন — অথবা কয়েক সেকেন্ড অপেক্ষা করুন, নিজে থেকেই খুলে যাবে
        </p>
      </div>
    </div>
  );
}
