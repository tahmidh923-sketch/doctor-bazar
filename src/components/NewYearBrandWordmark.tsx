import React, { useEffect, useMemo, useState } from 'react';

type DoodlePhase = 'balloon26' | 'scatter27';

const GOOGLE_COLORS = [
  '#4F95FF', // Bright Google Blue
  '#FF5247', // Bright Google Red
  '#FFD026', // Bright Google Yellow
  '#4F95FF', // Bright Google Blue
  '#2FD170', // Bright Google Green
  '#FF5247', // Bright Google Red
] as const;

interface ScatterPose {
  x: number;
  y: number;
  rot: number;
  bobY: number;
  bobRot: number;
  dur: number;
  delay: number;
}

// Dramatic scattered ("এলোমেলো") Google New Year 26->27 Doodle poses matching video frames 00:03-00:07
const LEFT_SCATTER_POSES: ScatterPose[] = [
  { x: -6, y: -15, rot: -19, bobY: -5, bobRot: -5, dur: 2.3, delay: 0.0 },
  { x: -2, y: 14, rot: 14, bobY: 4, bobRot: 6, dur: 2.6, delay: 0.25 },
  { x: -1, y: -10, rot: -15, bobY: -4, bobRot: -4, dur: 2.1, delay: 0.45 },
  { x: -4, y: 12, rot: 17, bobY: 5, bobRot: 5, dur: 2.5, delay: 0.15 },
  { x: -2, y: -14, rot: -17, bobY: -5, bobRot: -6, dur: 2.4, delay: 0.35 },
  { x: -3, y: 11, rot: 13, bobY: 4, bobRot: 5, dur: 2.7, delay: 0.5 },
];

const RIGHT_SCATTER_POSES: ScatterPose[] = [
  { x: 2, y: 15, rot: -22, bobY: 5, bobRot: -6, dur: 2.4, delay: 0.1 },
  { x: 4, y: -16, rot: 20, bobY: -5, bobRot: 6, dur: 2.2, delay: 0.3 },
  { x: 7, y: 10, rot: -16, bobY: 4, bobRot: -5, dur: 2.7, delay: 0.2 },
  { x: 5, y: -13, rot: 18, bobY: -4, bobRot: 5, dur: 2.5, delay: 0.45 },
  { x: 8, y: 13, rot: -18, bobY: 5, bobRot: -5, dur: 2.3, delay: 0.15 },
  { x: 6, y: -11, rot: 15, bobY: -4, bobRot: 6, dur: 2.6, delay: 0.35 },
];

// Slight lively idle wobble even during the brief 26 pop beat
const READY_26_LEFT: Array<{ x: number; y: number; rot: number }> = [
  { x: -2, y: -4, rot: -7 },
  { x: 0, y: 4, rot: 5 },
  { x: 0, y: -3, rot: -5 },
];
const READY_26_RIGHT: Array<{ x: number; y: number; rot: number }> = [
  { x: 0, y: 4, rot: -8 },
  { x: 1, y: -4, rot: 7 },
  { x: 2, y: 3, rot: -6 },
];

interface ConfettiSpec {
  id: number;
  dx: number;
  dy: number;
  rot: number;
  color: string;
  w: number;
  h: number;
  delay: number;
  round: boolean;
}

