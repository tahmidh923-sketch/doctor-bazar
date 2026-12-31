import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Clock, MapPin, User } from 'lucide-react';
import { getGreetingParts, useLanguage } from '../context/LanguageContext';
import {
  formatClockParts,
  getDhakaDateTimeParts,
  gregorianToBanglaDate,
  gregorianToHijriDate,
} from '../utils/banglaDate';
import {
  BD_DISTRICTS,
  findNearestDistrict,
  loadSavedLocation,
  saveSavedLocation,
  type SavedLocation,
} from '../utils/bdLocations';
import {
  computeDailyPrayerTimes,
  formatMinutes12h,
  loadPrayerSchool,
} from '../utils/prayerTimes';
import {
  AZAN_DUA,
  checkAzanTrigger,
  formatPrayerDateKey,
  loadAzanPrefs,
  saveAzanPrefs,
} from '../utils/azanSettings';
import {
  playAzan,
  stopAzan,
  subscribeAzanPlaying,
  type AzanNowPlaying,
} from '../services/azanPlayer';
import { toBanglaDigits } from '../utils/rentLogic';
import { PrayerTimesModal } from './PrayerTimesModal';

interface GreetingHeaderProps {
  name: string;
  subtitle?: React.ReactNode;
  avatarUrl?: string;
  notificationCount?: number;
  locationLabel?: string;
  onLocationClick?: () => void;
  onAvatarClick?: () => void;
  onBellClick?: () => void;
  rightExtra?: React.ReactNode;
}

