import { useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';

interface IntroSplashProps {
  ready: boolean;
  marketName?: string;
}

const AUTO_ENTER_MS = 5000;
const MAX_FRAME_DELTA_MS = 50;

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function segment(elapsed: number, start: number, duration: number): number {
  return clamp01((elapsed - start) / duration);
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function IntroSplash({ ready, marketName = 'ডাক্তার বাজার' }: IntroSplashProps) {
  const [timeUp, setTimeUp] = useState(false);
  const [fading, setFading] = useState(false);
  const [gone, setGone] = useState(false);

  const haloRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const innerGlowRef = useRef<HTMLDivElement>(null);
  const outerArchRef = useRef<SVGPathElement>(null);
  const innerArchRef = useRef<SVGPathElement>(null);
  const cometArcRef = useRef<SVGPathElement>(null);
  const starTopRef = useRef<SVGPathElement>(null);
  const starLeftRef = useRef<SVGPathElement>(null);
  const starRightRef = useRef<SVGPathElement>(null);
  const logoWrapRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLParagraphElement>(null);
  const dividerRef = useRef<HTMLDivElement>(null);
  const subRef = useRef<HTMLParagraphElement>(null);
  const salamRef = useRef<HTMLHeadingElement>(null);
  const welcomeRef = useRef<HTMLParagraphElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const progressTrackRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const outerLen = outerArchRef.current?.getTotalLength() ?? 520;
    const innerLen = innerArchRef.current?.getTotalLength() ?? 460;
    const cometLen = cometArcRef.current?.getTotalLength() ?? 110;

    if (outerArchRef.current) {
      outerArchRef.current.style.strokeDasharray = `${outerLen}`;
      outerArchRef.current.style.strokeDashoffset = `${outerLen}`;
      outerArchRef.current.style.opacity = '0';
    }
    if (innerArchRef.current) {
      innerArchRef.current.style.strokeDasharray = `${innerLen}`;
      innerArchRef.current.style.strokeDashoffset = `${innerLen}`;
      innerArchRef.current.style.opacity = '0';
    }
    if (cometArcRef.current) {
      cometArcRef.current.style.strokeDasharray = `${cometLen}`;
      cometArcRef.current.style.strokeDashoffset = `${cometLen}`;
      cometArcRef.current.style.opacity = '0';
    }

    let rafId = 0;
    let lastTs = 0;
    let elapsed = 0;
    let finished = false;

    const applyFrame = (ms: number) => {
      // Soft halo wake
      if (haloRef.current) {
        const p = easeOutCubic(segment(ms, 220, 1100));
        haloRef.current.style.opacity = `${(p * 0.92).toFixed(3)}`;
        haloRef.current.style.transform = `scale(${(0.72 + p * 0.28).toFixed(3)})`;
      }

      // Velvet emerald borderless stage card rises after pure dark-green opening
      if (stageRef.current) {
        const p = easeOutCubic(segment(ms, 180, 520));
        stageRef.current.style.opacity = `${p.toFixed(3)}`;
        stageRef.current.style.transform = `scale(${(0.975 + p * 0.025).toFixed(3)})`;
      }

      // Outer golden Islamic arch draws clockwise: top curve → right → bottom → left
      if (outerArchRef.current) {
        const raw = segment(ms, 360, 1200);
        const p = easeInOutCubic(raw);
        outerArchRef.current.style.strokeDashoffset = `${(outerLen * (1 - p)).toFixed(2)}`;
        outerArchRef.current.style.opacity = raw <= 0 ? '0' : `${Math.min(1, raw * 10).toFixed(3)}`;
      }

      // Fine inner golden Islamic arch follows closely behind
      if (innerArchRef.current) {
        const raw = segment(ms, 560, 1100);
        const p = easeInOutCubic(raw);
        innerArchRef.current.style.strokeDashoffset = `${(innerLen * (1 - p)).toFixed(2)}`;
        innerArchRef.current.style.opacity = raw <= 0 ? '0' : `${Math.min(0.92, raw * 8).toFixed(3)}`;
      }

      // Inner emerald/gold backdrop glow awakens inside the drawn arch
      if (innerGlowRef.current) {
        const p = easeOutCubic(segment(ms, 980, 1100));
        innerGlowRef.current.style.opacity = `${(p * 0.85).toFixed(3)}`;
        innerGlowRef.current.style.transform = `scale(${(0.76 + p * 0.24).toFixed(3)})`;
      }

      // Logo blooms ON from dark emerald silhouette into vivid full color, then softly breathes
      if (logoWrapRef.current) {
        const raw = segment(ms, 1150, 1150);
        const p = easeOutCubic(raw);
        let opacity = 0;
        let brightness = 0.08;
        let saturate = 0.15;
        let scale = 0.92;
        let translateY = 0;

        if (raw <= 0.32) {
          const sub = raw / 0.32;
          opacity = sub * 0.5;
          brightness = 0.08 + sub * 0.1;
          saturate = 0.15 + sub * 0.2;
          scale = 0.92 + sub * 0.04;
        } else if (raw <= 0.75) {
          const sub = easeOutCubic((raw - 0.32) / 0.43);
          opacity = 0.5 + sub * 0.5;
          brightness = 0.18 + sub * 0.88;
          saturate = 0.35 + sub * 0.71;
          scale = 0.96 + sub * 0.055;
        } else {
          const sub = (raw - 0.75) / 0.25;
          opacity = 1;
          brightness = 1.06 - sub * 0.06;
          saturate = 1.06 - sub * 0.06;
          scale = 1.015 - sub * 0.015;
        }

        if (ms > 2350) {
          const breath = (Math.sin(((ms - 2350) / 1000) * Math.PI * 0.85) + 1) * 0.5;
          scale = 1 + breath * 0.022;
          translateY = -breath * 1.6;
        }

        logoWrapRef.current.style.opacity = `${(raw <= 0 ? 0 : opacity).toFixed(3)}`;
        logoWrapRef.current.style.filter = `brightness(${brightness.toFixed(3)}) saturate(${saturate.toFixed(3)})`;
        logoWrapRef.current.style.transform = `translate3d(0, ${translateY.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`;
        if (p === 0) {
          logoWrapRef.current.style.opacity = '0';
        }
      }

      // Persistent golden sweeping arc draws cleanly inside the arch & stays glowing
      if (cometArcRef.current) {
        const raw = segment(ms, 1880, 780);
        const p = easeOutCubic(raw);
        cometArcRef.current.style.strokeDashoffset = `${(cometLen * (1 - p)).toFixed(2)}`;
        cometArcRef.current.style.opacity = raw <= 0 ? '0' : `${Math.min(1, raw * 9).toFixed(3)}`;
      }

      // Stars pop and gently twinkle
      const applyStar = (el: SVGPathElement | null, startMs: number, phaseOffset: number) => {
        if (!el) return;
        const raw = segment(ms, startMs, 460);
        if (raw <= 0) {
          el.style.opacity = '0';
          el.style.transform = 'scale(0.2) rotate(-18deg)';
          return;
        }
        const pop = easeOutCubic(raw);
        let scale = 0.2 + pop * 0.96;
        let rot = -18 + pop * 18;
        let opacity = Math.min(1, pop * 1.15);
        if (raw >= 1) {
          const twinkle = (Math.sin(((ms - startMs - 460) / 700) * Math.PI + phaseOffset) + 1) * 0.5;
          scale = 0.98 + twinkle * 0.2;
          rot = 0;
          opacity = 0.84 + twinkle * 0.16;
        }
        el.style.opacity = `${opacity.toFixed(3)}`;
        el.style.transform = `scale(${scale.toFixed(3)}) rotate(${rot.toFixed(1)}deg)`;
      };

      applyStar(starLeftRef.current, 2120, 0);
      applyStar(starRightRef.current, 2280, 1.4);
      applyStar(starTopRef.current, 2460, 0.7);

      // Brand title, divider, subtitle
      const applyRise = (el: HTMLElement | null, startMs: number, durMs: number, yPx: number) => {
        if (!el) return;
        const p = easeOutCubic(segment(ms, startMs, durMs));
        el.style.opacity = `${p.toFixed(3)}`;
        el.style.transform = `translate3d(0, ${((1 - p) * yPx).toFixed(2)}px, 0)`;
      };

      applyRise(titleRef.current, 2200, 580, 8);
      if (dividerRef.current) {
        const p = easeOutCubic(segment(ms, 2380, 460));
        dividerRef.current.style.opacity = `${p.toFixed(3)}`;
        dividerRef.current.style.transform = `scaleX(${p.toFixed(3)})`;
      }
      applyRise(subRef.current, 2480, 500, 8);

      // Salam, welcome copy, button, progress track
      applyRise(salamRef.current, 2480, 520, 10);
      applyRise(welcomeRef.current, 2640, 520, 10);
      applyRise(buttonRef.current, 2740, 480, 10);
      applyRise(progressTrackRef.current, 2800, 440, 8);

      // Progress bar stays 100% locked to the same animation clock
      if (progressFillRef.current) {
        const progress = clamp01(ms / AUTO_ENTER_MS);
        progressFillRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
      }
    };

    applyFrame(0);

    const tick = (now: number) => {
      if (lastTs === 0) {
        lastTs = now;
      } else {
        const delta = Math.min(MAX_FRAME_DELTA_MS, Math.max(0, now - lastTs));
        lastTs = now;
        elapsed += delta;
      }

      applyFrame(elapsed);

      if (elapsed >= AUTO_ENTER_MS && !finished) {
        finished = true;
        setTimeUp(true);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Trigger fade-out once both intro timeline completed and app is ready
  useEffect(() => {
    if (!timeUp || !ready || fading) return;
    setFading(true);
  }, [timeUp, ready, fading]);

  // Separate effect so setting `fading` never cancels its own unmount timer
  useEffect(() => {
    if (!fading) return;
    const timer = window.setTimeout(() => setGone(true), 560);
    return () => window.clearTimeout(timer);
  }, [fading]);

  const handleEnterNow = () => {
    if (fading) return;
    setFading(true);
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
        ref={haloRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="intro-splash-halo pointer-events-none fixed left-1/2 top-[30%] h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full"
      />

      <div className="relative z-10 flex w-full max-w-[360px] flex-col items-center sm:max-w-[460px]">
        {/* Borderless Velvet Emerald Stage Card matching reference video proportions */}
        <div
          ref={stageRef}
          style={{ opacity: 0 }}
          className="intro-video-stage flex w-full max-w-[292px] flex-col items-center rounded-[22px] px-5 pb-5 pt-4 sm:max-w-[336px] sm:rounded-[24px] sm:px-6 sm:pb-6 sm:pt-5"
        >
          {/* Double Golden Pointed Islamic Arch with silhouette-to-light logo & persistent sweeping arc */}
          <div className="relative flex h-[178px] w-[190px] items-center justify-center sm:h-[208px] sm:w-[222px]">
            <div
              ref={innerGlowRef}
              aria-hidden="true"
              style={{ opacity: 0 }}
              className="intro-arch-inner-glow pointer-events-none absolute inset-4 rounded-full"
            />

            {/* Feathered user logo artwork — turns ON from dark silhouette to crisp vivid full color */}
            <div
              ref={logoWrapRef}
              style={{ opacity: 0 }}
              className="intro-logo-art-wrap relative z-10 mt-7 flex h-[132px] w-[132px] items-center justify-center sm:mt-8 sm:h-[154px] sm:w-[154px]"
            >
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
                ref={outerArchRef}
                d="M110 12 C142 42 196 74 196 128 L196 186 L24 186 L24 128 C24 74 78 42 110 12 Z"
                stroke="url(#introArchGold)"
                strokeWidth="4"
                strokeLinecap="square"
                strokeLinejoin="miter"
                style={{ opacity: 0 }}
              />

              {/* Fine inner golden Islamic arch drawn closely inside */}
              <path
                ref={innerArchRef}
                d="M110 23 C138 50 186 79 186 128 L186 177 L34 177 L34 128 C34 79 82 50 110 23 Z"
                stroke="#E8C973"
                strokeWidth="1.5"
                strokeLinecap="square"
                strokeLinejoin="miter"
                style={{ opacity: 0 }}
              />

              {/* Persistent golden sweeping arc curving cleanly inside the arch & staying lit */}
              <path
                ref={cometArcRef}
                d="M60 108 C66 64 114 52 149 74"
                stroke="url(#introArcSweep)"
                strokeWidth="3.2"
                strokeLinecap="round"
                style={{ opacity: 0 }}
              />

              {/* Sparkling golden 4-point star centered directly at the sweeping arc tip */}
              <path
                ref={starTopRef}
                d="M149 66.5 L151 72 L156.5 74 L151 76 L149 81.5 L147 76 L141.5 74 L147 72 Z"
                fill="#FFF1B8"
                style={{ opacity: 0, transformBox: 'fill-box', transformOrigin: 'center' }}
              />
              {/* Subtle accent stars matching reference emblem balance */}
              <path
                ref={starLeftRef}
                d="M110 33 L111.5 37.5 L116 39 L111.5 40.5 L110 45 L108.5 40.5 L104 39 L108.5 37.5 Z"
                fill="#F5D982"
                style={{ opacity: 0, transformBox: 'fill-box', transformOrigin: 'center' }}
              />
              <path
                ref={starRightRef}
                d="M68 60.5 L69.1 63.7 L72.3 64.8 L69.1 65.9 L68 69.1 L66.9 65.9 L63.7 64.8 L66.9 63.7 Z"
                fill="#F5D982"
                style={{ opacity: 0, transformBox: 'fill-box', transformOrigin: 'center' }}
              />
            </svg>
          </div>

          {/* Big brand name & small Shop Rent directly beneath the golden arch */}
          <p
            ref={titleRef}
            style={{ opacity: 0 }}
            className="font-display mt-2.5 text-[26px] font-bold leading-tight tracking-wide text-[#F7F3E8] will-change-transform sm:mt-3 sm:text-[31px]"
          >
            {marketName}
          </p>

          <div
            ref={dividerRef}
            aria-hidden="true"
            style={{ opacity: 0, transformOrigin: 'center' }}
            className="my-1.5 h-px w-36 bg-gradient-to-r from-transparent via-[#E5C166]/85 to-transparent will-change-transform sm:my-2 sm:w-44"
          />

          <p
            ref={subRef}
            style={{ opacity: 0 }}
            className="text-[11.5px] font-semibold tracking-[0.28em] text-[#DFB85C] will-change-transform sm:text-[12.5px]"
          >
            Shop Rent
          </p>
        </div>

        {/* Golden Salam */}
        <h1
          ref={salamRef}
          style={{ opacity: 0 }}
          className="font-display mt-4 text-[22px] font-bold leading-snug text-[#E5C166] drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)] will-change-transform sm:mt-5 sm:text-[26px]"
        >
          আসসালামু আলাইকুম
        </h1>

        {/* Welcome message */}
        <p
          ref={welcomeRef}
          style={{ opacity: 0 }}
          className="mt-1.5 text-[15.5px] font-bold leading-snug text-white will-change-transform sm:text-[18.5px]"
        >
          {marketName}{' '}
          <span className="text-[#E5C166]">Shop Rent</span>-এ আপনাকে স্বাগতম
        </p>

        {/* Golden Enter Button */}
        <button
          ref={buttonRef}
          type="button"
          onClick={handleEnterNow}
          style={{ opacity: 0 }}
          className="intro-enter-pulse group mt-4 w-full max-w-[290px] rounded-full border border-[#E5C166]/75 bg-gradient-to-b from-[#E5C166] via-[#D9AF4E] to-[#C89B3B] p-[3px] transition-transform duration-200 hover:scale-[1.015] active:scale-[0.985] sm:mt-6 sm:max-w-[306px]"
        >
          <span className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full border border-[#03271f]/55 bg-transparent px-6 py-2 text-[15.5px] font-bold text-[#03221a] sm:min-h-[52px] sm:py-2.5 sm:text-[16.5px]">
            <span>অ্যাপে প্রবেশ করুন</span>
            <ChevronRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </span>
        </button>

        {/* Golden Progress Bar filling left → right */}
        <div
          ref={progressTrackRef}
          aria-hidden="true"
          style={{ opacity: 0 }}
          className="mt-3.5 h-[4px] w-full max-w-[280px] overflow-hidden rounded-full bg-white/15 will-change-transform sm:mt-4 sm:max-w-[296px]"
        >
          <div
            ref={progressFillRef}
            style={{ transformOrigin: 'left center', transform: 'scaleX(0)' }}
            className="h-full w-full rounded-full bg-gradient-to-r from-[#C89B3B] via-[#F2D584] to-[#E5C166] will-change-transform"
          />
        </div>
      </div>
    </div>
  );
}
