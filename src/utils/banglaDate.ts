import { toBanglaDigits } from './rentLogic';

export interface BanglaDateParts {
  day: number;
  monthIndex: number; // 0 = Boishakh .. 11 = Chaitra
  monthNameBn: string;
  monthNameEn: string;
  year: number;
  labelBn: string;
  labelEn: string;
}

export interface DhakaDateTimeParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hours24: number;
  minutes: number;
  seconds: number;
}

const BANGLA_MONTHS_BN = [
  'বৈশাখ',
  'জ্যৈষ্ঠ',
  'আষাঢ়',
  'শ্রাবণ',
  'ভাদ্র',
  'আশ্বিন',
  'কার্তিক',
  'অগ্রহায়ণ',
  'পৌষ',
  'মাঘ',
  'ফাল্গুন',
  'চৈত্র',
] as const;

const BANGLA_MONTHS_EN = [
  'Boishakh',
  'Joishtho',
  'Asharh',
  'Shraban',
  'Bhadro',
  'Ashwin',
  'Kartik',
  'Agrahayan',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
] as const;

function isGregorianLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function getMonthDaysUtc(gregYear: number, month1Based: number, day: number): number {
  return Math.floor(Date.UTC(gregYear, month1Based - 1, day) / 86_400_000);
}

/**
 * Converts a Gregorian calendar date (year, 1-based month, day) to the official
 * revised Bangla Academy (Bangladesh, effective 2019 / 1426 BS) calendar:
 * - Boishakh to Ashwin: 31 days each (1 Boishakh = 14 April)
 * - Kartik to Magh: 30 days each
 * - Falgun: 29 days (30 days in a Gregorian leap year)
 * - Chaitra: 30 days
 */
export function gregorianToBanglaDate(
  gregYear: number,
  gregMonth: number,
  gregDay: number
): BanglaDateParts {
  const targetDayNum = getMonthDaysUtc(gregYear, gregMonth, gregDay);
  const pohelaBoishakhThisYear = getMonthDaysUtc(gregYear, 4, 14);

  const isBeforeNewYear = targetDayNum < pohelaBoishakhThisYear;
  const boishakhGregYear = isBeforeNewYear ? gregYear - 1 : gregYear;
  const startDayNum = getMonthDaysUtc(boishakhGregYear, 4, 14);
  const banglaYear = boishakhGregYear - 593;

  // Falgun occurs in Feb–Mar of (boishakhGregYear + 1)
  const falgunDays = isGregorianLeapYear(boishakhGregYear + 1) ? 30 : 29;
  const monthLengths = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, falgunDays, 30];

  let remaining = targetDayNum - startDayNum;
  let monthIndex = 0;
  for (let i = 0; i < monthLengths.length; i += 1) {
    if (remaining < monthLengths[i]) {
      monthIndex = i;
      break;
    }
    remaining -= monthLengths[i];
  }

  const day = remaining + 1;
  const monthNameBn = BANGLA_MONTHS_BN[monthIndex];
  const monthNameEn = BANGLA_MONTHS_EN[monthIndex];

  return {
    day,
    monthIndex,
    monthNameBn,
    monthNameEn,
    year: banglaYear,
    labelBn: `${toBanglaDigits(day)} ${monthNameBn}, ${toBanglaDigits(banglaYear)} বাংলা`,
    labelEn: `${day} ${monthNameEn}, ${banglaYear} BS`,
  };
}

export function getDhakaDateTimeParts(now: Date): DhakaDateTimeParts {
  let year = now.getFullYear();
  let month = now.getMonth() + 1;
  let day = now.getDate();
  let hours24 = now.getHours();
  let minutes = now.getMinutes();
  let seconds = now.getSeconds();

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hour12: false,
    }).formatToParts(now);

    const map: Record<string, string> = {};
    for (const part of parts) {
      map[part.type] = part.value;
    }
    if (map.year) year = Number(map.year);
    if (map.month) month = Number(map.month);
    if (map.day) day = Number(map.day);
    if (map.hour) hours24 = Number(map.hour) % 24;
    if (map.minute) minutes = Number(map.minute);
    if (map.second) seconds = Number(map.second);
  } catch {
    // Fallback to device local time
  }

  return { year, month, day, hours24, minutes, seconds };
}

