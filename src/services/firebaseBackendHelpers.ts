import type { ApplicationAgreement, EmailNotificationCategory, PaymentMethod } from '../types/domain';
import { cloneDefaultAgreement, normalizeApplicationAgreement } from '../utils/agreementConfig';
import { normalizePhone } from '../utils/rentLogic';

export const ADMIN_EMAIL = 'tahmidh923@gmail.com';
export const PHONE_AUTH_DOMAIN = 'daktarbazar.app';
export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const ALLOWED_METHODS: PaymentMethod[] = ['cash', 'bkash', 'nagad', 'rocket', 'bank'];
export const ALLOWED_COMPLAINT_STATUSES = ['open', 'in_progress', 'resolved'] as const;
export const ALLOWED_EMAIL_CATEGORIES: EmailNotificationCategory[] = [
  'rent_reminder',
  'payments',
  'notices',
  'complaints',
];

export function phoneToAuthEmail(rawPhone: string): string {
  const digits = normalizePhone(rawPhone);
  if (!digits || !/^\d{6,15}$/.test(digits)) return '';
  return `p_${digits}@${PHONE_AUTH_DOMAIN}`;
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === ADMIN_EMAIL;
}

export function normalizeEmail(email: unknown): string {
  if (typeof email !== 'string') return '';
  return email.trim().toLowerCase().slice(0, 160);
}

export function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  if (cleaned && ID_REGEX.test(cleaned)) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`;
}

export function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

export function cleanAmount(raw: unknown, max = 10_000_000): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(max, Math.round(n));
}

export function clampStrList(arr: unknown, maxItems: number, maxLen = 400): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((x): x is string => typeof x === 'string')
    .slice(0, maxItems)
    .map((s) => s.slice(0, maxLen));
}

export function isMonthKey(raw: unknown): raw is string {
  return typeof raw === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw);
}

export function isValidMediaDataUrl(raw: string, maxLen: number): boolean {
  if (raw === '' || raw === '/owner-avatar.jpg') return true;
  if (raw.length > maxLen) return false;
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw);
}

export function isValidPaymentQrDataUrl(raw: string, maxLen = 300_000): boolean {
  if (raw === '') return true;
  if (raw.length > maxLen) return false;
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw);
}

export function makeEntityId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${rand}`;
}

export function buildPublicAgreementPayload(
  ownerId: string,
  agreement: ApplicationAgreement | undefined,
): Record<string, unknown> {
  const ag = normalizeApplicationAgreement(agreement ?? cloneDefaultAgreement());
  return {
    ownerId,
    stepLabelBn: cleanText(ag.stepLabelBn, 120),
    stepLabelEn: cleanText(ag.stepLabelEn, 120),
    headingBn: cleanText(ag.headingBn, 160),
    headingEn: cleanText(ag.headingEn, 160),
    introBn: cleanText(ag.introBn, 400),
    introEn: cleanText(ag.introEn, 400),
    hadithTitleBn: cleanText(ag.hadithTitleBn, 160),
    hadithTitleEn: cleanText(ag.hadithTitleEn, 160),
    agreeQuestionBn: cleanText(ag.agreeQuestionBn, 240),
    agreeQuestionEn: cleanText(ag.agreeQuestionEn, 240),
    pendingMessageBn: cleanText(ag.pendingMessageBn, 600),
    pendingMessageEn: cleanText(ag.pendingMessageEn, 600),
    pledgeLinesBn: clampStrList(ag.pledgeLinesBn, 25),
    pledgeLinesEn: clampStrList(ag.pledgeLinesEn, 25),
    rulesBn: clampStrList(ag.rulesBn, 30),
    rulesEn: clampStrList(ag.rulesEn, 30),
  };
}

export function sanitizeEmailCategories(raw: unknown): EmailNotificationCategory[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<string>(ALLOWED_EMAIL_CATEGORIES);
  const out: EmailNotificationCategory[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && valid.has(item) && !out.includes(item as EmailNotificationCategory)) {
      out.push(item as EmailNotificationCategory);
    }
  }
  return out.slice(0, 10);
}

export interface ParsedApiRoute {
  pathname: string;
  params: URLSearchParams;
  segments: string[];
}

export function parseApiUrl(url: string): ParsedApiRoute {
  const [rawPath, rawQuery = ''] = url.split('?');
  const pathname = (rawPath || '/').replace(/\/+$/, '') || '/';
  const segments = pathname.split('/').filter(Boolean);
  return {
    pathname,
    params: new URLSearchParams(rawQuery),
    segments,
  };
}

export function cleanLocationCity(raw: string): string {
  return raw
    .replace(/\s*(District|Division|City Corporation|Metropolitan)\s*$/i, '')
    .replace(/\s*(জেলা|বিভাগ|সিটি কর্পোরেশন|মহানগরী)\s*$/u, '')
    .trim();
}

export function pickNominatimLabel(addr: Record<string, string | undefined> | undefined): string {
  if (!addr) return '';
  const area =
    addr.suburb ||
    addr.town ||
    addr.village ||
    addr.quarter ||
    addr.neighbourhood ||
    addr.hamlet ||
    addr.locality ||
    addr.residential ||
    '';
  const rawCity =
    addr.city ||
    addr.municipality ||
    addr.state_district ||
    addr.county ||
    addr.city_district ||
    '';
  const city = cleanLocationCity(rawCity);
  const parts: string[] = [];
  for (const part of [area.trim(), city]) {
    if (part && !parts.some((p) => p.toLowerCase() === part.toLowerCase())) {
      parts.push(part);
    }
  }
  if (parts.length === 0 && addr.road) {
    return addr.road.trim();
  }
  return parts.slice(0, 2).join(', ');
}
