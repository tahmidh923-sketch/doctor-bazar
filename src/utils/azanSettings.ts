import type { DailyPrayerSchedule } from './prayerTimes';

export type FardWaqtId = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type AzanVoiceId = 'madinah' | 'classic';

export interface AzanPreferences {
  enabled: boolean;
  voice: AzanVoiceId;
  playDuaAfter: boolean;
  waqts: Record<FardWaqtId, boolean>;
  lastPlayedKey: string;
}

export interface AzanTriggerMatch {
  id: FardWaqtId;
  labelBn: string;
  labelEn: string;
  startMinutes: number;
  timeText: string;
  key: string;
}

export const AZAN_PREFS_KEY = 'bk_azan_prefs_v1';

export const AZAN_VOICE_OPTIONS: Array<{
  id: AzanVoiceId;
  labelBn: string;
  labelEn: string;
  subBn: string;
  subEn: string;
}> = [
  {
    id: 'madinah',
    labelBn: 'মদিনার আযান',
    labelEn: 'Madinah Azan',
    subBn: 'মসজিদে নববী (সুন্দর কণ্ঠ)',
    subEn: 'Masjid an-Nabawi',
  },
  {
    id: 'classic',
    labelBn: 'সাধারণ আযান',
    labelEn: 'Classic Azan',
    subBn: 'মধুর সুরেলা কণ্ঠ',
    subEn: 'Melodic Voice',
  },
];

export const AZAN_DUA = {
  titleBn: 'আযানের পরের দোয়া',
  titleEn: 'Dua After Azan',
  arabic:
    'اللَّهُمَّ رَبَّ هَذِهِ الدَّعْوَةِ التَّامَّةِ، وَالصَّلَاةِ الْقَائِمَةِ، آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ، وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ',
  pronunciationBn:
    'আল্লাহুম্মা রাব্বা হাযিহিদ দাওয়াতিত তাআম্মাহ, ওয়াস সালাতিল ক্বায়িমাহ, আতি মুহাম্মাদানিল ওয়াসিলাতা ওয়াল ফাদীলাহ, ওয়াব-আছহু মাক্বামাম মাহমুদানিল্লাযী ওয়া-আদতাহ।',
  pronunciationEn:
    'Allahumma Rabba hadhihid-da‘watit-tammah, was-salatil-qa’imah, ati Muhammadanil-wasilata wal-fadilah, wab‘ath-hu maqamam-mahmudanilladhi wa‘adtah.',
  meaningBn:
    'অর্থ: হে আল্লাহ! এই পরিপূর্ণ আহ্বান ও প্রতিষ্ঠিত নামাজের প্রভু, হযরত মুহাম্মদ (সা.)-কে ওসীলা ও সর্বোচ্চ মর্যাদা দান করুন এবং তাঁকে সেই প্রশংসিত স্থানে (মাকামে মাহমুদ) অধিষ্ঠিত করুন, যার প্রতিশ্রুতি আপনি তাঁকে দিয়েছেন। (সহিহ বুখারি)',
  meaningEn:
    'Meaning: O Allah, Lord of this perfect call and established prayer, grant Muhammad the intercession and favor, and raise him to the praised station You have promised him. (Sahih al-Bukhari)',
};

export const FARD_WAQT_LIST: Array<{ id: FardWaqtId; labelBn: string; labelEn: string }> = [
  { id: 'fajr', labelBn: 'ফজর', labelEn: 'Fajr' },
  { id: 'dhuhr', labelBn: 'যোহর', labelEn: 'Dhuhr' },
  { id: 'asr', labelBn: 'আসর', labelEn: 'Asr' },
  { id: 'maghrib', labelBn: 'মাগরিব', labelEn: 'Maghrib' },
  { id: 'isha', labelBn: 'এশা', labelEn: 'Isha' },
];

export function defaultAzanPrefs(): AzanPreferences {
  return {
    enabled: false,
    voice: 'madinah',
    playDuaAfter: true,
    waqts: {
      fajr: true,
      dhuhr: true,
      asr: true,
      maghrib: true,
      isha: true,
    },
    lastPlayedKey: '',
  };
}

export function normalizeAzanPrefs(raw: unknown): AzanPreferences {
  const base = defaultAzanPrefs();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<AzanPreferences>;
  const waqts: Partial<Record<FardWaqtId, boolean>> =
    obj.waqts && typeof obj.waqts === 'object' ? obj.waqts : {};
  const voice: AzanVoiceId =
    obj.voice === 'classic' || obj.voice === 'madinah' ? obj.voice : 'madinah';
  return {
    enabled: Boolean(obj.enabled),
    voice,
    playDuaAfter: obj.playDuaAfter !== false,
    waqts: {
      fajr: waqts.fajr !== false,
      dhuhr: waqts.dhuhr !== false,
      asr: waqts.asr !== false,
      maghrib: waqts.maghrib !== false,
      isha: waqts.isha !== false,
    },
    lastPlayedKey: typeof obj.lastPlayedKey === 'string' ? obj.lastPlayedKey : '',
  };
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
    // ignore restricted storage
  }
  return null;
}

export function loadAzanPrefs(storage: StorageLike | null = getDefaultStorage()): AzanPreferences {
  if (!storage) return defaultAzanPrefs();
  try {
    const raw = storage.getItem(AZAN_PREFS_KEY);
    if (!raw) return defaultAzanPrefs();
    return normalizeAzanPrefs(JSON.parse(raw));
  } catch {
    return defaultAzanPrefs();
  }
}

export function saveAzanPrefs(
  prefs: AzanPreferences,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(AZAN_PREFS_KEY, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}

export function formatPrayerDateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Checks whether an Azan alert should fire at the exact current minute.
 * Triggers at most once per (dateKey, waqtId) when enabled.
 */
export function checkAzanTrigger(
  schedule: DailyPrayerSchedule,
  dateKey: string,
  nowMinutes: number,
  prefs: AzanPreferences,
): AzanTriggerMatch | null {
  if (!prefs.enabled) return null;
  if (!Number.isFinite(nowMinutes)) return null;
  const roundedNow = Math.round(nowMinutes) % 1440;

  for (const w of FARD_WAQT_LIST) {
    if (!prefs.waqts[w.id]) continue;
    const range = schedule[w.id];
    if (roundedNow === range.startMinutes) {
      const key = `${dateKey}:${w.id}`;
      if (prefs.lastPlayedKey === key) return null;
      return {
        id: w.id,
        labelBn: range.labelBn,
        labelEn: range.labelEn,
        startMinutes: range.startMinutes,
        timeText: range.timeText,
        key,
      };
    }
  }
  return null;
}
