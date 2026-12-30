import React, { createContext, useContext, useEffect, useState } from 'react';
import { toBanglaDigits } from '../utils/rentLogic';

export type AppLanguage = 'bn' | 'en';

const STORAGE_KEY = 'bk_lang';

interface LanguageContextValue {
  lang: AppLanguage;
  isEn: boolean;
  setLang: (next: AppLanguage) => void;
  toggleLang: () => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readInitialLang(): AppLanguage {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'bn') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'bn';
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(readInitialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore storage access errors
    }
  }, [lang]);

  const setLang = (next: AppLanguage) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'bn' ? 'en' : 'bn'));

  return (
    <LanguageContext.Provider value={{ lang, isEn: lang === 'en', setLang, toggleLang }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}

const WEEKDAYS_BN = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
];
const MONTHS_BN = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getGreetingParts(now: Date, lang: AppLanguage): {
  salam: string;
  dateLabel: string;
  timeLabel: string;
} {
  // Always display local Bangladesh time (UTC+6) unless formatting fails
  let year = now.getFullYear();
  let monthIdx = now.getMonth();
  let day = now.getDate();
  let weekdayIdx = now.getDay();
  let hours24 = now.getHours();
  let minutes = now.getMinutes();
  let seconds = now.getSeconds();

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      weekday: 'short',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hour12: false,
    }).formatToParts(now);

    const map: Record<string, string> = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }
    const wkMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    if (map.year) year = Number(map.year);
    if (map.month) monthIdx = Number(map.month) - 1;
    if (map.day) day = Number(map.day);
    if (map.weekday && map.weekday in wkMap) weekdayIdx = wkMap[map.weekday];
    if (map.hour) hours24 = Number(map.hour) % 24;
    if (map.minute) minutes = Number(map.minute);
    if (map.second) seconds = Number(map.second);
  } catch {
    // Fallback to device local time already assigned above
  }

  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (lang === 'en') {
    return {
      salam: 'Assalamu Alaikum',
      dateLabel: `${WEEKDAYS_EN[weekdayIdx]}, ${day} ${MONTHS_EN[monthIdx]} ${year}`,
      timeLabel: `${hours12}:${mm}:${ss} ${period}`,
    };
  }

  return {
    salam: 'আসসালামু আলাইকুম',
    dateLabel: `${WEEKDAYS_BN[weekdayIdx]}, ${toBanglaDigits(day)} ${MONTHS_BN[monthIdx]} ${toBanglaDigits(year)}`,
    timeLabel: `${toBanglaDigits(hours12)}:${toBanglaDigits(mm)}:${toBanglaDigits(ss)} ${period}`,
  };
}
