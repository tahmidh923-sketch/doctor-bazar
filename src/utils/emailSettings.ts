import type {
  EmailNotificationCategory,
  EmailNotificationPrefs,
} from '../types/domain';

export interface EmailCategoryMeta {
  id: EmailNotificationCategory;
  labelBn: string;
  labelEn: string;
}

export const EMAIL_NOTIFICATION_CATEGORIES: EmailCategoryMeta[] = [
  {
    id: 'rent_reminder',
    labelBn: 'মাসিক ভাড়ার বিল ও রিমাইন্ডার',
    labelEn: 'Monthly rent bills & reminders',
  },
  {
    id: 'payments',
    labelBn: 'পেমেন্ট অনুরোধ ও অনুমোদন',
    labelEn: 'Payment requests & approvals',
  },
  {
    id: 'notices',
    labelBn: 'বাজারের জরুরি নোটিশ',
    labelEn: 'Market urgent notices',
  },
  {
    id: 'complaints',
    labelBn: 'অভিযোগ ও মেরামত আপডেট',
    labelEn: 'Complaints & repair updates',
  },
];

const VALID_CATEGORY_IDS = new Set<EmailNotificationCategory>(
  EMAIL_NOTIFICATION_CATEGORIES.map((c) => c.id),
);

export function createDefaultEmailPrefs(): EmailNotificationPrefs {
  return {
    email: '',
    enabled: false,
    mode: 'all',
    selected: ['rent_reminder', 'payments'],
  };
}

export function normalizeEmailString(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase().slice(0, 120);
}

export function isValidEmailAddress(raw: string): boolean {
  const email = normalizeEmailString(raw);
  if (!email) return false;
  if (email.length > 120) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function normalizeEmailPrefs(raw: unknown): EmailNotificationPrefs {
  const defaults = createDefaultEmailPrefs();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }

  const candidate = raw as Partial<EmailNotificationPrefs>;
  const email = normalizeEmailString(candidate.email);
  const mode = candidate.mode === 'selected' ? 'selected' : 'all';
  const rawSelected = Array.isArray(candidate.selected) ? candidate.selected : defaults.selected;
  const deduped: EmailNotificationCategory[] = [];
  for (const item of rawSelected) {
    if (VALID_CATEGORY_IDS.has(item) && !deduped.includes(item)) {
      deduped.push(item);
    }
  }
  const enabled = Boolean(candidate.enabled) && isValidEmailAddress(email);

  return {
    email,
    enabled,
    mode,
    selected: deduped.length > 0 ? deduped : defaults.selected,
  };
}
