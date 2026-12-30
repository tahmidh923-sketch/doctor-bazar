import React, { createContext, useContext, useEffect, useState } from 'react';

export type AppTheme = 'light' | 'dark' | 'emerald' | 'royal' | 'amber';
export type AppFont = 'anek' | 'baloo-da' | 'noto-sans' | 'noto-serif' | 'tiro';

export interface ThemeOption {
  id: AppTheme;
  labelBn: string;
  labelEn: string;
  descBn: string;
  descEn: string;
  primary: string;
  surface: string;
  header: string;
  themeColor: string;
}

export interface FontOption {
  id: AppFont;
  labelBn: string;
  labelEn: string;
  familyCss: string;
  sampleBn: string;
  noteBn: string;
  noteEn: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'light',
    labelBn: 'লাল খাতা',
    labelEn: 'Classic Maroon',
    descBn: 'সোনালী ও মেরুন',
    descEn: 'Warm cream & maroon',
    primary: '#7D1D23',
    surface: '#FBF6EE',
    header: '#891E24',
    themeColor: '#7D1D23',
  },
  {
    id: 'dark',
    labelBn: 'কালো থিম',
    labelEn: 'Obsidian Dark',
    descBn: 'রাতের জন্য আরামদায়ক',
    descEn: 'Crisp black & white',
    primary: '#18181B',
    surface: '#0A0A0B',
    header: '#141417',
    themeColor: '#0A0A0B',
  },
  {
    id: 'emerald',
    labelBn: 'সবুজ বাংলা',
    labelEn: 'Emerald Green',
    descBn: 'সতেজ সবুজ খাতা',
    descEn: 'Fresh forest green',
    primary: '#146344',
    surface: '#F2F8F5',
    header: '#11583C',
    themeColor: '#146344',
  },
  {
    id: 'royal',
    labelBn: 'নীল সাগর',
    labelEn: 'Royal Blue',
    descBn: 'পরিচ্ছন্ন নীল রঙ',
    descEn: 'Clean navy blue',
    primary: '#1D4E89',
    surface: '#F2F6FC',
    header: '#163E6E',
    themeColor: '#1D4E89',
  },
  {
    id: 'amber',
    labelBn: 'সোনালী আম্বার',
    labelEn: 'Golden Amber',
    descBn: 'উষ্ণ সোনালী ছোঁয়া',
    descEn: 'Warm bronze & ivory',
    primary: '#8A4B08',
    surface: '#FDF7EC',
    header: '#783F06',
    themeColor: '#8A4B08',
  },
];

export const FONT_OPTIONS: FontOption[] = [
  {
    id: 'anek',
    labelBn: 'অনেক বাংলা',
    labelEn: 'Anek Bangla',
    familyCss: '"Anek Bangla", ui-sans-serif, system-ui, sans-serif',
    sampleBn: 'দোকান ভাড়া ও হিসাব · ১,২৫০ ৳',
    noteBn: 'আধুনিক ও স্পষ্ট',
    noteEn: 'Modern & clean',
  },
  {
    id: 'baloo-da',
    labelBn: 'বালু দা ২',
    labelEn: 'Baloo Da 2',
    familyCss: '"Baloo Da 2", ui-sans-serif, system-ui, sans-serif',
    sampleBn: 'দোকান ভাড়া ও হিসাব · ১,২৫০ ৳',
    noteBn: 'আকর্ষণীয় ও গোলগাল',
    noteEn: 'Modern & rounded',
  },
  {
    id: 'noto-sans',
    labelBn: 'নোটো স্যান্স বাংলা',
    labelEn: 'Noto Sans Bengali',
    familyCss: '"Noto Sans Bengali", ui-sans-serif, system-ui, sans-serif',
    sampleBn: 'দোকান ভাড়া ও হিসাব · ১,২৫০ ৳',
    noteBn: 'ভারসাম্যপূর্ণ ও মার্জিত',
    noteEn: 'Balanced & neutral',
  },
  {
    id: 'noto-serif',
    labelBn: 'নোটো সেরিফ বাংলা',
    labelEn: 'Noto Serif Bengali',
    familyCss: '"Noto Serif Bengali", ui-serif, Georgia, serif',
    sampleBn: 'দোকান ভাড়া ও হিসাব · ১,২৫০ ৳',
    noteBn: 'খাতা ও দলিলের স্টাইল',
    noteEn: 'Classic ledger serif',
  },
  {
    id: 'tiro',
    labelBn: 'তিরো বাংলা',
    labelEn: 'Tiro Bangla',
    familyCss: '"Tiro Bangla", ui-serif, Georgia, serif',
    sampleBn: 'দোকান ভাড়া ও হিসাব · ১,২৫০ ৳',
    noteBn: 'বই ও সাহিত্যের ধাঁচ',
    noteEn: 'Editorial & graceful',
  },
];

const THEME_STORAGE_KEY = 'bk_theme';
const FONT_STORAGE_KEY = 'bk_font';
const VALID_THEMES = new Set<AppTheme>(THEME_OPTIONS.map((t) => t.id));
const VALID_FONTS = new Set<AppFont>(FONT_OPTIONS.map((f) => f.id));

interface ThemeContextValue {
  theme: AppTheme;
  isDark: boolean;
  setTheme: (next: AppTheme) => void;
  toggleTheme: () => void;
  font: AppFont;
  setFont: (next: AppFont) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialTheme(): AppTheme {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY) as AppTheme | null;
    return saved && VALID_THEMES.has(saved) ? saved : 'light';
  } catch {
    return 'light';
  }
}

function readInitialFont(): AppFont {
  if (typeof window === 'undefined') return 'anek';
  try {
    const raw = window.localStorage.getItem(FONT_STORAGE_KEY);
    if (raw === 'hind') return 'baloo-da';
    const saved = raw as AppFont | null;
    return saved && VALID_FONTS.has(saved) ? saved : 'anek';
  } catch {
    return 'anek';
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>(readInitialTheme);
  const [font, setFontState] = useState<AppFont>(readInitialFont);
  const [lastLightTheme, setLastLightTheme] = useState<AppTheme>(() => {
    const initial = readInitialTheme();
    return initial === 'dark' ? 'light' : initial;
  });

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.classList.toggle('dark', theme === 'dark');
    if (theme !== 'dark') {
      setLastLightTheme(theme);
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors (e.g. private browsing restrictions)
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    const matched = THEME_OPTIONS.find((t) => t.id === theme);
    if (meta && matched) {
      meta.setAttribute('content', matched.themeColor);
    }
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-font', font);
    try {
      window.localStorage.setItem(FONT_STORAGE_KEY, font);
    } catch {
      // Ignore storage errors
    }
  }, [font]);

  const setTheme = (next: AppTheme) => setThemeState(next);
  const setFont = (next: AppFont) => setFontState(next);
  const toggleTheme = () =>
    setThemeState((prev) => (prev === 'dark' ? lastLightTheme : 'dark'));

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        setTheme,
        toggleTheme,
        font,
        setFont,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
