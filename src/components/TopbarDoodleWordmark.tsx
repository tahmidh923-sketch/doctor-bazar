import React, { useEffect, useMemo, useState } from 'react';
import { tokenizeDoodleWordmark } from '../utils/doodleWordmark';

export type TopbarDoodlePhase = 'idle' | 'inflate' | 'party' | 'settle';

// High-contrast Google Doodle palette (yellow adapts via CSS var for cream header legibility)
const DOODLE_COLORS = [
  '#4285F4', // Google Blue
  '#EA4335', // Google Red
  '#34A853', // Google Green
  'var(--topbar-doodle-yellow)', // Accessible Google Gold/Yellow
] as const;

interface OuterDanceSpec {
  dx: number;
  dy: number;
  rot: number;
  bobY: number;
  bobRot: number;
  dur: number;
  delay: number;
}

// Compact playful scatter offsets that stay cleanly clear of the AppLogo frame & Shop Rent subtitle
const LEFT_DANCE: OuterDanceSpec[] = [
  { dx: 0.5, dy: -3, rot: -12, bobY: -1.5, bobRot: -4, dur: 0.95, delay: 0.0 },
  { dx: 0.5, dy: 2, rot: 10, bobY: 1.5, bobRot: 4, dur: 1.05, delay: 0.1 },
  { dx: 0, dy: -2.5, rot: -11, bobY: -1.5, bobRot: -3.5, dur: 1.0, delay: 0.18 },
  { dx: 0.5, dy: 2, rot: 9, bobY: 1.5, bobRot: 3.5, dur: 1.1, delay: 0.06 },
];

const RIGHT_DANCE: OuterDanceSpec[] = [
  { dx: 3, dy: -3, rot: -12, bobY: -1.5, bobRot: -4, dur: 0.98, delay: 0.08 },
  { dx: 5, dy: 2, rot: 13, bobY: 1.5, bobRot: 4, dur: 1.08, delay: 0.14 },
  { dx: 3.5, dy: -2.5, rot: -10, bobY: -1.5, bobRot: -3.5, dur: 0.94, delay: 0.04 },
  { dx: 5.5, dy: 2, rot: 11, bobY: 1.5, bobRot: 3.5, dur: 1.12, delay: 0.2 },
];

interface ConfettiDot {
  id: number;
  x: number;
  yPeak: number;
  yEnd: number;
  rot: number;
  color: string;
  w: number;
  h: number;
  round: boolean;
  delay: number;
}

const TOPBAR_CONFETTI: ConfettiDot[] = [
  { id: 0, x: -42, yPeak: -14, yEnd: 26, rot: 195, color: '#EA4335', w: 5.5, h: 3, round: false, delay: 0.0 },
  { id: 1, x: -28, yPeak: -18, yEnd: 32, rot: -165, color: '#FBBC05', w: 4.5, h: 4.5, round: true, delay: 0.07 },
  { id: 2, x: -16, yPeak: -16, yEnd: 36, rot: 260, color: '#34A853', w: 6, h: 3, round: false, delay: 0.03 },
  { id: 3, x: -5, yPeak: -19, yEnd: 30, rot: -210, color: '#4285F4', w: 5, h: 3, round: false, delay: 0.12 },
  { id: 4, x: 8, yPeak: -18, yEnd: 34, rot: 185, color: '#EC4899', w: 4.5, h: 4.5, round: true, delay: 0.05 },
  { id: 5, x: 20, yPeak: -16, yEnd: 28, rot: -245, color: '#FBBC05', w: 6, h: 3, round: false, delay: 0.14 },
  { id: 6, x: 34, yPeak: -14, yEnd: 33, rot: 220, color: '#34A853', w: 5, h: 3, round: false, delay: 0.09 },
  { id: 7, x: 46, yPeak: -12, yEnd: 26, rot: -175, color: '#4285F4', w: 5.5, h: 3, round: false, delay: 0.18 },
  { id: 8, x: -36, yPeak: -6, yEnd: 38, rot: 145, color: '#EC4899', w: 4, h: 4, round: true, delay: 0.24 },
  { id: 9, x: -12, yPeak: -10, yEnd: 40, rot: -200, color: '#EA4335', w: 5.5, h: 2.8, round: false, delay: 0.3 },
  { id: 10, x: 16, yPeak: -9, yEnd: 42, rot: 270, color: '#4285F4', w: 4.2, h: 4.2, round: true, delay: 0.26 },
  { id: 11, x: 40, yPeak: -7, yEnd: 36, rot: -155, color: '#EA4335', w: 5.5, h: 2.8, round: false, delay: 0.34 },
  { id: 12, x: -22, yPeak: -13, yEnd: 24, rot: 190, color: '#4285F4', w: 4.5, h: 2.8, round: false, delay: 0.48 },
  { id: 13, x: 4, yPeak: -15, yEnd: 26, rot: -225, color: '#34A853', w: 4.2, h: 4.2, round: true, delay: 0.56 },
  { id: 14, x: 26, yPeak: -12, yEnd: 28, rot: 240, color: '#FBBC05', w: 5, h: 2.8, round: false, delay: 0.5 },
  { id: 15, x: -2, yPeak: -9, yEnd: 38, rot: -180, color: '#FBBC05', w: 4.5, h: 4.5, round: true, delay: 0.64 },
];