const CONFETTI_BURST: ConfettiSpec[] = [
  { id: 0, dx: -82, dy: -54, rot: 210, color: '#FF5247', w: 7, h: 4, delay: 0, round: false },
  { id: 1, dx: -60, dy: -68, rot: -165, color: '#FFD026', w: 5.5, h: 5.5, delay: 0.08, round: true },
  { id: 2, dx: -38, dy: -62, rot: 310, color: '#2FD170', w: 8, h: 4, delay: 0.04, round: false },
  { id: 3, dx: -16, dy: -74, rot: -240, color: '#4F95FF', w: 6.5, h: 4, delay: 0.14, round: false },
  { id: 4, dx: 12, dy: -78, rot: 190, color: '#F472B6', w: 5.5, h: 5.5, delay: 0.02, round: true },
  { id: 5, dx: 34, dy: -68, rot: -300, color: '#FFD026', w: 8, h: 4, delay: 0.12, round: false },
  { id: 6, dx: 58, dy: -60, rot: 255, color: '#2FD170', w: 6.5, h: 4, delay: 0.06, round: false },
  { id: 7, dx: 82, dy: -46, rot: -190, color: '#4F95FF', w: 7.5, h: 4, delay: 0.18, round: false },
  { id: 8, dx: -88, dy: -14, rot: 145, color: '#FFD026', w: 6, h: 4, delay: 0.22, round: false },
  { id: 9, dx: -70, dy: 30, rot: -220, color: '#2FD170', w: 5.5, h: 5.5, delay: 0.1, round: true },
  { id: 10, dx: 74, dy: 28, rot: 270, color: '#FF5247', w: 7, h: 4, delay: 0.05, round: false },
  { id: 11, dx: 92, dy: -12, rot: -155, color: '#FFFFFF', w: 5, h: 5, delay: 0.24, round: true },
  { id: 12, dx: -44, dy: 46, rot: 185, color: '#4F95FF', w: 7, h: 3.5, delay: 0.16, round: false },
  { id: 13, dx: 42, dy: 50, rot: -235, color: '#FFD026', w: 7.5, h: 3.5, delay: 0.07, round: false },
  { id: 14, dx: -20, dy: 54, rot: 260, color: '#FF5247', w: 5.5, h: 5.5, delay: 0.2, round: true },
  { id: 15, dx: 20, dy: -40, rot: -180, color: '#2FD170', w: 6.5, h: 3.5, delay: 0.28, round: false },
  { id: 16, dx: -48, dy: -30, rot: 220, color: '#FFFFFF', w: 4.5, h: 4.5, delay: 0.3, round: true },
  { id: 17, dx: 52, dy: -28, rot: -250, color: '#F472B6', w: 7, h: 3.5, delay: 0.11, round: false },
];

function splitGraphemes(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const seg = new Intl.Segmenter('bn', { granularity: 'grapheme' });
    return Array.from(seg.segment(trimmed), (s) => s.segment);
  }
  return Array.from(trimmed);
}

function splitWordmarkParts(label: string): [string, string] {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const mid = Math.ceil(words.length / 2);
    return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
  }
  const chars = splitGraphemes(label);
  const mid = Math.ceil(chars.length / 2);
  return [chars.slice(0, mid).join(''), chars.slice(mid).join('')];
}

function FoilDigitPath({ digit }: { digit: '2' | '6' | '7' }) {
  if (digit === '2') {
    return (
      <>
        <path
          d="M12 21 C12 10.5 34 9.5 35 20.5 C36 30.5 14 39.5 11.5 52 L37.5 52"
          fill="none"
          stroke="#6A3C02"
          strokeWidth="16"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12 21 C12 10.5 34 9.5 35 20.5 C36 30.5 14 39.5 11.5 52 L37.5 52"
          fill="none"
          stroke="url(#nyFoilGoldBody)"
          strokeWidth="13"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12.5 20.5 C12.5 11.5 33.2 10.8 34.2 20.5 C35.1 29.8 14.5 38.5 12.2 51.2 L36.8 51.2"
          fill="none"
          stroke="url(#nyFoilGoldInner)"
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.88"
        />
        <path
          d="M14.5 18.2 C16.5 13 28.5 12.5 31.2 18"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity="0.95"
        />
        <path
          d="M31.8 25.5 C27.5 32 19 37 16 44"
          fill="none"
          stroke="#FFF9CE"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.82"
        />
        <path
          d="M19 50.2 L33.5 50.2"
          fill="none"
          stroke="#FFF9CE"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.85"
        />
      </>
    );
  }
  if (digit === '6') {
    return (
      <>
        <path
          d="M33.5 13.5 C18 11 10.5 24 11.5 38 C12.5 51.5 24 55 32.5 50.5 C39.5 46.8 39.8 34.5 31 30.8 C23.2 27.6 15.2 31.8 12.5 37.5"
          fill="none"
          stroke="#6A3C02"
          strokeWidth="15.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M33.5 13.5 C18 11 10.5 24 11.5 38 C12.5 51.5 24 55 32.5 50.5 C39.5 46.8 39.8 34.5 31 30.8 C23.2 27.6 15.2 31.8 12.5 37.5"
          fill="none"
          stroke="url(#nyFoilGoldBody)"
          strokeWidth="12.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M32.8 14 C18.5 11.8 11.5 24.5 12.4 37.8 C13.2 50.5 24.2 53.8 32 49.8 C38.4 46.4 38.6 35.2 30.6 31.8 C23.5 28.8 15.8 32.5 13.2 37.5"
          fill="none"
          stroke="url(#nyFoilGoldInner)"
          strokeWidth="6.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.88"
        />
        <path
          d="M27.5 14.5 C20 15 15 22 14.2 30"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.95"
        />
        <path
          d="M34 36.5 C35 41.5 33.5 46.2 29.2 48.8"
          fill="none"
          stroke="#FFF9CE"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.82"
        />
      </>
    );
  }
  return (
    <>
      <path
        d="M11 14 L38 14 C30.5 25.5 22.5 37.5 18.5 52.5"
        fill="none"
        stroke="#6A3C02"
        strokeWidth="16"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11 14 L38 14 C30.5 25.5 22.5 37.5 18.5 52.5"
        fill="none"
        stroke="url(#nyFoilGoldBody)"
        strokeWidth="13"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 14 L37 14 C29.8 25.5 22.2 37.2 18.6 51.8"
        fill="none"
        stroke="url(#nyFoilGoldInner)"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.88"
      />
      <path
        d="M13.5 12.2 L33.5 12.2"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.95"
      />
      <path
        d="M33.2 19 C28 28 23.2 36.5 20 46.5"
        fill="none"
        stroke="#FFF9CE"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.84"
      />
    </>
  );
}

