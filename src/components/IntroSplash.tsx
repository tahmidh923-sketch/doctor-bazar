import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { AppLogo } from './AppLogo';

interface IntroSplashProps {
  ready: boolean;
  marketName?: string;
}

const TOTAL_DURATION_MS = 4600;

export function IntroSplash({ ready, marketName = 'ডাক্তার বাজার' }: IntroSplashProps) {
  const [dismissed, setDismissed] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [progress, setProgress] = useState(0);
  const startRef = useRef<number | null>(null);
  const readyRef = useRef(ready);
  readyRef.current = ready;

  const dismissNow = () => {
    if (fadingOut || dismissed) return;
    setFadingOut(true);
    window.setTimeout(() => setDismissed(true), 420);
  };

  useEffect(() => {
    if (dismissed) return;
    let rafId = 0;

    const tick = (now: number) => {
      if (startRef.current === null) startRef.current = now;
      const elapsed = now - startRef.current;
      const pct = Math.min(1, elapsed / TOTAL_DURATION_MS);
      setProgress(pct);

      if (elapsed >= TOTAL_DURATION_MS && readyRef.current) {
        dismissNow();
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [dismissed]);

  if (dismissed) return null;

  const outerDraw = Math.min(1, progress / 0.34);
  const innerDraw = Math.max(0, Math.min(1, (progress - 0.14) / 0.3));
  const logoAlpha = Math.max(0, Math.min(1, (progress - 0.36) / 0.24));
  const textAlpha = Math.max(0, Math.min(1, (progress - 0.48) / 0.22));
  const greetAlpha = Math.max(0, Math.min(1, (progress - 0.6) / 0.22));

  const outerPath =
    'M 42 224 L 42 122 C 42 74, 72 42, 110 18 C 148 42, 178 74, 178 122 L 178 224 Z';
  const innerPath =
    'M 54 214 L 54 126 C 54 84, 80 56, 110 34 C 140 56, 166 84, 166 126 L 166 214 Z';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${marketName} স্বাগতম`}
      className={`fixed inset-0 z-[120] flex flex-col items-center justify-center bg-[#004A3D] px-5 text-center transition-opacity duration-400 ${
        fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(20,115,96,0.52)_0%,rgba(0,62,51,0.92)_60%,rgba(0,44,36,1)_100%)]" />

      <div className="relative flex w-full max-w-[340px] flex-col items-center">
        <div className="relative flex h-[240px] w-[220px] items-center justify-center">
          <svg
            viewBox="0 0 220 240"
            className="absolute inset-0 h-full w-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="mihrabGold" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FDE68A" />
                <stop offset="50%" stopColor="#D4A64A" />
                <stop offset="100%" stopColor="#F6D379" />
              </linearGradient>
            </defs>
            <path
              d={outerPath}
              fill="none"
              stroke="url(#mihrabGold)"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              strokeDasharray="1"
              strokeDashoffset={1 - outerDraw}
            />
            <path
              d={innerPath}
              fill="none"
              stroke="#E6C270"
              strokeOpacity="0.88"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              strokeDasharray="1"
              strokeDashoffset={1 - innerDraw}
            />
          </svg>

          <div
            className="relative mt-9 flex flex-col items-center transition-transform duration-300"
            style={{
              opacity: logoAlpha,
              transform: `scale(${0.86 + logoAlpha * 0.14})`,
            }}
          >
            <div className="flex h-24 w-24 items-center justify-center rounded-2xl border-2 border-[#E6C270]/80 bg-[#003E33]/80 p-1.5 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.5)]">
              <AppLogo className="h-full w-full rounded-xl" />
            </div>
          </div>
        </div>

        <div
          className="mt-2 flex flex-col items-center"
          style={{
            opacity: textAlpha,
            transform: `translateY(${(1 - textAlpha) * 10}px)`,
          }}
        >
          <p className="font-display text-[32px] font-bold leading-tight tracking-tight text-[#FFF7E2]">
            {marketName}
          </p>
          <p className="mt-0.5 text-sm font-semibold tracking-[0.16em] text-[#E6C270] uppercase">
            Shop Rent
          </p>
        </div>

        <div
          className="mt-5 flex w-full flex-col items-center gap-3"
          style={{
            opacity: greetAlpha,
            transform: `translateY(${(1 - greetAlpha) * 8}px)`,
          }}
        >
          <h1 className="text-xl font-bold text-[#F6D379]">আসসালামু আলাইকুম</h1>
          <p className="text-xs font-medium text-[#CCFBF1]/90">
            {marketName} Shop Rent-এ আপনাকে স্বাগতম
          </p>

          <button
            type="button"
            onClick={dismissNow}
            className="mt-1 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-[#F2CF7E]/70 bg-[#D4A64A] px-6 py-2.5 text-sm font-bold text-[#05332A] shadow-md transition-transform hover:bg-[#E2B75B] active:scale-[0.98]"
          >
            <span>অ্যাপে প্রবেশ করুন</span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>

          <div className="mt-2 h-1.5 w-48 overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#C8963E] via-[#F6D379] to-[#FDE68A]"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
