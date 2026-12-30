export type AsrSchool = 'hanafi' | 'standard';

export interface PrayerTimeRange {
  id: string;
  labelBn: string;
  labelEn: string;
  startMinutes: number;
  endMinutes: number | null;
  timeText: string;
  category: 'fard' | 'nafl' | 'forbidden';
}

export interface ActivePrayerPeriod {
  id: string;
  labelBn: string;
  labelEn: string;
  category: 'fard' | 'nafl' | 'forbidden';
  nextFardLabelBn: string;
  nextFardLabelEn: string;
  nextFardStartText: string;
}

export interface DailyPrayerSchedule {
  fajr: PrayerTimeRange;
  dhuhr: PrayerTimeRange;
  asr: PrayerTimeRange;
  maghrib: PrayerTimeRange;
  isha: PrayerTimeRange;
  tahajjud: PrayerTimeRange;
  ishraq: PrayerTimeRange;
  chasht: PrayerTimeRange;
  zawalStart: PrayerTimeRange;
  awwabin: PrayerTimeRange;
  forbiddenSunrise: PrayerTimeRange;
  forbiddenZawal: PrayerTimeRange;
  forbiddenSunset: PrayerTimeRange;
  sunriseMinutes: number;
  sunsetMinutes: number;
  solarNoonMinutes: number;
  activeFardId: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha' | null;
  currentPeriod: ActivePrayerPeriod | null;
}

export const PRAYER_SCHOOL_KEY = 'bk_prayer_asr_school_v1';

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

function fixAngle(a: number): number {
  const r = a - 360 * Math.floor(a / 360);
  return r < 0 ? r + 360 : r;
}

function fixHour(h: number): number {
  const r = h - 24 * Math.floor(h / 24);
  return r < 0 ? r + 24 : r;
}

function julianDate(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
}

function sunPosition(jd: number): { declination: number; equationOfTime: number } {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * Math.sin(g * DEG) + 0.02 * Math.sin(2 * g * DEG));
  const e = 23.439 - 0.00000036 * D;
  const RA = Math.atan2(Math.cos(e * DEG) * Math.sin(L * DEG), Math.cos(L * DEG)) * RAD / 15;
  const declination = Math.asin(Math.sin(e * DEG) * Math.sin(L * DEG)) * RAD;
  const equationOfTime = q / 15 - fixHour(RA);
  return { declination, equationOfTime };
}

function sunAngleTimeHours(
  jd: number,
  lat: number,
  angleDeg: number,
  direction: 'ccw' | 'cw',
): number {
  const { declination } = sunPosition(jd);
  const num =
    -Math.sin(angleDeg * DEG) - Math.sin(declination * DEG) * Math.sin(lat * DEG);
  const den = Math.cos(declination * DEG) * Math.cos(lat * DEG);
  const ratio = Math.min(1, Math.max(-1, num / den));
  const t = (Math.acos(ratio) * RAD) / 15;
  return direction === 'ccw' ? -t : t;
}

function asrOffsetHours(jd: number, lat: number, shadowFactor: number): number {
  const { declination } = sunPosition(jd);
  const angle = -Math.atan(1 / (shadowFactor + Math.tan(Math.abs(lat - declination) * DEG))) * RAD;
  return sunAngleTimeHours(jd, lat, angle, 'cw');
}

function modDayMinutes(minutes: number): number {
  const m = Math.round(minutes) % 1440;
  return m < 0 ? m + 1440 : m;
}

