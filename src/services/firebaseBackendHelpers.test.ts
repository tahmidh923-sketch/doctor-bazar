import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPublicAgreementPayload,
  cleanAmount,
  cleanLocationCity,
  cleanText,
  isAdminEmail,
  isMonthKey,
  isValidMediaDataUrl,
  makeEntityId,
  normalizeEmail,
  parseApiUrl,
  pickNominatimLabel,
  sanitizeEmailCategories,
  sanitizeId,
} from './firebaseBackendHelpers';

describe('firebaseBackendHelpers', () => {
  it('validates admin email strictly (case-insensitive, trimmed)', () => {
    assert.equal(isAdminEmail('tahmidh923@gmail.com'), true);
    assert.equal(isAdminEmail('  TAHMIDH923@GMAIL.COM  '), true);
    assert.equal(isAdminEmail('other@gmail.com'), false);
    assert.equal(isAdminEmail(null), false);
    assert.equal(isAdminEmail(''), false);
  });

  it('normalizes emails and sanitizes IDs safely', () => {
    assert.equal(normalizeEmail('  User@Example.COM '), 'user@example.com');
    assert.equal(normalizeEmail(123), '');
    assert.equal(sanitizeId('shop-1/../../etc', 's'), 'shop-1_______etc');
    assert.equal(sanitizeId('   ', 's').startsWith('s_'), true);
  });

  it('clamps text and monetary amounts safely', () => {
    assert.equal(cleanText('  hello world  ', 5), 'hello');
    assert.equal(cleanText(null, 10), '');
    assert.equal(cleanAmount('1250.6'), 1251);
    assert.equal(cleanAmount(-500), 0);
    assert.equal(cleanAmount('NaN'), 0);
    assert.equal(cleanAmount(999_999_999), 10_000_000);
  });

  it('validates month keys and safe image data URLs', () => {
    assert.equal(isMonthKey('2026-04'), true);
    assert.equal(isMonthKey('2026-12'), true);
    assert.equal(isMonthKey('2026-00'), false);
    assert.equal(isMonthKey('2026-13'), false);
    assert.equal(isMonthKey('26-04'), false);

    assert.equal(isValidMediaDataUrl('', 100), true);
    assert.equal(isValidMediaDataUrl('/owner-avatar.jpg', 100), true);
    assert.equal(isValidMediaDataUrl('data:image/png;base64,iVBORw0KGgo=', 1000), true);
    assert.equal(isValidMediaDataUrl('data:image/svg+xml;base64,PHN2Zz4=', 1000), false);
    assert.equal(isValidMediaDataUrl('javascript:alert(1)', 1000), false);
    assert.equal(isValidMediaDataUrl('data:image/jpeg;base64,AAAA', 10), false);
  });

  it('parses API routes and query params cleanly', () => {
    const parsed = parseApiUrl('/api/admin/shops/shop_1/?month=2026-04');
    assert.equal(parsed.pathname, '/api/admin/shops/shop_1');
    assert.deepEqual(parsed.segments, ['api', 'admin', 'shops', 'shop_1']);
    assert.equal(parsed.params.get('month'), '2026-04');
  });

  it('sanitizes email categories and builds bounded public agreement payload', () => {
    assert.deepEqual(
      sanitizeEmailCategories(['payments', 'invalid', 'payments', 'notices']),
      ['payments', 'notices'],
    );
    const ag = buildPublicAgreementPayload('owner_1', undefined);
    assert.equal(ag.ownerId, 'owner_1');
    assert.equal(Array.isArray(ag.rulesBn), true);
    assert.equal(Array.isArray(ag.pledgeLinesBn), true);
    assert.equal(typeof ag.headingBn, 'string');
    assert.equal(makeEntityId('shop').startsWith('shop_'), true);
  });

  it('cleans Nominatim location labels accurately', () => {
    assert.equal(cleanLocationCity('Barishal District'), 'Barishal');
    assert.equal(cleanLocationCity('বরিশাল জেলা'), 'বরিশাল');
    assert.equal(
      pickNominatimLabel({ village: 'Mridharhat', state_district: 'Barishal District' }),
      'Mridharhat, Barishal',
    );
    assert.equal(pickNominatimLabel({ road: 'Main Road' }), 'Main Road');
    assert.equal(pickNominatimLabel(undefined), '');
  });
});
