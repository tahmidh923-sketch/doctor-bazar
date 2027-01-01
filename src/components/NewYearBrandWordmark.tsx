import { useMemo } from 'react';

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

// Pure CSS confetti items (classes carry literal px trajectories — zero JS timers or calc(var()))
const NY_CONFETTI_CLASSES = [
  'ny-cf-0',
  'ny-cf-1',
  'ny-cf-2',
  'ny-cf-3',
  'ny-cf-4',
  'ny-cf-5',
  'ny-cf-6',
  'ny-cf-7',
  'ny-cf-8 hidden sm:block',
  'ny-cf-9 hidden sm:block',
  'ny-cf-10 hidden sm:block',
  'ny-cf-11 hidden sm:block',
] as const;

function FoilDigitPath({ digit }: { digit: '2' | '7' }) {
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
  const [leftWord, rightWord] = useMemo(() => splitWordmarkParts(label), [label]);
  const leftChars = useMemo(() => splitGraphemes(leftWord), [leftWord]);
  const rightChars = useMemo(() => splitGraphemes(rightWord), [rightWord]);

  return (
    <span
      role="img"
      aria-label={`${label} 2027`}
      data-testid="new-year-wordmark"
      data-phase="css-live"
      className="ny-wordmark-btn font-display relative my-2 inline-flex max-w-full items-center py-5 text-left select-none"
    >
      <span
        aria-hidden="true"
        className="relative inline-flex max-w-full flex-nowrap items-center whitespace-nowrap text-[clamp(1.65rem,6.9vw,2.35rem)] font-extrabold leading-[1.12] tracking-tight sm:text-[38px] md:text-[clamp(1.75rem,3vw,2.5rem)] lg:text-[42px] xl:text-[48px]"
      >
        {/* Left Wordmark Half — pure CSS bounce + color shift (works on low-end phones) */}
        <span className="inline-flex items-center">
          {leftChars.map((ch, idx) => (
            <span
              key={`l-${idx}-${ch}`}
              className={`ny-doodle-letter inline-block ny-pose-l${idx % 6} ny-color-${idx % 4}`}
            >
              {ch === ' ' ? '\u00A0' : ch}
            </span>
          ))}
        </span>

        {/* Center 3D Metallic Gold Foil Balloon 27 + lightweight CSS Confetti */}
        <span className="ny-balloon-slot ny-balloon-slot-open relative inline-flex shrink-0 items-center justify-center align-middle">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 z-0 h-0 w-0"
          >
            {NY_CONFETTI_CLASSES.map((cls, i) => (
              <span key={i} className={`ny-confetti-piece ${cls}`} />
            ))}
          </span>

          <svg
            viewBox="0 0 90 64"
            className="ny-balloon-svg ny-balloon-pop-27 relative z-10 h-[1.24em] w-[1.72em] overflow-visible"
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

            <g className="ny-foil-shadow-g">
              <g transform="translate(3, 1) rotate(-9 24 32)">
                <FoilDigitPath digit="2" />
              </g>
              <g transform="translate(41, -1)">
                <g transform="rotate(11 24 32)">
                  <FoilDigitPath digit="7" />
                </g>
              </g>
            </g>
          </svg>
        </span>

        {/* Right Wordmark Half — pure CSS bounce + color shift (works on low-end phones) */}
        <span className="inline-flex items-center">
          {rightChars.map((ch, idx) => {
            const colorIdx = leftChars.length + idx;
            return (
              <span
                key={`r-${idx}-${ch}`}
                className={`ny-doodle-letter inline-block ny-pose-r${idx % 6} ny-color-${colorIdx % 4}`}
              >
                {ch === ' ' ? '\u00A0' : ch}
              </span>
            );
          })}
        </span>
      </span>
    </span>
  );
}
