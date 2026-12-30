import { getBangladeshTodayIso } from './monthlyRollover';
import { formatMonthLabel, formatTaka, toBanglaDigits } from './rentLogic';

export const DEFAULT_REMINDER_START_DAY = 4;
export const RENT_NOTIF_ENABLED_KEY = 'bk_rent_notif_enabled_v1';
export const RENT_NOTIF_LAST_DAY_KEY = 'bk_rent_notif_last_day_v1';

export type RentReminderPhase = 'upcoming' | 'due_today' | 'overdue';

export interface RentReminderState {
  phase: RentReminderPhase;
  dayOfMonth: number;
  reminderStartDay: number;
  dueDay: number;
  daysUntilDue: number;
  daysLate: number;
  unpaidAmount: number;
  titleBn: string;
  bodyBn: string;
  titleEn: string;
  bodyEn: string;
  tag: string;
}

interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage unavailable in restricted browser contexts
  }
  return null;
}

export function clampDayOfMonth(value: unknown, fallback: number): number {
  const num = Math.round(Number(value));
  if (!Number.isFinite(num) || num < 1 || num > 28) return fallback;
  return num;
}

export function getDayOfMonthFromIso(isoDate: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate || '');
  if (!match) return 1;
  return Math.max(1, Math.min(31, Number(match[3])));
}

export function getBangladeshDayOfMonth(date: Date = new Date()): number {
  return getDayOfMonthFromIso(getBangladeshTodayIso(date));
}

export function buildRentReminderState(input: {
  totalDue: number;
  pendingAmount: number;
  dueDay?: number;
  reminderStartDay?: number;
  todayIso?: string;
  latestDueMonth?: string;
  marketName?: string;
}): RentReminderState | null {
  const dueAmount = Math.max(0, Math.round(Number(input.totalDue) || 0));
  const pendingAmount = Math.max(0, Math.round(Number(input.pendingAmount) || 0));
  const unpaidAmount = Math.max(0, dueAmount - pendingAmount);

  if (dueAmount <= 0 || unpaidAmount <= 0) {
    return null;
  }

  const dueDay = clampDayOfMonth(input.dueDay, 5);
  const reminderStartDay = clampDayOfMonth(input.reminderStartDay, DEFAULT_REMINDER_START_DAY);
  const todayIso = input.todayIso || getBangladeshTodayIso();
  const dayOfMonth = getDayOfMonthFromIso(todayIso);

  if (dayOfMonth < reminderStartDay) {
    return null;
  }

  const marketName = (input.marketName || 'ডাক্তার বাজার').trim() || 'ডাক্তার বাজার';
  const monthLabel = input.latestDueMonth ? formatMonthLabel(input.latestDueMonth) : 'চলতি';
  const monthEn = input.latestDueMonth || 'current month';
  const amountBn = formatTaka(unpaidAmount);
  const amountEn = `৳${unpaidAmount.toLocaleString('en-US')}`;

  if (dayOfMonth < dueDay) {
    const daysUntilDue = dueDay - dayOfMonth;
    const whenBn =
      daysUntilDue === 1
        ? `আগামীকাল (${toBanglaDigits(dueDay)} তারিখ)`
        : `আর ${toBanglaDigits(daysUntilDue)} দিন বাকি (${toBanglaDigits(dueDay)} তারিখ)`;
    const whenEn =
      daysUntilDue === 1
        ? `tomorrow (the ${dueDay}th)`
        : `in ${daysUntilDue} days (the ${dueDay}th)`;

    return {
      phase: 'upcoming',
      dayOfMonth,
      reminderStartDay,
      dueDay,
      daysUntilDue,
      daysLate: 0,
      unpaidAmount,
      titleBn: `${marketName} — ${daysUntilDue === 1 ? 'আগামীকাল ভাড়ার শেষ তারিখ!' : 'ভাড়া পরিশোধের সময় এসেছে'}`,
      bodyBn: `${monthLabel} মাসের বকেয়া ভাড়া ${amountBn} ${whenBn} পরিশোধ করার অনুরোধ করা হলো।`,
      titleEn: `${marketName} — Rent Due ${daysUntilDue === 1 ? 'Tomorrow!' : 'Soon'}`,
      bodyEn: `Your ${monthEn} shop rent of ${amountEn} is due ${whenEn}.`,
      tag: `rent-reminder-${todayIso}`,
    };
  }

  if (dayOfMonth === dueDay) {
    return {
      phase: 'due_today',
      dayOfMonth,
      reminderStartDay,
      dueDay,
      daysUntilDue: 0,
      daysLate: 0,
      unpaidAmount,
      titleBn: `${marketName} — আজ ভাড়া পরিশোধের শেষ দিন!`,
      bodyBn: `${monthLabel} মাসের বকেয়া ভাড়া ${amountBn} আজকের (${toBanglaDigits(dueDay)} তারিখ) মধ্যে পরিশোধ করুন।`,
      titleEn: `${marketName} — Rent Due Today!`,
      bodyEn: `Your ${monthEn} shop rent of ${amountEn} is due today.`,
      tag: `rent-reminder-${todayIso}`,
    };
  }

  const daysLate = dayOfMonth - dueDay;
  return {
    phase: 'overdue',
    dayOfMonth,
    reminderStartDay,
    dueDay,
    daysUntilDue: 0,
    daysLate,
    unpaidAmount,
    titleBn: `${marketName} — ভাড়া বকেয়া (${toBanglaDigits(daysLate)} দিন দেরি)!`,
    bodyBn: `${monthLabel} মাসের বকেয়া ভাড়া ${amountBn} দ্রুত পরিশোধ করে রসিদ সংগ্রহ করুন।`,
    titleEn: `${marketName} — Rent Overdue (${daysLate} days late)!`,
    bodyEn: `Your ${monthEn} shop rent of ${amountEn} is overdue. Please pay promptly.`,
    tag: `rent-reminder-${todayIso}`,
  };
}

export function shouldFireDailyNotification(input: {
  enabled: boolean;
  permission: 'unsupported' | 'default' | 'granted' | 'denied';
  lastSentDay: string;
  todayIso: string;
  hasReminder: boolean;
}): boolean {
  if (!input.enabled) return false;
  if (input.permission !== 'granted') return false;
  if (!input.hasReminder) return false;
  return input.lastSentDay !== input.todayIso;
}

export function loadRentNotifEnabled(storage: StorageLike | null = getDefaultStorage()): boolean {
  if (!storage) return true;
  try {
    const raw = storage.getItem(RENT_NOTIF_ENABLED_KEY);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

export function saveRentNotifEnabled(
  enabled: boolean,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(RENT_NOTIF_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLastNotifDay(storage: StorageLike | null = getDefaultStorage()): string {
  if (!storage) return '';
  try {
    return storage.getItem(RENT_NOTIF_LAST_DAY_KEY) || '';
  } catch {
    return '';
  }
}

export function saveLastNotifDay(
  dayIso: string,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(RENT_NOTIF_LAST_DAY_KEY, dayIso);
  } catch {
    // Ignore storage quota errors
  }
}