interface NewYearBrandWordmarkProps {
  label: string;
}

export function NewYearBrandWordmark({ label }: NewYearBrandWordmarkProps) {
  // Start immediately in live scattered 27 mode on mount after a quick 26->27 pop,
  // and keep the letters ALWAYS alive and playfully scattered ("এলোমেলো").
  const [phase, setPhase] = useState<DoodlePhase>('scatter27');
  const [cycleKey, setCycleKey] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  const [leftWord, rightWord] = useMemo(() => splitWordmarkParts(label), [label]);
  const leftChars = useMemo(() => splitGraphemes(leftWord), [leftWord]);
  const rightChars = useMemo(() => splitGraphemes(rightWord), [rightWord]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setPhase('scatter27');
      return;
    }

    let timers: number[] = [];
    const clearAll = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
    };

    const runCycle = () => {
      clearAll();
      // Brief lively 26 preview -> BOOM into scattered, floating 27 for most of the loop
      setPhase('balloon26');
      timers.push(window.setTimeout(() => setPhase('scatter27'), 1350));
      timers.push(window.setTimeout(() => setCycleKey((k) => k + 1), 9600));
    };

    runCycle();
    return clearAll;
  }, [cycleKey, reducedMotion]);

  const show27 = phase === 'scatter27';

  function handleReplay() {
    if (reducedMotion) return;
    setCycleKey((k) => k + 1);
  }

  return (
    <button
      type="button"
      onClick={handleReplay}
      aria-label={`${label} 2027`}
      title={label}
      className="ny-wordmark-btn font-display group relative my-2 inline-flex max-w-full cursor-pointer items-center py-5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]/80"
    >
      <span className="sr-only">{label} 2027</span>
      <span
        aria-hidden="true"
        className="relative inline-flex max-w-full flex-nowrap items-center whitespace-nowrap text-[clamp(1.65rem,6.9vw,2.35rem)] font-extrabold leading-[1.12] tracking-tight sm:text-[38px] md:text-[clamp(1.75rem,3vw,2.5rem)] lg:text-[42px] xl:text-[48px]"
      >
        {/* Left Wordmark Half — ALWAYS playfully scattered & live floating */}
        <span className="inline-flex items-center">
          {leftChars.map((ch, idx) => {
            const color = GOOGLE_COLORS[idx % GOOGLE_COLORS.length];
            const scatter = LEFT_SCATTER_POSES[idx % LEFT_SCATTER_POSES.length];
            const ready = READY_26_LEFT[idx % READY_26_LEFT.length];
            const baseX = show27 ? scatter.x : ready.x;
            const baseY = show27 ? scatter.y : ready.y;
            const baseRot = show27 ? scatter.rot : ready.rot;
            return (
              <span
                key={`l-${idx}-${ch}`}
                className={`ny-doodle-letter inline-block ${
                  !reducedMotion ? 'ny-doodle-letter-live' : ''
                }`}
                style={
                  {
                    color,
                    '--ny-x': `${baseX}px`,
                    '--ny-y': `${baseY}px`,
                    '--ny-rot': `${baseRot}deg`,
                    '--ny-bob-y': `${scatter.bobY}px`,
                    '--ny-bob-rot': `${scatter.bobRot}deg`,
                    '--ny-dur': `${scatter.dur}s`,
                    '--ny-delay': `${scatter.delay}s`,
                  } as React.CSSProperties
                }
              >
                {ch === ' ' ? '\u00A0' : ch}
              </span>
            );
          })}
        </span>

        {/* Center 3D Metallic Gold Foil Balloon 26 -> 27 + Continuous Confetti */}
        <span className="ny-balloon-slot ny-balloon-slot-open relative inline-flex shrink-0 items-center justify-center align-middle">
          {show27 && !reducedMotion ? (
            <span
              key={`cf-${cycleKey}`}
              className="pointer-events-none absolute top-1/2 left-1/2 z-0 h-0 w-0"
            >
              {CONFETTI_BURST.map((p) => (
                <span
                  key={p.id}
                  className="ny-confetti-piece"
                  style={
                    {
                      backgroundColor: p.color,
                      width: `${p.w}px`,
                      height: `${p.h}px`,
                      borderRadius: p.round ? '9999px' : '1.5px',
                      '--cf-x': `${p.dx}px`,
                      '--cf-y': `${p.dy}px`,
                      '--cf-rot': `${p.rot}deg`,
                      '--cf-delay': `${p.delay}s`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </span>
          ) : null}

          <svg
            viewBox="0 0 90 64"
            className={`ny-balloon-svg relative z-10 h-[1.24em] w-[1.72em] overflow-visible ${
              show27 ? 'ny-balloon-pop-27' : 'ny-balloon-pop-26'
            }`}
          >
            <defs>
              <linearGradient id="nyFoilGoldBody" x1="12%" y1="4%" x2="88%" y2="96%">
                <stop offset="0%" stopColor="#FFF5B8" />
                <stop offset="22%" stopColor="#F8C938" />
                <stop offset="50%" stopColor="#DA9512" />
                <stop offset="76%" stopColor="#F7CA3E" />
                <stop offset="100%" stopColor="#A66405" />
              </linearGradient>
              <linearGradient id="nyFoilGoldInner" x1="15%" y1="0%" x2="75%" y2="100%">
                <stop offset="0%" stopColor="#FFFFE3" />
                <stop offset="45%" stopColor="#FFE173" />
                <stop offset="100%" stopColor="#D69214" />
              </linearGradient>
              <filter id="nyFoilShadow" x="-25%" y="-25%" width="150%" height="150%">
                <feDropShadow dx="0" dy="1.8" stdDeviation="1.2" floodColor="#2A1500" floodOpacity="0.6" />
                <feDropShadow dx="0" dy="0" stdDeviation="1.8" floodColor="#FACC15" floodOpacity="0.24" />
              </filter>
            </defs>

            <g filter="url(#nyFoilShadow)">
              {/* First balloon digit: 2 */}
              <g transform="translate(3, 1) rotate(-9 24 32)">
                <FoilDigitPath digit="2" />
              </g>

              {/* Second balloon digit: 6 pops/flips into 7 */}
              <g transform="translate(41, -1)">
                <g
                  key={show27 ? 'd7' : 'd6'}
                  className={show27 ? 'ny-digit-flip-in' : ''}
                  style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                  transform="rotate(11 24 32)"
                >
                  <FoilDigitPath digit={show27 ? '7' : '6'} />
                </g>
              </g>
            </g>
          </svg>
        </span>

        {/* Right Wordmark Half — ALWAYS playfully scattered & live floating */}
        <span className="inline-flex items-center">
          {rightChars.map((ch, idx) => {
            const colorIdx = leftChars.length + idx;
            const color = GOOGLE_COLORS[colorIdx % GOOGLE_COLORS.length];
            const scatter = RIGHT_SCATTER_POSES[idx % RIGHT_SCATTER_POSES.length];
            const ready = READY_26_RIGHT[idx % READY_26_RIGHT.length];
            const baseX = show27 ? scatter.x : ready.x;
            const baseY = show27 ? scatter.y : ready.y;
            const baseRot = show27 ? scatter.rot : ready.rot;
            return (
              <span
                key={`r-${idx}-${ch}`}
                className={`ny-doodle-letter inline-block ${
                  !reducedMotion ? 'ny-doodle-letter-live' : ''
                }`}
                style={
                  {
                    color,
                    '--ny-x': `${baseX}px`,
                    '--ny-y': `${baseY}px`,
                    '--ny-rot': `${baseRot}deg`,
                    '--ny-bob-y': `${scatter.bobY}px`,
                    '--ny-bob-rot': `${scatter.bobRot}deg`,
                    '--ny-dur': `${scatter.dur}s`,
                    '--ny-delay': `${scatter.delay}s`,
                  } as React.CSSProperties
                }
              >
                {ch === ' ' ? '\u00A0' : ch}
              </span>
            );
          })}
        </span>
      </span>
    </button>
  );
}
