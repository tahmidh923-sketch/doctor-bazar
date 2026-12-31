export type DoodleLetterSide = 'left' | 'middle' | 'right';

export interface DoodleToken {
  text: string;
  isSpace: boolean;
  isBalloon: boolean;
  side: DoodleLetterSide;
  visibleIndex: number;
  visibleTotal: number;
  sideIndex: number;
}

/**
 * Splits text into visual grapheme clusters so Bengali conjuncts and vowel signs
 * (e.g. "ডা", "ক্তা", "র", "বা", "জা", "র") stay intact during animation.
 */
export function splitLabelGraphemes(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter('bn', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(trimmed), (part) => part.segment);
  }
  return Array.from(trimmed);
}

/**
 * Determines which visible grapheme indices form the center golden balloon pair,
 * mirroring the Google Doodle video where the middle glyphs inflate into 3D foil balloons
 * while outer glyphs dance outward.
 */
export function getMiddleBalloonRange(visibleCount: number): [number, number] {
  if (visibleCount <= 0) return [-1, -1];
  if (visibleCount <= 2) return [0, visibleCount - 1];
  if (visibleCount === 3) return [1, 1];
  const rightMid = Math.floor(visibleCount / 2);
  return [rightMid - 1, rightMid];
}

export function tokenizeDoodleWordmark(label: string): DoodleToken[] {
  const graphemes = splitLabelGraphemes(label);
  const visibleCount = graphemes.filter((g) => !/\s+/.test(g)).length;
  const [balloonStart, balloonEnd] = getMiddleBalloonRange(visibleCount);

  let visibleCursor = 0;
  let leftCursor = 0;
  let middleCursor = 0;
  let rightCursor = 0;

  return graphemes.map((text) => {
    if (/\s+/.test(text)) {
      return {
        text: '\u00A0',
        isSpace: true,
        isBalloon: false,
        side: 'middle',
        visibleIndex: -1,
        visibleTotal: visibleCount,
        sideIndex: 0,
      };
    }

    const idx = visibleCursor;
    visibleCursor += 1;

    if (idx >= balloonStart && idx <= balloonEnd) {
      const sideIndex = middleCursor;
      middleCursor += 1;
      return {
        text,
        isSpace: false,
        isBalloon: true,
        side: 'middle',
        visibleIndex: idx,
        visibleTotal: visibleCount,
        sideIndex,
      };
    }

    if (idx < balloonStart) {
      const sideIndex = leftCursor;
      leftCursor += 1;
      return {
        text,
        isSpace: false,
        isBalloon: false,
        side: 'left',
        visibleIndex: idx,
        visibleTotal: visibleCount,
        sideIndex,
      };
    }

    const sideIndex = rightCursor;
    rightCursor += 1;
    return {
      text,
      isSpace: false,
      isBalloon: false,
      side: 'right',
      visibleIndex: idx,
      visibleTotal: visibleCount,
      sideIndex,
    };
  });
}
