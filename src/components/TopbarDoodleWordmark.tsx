import { useMemo } from 'react';
import { tokenizeDoodleWordmark } from '../utils/doodleWordmark';

interface TopbarDoodleWordmarkProps {
  label: string;
}

// Pure CSS confetti items (classes control literal px trajectories — zero JS timers or calc(var()))
const CONFETTI_CLASSES = [
  'td-cf-0',
  'td-cf-1',
  'td-cf-2',
  'td-cf-3',
  'td-cf-4',
  'td-cf-5',
  'td-cf-6',
  'td-cf-7',
  'td-cf-8 hidden sm:block',
  'td-cf-9 hidden sm:block',
  'td-cf-10 hidden sm:block',
  'td-cf-11 hidden sm:block',
] as const;

export function TopbarDoodleWordmark({ label }: TopbarDoodleWordmarkProps) {
  const tokens = useMemo(() => tokenizeDoodleWordmark(label), [label]);

  let outerCursor = 0;

  return (
    <span
      data-testid="topbar-doodle-wordmark"
      data-phase="css-live"
      className="topbar-doodle-root relative inline-flex items-baseline whitespace-nowrap overflow-visible"
    >
      {/* Lightweight pure-CSS confetti bursting & falling continuously */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 z-40 h-0 w-0"
      >
        {CONFETTI_CLASSES.map((cls, i) => (
          <span key={i} className={`topbar-doodle-confetti ${cls}`} />
        ))}
      </span>

      {tokens.map((token, idx) => {
        if (token.isSpace) {
          return (
            <span
              key={`sp-${idx}`}
              aria-hidden="true"
              className="topbar-doodle-space inline-block"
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
                isFirst ? 'topbar-doodle-balloon-a' : 'topbar-doodle-balloon-b'
              }`}
            >
              {token.text}
            </span>
          );
        }

        const colorSlot = outerCursor % 4;
        const danceSlot = outerCursor % 4;
        outerCursor += 1;
        const isRight = token.side === 'right';

        return (
          <span
            key={`ot-${idx}-${token.text}`}
            className={`topbar-doodle-char topbar-doodle-outer inline-block ${
              isRight ? 'td-side-r' : 'td-side-l'
            } td-dance-${danceSlot} td-color-${colorSlot}`}
          >
            {token.text}
          </span>
        );
      })}
    </span>
  );
}