export function formatClockParts(
  hours24: number,
  minutes: number,
  seconds: number,
  lang: 'bn' | 'en'
): { timeText: string; period: 'AM' | 'PM' } {
  const period: 'AM' | 'PM' = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  const raw = `${hours12}:${mm}:${ss}`;
  return {
    timeText: lang === 'bn' ? toBanglaDigits(raw) : raw,
    period,
  };
}

export interface HijriDateParts {
  day: number;
  monthIndex: number; // 0 = Muharram .. 11 = Dhu al-Hijjah
  monthNameBn: string;
  monthNameEn: string;
  year: number;
  labelBn: string;
  labelEn: string;
}

const HIJRI_MONTHS_BN = [
  'মহররম',
  'সফর',
  'রবিউল আউয়াল',
  'রবিউস সানি',
  'জমাদিউল আউয়াল',
  'জমাদিউস সানি',
  'রজব',
  'শাবান',
  'রমজান',
  'শাওয়াল',
  'জিলকদ',
  'জিলহজ',
] as const;

const HIJRI_MONTHS_EN = [
  'Muharram',
  'Safar',
  'Rabi al-Awwal',
  'Rabi al-Thani',
  'Jumada al-Ula',
  'Jumada al-Akhirah',
  'Rajab',
  'Shaban',
  'Ramadan',
  'Shawwal',
  'Dhu al-Qidah',
  'Dhu al-Hijjah',
] as const;

/**
 * Pure tabular Islamic (civil) calendar fallback from Gregorian (year, 1-based month, day).
 * Works completely offline without relying on browser ICU locale data.
 */
function gregorianToHijriTabular(
  gregYear: number,
  gregMonth: number,
  gregDay: number
): { day: number; monthIndex: number; year: number } {
  const a = Math.floor((14 - gregMonth) / 12);
  const y = gregYear + 4800 - a;
  const m = gregMonth + 12 * a - 3;
  const jd =
    gregDay +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;

  let l = jd - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  l = l - 10631 * n + 354;
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
    Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l =
    l -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29;

  const month = Math.floor((24 * l) / 709);
  const day = l - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;

  return {
    day,
    monthIndex: Math.min(11, Math.max(0, month - 1)),
    year,
  };
}

/**
 * Converts a Gregorian calendar date (year, 1-based month, day) to Hijri (Arabic) date
 * using the civil Islamic calendar (which closely aligns with Bangladesh moon sighting).
 */
export function gregorianToHijriDate(
  gregYear: number,
  gregMonth: number,
  gregDay: number
): HijriDateParts {
  let day: number | null = null;
  let monthIndex: number | null = null;
  let year: number | null = null;

  try {
    const utcNoon = new Date(Date.UTC(gregYear, gregMonth - 1, gregDay, 6, 0, 0));
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-civil', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(utcNoon);

    const map: Record<string, string> = {};
    for (const part of parts) {
      map[part.type] = part.value;
    }
    const parsedDay = Number(map.day);
    const parsedMonth = Number(map.month);
    const parsedYear = Number(map.year);
    if (
      Number.isFinite(parsedDay) &&
      parsedDay >= 1 &&
      parsedDay <= 30 &&
      Number.isFinite(parsedMonth) &&
      parsedMonth >= 1 &&
      parsedMonth <= 12 &&
      Number.isFinite(parsedYear) &&
      parsedYear > 1300
    ) {
      day = parsedDay;
      monthIndex = parsedMonth - 1;
      year = parsedYear;
    }
  } catch {
    // Use offline tabular fallback below
  }

  if (day === null || monthIndex === null || year === null) {
    const fallback = gregorianToHijriTabular(gregYear, gregMonth, gregDay);
    day = fallback.day;
    monthIndex = fallback.monthIndex;
    year = fallback.year;
  }

  const monthNameBn = HIJRI_MONTHS_BN[monthIndex];
  const monthNameEn = HIJRI_MONTHS_EN[monthIndex];

  return {
    day,
    monthIndex,
    monthNameBn,
    monthNameEn,
    year,
    labelBn: `${toBanglaDigits(day)} ${monthNameBn}, ${toBanglaDigits(year)} হিজরি`,
    labelEn: `${day} ${monthNameEn}, ${year} AH`,
  };
}