interface TopbarDoodleWordmarkProps {
  label: string;
}

export function TopbarDoodleWordmark({ label }: TopbarDoodleWordmarkProps) {
  const [phase, setPhase] = useState<TopbarDoodlePhase>('idle');
  const [burstKey, setBurstKey] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  const tokens = useMemo(() => tokenizeDoodleWordmark(label), [label]);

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
      setPhase('idle');
      return;
    }

    let timers: number[] = [];
    const clearAll = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
    };

    const runLoop = () => {
      clearAll();
      // 0.0s -> 1.7s: Normal calm text
      setPhase('idle');
      // 1.7s -> 2.45s: Middle letters puff into 3D golden foil balloons
      timers.push(window.setTimeout(() => setPhase('inflate'), 1700));
      // 2.45s -> 6.85s: Outer letters dance & scatter + colorful confetti falls
      timers.push(
        window.setTimeout(() => {
          setBurstKey((k) => k + 1);
          setPhase('party');
        }, 2450),
      );
      // 6.85s -> 8.1s: Smoothly return to normal alignment & color
      timers.push(window.setTimeout(() => setPhase('settle'), 6850));
      // 8.1s -> 9.4s: Rest normal, then repeat
      timers.push(window.setTimeout(runLoop, 9400));
    };

    runLoop();
    return clearAll;
  }, [reducedMotion]);

  const isInflated = phase === 'inflate' || phase === 'party';
  const isPartying = phase === 'party';
  const showColors = phase === 'inflate' || phase === 'party';

  let outerColorCursor = 0;

  return (
    <span
      data-testid="topbar-doodle-wordmark"
      data-phase={phase}
      className="topbar-doodle-root relative inline-flex items-baseline whitespace-nowrap overflow-visible"
    >
      {/* Colorful Confetti Bursting & Falling from the middle golden balloons */}
      {isPartying && !reducedMotion ? (
        <span
          key={`tb-cf-${burstKey}`}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 z-40 h-0 w-0"
        >
          {TOPBAR_CONFETTI.map((dot) => (
            <span
              key={dot.id}
              className="topbar-doodle-confetti"
              style={
                {
                  backgroundColor: dot.color,
                  width: `${dot.w}px`,
                  height: `${dot.h}px`,
                  borderRadius: dot.round ? '9999px' : '1.5px',
                  '--tb-x': `${dot.x}px`,
                  '--tb-peak': `${dot.yPeak}px`,
                  '--tb-end': `${dot.yEnd}px`,
                  '--tb-rot': `${dot.rot}deg`,
                  '--tb-delay': `${dot.delay}s`,
                } as React.CSSProperties
              }
            />
          ))}
        </span>
      ) : null}

      {tokens.map((token, idx) => {
        if (token.isSpace) {
          return (
            <span
              key={`sp-${idx}`}
              aria-hidden="true"
              className={`topbar-doodle-space inline-block ${
                isInflated ? 'topbar-doodle-space-open' : ''
              }`}
            >
              {'\u00A0'}
            </span>
          );
        }

        if (token.isBalloon) {
          const isFirst = token.sideIndex === 0;
          return (
            <span
              key={`bl-${idx}-${token.text}`}
              className={`topbar-doodle-char topbar-doodle-balloon inline-block ${
                isInflated ? 'topbar-doodle-balloon-on' : ''
              } ${isPartying ? 'topbar-doodle-balloon-bob' : ''} ${
                isFirst ? 'topbar-doodle-balloon-a' : 'topbar-doodle-balloon-b'
              }`}
            >
              {token.text}
            </span>
          );
        }

        const color = DOODLE_COLORS[outerColorCursor % DOODLE_COLORS.length];
        outerColorCursor += 1;

        const spec =
          token.side === 'left'
            ? LEFT_DANCE[token.sideIndex % LEFT_DANCE.length]
            : RIGHT_DANCE[token.sideIndex % RIGHT_DANCE.length];

        return (
          <span
            key={`ot-${idx}-${token.text}`}
            className={`topbar-doodle-char topbar-doodle-outer inline-block ${
              isPartying ? 'topbar-doodle-outer-dance' : ''
            }`}
            style={
              {
                color: showColors ? color : undefined,
                '--td-dx': isInflated ? `${token.side === 'left' ? 0 : 3}px` : '0px',
                '--td-dy': isPartying ? `${spec.dy}px` : '0px',
                '--td-rot': isPartying ? `${spec.rot}deg` : '0px',
                '--td-sx': `${spec.dx}px`,
                '--td-bob-y': `${spec.bobY}px`,
                '--td-bob-rot': `${spec.bobRot}deg`,
                '--td-dur': `${spec.dur}s`,
                '--td-delay': `${spec.delay}s`,
              } as React.CSSProperties
            }
          >
            {token.text}
          </span>
        );
      })}
    </span>
  );
}
