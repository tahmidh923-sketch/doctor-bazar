import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getMiddleBalloonRange,
  splitLabelGraphemes,
  tokenizeDoodleWordmark,
} from './doodleWordmark';

test('preserves Bengali conjuncts in ডাক্তার বাজার', () => {
  const parts = splitLabelGraphemes('ডাক্তার বাজার');
  assert.deepEqual(parts, ['ডা', 'ক্তা', 'র', ' ', 'বা', 'জা', 'র']);
});

test('assigns symmetrical middle balloons for ডাক্তার বাজার', () => {
  const tokens = tokenizeDoodleWordmark('ডাক্তার বাজার');
  const balloons = tokens.filter((t) => t.isBalloon).map((t) => t.text);
  const left = tokens.filter((t) => !t.isSpace && t.side === 'left').map((t) => t.text);
  const right = tokens.filter((t) => !t.isSpace && t.side === 'right').map((t) => t.text);

  assert.deepEqual(left, ['ডা', 'ক্তা']);
  assert.deepEqual(balloons, ['র', 'বা']);
  assert.deepEqual(right, ['জা', 'র']);
});

test('assigns balanced middle balloons for English label Daktar Bazar', () => {
  const tokens = tokenizeDoodleWordmark('Daktar Bazar');
  const balloons = tokens.filter((t) => t.isBalloon).map((t) => t.text);
  assert.equal(balloons.length, 2);
  assert.deepEqual(balloons, ['a', 'r']);
});

test('handles empty, whitespace, and short labels cleanly', () => {
  assert.deepEqual(tokenizeDoodleWordmark('   '), []);
  assert.deepEqual(getMiddleBalloonRange(0), [-1, -1]);
  assert.deepEqual(getMiddleBalloonRange(1), [0, 0]);
  assert.deepEqual(getMiddleBalloonRange(3), [1, 1]);

  const short = tokenizeDoodleWordmark('বাজার');
  assert.deepEqual(
    short.filter((t) => t.isBalloon).map((t) => t.text),
    ['জা'],
  );
});
