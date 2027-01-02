import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectMobilePlatform,
  getWalletAppLinks,
  normalizeWalletNumber,
} from './paymentAppLinks';

test('normalizeWalletNumber converts Bangla digits, spaces, and +880 prefix cleanly', () => {
  assert.equal(normalizeWalletNumber('০১৭১২-৩৪৫৬৭৮'), '01712345678');
  assert.equal(normalizeWalletNumber('+880 1712 345678'), '01712345678');
  assert.equal(normalizeWalletNumber('8801812345678'), '01812345678');
  assert.equal(normalizeWalletNumber('01911 223344'), '01911223344');
});

test('detectMobilePlatform identifies Android, iOS, and desktop user agents', () => {
  assert.equal(
    detectMobilePlatform('Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36'),
    'android',
  );
  assert.equal(
    detectMobilePlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15'),
    'ios',
  );
  assert.equal(
    detectMobilePlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0'),
    'other',
  );
});

test('getWalletAppLinks returns Android intent, iOS scheme, and desktop store links', () => {
  const androidBkash = getWalletAppLinks('bkash', 'Linux; Android 14');
  assert.equal(androidBkash.packageName, 'com.bKash.customerapp');
  assert.equal(androidBkash.platform, 'android');
  assert.equal(androidBkash.openInNewTab, false);
  assert.ok(androidBkash.primaryHref.startsWith('intent://#Intent;package=com.bKash.customerapp;'));
  assert.ok(androidBkash.primaryHref.includes('scheme=bkash;'));
  assert.ok(!androidBkash.primaryHref.includes('category=android.intent.category.LAUNCHER'));
  assert.ok(androidBkash.primaryHref.includes('S.browser_fallback_url='));
  assert.equal(androidBkash.ussdDialHref, 'tel:*247%23');

  const androidNagad = getWalletAppLinks('nagad', 'Linux; Android 14');
  assert.ok(androidNagad.primaryHref.startsWith('intent://#Intent;package=com.konasl.nagad;'));
  assert.ok(androidNagad.primaryHref.includes('scheme=nagad;'));
  assert.ok(!androidNagad.primaryHref.includes('category=android.intent.category.LAUNCHER'));
  assert.ok(androidNagad.primaryHref.includes('S.browser_fallback_url='));

  const iosNagad = getWalletAppLinks('nagad', 'iPhone; CPU iPhone OS 17');
  assert.equal(iosNagad.packageName, 'com.konasl.nagad');
  assert.equal(iosNagad.primaryHref, 'nagad://');
  assert.equal(iosNagad.openInNewTab, false);
  assert.equal(iosNagad.ussdDialHref, 'tel:*167%23');

  const desktopBkash = getWalletAppLinks('bkash', 'Windows NT 10.0');
  assert.equal(desktopBkash.primaryHref, 'https://play.google.com/store/apps/details?id=com.bKash.customerapp');
  assert.equal(desktopBkash.openInNewTab, true);
});

test('buildPaymentSmsMessage and buildPaymentSmsHref format Bengali and recipient sms links', async () => {
  const { buildPaymentSmsMessage, buildPaymentSmsHref } = await import('./paymentAppLinks');
  const bnMsg = buildPaymentSmsMessage({
    tenantName: 'Lal',
    senderPhone: '০১৭১১-২২৩৩৪৪',
    amount: 5000,
    methodLabel: 'বিকাশ',
    transactionId: 'TRX9988',
    note: 'ডিসেম্বরের ভাড়া',
  });
  assert.ok(bnMsg.includes('Lal'));
  assert.ok(bnMsg.includes('01711223344'));
  assert.ok(bnMsg.includes('৳5000'));
  assert.ok(bnMsg.includes('বিকাশ'));
  assert.ok(bnMsg.includes('TrxID: TRX9988'));
  assert.ok(bnMsg.includes('(ডিসেম্বরের ভাড়া)'));

  assert.equal(
    buildPaymentSmsHref('০১৭৯৬২২১৪৫০', 'hello'),
    'sms:01796221450?body=hello',
  );
  assert.equal(buildPaymentSmsHref('', 'hello'), 'sms:?body=hello');
});

