import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PHONE_AUTH_DOMAIN,
  buildPublicAgreementPayload,
  cleanAmount,
  cleanLocationCity,
  cleanText,
  isAdminEmail,
  isMonthKey,
  isValidMediaDataUrl,
  isValidPaymentQrDataUrl,
  normalizeEmail,
  parseApiUrl,
  phoneToAuthEmail,
  pickNominatimLabel,
  sanitizeEmailCategories,
  sanitizeId,
} from './firebaseBackendHelpers';

test('phoneToAuthEmail converts BD mobile formats to deterministic synthetic email', () => {
  assert.equal(phoneToAuthEmail('01712-345678'), `p_01712345678@${PHONE_AUTH_DOMAIN}`);
  assert.equal(phoneToAuthEmail('01712 345 678'), `p_01712345678@${PHONE_AUTH_DOMAIN}`);
  assert.equal(phoneToAuthEmail('০১৭১২৩৪৫৬৭৮'), `p_01712345678@${PHONE_AUTH_DOMAIN}`);
  assert.equal(phoneToAuthEmail('8801712345678'), `p_01712345678@${PHONE_AUTH_DOMAIN}`);
  assert.equal(phoneToAuthEmail('+880 1712-345678'), `p_01712345678@${PHONE_AUTH_DOMAIN}`);
});

test('phoneToAuthEmail rejects invalid or too-short inputs', () => {
  assert.equal(phoneToAuthEmail(''), '');
  assert.equal(phoneToAuthEmail('123'), '');
  assert.equal(phoneToAuthEmail('abc'), '');
  assert.equal(phoneToAuthEmail('12345678901234567890'), '');
});

test('isAdminEmail matches configured owner email case-insensitively', () => {
  assert.equal(isAdminEmail('tahmidh923@gmail.com'), true);
  assert.equal(isAdminEmail('  TahmidH923@GMAIL.COM '), true);
  assert.equal(isAdminEmail('other@example.com'), false);
  assert.equal(isAdminEmail(null), false);
  assert.equal(isAdminEmail(undefined), false);
});

test('normalizeEmail trims, lowercases, and clamps length', () => {
  assert.equal(normalizeEmail('  Test@Example.COM '), 'test@example.com');
  assert.equal(normalizeEmail(123), '');
  assert.equal(normalizeEmail('a'.repeat(300)).length, 160);
});

test('sanitizeId preserves valid tokens and strips unsafe characters', () => {
  assert.equal(sanitizeId('shop_12-a', 'shop'), 'shop_12-a');
  assert.equal(sanitizeId('bad/id?x=1', 'shop'), 'bad_id_x_1');
  assert.match(sanitizeId('', 'inv'), /^inv_\d+$/);
});

test('cleanText and cleanAmount sanitize bounds safely', () => {
  assert.equal(cleanText('  hello  ', 4), 'hell');
  assert.equal(cleanText(null, 20), '');
  assert.equal(cleanAmount('1500.6'), 1501);
  assert.equal(cleanAmount(-50), 0);
  assert.equal(cleanAmount('NaN'), 0);
  assert.equal(cleanAmount(99_000_000, 10_000), 10_000);
});

test('isMonthKey validates YYYY-MM format strictly', () => {
  assert.equal(isMonthKey('2026-01'), true);
  assert.equal(isMonthKey('2026-12'), true);
  assert.equal(isMonthKey('2026-00'), false);
  assert.equal(isMonthKey('2026-13'), false);
  assert.equal(isMonthKey('2026-1'), false);
  assert.equal(isMonthKey(202601), false);
});

test('isValidMediaDataUrl accepts safe image formats and rejects SVG/script payloads', () => {
  assert.equal(isValidMediaDataUrl('', 500), true);
  assert.equal(isValidMediaDataUrl('/owner-avatar.jpg', 500), true);
  assert.equal(isValidMediaDataUrl('data:image/png;base64,iVBORw0KGgo=', 500), true);
  assert.equal(isValidMediaDataUrl('data:image/svg+xml;base64,PHN2Zz4=', 500), false);
  assert.equal(isValidMediaDataUrl('javascript:alert(1)', 500), false);
  assert.equal(isValidMediaDataUrl('data:image/png;base64,AAAA', 10), false);
});

test('isValidPaymentQrDataUrl allows empty or valid image data URLs only', () => {
  assert.equal(isValidPaymentQrDataUrl('', 500), true);
  assert.equal(isValidPaymentQrDataUrl('data:image/png;base64,iVBORw0KGgo=', 500), true);
  assert.equal(isValidPaymentQrDataUrl('data:image/jpeg;base64,/9j/4AAQ=', 500), true);
  assert.equal(isValidPaymentQrDataUrl('data:image/webp;base64,UklGRg==', 500), true);
  assert.equal(isValidPaymentQrDataUrl('/owner-avatar.jpg', 500), false);
  assert.equal(isValidPaymentQrDataUrl('data:image/svg+xml;base64,PHN2Zz4=', 500), false);
  assert.equal(isValidPaymentQrDataUrl('https://example.com/qr.png', 500), false);
  assert.equal(isValidPaymentQrDataUrl('data:image/png;base64,AAAA', 10), false);
});

test('parseApiUrl splits pathname, segments, and query parameters', () => {
  const parsed = parseApiUrl('/api/admin/invoices/?month=2026-05&status=due');
  assert.equal(parsed.pathname, '/api/admin/invoices');
  assert.deepEqual(parsed.segments, ['api', 'admin', 'invoices']);
  assert.equal(parsed.params.get('month'), '2026-05');
  assert.equal(parsed.params.get('status'), 'due');
});

test('sanitizeEmailCategories deduplicates and keeps only valid categories', () => {
  assert.deepEqual(
    sanitizeEmailCategories(['payments', 'invalid', 'payments', 'notices', 'complaints']),
    ['payments', 'notices', 'complaints'],
  );
  assert.deepEqual(sanitizeEmailCategories('payments'), []);
});

test('buildPublicAgreementPayload sets ownerId and clamps fields', () => {
  const payload = buildPublicAgreementPayload('uid_123', undefined);
  assert.equal(payload.ownerId, 'uid_123');
  assert.equal(typeof payload.headingBn, 'string');
  assert.equal(Array.isArray(payload.rulesBn), true);
});

test('cleanLocationCity and pickNominatimLabel format Bengali and English labels', () => {
  assert.equal(cleanLocationCity('Barishal District'), 'Barishal');
  assert.equal(cleanLocationCity('বরিশাল জেলা'), 'বরিশাল');
  assert.equal(
    pickNominatimLabel({ village: 'Mridharhat', county: 'Barishal District' }),
    'Mridharhat, Barishal',
  );
  assert.equal(pickNominatimLabel({ road: 'Station Road' }), 'Station Road');
  assert.equal(pickNominatimLabel(undefined), '');
});