export function formatMinutes12h(totalMinutes: number): string {
  const m = modDayMinutes(totalMinutes);
  const h24 = Math.floor(m / 60);
  const min = m % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(min).padStart(2, '0')} ${period}`;
}

export function formatTimeRange(startMinutes: number, endMinutes: number | null): string {
  if (endMinutes === null) return formatMinutes12h(startMinutes);
  return `${formatMinutes12h(startMinutes)} - ${formatMinutes12h(endMinutes)}`;
}

/**
 * Computes daily prayer times offline using astronomical solar angles.
 * Default matches Bangladesh / Karachi method (Fajr 18°, Isha 18°, Hanafi Asr shadow=2, UTC+6).
 */
export function computeDailyPrayerTimes(params: {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  lat: number;
  lng: number;
  tzOffsetHours?: number;
  asrSchool?: AsrSchool;
  nowMinutes?: number; // Current minutes since midnight in local tz for active prayer highlighting
}): DailyPrayerSchedule {
  const tz = params.tzOffsetHours ?? 6;
  const asrShadow = params.asrSchool === 'standard' ? 1 : 2;
  // Evaluate solar position near local solar noon for accuracy
  const jd = julianDate(params.year, params.month, params.day) - params.lng / (15 * 24) + 0.5;
  const { equationOfTime } = sunPosition(jd);

  const solarNoonHours = fixHour(12 + tz - params.lng / 15 - equationOfTime);
  const fajrHours = solarNoonHours + sunAngleTimeHours(jd, params.lat, 18, 'ccw');
  const sunriseHours = solarNoonHours + sunAngleTimeHours(jd, params.lat, 0.833, 'ccw');
  const asrHours = solarNoonHours + asrOffsetHours(jd, params.lat, asrShadow);
  const sunsetHours = solarNoonHours + sunAngleTimeHours(jd, params.lat, 0.833, 'cw');
  const ishaHours = solarNoonHours + sunAngleTimeHours(jd, params.lat, 18, 'cw');

  const fajrMin = modDayMinutes(fajrHours * 60);
  const sunriseMin = modDayMinutes(sunriseHours * 60);
  const zawalMin = modDayMinutes(solarNoonHours * 60);
  const dhuhrMin = zawalMin;
  const asrMin = modDayMinutes(asrHours * 60);
  const sunsetMin = modDayMinutes(sunsetHours * 60);
  const maghribMin = sunsetMin;
  const ishaMin = modDayMinutes(ishaHours * 60);

  const ishraqStart = modDayMinutes(sunriseMin + 15);
  const chashtEnd = modDayMinutes(zawalMin - 15);
  const ishraqMid = modDayMinutes(Math.round((ishraqStart + chashtEnd) / 2));
  const awwabinStart = modDayMinutes(maghribMin + 5);
  const forbiddenSunriseEnd = ishraqStart;
  const forbiddenZawalStart = modDayMinutes(zawalMin - 10);
  const forbiddenSunsetStart = modDayMinutes(sunsetMin - 15);
  // Tahajjud starts at midnight (11:59 PM) / last third until Fajr
  const tahajjudStart = 23 * 60 + 59;

  let activeFardId: DailyPrayerSchedule['activeFardId'] = null;
  let currentPeriod: ActivePrayerPeriod | null = null;
  if (typeof params.nowMinutes === 'number' && Number.isFinite(params.nowMinutes)) {
    const nm = modDayMinutes(params.nowMinutes);
    if (nm >= fajrMin && nm < sunriseMin) {
      activeFardId = 'fajr';
      currentPeriod = {
        id: 'fajr',
        labelBn: 'ফজর',
        labelEn: 'Fajr',
        category: 'fard',
        nextFardLabelBn: 'যোহর',
        nextFardLabelEn: 'Dhuhr',
        nextFardStartText: formatMinutes12h(dhuhrMin),
      };
    } else if (nm >= sunriseMin && nm < ishraqStart) {
      currentPeriod = {
        id: 'forbiddenSunrise',
        labelBn: 'সূর্যোদয়কালীন (নিষিদ্ধ)',
        labelEn: 'Sunrise (Forbidden)',
        category: 'forbidden',
        nextFardLabelBn: 'যোহর',
        nextFardLabelEn: 'Dhuhr',
        nextFardStartText: formatMinutes12h(dhuhrMin),
      };
    } else if (nm >= ishraqStart && nm < ishraqMid) {
      currentPeriod = {
        id: 'ishraq',
        labelBn: 'ইশরাক',
        labelEn: 'Ishraq',
        category: 'nafl',
        nextFardLabelBn: 'যোহর',
        nextFardLabelEn: 'Dhuhr',
        nextFardStartText: formatMinutes12h(dhuhrMin),
      };
    } else if (nm >= ishraqMid && nm < forbiddenZawalStart) {
      currentPeriod = {
        id: 'chasht',
        labelBn: 'চাশত',
        labelEn: 'Chasht',
        category: 'nafl',
        nextFardLabelBn: 'যোহর',
        nextFardLabelEn: 'Dhuhr',
        nextFardStartText: formatMinutes12h(dhuhrMin),
      };
    } else if (nm >= forbiddenZawalStart && nm < zawalMin) {
      currentPeriod = {
        id: 'forbiddenZawal',
        labelBn: 'যাওয়াল (নিষিদ্ধ)',
        labelEn: 'Zawal (Forbidden)',
        category: 'forbidden',
        nextFardLabelBn: 'যোহর',
        nextFardLabelEn: 'Dhuhr',
        nextFardStartText: formatMinutes12h(dhuhrMin),
      };
    } else if (nm >= dhuhrMin && nm < asrMin) {
      activeFardId = 'dhuhr';
      currentPeriod = {
        id: 'dhuhr',
        labelBn: 'যোহর',
        labelEn: 'Dhuhr',
        category: 'fard',
        nextFardLabelBn: 'আসর',
        nextFardLabelEn: 'Asr',
        nextFardStartText: formatMinutes12h(asrMin),
      };
    } else if (nm >= asrMin && nm < maghribMin) {
      activeFardId = 'asr';
      currentPeriod = {
        id: 'asr',
        labelBn: 'আসর',
        labelEn: 'Asr',
        category: 'fard',
        nextFardLabelBn: 'মাগরিব',
        nextFardLabelEn: 'Maghrib',
        nextFardStartText: formatMinutes12h(maghribMin),
      };
    } else if (nm >= maghribMin && nm < ishaMin) {
      activeFardId = 'maghrib';
      currentPeriod = {
        id: 'maghrib',
        labelBn: 'মাগরিব',
        labelEn: 'Maghrib',
        category: 'fard',
        nextFardLabelBn: 'এশা',
        nextFardLabelEn: 'Isha',
        nextFardStartText: formatMinutes12h(ishaMin),
      };
    } else if (nm >= ishaMin || nm < fajrMin) {
      activeFardId = 'isha';
      currentPeriod = {
        id: 'isha',
        labelBn: 'এশা',
        labelEn: 'Isha',
        category: 'fard',
        nextFardLabelBn: 'ফজর',
        nextFardLabelEn: 'Fajr',
        nextFardStartText: formatMinutes12h(fajrMin),
      };
    }
  }

  return {
    fajr: {
      id: 'fajr',
      labelBn: 'ফজর',
      labelEn: 'Fajr',
      startMinutes: fajrMin,
      endMinutes: sunriseMin,
      timeText: formatTimeRange(fajrMin, sunriseMin),
      category: 'fard',
    },
    dhuhr: {
      id: 'dhuhr',
      labelBn: 'যোহর',
      labelEn: 'Dhuhr',
      startMinutes: dhuhrMin,
      endMinutes: asrMin,
      timeText: formatTimeRange(dhuhrMin, asrMin),
      category: 'fard',
    },
    asr: {
      id: 'asr',
      labelBn: 'আসর',
      labelEn: 'Asr',
      startMinutes: asrMin,
      endMinutes: maghribMin,
      timeText: formatTimeRange(asrMin, maghribMin),
      category: 'fard',
    },
    maghrib: {
      id: 'maghrib',
      labelBn: 'মাগরিব',
      labelEn: 'Maghrib',
      startMinutes: maghribMin,
      endMinutes: ishaMin,
      timeText: formatTimeRange(maghribMin, ishaMin),
      category: 'fard',
    },
    isha: {
      id: 'isha',
      labelBn: 'এশা',
      labelEn: 'Isha',
      startMinutes: ishaMin,
      endMinutes: fajrMin,
      timeText: formatTimeRange(ishaMin, fajrMin),
      category: 'fard',
    },
    tahajjud: {
      id: 'tahajjud',
      labelBn: 'তাহাজ্জুদ',
      labelEn: 'Tahajjud',
      startMinutes: tahajjudStart,
      endMinutes: fajrMin,
      timeText: formatTimeRange(tahajjudStart, fajrMin),
      category: 'nafl',
    },
    ishraq: {
      id: 'ishraq',
      labelBn: 'ইশরাক',
      labelEn: 'Ishraq',
      startMinutes: ishraqStart,
      endMinutes: ishraqMid,
      timeText: formatTimeRange(ishraqStart, ishraqMid),
      category: 'nafl',
    },
    chasht: {
      id: 'chasht',
      labelBn: 'চাশত',
      labelEn: 'Chasht (Duha)',
      startMinutes: ishraqMid,
      endMinutes: chashtEnd,
      timeText: formatTimeRange(ishraqMid, chashtEnd),
      category: 'nafl',
    },
    zawalStart: {
      id: 'zawalStart',
      labelBn: 'যাওয়াল শুরু',
      labelEn: 'Zawal Start',
      startMinutes: zawalMin,
      endMinutes: null,
      timeText: formatTimeRange(zawalMin, null),
      category: 'nafl',
    },
    awwabin: {
      id: 'awwabin',
      labelBn: 'আওয়াবীন',
      labelEn: 'Awwabin',
      startMinutes: awwabinStart,
      endMinutes: ishaMin,
      timeText: formatTimeRange(awwabinStart, ishaMin),
      category: 'nafl',
    },
    forbiddenSunrise: {
      id: 'forbiddenSunrise',
      labelBn: 'সূর্যোদয়কালীন',
      labelEn: 'Sunrise',
      startMinutes: sunriseMin,
      endMinutes: forbiddenSunriseEnd,
      timeText: formatTimeRange(sunriseMin, forbiddenSunriseEnd),
      category: 'forbidden',
    },
    forbiddenZawal: {
      id: 'forbiddenZawal',
      labelBn: 'দ্বিপ্রহরকালীন (যাওয়াল)',
      labelEn: 'Midday (Zawal)',
      startMinutes: forbiddenZawalStart,
      endMinutes: zawalMin,
      timeText: formatTimeRange(forbiddenZawalStart, zawalMin),
      category: 'forbidden',
    },
    forbiddenSunset: {
      id: 'forbiddenSunset',
      labelBn: 'সূর্যাস্তকালীন',
      labelEn: 'Sunset',
      startMinutes: forbiddenSunsetStart,
      endMinutes: sunsetMin,
      timeText: formatTimeRange(forbiddenSunsetStart, sunsetMin),
      category: 'forbidden',
    },
    sunriseMinutes: sunriseMin,
    sunsetMinutes: sunsetMin,
    solarNoonMinutes: zawalMin,
    activeFardId,
    currentPeriod,
  };
}

export function loadPrayerSchool(): AsrSchool {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(PRAYER_SCHOOL_KEY) === 'standard' ? 'standard' : 'hanafi';
    }
  } catch {
    // ignore
  }
  return 'hanafi';
}

export function savePrayerSchool(school: AsrSchool): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PRAYER_SCHOOL_KEY, school);
    }
  } catch {
    // ignore
  }
}
