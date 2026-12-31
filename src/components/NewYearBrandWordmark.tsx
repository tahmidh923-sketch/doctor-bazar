import React, { useEffect, useMemo, useState } from 'react';

type DoodlePhase = 'wordmark' | 'balloon26' | 'celebrate27' | 'settle27';

const GOOGLE_COLORS = [
  '#5EA1FF', // Google Blue (luminous for dark teal & black headers)
  '#FF5C52', // Google Red
  '#FFD12A', // Google Yellow
  '#5EA1FF', // Google Blue
  '#34D176', // Google Green
  '#FF5C52', // Google Red
] as const;

const PLAYFUL_TILTS = [-11, 9, -8, 12, -10, 8, -12, 10, -7, 11];
const PLAYFUL_JUMPS = [-6, 4, -5, 5, -7, 3, -5, 4, -6, 3];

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
  { id: 0, dx: -74, dy: -56, rot: 210, color: '#FF5C52', w: 7, h: 4, delay: 0, round: false },
  { id: 1, dx: -52, dy: -72, rot: -165, color: '#FFD12A', w: 5, h: 5, delay: 0.04, round: true },
  { id: 2, dx: -34, dy: -66, rot: 310, color: '#34D176', w: 8, h: 4, delay: 0.02, round: false },
  { id: 3, dx: -14, dy: -78, rot: -240, color: '#5EA1FF', w: 6, h: 4, delay: 0.05, round: false },
  { id: 4, dx: 12, dy: -82, rot: 190, color: '#F472B6', w: 5, h: 5, delay: 0.01, round: true },
  { id: 5, dx: 32, dy: -70, rot: -300, color: '#FFD12A', w: 8, h: 4, delay: 0.06, round: false },
  { id: 6, dx: 54, dy: -64, rot: 255, color: '#34D176', w: 6, h: 4, delay: 0.03, round: false },
  { id: 7, dx: 76, dy: -48, rot: -190, color: '#5EA1FF', w: 7, h: 4, delay: 0.05, round: false },
  { id: 8, dx: -84, dy: -16, rot: 145, color: '#FFD12A', w: 6, h: 4, delay: 0.07, round: false },
  { id: 9, dx: -66, dy: 28, rot: -220, color: '#34D176', w: 5, h: 5, delay: 0.04, round: true },
  { id: 10, dx: 68, dy: 26, rot: 270, color: '#FF5C52', w: 7, h: 4, delay: 0.02, round: false },
  { id: 11, dx: 88, dy: -10, rot: -155, color: '#FFFFFF', w: 5, h: 5, delay: 0.08, round: true },
  { id: 12, dx: -38, dy: 44, rot: 185, color: '#5EA1FF', w: 7, h: 3.5, delay: 0.06, round: false },
  { id: 13, dx: 36, dy: 48, rot: -235, color: '#FFD12A', w: 7, h: 3.5, delay: 0.03, round: false },
  { id: 14, dx: -18, dy: 52, rot: 260, color: '#FF5C52', w: 5, h: 5, delay: 0.05, round: true },
  { id: 15, dx: 18, dy: -42, rot: -180, color: '#34D176', w: 6, h: 3.5, delay: 0.09, round: false },
  { id: 16, dx: -44, dy: -32, rot: 220, color: '#FFFFFF', w: 4.5, h: 4.5, delay: 0.07, round: true },
  { id: 17, dx: 48, dy: -30, rot: -250, color: '#F472B6', w: 6.5, h: 3.5, delay: 0.04, round: false },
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
          strokeWidth="15.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12 21 C12 10.5 34 9.5 35 20.5 C36 30.5 14 39.5 11.5 52 L37.5 52"
          fill="none"
          stroke="url(#nyFoilGoldBody)"
          strokeWidth="12.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12.5 20.5 C12.5 11.5 33.2 10.8 34.2 20.5 C35.1 29.8 14.5 38.5 12.2 51.2 L36.8 51.2"
          fill="none"
          stroke="url(#nyFoilGoldInner)"
          strokeWidth="6.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.88"
        />
        <path
          d="M14.5 18.2 C16.5 13 28.5 12.5 31.2 18"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.4"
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
          strokeWidth="15.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M33.5 13.5 C18 11 10.5 24 11.5 38 C12.5 51.5 24 55 32.5 50.5 C39.5 46.8 39.8 34.5 31 30.8 C23.2 27.6 15.2 31.8 12.5 37.5"
          fill="none"
          stroke="url(#nyFoilGoldBody)"
          strokeWidth="12.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M32.8 14 C18.5 11.8 11.5 24.5 12.4 37.8 C13.2 50.5 24.2 53.8 32 49.8 C38.4 46.4 38.6 35.2 30.6 31.8 C23.5 28.8 15.8 32.5 13.2 37.5"
          fill="none"
          stroke="url(#nyFoilGoldInner)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.88"
        />
        <path
          d="M27.5 14.5 C20 15 15 22 14.2 30"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.3"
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
        strokeWidth="15.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11 14 L38 14 C30.5 25.5 22.5 37.5 18.5 52.5"
        fill="none"
        stroke="url(#nyFoilGoldBody)"
        strokeWidth="12.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 14 L37 14 C29.8 25.5 22.2 37.2 18.6 51.8"
        fill="none"
        stroke="url(#nyFoilGoldInner)"
        strokeWidth="6.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.88"
      />
      <path
        d="M13.5 12.2 L33.5 12.2"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.3"
        strokeLinecap="round"
        opacity="0.95"
      />
      <path
        d="M33.2 19 C28 28 23.2 36.5 20 46.5"
        fill="none"
        stroke="#FFF9CE"
        strokeWidth="2.1"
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
  const [phase, setPhase] = useState<DoodlePhase>('wordmark');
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
      setPhase('settle27');
      return;
    }

    let timers: number[] = [];
    const clearAll = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
    };

    const runCycle = () => {
      clearAll();
      setPhase('wordmark');
      timers.push(window.setTimeout(() => setPhase('balloon26'), 1600));
      timers.push(window.setTimeout(() => setPhase('celebrate27'), 3100));
      timers.push(window.setTimeout(() => setPhase('settle27'), 7300));
      timers.push(window.setTimeout(() => setCycleKey((k) => k + 1), 10200));
    };

    runCycle();
    return clearAll;
  }, [cycleKey, reducedMotion]);

  const showBalloon = phase !== 'wordmark';
  const show27 = phase === 'celebrate27' || phase === 'settle27';
  const isCelebrating = phase === 'celebrate27';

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
      className="ny-wordmark-btn font-display group relative mt-1 inline-flex max-w-full cursor-pointer items-center text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]/80"
    >
      <span className="sr-only">{label} 2027</span>
      <span
        aria-hidden="true"
        className="relative inline-flex max-w-full flex-nowrap items-center whitespace-nowrap text-[clamp(1.75rem,7.2vw,2.45rem)] font-extrabold leading-[1.18] tracking-tight sm:text-[40px] md:text-[clamp(1.85rem,3.1vw,2.6rem)] lg:text-[44px] xl:text-[50px]"
      >
        {/* Left Wordmark Half */}
        <span className="inline-flex items-center">
          {leftChars.map((ch, idx) => {
            const color = GOOGLE_COLORS[idx % GOOGLE_COLORS.length];
            const tilt = PLAYFUL_TILTS[idx % PLAYFUL_TILTS.length];
            const jump = PLAYFUL_JUMPS[idx % PLAYFUL_JUMPS.length];
            return (
              <span
                key={`l-${idx}-${ch}`}
                className={`ny-doodle-letter inline-block ${
                  isCelebrating ? 'ny-doodle-letter-party' : ''
                }`}
                style={
                  {
                    color,
                    '--ny-tilt': `${tilt}deg`,
                    '--ny-jump': `${jump}px`,
                    '--ny-delay': `${idx * 0.055}s`,
                  } as React.CSSProperties
                }
              >
                {ch === ' ' ? '\u00A0' : ch}
              </span>
            );
          })}
        </span>

        {/* Center 3D Metallic Gold Foil Balloon 26 -> 27 */}
        <span
          className={`ny-balloon-slot relative inline-flex shrink-0 items-center justify-center align-middle ${
            showBalloon ? 'ny-balloon-slot-open' : 'ny-balloon-slot-closed'
          }`}
        >
          {/* Confetti spray right behind 27 */}
          {isCelebrating ? (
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
            viewBox="0 0 92 64"
            className={`ny-balloon-svg relative z-10 h-[1.18em] w-[1.68em] overflow-visible ${
              show27 ? 'ny-balloon-pop-27' : showBalloon ? 'ny-balloon-pop-26' : ''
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
                <feDropShadow dx="0" dy="1.8" stdDeviation="1.2" floodColor="#2A1500" floodOpacity="0.58" />
                <feDropShadow dx="0" dy="0" stdDeviation="1.6" floodColor="#FACC15" floodOpacity="0.22" />
              </filter>
            </defs>

            <g filter="url(#nyFoilShadow)">
              {/* First balloon digit: 2 */}
              <g transform="translate(2, 0) rotate(-6 24 32)">
                <FoilDigitPath digit="2" />
              </g>

              {/* Second balloon digit: 6 morphs/flips into 7 */}
              <g transform="translate(44, -1)">
                <g
                  key={show27 ? 'd7' : 'd6'}
                  className={show27 ? 'ny-digit-flip-in' : ''}
                  style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                  transform="rotate(8 24 32)"
                >
                  <FoilDigitPath digit={show27 ? '7' : '6'} />
                </g>
              </g>
            </g>
          </svg>
        </span>

        {/* Right Wordmark Half */}
        <span className="inline-flex items-center">
          {rightChars.map((ch, idx) => {
            const colorIdx = leftChars.length + idx;
            const color = GOOGLE_COLORS[colorIdx % GOOGLE_COLORS.length];
            const tilt = PLAYFUL_TILTS[(colorIdx + 1) % PLAYFUL_TILTS.length];
            const jump = PLAYFUL_JUMPS[(colorIdx + 1) % PLAYFUL_JUMPS.length];
            return (
              <span
                key={`r-${idx}-${ch}`}
                className={`ny-doodle-letter inline-block ${
                  isCelebrating ? 'ny-doodle-letter-party' : ''
                }`}
                style={
                  {
                    color,
                    '--ny-tilt': `${tilt}deg`,
                    '--ny-jump': `${jump}px`,
                    '--ny-delay': `${(idx + 1) * 0.055}s`,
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
