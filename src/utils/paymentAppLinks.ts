import { toAsciiDigits } from './rentLogic';

export type WalletMethod = 'bkash' | 'nagad';

export interface WalletAppLinks {
  method: WalletMethod;
  packageName: string;
  playStoreUrl: string;
  appStoreUrl: string;
  androidIntentUrl: string;
  iosSchemeUrl: string;
  ussdDialHref: string;
  ussdCode: string;
  primaryHref: string;
  platform: 'android' | 'ios' | 'other';
  openInNewTab: boolean;
}

const WALLET_CONFIG: Record<
  WalletMethod,
  {
    packageName: string;
    androidScheme: string;
    playStoreUrl: string;
    appStoreUrl: string;
    iosSchemeUrl: string;
    ussdCode: string;
    ussdDialHref: string;
  }
> = {
  bkash: {
    packageName: 'com.bKash.customerapp',
    androidScheme: 'bkash',
    playStoreUrl: 'https://play.google.com/store/apps/details?id=com.bKash.customerapp',
    appStoreUrl: 'https://apps.apple.com/us/app/bkash/id1351183172',
    iosSchemeUrl: 'bkash://',
    ussdCode: '*247#',
    ussdDialHref: 'tel:*247%23',
  },
  nagad: {
    packageName: 'com.konasl.nagad',
    androidScheme: 'nagad',
    playStoreUrl: 'https://play.google.com/store/apps/details?id=com.konasl.nagad',
    appStoreUrl: 'https://apps.apple.com/app/nagad/id1463140902',
    iosSchemeUrl: 'nagad://',
    ussdCode: '*167#',
    ussdDialHref: 'tel:*167%23',
  },
};

export function normalizeWalletNumber(raw: string): string {
  const ascii = toAsciiDigits(raw || '').replace(/[^\d+]/g, '');
  if (ascii.startsWith('+880') && ascii.length >= 13) {
    return `0${ascii.slice(4)}`;
  }
  if (ascii.startsWith('880') && ascii.length >= 13) {
    return `0${ascii.slice(3)}`;
  }
  return ascii.replace(/\+/g, '');
}

export function detectMobilePlatform(userAgent?: string): 'android' | 'ios' | 'other' {
  const ua = (
    userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  ).toLowerCase();
  if (ua.includes('android')) return 'android';
  if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) return 'ios';
  return 'other';
}

export function getWalletAppLinks(method: WalletMethod, userAgent?: string): WalletAppLinks {
  const cfg = WALLET_CONFIG[method];
  const platform = detectMobilePlatform(userAgent);
  const encodedFallback = encodeURIComponent(cfg.playStoreUrl);
  const androidIntentUrl = `intent://#Intent;package=${cfg.packageName};scheme=${cfg.androidScheme};S.browser_fallback_url=${encodedFallback};end`;

  let primaryHref = cfg.playStoreUrl;
  let openInNewTab = true;
  if (platform === 'android') {
    primaryHref = androidIntentUrl;
    openInNewTab = false;
  } else if (platform === 'ios') {
    primaryHref = cfg.iosSchemeUrl;
    openInNewTab = false;
  }

  return {
    method,
    packageName: cfg.packageName,
    playStoreUrl: cfg.playStoreUrl,
    appStoreUrl: cfg.appStoreUrl,
    androidIntentUrl,
    iosSchemeUrl: cfg.iosSchemeUrl,
    ussdDialHref: cfg.ussdDialHref,
    ussdCode: cfg.ussdCode,
    primaryHref,
    platform,
    openInNewTab,
  };
}

export interface PaymentSmsInput {
  tenantName: string;
  senderPhone: string;
  amount: number | string;
  methodLabel: string;
  transactionId?: string;
  note?: string;
  isEn?: boolean;
}

export function buildPaymentSmsMessage(input: PaymentSmsInput): string {
  const name = (input.tenantName || '').trim() || (input.isEn ? 'Shopkeeper' : 'দোকানদার');
  const sender = normalizeWalletNumber(input.senderPhone || '') || (input.senderPhone || '').trim();
  const rawAmount = typeof input.amount === 'number' ? String(input.amount) : (input.amount || '').trim();
  const cleanAmt = rawAmount.replace(/[^\d.]/g, '');
  const trx = (input.transactionId || '').trim();
  const note = (input.note || '').trim();

  if (input.isEn) {
    const parts = [
      `Assalamu Alaikum, I am ${name}.`,
      `I sent ${cleanAmt ? `Tk ${cleanAmt}` : 'rent'} via ${input.methodLabel} from ${sender || 'my number'}.`,
    ];
    if (trx) parts.push(`TrxID: ${trx}`);
    if (note) parts.push(`(${note})`);
    return parts.join(' ');
  }

  const parts = [
    `আসসালামু আলাইকুম, আমি ${name}।`,
    `${input.methodLabel} নাম্বার ${sender || 'আমার নাম্বার'} থেকে ${cleanAmt ? `৳${cleanAmt}` : 'ভাড়া'} পাঠিয়েছি।`,
  ];
  if (trx) parts.push(`TrxID: ${trx}`);
  if (note) parts.push(`(${note})`);
  return parts.join(' ');
}

export function buildPaymentSmsHref(adminPhone: string, body: string): string {
  const recipient = normalizeWalletNumber(adminPhone || '');
  const encodedBody = encodeURIComponent(body);
  return recipient ? `sms:${recipient}?body=${encodedBody}` : `sms:?body=${encodedBody}`;
}