const RING_SIZE = 90;
const RING_STROKE = 5.5;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function GreetingHeader({
  name,
  subtitle,
  avatarUrl,
  notificationCount = 0,
  locationLabel,
  onLocationClick,
  onAvatarClick,
  onBellClick,
  rightExtra,
}: GreetingHeaderProps) {
  const { lang, isEn } = useLanguage();
  const [now, setNow] = useState<Date>(() => new Date());
  const [prayerOpen, setPrayerOpen] = useState(false);
  const [prayerOpenSettings, setPrayerOpenSettings] = useState(false);
  const [azanEnabled, setAzanEnabled] = useState<boolean>(() => loadAzanPrefs().enabled);
  const [goldSlideIndex, setGoldSlideIndex] = useState(0);
  const [goldPaused, setGoldPaused] = useState(false);
  const [autoLoc, setAutoLoc] = useState<SavedLocation | null>(() => loadSavedLocation());
  const [locToast, setLocToast] = useState<string | null>(null);
  const [azanPlaying, setAzanPlaying] = useState<AzanNowPlaying>({
    active: false,
    labelBn: '',
    labelEn: '',
    isTest: false,
    phase: 'azan',
    voice: 'madinah',
  });
  const goldTouchStartX = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => subscribeAzanPlaying(setAzanPlaying), []);

  useEffect(() => {
    setAzanEnabled(loadAzanPrefs().enabled);
  }, [prayerOpen]);

  useEffect(() => {
    let timer: number | null = null;
    const onLocUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ location?: SavedLocation }>).detail;
      const loc = detail?.location;
      if (!loc) return;
      setAutoLoc(loc);
      const msg =
        loc.source === 'gps'
          ? isEn
            ? 'Location updated using GPS.'
            : 'জিপিএস অনুযায়ী অবস্থান আপডেট করা হয়েছে।'
          : isEn
            ? `Location updated: ${loc.labelEn}`
            : `অবস্থান আপডেট করা হয়েছে: ${loc.labelBn}`;
      setLocToast(msg);
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => setLocToast(null), 3600);
    };
    window.addEventListener('bk-location-updated', onLocUpdated);
    return () => {
      window.removeEventListener('bk-location-updated', onLocUpdated);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [isEn]);

  // Automatically resolve exact real-time area (e.g. "সাতারকুল, ঢাকা") from GPS
  // whenever GPS permission is already granted or a saved GPS label is district-only.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    if (navigator.onLine === false) return;

    let cancelled = false;
    const saved = loadSavedLocation();
    if (saved && saved.source === 'manual') {
      setAutoLoc(saved);
    }

    async function reverseCoords(lat: number, lng: number) {
      const nearest = findNearestDistrict(lat, lng);
      const resp = await fetch(
        `/api/location/reverse?lat=${encodeURIComponent(lat.toFixed(6))}&lng=${encodeURIComponent(lng.toFixed(6))}`,
      );
      if (!resp.ok) return null;
      const json = (await resp.json()) as { labelBn?: string; labelEn?: string };
      if (!json.labelBn && !json.labelEn) return null;
      const updated: SavedLocation = {
        districtId: nearest.id,
        labelBn: json.labelBn || json.labelEn || `${nearest.nameBn}, বাংলাদেশ`,
        labelEn: json.labelEn || json.labelBn || `${nearest.nameEn}, Bangladesh`,
        source: 'gps',
        lat,
        lng,
        updatedAt: new Date().toISOString(),
      };
      if (!cancelled) {
        saveSavedLocation(updated);
        setAutoLoc(updated);
      }
      return updated;
    }

    // 1) Immediately upgrade previously saved coarse GPS coordinates (e.g. "ঢাকা, বাংলাদেশ")
    if (
      saved?.source === 'gps' &&
      typeof saved.lat === 'number' &&
      typeof saved.lng === 'number'
    ) {
      void reverseCoords(saved.lat, saved.lng).catch(() => {});
    }

    // 2) Refresh live GPS with 2-stage accuracy fallback (precise GPS → Wi-Fi/network).
    //    On a brand-new device with no saved location yet, automatically try once
    //    per session (unless permission was already denied).
    const refreshLiveGps = (showToastOnUpdate: boolean) => {
      if (!navigator.geolocation) return;
      const onPos = (pos: GeolocationPosition) => {
        void reverseCoords(pos.coords.latitude, pos.coords.longitude)
          .then((updated) => {
            if (updated && showToastOnUpdate && !cancelled) {
              window.dispatchEvent(
                new CustomEvent('bk-location-updated', { detail: { location: updated } }),
              );
            }
          })
          .catch(() => {});
      };
      navigator.geolocation.getCurrentPosition(
        onPos,
        (err) => {
          if (err.code === err.PERMISSION_DENIED) return;
          navigator.geolocation.getCurrentPosition(
            onPos,
            () => {
              // Silently keep existing location if GPS unavailable
            },
            { enableHighAccuracy: false, timeout: 12_000, maximumAge: 300_000 },
          );
        },
        { enableHighAccuracy: true, timeout: 9_000, maximumAge: 60_000 },
      );
    };

    if (saved?.source === 'gps') {
      refreshLiveGps(false);
    } else if (!saved) {
      const autoKey = 'bk_auto_gps_tried_v1';
      let alreadyTried = false;
      try {
        alreadyTried = window.sessionStorage.getItem(autoKey) === '1';
      } catch {
        alreadyTried = false;
      }
      const triggerFirstVisitGps = () => {
        if (cancelled) return;
        try {
          window.sessionStorage.setItem(autoKey, '1');
        } catch {
          // ignore
        }
        refreshLiveGps(true);
      };

      if (navigator.permissions?.query) {
        void navigator.permissions
          .query({ name: 'geolocation' as PermissionName })
          .then((status) => {
            if (cancelled) return;
            if (status.state === 'granted') {
              refreshLiveGps(true);
            } else if (status.state === 'prompt' && !alreadyTried) {
              triggerFirstVisitGps();
            }
          })
          .catch(() => {
            if (!alreadyTried) triggerFirstVisitGps();
          });
      } else if (!alreadyTried) {
        triggerFirstVisitGps();
      }
    }

    return () => {
      cancelled = true;
    };
  }, [locationLabel]);

  const GOLD_SLIDES = useMemo(
    () => [
      {
        id: 'welcome',
        colorClass: 'ann-slide-gold',
        titleBn: 'ডাক্তার বাজার — অনলাইন দোকান ভাড়া',
        titleEn: 'Doctor Bazar — Online Shop Rent',
        subBn: 'আপনার দোকান ভাড়া ও হিসাব রাখার সহজ ও নিরাপদ অ্যাপে স্বাগতম!',
        subEn: 'Welcome to your simple and secure shop rent ledger!',
        onTap: undefined as (() => void) | undefined,
      },
      {
        id: 'honesty',
        colorClass: 'ann-slide-emerald',
        titleBn: 'সততা ও আমানতদারিতার সাথে ব্যবসা',
        titleEn: 'Trade with Honesty & Trust',
        subBn: 'সত্যবাদী ও বিশ্বস্ত ব্যবসায়ী কেয়ামতের দিন নবী-সিদ্দীকদের সাথে থাকবেন।',
        subEn: 'The truthful, trustworthy merchant will be with the Prophets and martyrs.',
        onTap: undefined as (() => void) | undefined,
      },
      {
        id: 'discount',
        colorClass: 'ann-slide-rose',
        titleBn: 'সময়মতো ভাড়া পরিশোধে বিশেষ ছাড়',
        titleEn: 'On-Time Rent Discount Offer',
        subBn: 'দোকান ভাড়া ৫–১০ তারিখের মধ্যে দিলে ১০০ টাকা পর্যন্ত ডিসকাউন্ট!',
        subEn: 'Pay shop rent between the 5th and 10th to get up to 100 Tk off!',
        onTap: undefined as (() => void) | undefined,
      },
      {
        id: 'prayer',
        colorClass: 'ann-slide-indigo',
        titleBn: 'ব্যবসার মাঝে নামাজের সময় মনে রাখুন',
        titleEn: 'Stay Mindful of Prayer Times',
        subBn: 'আজকের ফরজ, নফল ও নিষিদ্ধ সময় দেখতে এখানে ট্যাপ করুন।',
        subEn: 'Tap here to view today’s Fard, Nafl, and forbidden prayer times.',
        onTap: () => setPrayerOpen(true),
      },
    ],
    [],
  );

  useEffect(() => {
    if (goldPaused) return;
    const id = window.setInterval(() => {
      setGoldSlideIndex((prev) => (prev + 1) % GOLD_SLIDES.length);
    }, 4800);
    return () => window.clearInterval(id);
  }, [goldPaused, GOLD_SLIDES.length]);

  const { salam, dateLabel } = getGreetingParts(now, lang);
  const dhaka = getDhakaDateTimeParts(now);
  const banglaDate = gregorianToBanglaDate(dhaka.year, dhaka.month, dhaka.day);
  const hijriDate = gregorianToHijriDate(dhaka.year, dhaka.month, dhaka.day);
  const { timeText, period } = formatClockParts(
    dhaka.hours24,
    dhaka.minutes,
    dhaka.seconds,
    lang
  );
  // Sehri (Fajr start), Iftar (Maghrib start), and current active prayer
  const sehriIftar = useMemo(() => {
    const savedLoc = autoLoc ?? loadSavedLocation();
    const fallback = BD_DISTRICTS.find((d) => d.id === savedLoc?.districtId) ?? BD_DISTRICTS[0];
    const sched = computeDailyPrayerTimes({
      year: dhaka.year,
      month: dhaka.month,
      day: dhaka.day,
      lat: savedLoc?.lat ?? fallback.lat,
      lng: savedLoc?.lng ?? fallback.lng,
      tzOffsetHours: 6,
      asrSchool: loadPrayerSchool(),
      nowMinutes: dhaka.hours24 * 60 + dhaka.minutes,
    });
    const period = sched.currentPeriod;
    return {
      sehri: formatMinutes12h(sched.fajr.startMinutes),
      iftar: formatMinutes12h(sched.maghrib.startMinutes),
      activeBn: period?.labelBn ?? '',
      activeEn: period?.labelEn ?? '',
      activeCategory: period?.category ?? 'fard',
      nextBn: period?.nextFardLabelBn ?? '',
      nextEn: period?.nextFardLabelEn ?? '',
      nextStartText: period?.nextFardStartText ?? '',
    };
  }, [dhaka.year, dhaka.month, dhaka.day, dhaka.hours24, dhaka.minutes, locationLabel, autoLoc, prayerOpen]);

  // Automatic live Azan trigger when an enabled Fard prayer minute begins
  useEffect(() => {
    const prefs = loadAzanPrefs();
    if (!prefs.enabled) return;
    const savedLoc = autoLoc ?? loadSavedLocation();
    const fallback = BD_DISTRICTS.find((d) => d.id === savedLoc?.districtId) ?? BD_DISTRICTS[0];
    const nowMinutes = dhaka.hours24 * 60 + dhaka.minutes;
    const sched = computeDailyPrayerTimes({
      year: dhaka.year,
      month: dhaka.month,
      day: dhaka.day,
      lat: savedLoc?.lat ?? fallback.lat,
      lng: savedLoc?.lng ?? fallback.lng,
      tzOffsetHours: 6,
      asrSchool: loadPrayerSchool(),
      nowMinutes,
    });
    const dateKey = formatPrayerDateKey(dhaka.year, dhaka.month, dhaka.day);
    const match = checkAzanTrigger(sched, dateKey, nowMinutes, prefs);
    if (!match) return;
    saveAzanPrefs({ ...prefs, lastPlayedKey: match.key });
    void playAzan({
      labelBn: match.labelBn,
      labelEn: match.labelEn,
      voice: prefs.voice,
      playDuaAfter: prefs.playDuaAfter,
      sendNotification: true,
    });
  }, [dhaka.year, dhaka.month, dhaka.day, dhaka.hours24, dhaka.minutes, autoLoc]);

  // Subtle seconds progress ring around the inner ellipse/circle clock
  const ringProgress = Math.max(0.02, dhaka.seconds / 60);
  const dashOffset = RING_CIRCUMFERENCE * (1 - ringProgress);
  const activeGoldSlide = GOLD_SLIDES[goldSlideIndex];
  const displayLocationLabel = autoLoc
    ? isEn
      ? autoLoc.labelEn
      : autoLoc.labelBn
    : locationLabel || '';

  return (
    <>
    {azanPlaying.active ? (
      <div
        role="alert"
        className="no-print fixed top-16 left-1/2 z-[75] w-[calc(100%-2rem)] max-w-[390px] -translate-x-1/2 rounded-2xl border border-[#FACC15]/40 bg-[#064E3B] px-4 py-3 text-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Bell className="h-5 w-5 shrink-0 animate-bounce text-[#FACC15]" />
            <p className="truncate text-sm font-bold">
              {azanPlaying.phase === 'dua'
                ? isEn
                  ? 'Reading Dua After Azan...'
                  : 'আযানের দোয়া চলছে...'
                : isEn
                  ? `${azanPlaying.voice === 'madinah' ? 'Madinah Azan' : 'Azan'}: ${azanPlaying.labelEn}`
                  : azanPlaying.isTest
                    ? azanPlaying.voice === 'madinah'
                      ? 'মদিনার আযান টেস্ট চলছে...'
                      : 'আযান টেস্ট চলছে...'
                    : `${azanPlaying.voice === 'madinah' ? 'মদিনার আযান' : 'আযান'}: ${azanPlaying.labelBn}`}
            </p>
          </div>
          <button
            type="button"
            onClick={stopAzan}
            className="shrink-0 rounded-xl bg-[#FACC15] px-3 py-1.5 text-xs font-bold text-[#1B1E22] transition-colors hover:bg-[#FEF08A]"
          >
            {isEn ? 'Stop' : 'বন্ধ করুন'}
          </button>
        </div>
        {azanPlaying.phase === 'dua' ? (
          <div className="mt-2 rounded-xl bg-black/25 px-3 py-2 text-center">
            <p dir="rtl" className="text-xs leading-relaxed font-medium text-[#FEF08A]">
              {AZAN_DUA.arabic}
            </p>
            <p className="mt-1 text-[11px] leading-snug text-white/90">
              {isEn ? AZAN_DUA.pronunciationEn : AZAN_DUA.pronunciationBn}
            </p>
          </div>
        ) : null}
      </div>
    ) : locToast ? (
      <div
        role="status"
        aria-live="polite"
        className="no-print loc-toast-card fixed top-16 left-1/2 z-[70] flex w-[calc(100%-2rem)] max-w-[380px] -translate-x-1/2 items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-medium"
      >
        <Bell className="h-5 w-5 shrink-0 fill-[#FBBF24] text-[#FBBF24]" />
        <span className="leading-snug">{locToast}</span>
      </div>
    ) : null}

    <section
      aria-label={isEn ? 'Greeting and live clock' : 'সালাম, তারিখ ও সময়'}
      className="space-y-3 rounded-2xl border border-[#E8DEC9] bg-white px-4 py-3.5 sm:px-5 sm:py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <button
            type="button"
            onClick={onAvatarClick}
            aria-label={isEn ? 'Open profile' : 'প্রোফাইল খুলুন'}
            className="avatar-side-glow flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#F3EADD] ring-2 ring-[#E8DEC9] transition-opacity hover:opacity-90"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <User className="h-7 w-7 text-[#9E8B7F]" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium leading-snug text-[#6D5B54] sm:text-sm">
              <span>{salam}, </span>
              <span className="tabular-nums">{dateLabel}</span>
            </p>
            <h2 className="profile-name-glow profile-name-foil-lg mt-0.5 truncate pr-1 text-[22px] font-extrabold leading-snug sm:text-[26px]">
              {name}
            </h2>
            {subtitle ? (
              <p className="mt-0.5 truncate text-xs text-[#5F4B43]">{subtitle}</p>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {rightExtra}
          {onBellClick ? (
            <button
              type="button"
              onClick={onBellClick}
              aria-label={isEn ? 'Notices and alerts' : 'নোটিশ ও বার্তা'}
              title={isEn ? 'Notices and alerts' : 'নোটিশ ও বার্তা'}
              className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#DFD3C1] bg-[#FAF4EA] text-[#2B1B1C] transition-colors hover:bg-[#F3EADD]"
            >
              <Bell className="h-5 w-5" />
              {notificationCount > 0 ? (
                <span className="absolute -right-1 -top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#B4232A] px-1 text-[10px] font-bold leading-[18px] text-white tabular-nums">
                  {isEn ? notificationCount : toBanglaDigits(notificationCount)}
                </span>
              ) : null}
            </button>
          ) : null}
        </div>
      </div>

      {/* Bangla Date + Centered Location Pill + Circular Live Time Ring */}
      <div className="bangla-date-banner relative overflow-hidden rounded-2xl px-4 py-3.5 text-white">
        <div
          aria-hidden="true"
          className="bangla-date-halo pointer-events-none absolute -top-10 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full"
        />

        <div className="relative z-10 mb-2.5 flex flex-wrap items-center justify-center gap-2">
          {onLocationClick ? (
            <button
              type="button"
              onClick={onLocationClick}
              aria-label={isEn ? 'Set location' : 'অবস্থান নির্ধারণ করুন'}
              className="bangla-date-pill inline-flex max-w-full items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-white transition-colors"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#FACC15]" />
              <span className="truncate">
                {displayLocationLabel || (isEn ? 'Set Location' : 'অবস্থান নির্ধারণ করুন')}
              </span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => {
              setPrayerOpenSettings(false);
              setPrayerOpen(true);
            }}
            aria-label={isEn ? 'View prayer times' : 'নামাজের সময়সূচি দেখুন'}
            className="bangla-date-pill inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#FEF08A] transition-colors"
          >
            <Clock className="h-3.5 w-3.5 shrink-0 text-[#5EEAD4]" />
            <span>{isEn ? 'Prayer Times' : 'নামাজের সময়'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPrayerOpenSettings(true);
              setPrayerOpen(true);
            }}
            aria-label={isEn ? 'Azan alert settings' : 'আযান নোটিফিকেশন ও অ্যালার্ট'}
            className={`bangla-date-pill inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              azanEnabled ? 'text-[#6EE7B7]' : 'text-white/90'
            }`}
          >
            <Bell
              className={`h-3.5 w-3.5 shrink-0 ${
                azanEnabled ? 'fill-[#22C55E] text-[#22C55E]' : 'text-[#FACC15]'
              }`}
            />
            <span>
              {isEn
                ? azanEnabled
                  ? 'Azan ON'
                  : 'Azan'
                : azanEnabled
                  ? 'আযান চালু'
                  : 'আযান'}
            </span>
          </button>
        </div>

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <p className="text-[11px] font-medium leading-none text-white/75">
                {isEn ? 'Bangla Date' : 'বাংলা তারিখ'}
              </p>
              <p className="mt-1 text-[17px] font-bold leading-snug tracking-tight text-white tabular-nums sm:text-xl">
                {isEn ? banglaDate.labelEn : banglaDate.labelBn}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPrayerOpen(true)}
              className="block w-full border-t border-white/15 pt-1.5 text-left transition-opacity hover:opacity-90"
              aria-label={isEn ? 'Open prayer times' : 'নামাজের সময় খুলুন'}
            >
              <p className="text-[11px] font-medium leading-none text-white/75">
                {isEn ? 'Arabic (Hijri) Date' : 'আরবি (হিজরি) তারিখ'}
              </p>
              <p className="mt-1 text-[15px] font-semibold leading-snug tracking-tight text-[#FEF08A] tabular-nums sm:text-[17px]">
                {isEn ? hijriDate.labelEn : hijriDate.labelBn}
              </p>
              {sehriIftar.activeBn ? (
                <div className="mt-1.5 space-y-0.5">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                    <span className="opacity-85">{isEn ? 'Now:' : 'এখন:'}</span>
                    <span>{isEn ? sehriIftar.activeEn : sehriIftar.activeBn}</span>
                    <span
                      aria-hidden="true"
                      className={`inline-block h-2.5 w-2.5 rounded-full ring-2 ${
                        sehriIftar.activeCategory === 'forbidden'
                          ? 'bg-[#F87171] ring-[#F87171]/35'
                          : sehriIftar.activeCategory === 'nafl'
                            ? 'bg-[#2DD4BF] ring-[#2DD4BF]/35'
                            : 'bg-[#22C55E] ring-[#22C55E]/35'
                      }`}
                    />
                  </p>
                  {sehriIftar.activeCategory !== 'fard' && sehriIftar.nextBn ? (
                    <p className="text-[11px] font-medium text-[#FEF08A]/95 tabular-nums">
                      {isEn
                        ? `Next: ${sehriIftar.nextEn} · ${sehriIftar.nextStartText}`
                        : `পরবর্তী: ${sehriIftar.nextBn} · ${sehriIftar.nextStartText}`}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </button>
          </div>

          {/* Live ticking time inside circular ring */}
          <div
            aria-label={isEn ? `Current time ${timeText} ${period}` : `বর্তমান সময় ${timeText} ${period}`}
            className="relative flex h-[90px] w-[90px] shrink-0 items-center justify-center"
          >
            <svg
              width={RING_SIZE}
              height={RING_SIZE}
              viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
              className="-rotate-90"
              aria-hidden="true"
            >
              <circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                fill="rgba(3, 44, 34, 0.35)"
                stroke="rgba(255, 255, 255, 0.16)"
                strokeWidth={RING_STROKE}
              />
              <circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                fill="none"
                stroke="#FACC15"
                strokeWidth={RING_STROKE}
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
              <span className="text-[10px] font-medium text-white/80">
                {isEn ? 'Time' : 'সময়'}
              </span>
              <span className="mt-1 font-mono text-[13px] font-bold tracking-tight text-[#FDE047] tabular-nums">
                {timeText}
              </span>
              <span className="mt-0.5 text-[9px] font-semibold tracking-wider text-white/75">
                {period}
              </span>
            </div>
          </div>
        </div>

        {/* Sehri & Iftar quick pills */}
        <div className="relative z-10 mt-3 flex flex-wrap items-center gap-2 border-t border-white/15 pt-2.5">
          <button
            type="button"
            onClick={() => setPrayerOpen(true)}
            className="bangla-date-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium text-white tabular-nums transition-colors"
          >
            <span className="opacity-85">{isEn ? 'Sehri:' : 'সেহরি:'}</span>
            <span className="font-bold text-white">{sehriIftar.sehri}</span>
          </button>
          <button
            type="button"
            onClick={() => setPrayerOpen(true)}
            className="bangla-date-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium text-white tabular-nums transition-colors"
          >
            <span className="opacity-85">{isEn ? 'Iftar:' : 'ইফতার:'}</span>
            <span className="font-bold text-white">{sehriIftar.iftar}</span>
          </button>
        </div>
      </div>

      {/* Multi-Color Sliding Announcement Banner */}
      <div
        className={`gold-announcement-slider ${activeGoldSlide.colorClass} relative overflow-hidden rounded-2xl px-5 pt-4 pb-8 transition-all duration-500`}
        onMouseEnter={() => setGoldPaused(true)}
        onMouseLeave={() => setGoldPaused(false)}
        onTouchStart={(e) => {
          goldTouchStartX.current = e.touches[0]?.clientX ?? null;
          setGoldPaused(true);
        }}
        onTouchEnd={(e) => {
          const startX = goldTouchStartX.current;
          const endX = e.changedTouches[0]?.clientX ?? null;
          goldTouchStartX.current = null;
          setGoldPaused(false);
          if (startX === null || endX === null) return;
          const delta = endX - startX;
          if (Math.abs(delta) < 35) return;
          if (delta < 0) setGoldSlideIndex((prev) => (prev + 1) % GOLD_SLIDES.length);
          else setGoldSlideIndex((prev) => (prev - 1 + GOLD_SLIDES.length) % GOLD_SLIDES.length);
        }}
        role="region"
        aria-roledescription="carousel"
        aria-label={isEn ? 'Highlights' : 'বিশেষ বার্তা'}
      >
        <div
          className={activeGoldSlide.onTap ? 'cursor-pointer' : ''}
          onClick={activeGoldSlide.onTap}
          role={activeGoldSlide.onTap ? 'button' : undefined}
          tabIndex={activeGoldSlide.onTap ? 0 : undefined}
          onKeyDown={(e) => {
            if (activeGoldSlide.onTap && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              activeGoldSlide.onTap();
            }
          }}
        >
          <h3 className="gold-slide-title text-base font-bold leading-snug tracking-tight sm:text-lg">
            {isEn ? activeGoldSlide.titleEn : activeGoldSlide.titleBn}
          </h3>
          <p className="gold-slide-sub mt-0.5 text-xs font-medium leading-relaxed sm:text-sm">
            {isEn ? activeGoldSlide.subEn : activeGoldSlide.subBn}
          </p>
        </div>

        {/* Indicator dots & elongated active pill */}
        <div
          className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5"
          role="tablist"
          aria-label={isEn ? 'Announcement slides' : 'বার্তা স্লাইড'}
        >
          {GOLD_SLIDES.map((s, idx) => {
            const active = idx === goldSlideIndex;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={isEn ? `Slide ${idx + 1}` : `স্লাইড ${toBanglaDigits(idx + 1)}`}
                onClick={() => setGoldSlideIndex(idx)}
                className={`h-2 rounded-full transition-all duration-300 ${
                  active ? 'w-6 bg-white' : 'w-2 bg-white/55 hover:bg-white/80'
                }`}
              />
            );
          })}
        </div>
      </div>
    </section>

    <PrayerTimesModal
      open={prayerOpen}
      initialOpenSettings={prayerOpenSettings}
      onClose={() => {
        setPrayerOpen(false);
        setPrayerOpenSettings(false);
        setAzanEnabled(loadAzanPrefs().enabled);
      }}
      locationLabel={displayLocationLabel}
      onOpenLocationPicker={onLocationClick}
    />
    </>
  );
}
