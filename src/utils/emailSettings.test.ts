import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDefaultEmailPrefs,
  isValidEmailAddress,
  normalizeEmailPrefs,
} from './emailSettings';

test('isValidEmailAddress accepts valid emails and rejects malformed values', () => {
  assert.equal(isValidEmailAddress('Tahmid@Gmail.com '), true);
  assert.equal(isValidEmailAddress('shop.owner+1@domain.co.uk'), true);
  assert.equal(isValidEmailAddress(''), false);
  assert.equal(isValidEmailAddress('not-an-email'), false);
  assert.equal(isValidEmailAddress('user@domain'), false);
  assert.equal(isValidEmailAddress('user @domain.com'), false);
});

test('normalizeEmailPrefs sanitizes mode, deduplicates categories, and disables without valid email', () => {
  const disabledInvalid = normalizeEmailPrefs({
    email: 'bad-email',
    enabled: true,
    mode: 'selected',
    selected: ['payments', 'payments', 'invalid'],
  });
  assert.equal(disabledInvalid.enabled, false);
  assert.equal(disabledInvalid.mode, 'selected');
  assert.deepEqual(disabledInvalid.selected, ['payments']);

  const valid = normalizeEmailPrefs({
    email: '  OWNER@Example.COM ',
    enabled: true,
    mode: 'selected',
    selected: ['rent_reminder', 'notices'],
  });
  assert.equal(valid.email, 'owner@example.com');
  assert.equal(valid.enabled, true);
  assert.equal(valid.mode, 'selected');
  assert.deepEqual(valid.selected, ['rent_reminder', 'notices']);

  assert.deepEqual(normalizeEmailPrefs(null), createDefaultEmailPrefs());
});
