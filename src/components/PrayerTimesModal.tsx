import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  MapPin,
  Moon,
  Play,
  Settings,
  Sparkles,
  Square,
  Sun,
  Sunrise,
  Sunset,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useOverlayBackClose } from '../hooks/useAppHistory';
import {
  getDhakaDateTimeParts,
  gregorianToHijriDate,
} from '../utils/banglaDate';
import { BD_DISTRICTS, loadSavedLocation } from '../utils/bdLocations';
import {
  AZAN_DUA,
  AZAN_VOICE_OPTIONS,
  FARD_WAQT_LIST,
  loadAzanPrefs,
  saveAzanPrefs,
  type AzanPreferences,
} from '../utils/azanSettings';
import {
  playAzan,
  playAzanDuaOnly,
  precacheOfflineAzan,
  requestAzanNotificationPermission,
  stopAzan,
  subscribeAzanPlaying,
  unlockAzanAudio,
  type AzanNowPlaying,
} from '../services/azanPlayer';
import {
  computeDailyPrayerTimes,
  loadPrayerSchool,
  savePrayerSchool,
  type AsrSchool,
  type PrayerTimeRange,
} from '../utils/prayerTimes';
import { toBanglaDigits } from '../utils/rentLogic';

interface PrayerTimesModalProps {
  open: boolean;
  onClose: () => void;
  locationLabel?: string;
  onOpenLocationPicker?: () => void;
  initialOpenSettings?: boolean;
}

const GREG_MONTHS_BN = [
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

const GREG_MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function PrayerIcon({
  id,
  tone,
}: {
  id: string;
  tone: 'teal' | 'red';
}) {
  const cls = tone === 'red' ? 'h-5 w-5 text-[#F87171]' : 'h-5 w-5 text-[#4FD1C5]';
  switch (id) {
    case 'fajr':
    case 'forbiddenSunrise':
      return <Sunrise className={cls} />;
    case 'dhuhr':
    case 'ishraq':
    case 'chasht':
    case 'zawalStart':
    case 'forbiddenZawal':
      return <Sun className={cls} />;
    case 'asr':
    case 'forbiddenSunset':
      return <Sunset className={cls} />;
    case 'maghrib':
    case 'awwabin':
      return <Moon className={cls} />;
    case 'isha':
      return <Moon className={cls} />;
    case 'tahajjud':
      return <Sparkles className={cls} />;
    default:
      return <Sun className={cls} />;
  }
}

function CenterMark({ tone }: { tone: 'teal' | 'red' }) {
  const color = tone === 'red' ? 'bg-[#F87171]/60' : 'bg-[#4FD1C5]/60';
  return (
    <span aria-hidden="true" className="mx-2 flex flex-col items-center justify-center gap-[3px]">
      <span className={`h-[1.5px] w-2.5 rounded-full ${color}`} />
      <span className={`h-[1.5px] w-5 rounded-full ${color}`} />
      <span className={`h-[1.5px] w-2.5 rounded-full ${color}`} />
    </span>
  );
}

export function PrayerTimesModal({
  open,
  onClose,
  locationLabel,
  onOpenLocationPicker,
  initialOpenSettings = false,
}: PrayerTimesModalProps) {
  const { isEn } = useLanguage();
  const [school, setSchool] = useState<AsrSchool>(() => loadPrayerSchool());
  const [azanPrefs, setAzanPrefs] = useState<AzanPreferences>(() => loadAzanPrefs());
  const [azanPlaying, setAzanPlaying] = useState<AzanNowPlaying>({
    active: false,
    labelBn: '',
    labelEn: '',
    isTest: false,
    phase: 'azan',
    voice: 'madinah',
  });
  const [showSettings, setShowSettings] = useState(initialOpenSettings);

  useOverlayBackClose(open, onClose, 'prayer-times');

  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => subscribeAzanPlaying(setAzanPlaying), []);

  useEffect(() => {
    if (!open) return;
    setNow(new Date());
    setAzanPrefs(loadAzanPrefs());
    setShowSettings(initialOpenSettings);
    const tickId = window.setInterval(() => setNow(new Date()), 15_000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(tickId);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, initialOpenSettings]);

  const dhaka = getDhakaDateTimeParts(now);
  const hijri = gregorianToHijriDate(dhaka.year, dhaka.month, dhaka.day);

  const savedLoc = open ? loadSavedLocation() : null;
  const fallbackDistrict = BD_DISTRICTS.find((d) => d.id === savedLoc?.districtId) ?? BD_DISTRICTS[0];
  const lat = savedLoc?.lat ?? fallbackDistrict.lat;
  const lng = savedLoc?.lng ?? fallbackDistrict.lng;
  const resolvedLocationLabel =
    locationLabel ||
    (savedLoc ? (isEn ? savedLoc.labelEn : savedLoc.labelBn) : isEn ? 'Dhaka' : 'ঢাকা');

  const schedule = useMemo(
    () =>
      computeDailyPrayerTimes({
        year: dhaka.year,
        month: dhaka.month,
        day: dhaka.day,
        lat,
        lng,
        tzOffsetHours: 6,
        asrSchool: school,
        nowMinutes: dhaka.hours24 * 60 + dhaka.minutes,
      }),
    [dhaka.year, dhaka.month, dhaka.day, dhaka.hours24, dhaka.minutes, lat, lng, school],
  );

  if (!open) return null;

  const gregorianHeader = isEn
    ? `${dhaka.day} ${GREG_MONTHS_EN[dhaka.month - 1]}, ${dhaka.year}`
    : `${toBanglaDigits(dhaka.day)} ${GREG_MONTHS_BN[dhaka.month - 1]}, ${toBanglaDigits(dhaka.year)} ইংরেজি`;

  const fardRows: PrayerTimeRange[] = [
    schedule.fajr,
    schedule.dhuhr,
    schedule.asr,
    schedule.maghrib,
    schedule.isha,
  ];
  const naflRows: PrayerTimeRange[] = [
    schedule.tahajjud,
    schedule.ishraq,
    schedule.chasht,
    schedule.zawalStart,
    schedule.awwabin,
  ];
  const forbiddenRows: PrayerTimeRange[] = [
    schedule.forbiddenSunrise,
    schedule.forbiddenZawal,
    schedule.forbiddenSunset,
  ];

  function handleSelectSchool(next: AsrSchool) {
    setSchool(next);
    savePrayerSchool(next);
  }

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Prayer Times' : 'নামাজের সময়সূচি'}
    >
      <div className="prayer-modal-card flex max-h-[86vh] w-full max-w-[390px] flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#1B1E22] text-white shadow-2xl">
        {/* Emerald Top Header */}
        <div className="prayer-modal-header relative shrink-0 bg-gradient-to-br from-[#067A60] via-[#04644E] to-[#024A39] px-5 py-5 text-center">
          <p className="text-xs font-medium text-white/90 sm:text-sm">
            {gregorianHeader}
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-white sm:text-[22px]">
            {isEn ? hijri.labelEn : hijri.labelBn}
          </h2>
          <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#FEF08A]">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{resolvedLocationLabel}</span>
          </div>
        </div>

        {/* Scrollable Prayer Schedule */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-[#1B1E22]">
          {/* Fard Prayers */}
          <ul className="divide-y divide-[#2B3036]">
            {fardRows.map((item) => {
              const isActive = schedule.activeFardId === item.id;
              return (
                <li
                  key={item.id}
                  className={`flex items-center justify-between gap-2 px-4 py-3.5 transition-colors ${
                    isActive ? 'bg-[#073A30]' : ''
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <PrayerIcon id={item.id} tone="teal" />
                    <span className="truncate text-[15px] font-semibold text-white">
                      {isEn ? item.labelEn : item.labelBn}
                    </span>
                    {isActive ? (
                      <span className="shrink-0 rounded-full bg-[#10B981]/25 px-2 py-0.5 text-[10px] font-bold text-[#6EE7B7]">
                        {isEn ? 'Now' : 'এখন'}
                      </span>
                    ) : null}
                  </div>
                  <CenterMark tone="teal" />
                  <span className="shrink-0 font-mono text-[13px] font-semibold text-[#4FD1C5] tabular-nums sm:text-sm">
                    {item.timeText}
                  </span>
                </li>
              );
            })}
          </ul>

          {/* Nafl Section */}
          <div className="border-y border-[#2B3036] bg-[#23272C] px-4 py-2.5 text-center">
            <h3 className="text-sm font-bold text-[#4FD1C5]">
              {isEn ? 'Nafl Prayers' : 'নফল নামায সমূহ'}
            </h3>
          </div>
          <ul className="divide-y divide-[#2B3036]">
            {naflRows.map((item) => {
              const isActive = schedule.currentPeriod?.id === item.id;
              return (
                <li
                  key={item.id}
                  className={`flex items-center justify-between gap-2 px-4 py-3.5 transition-colors ${
                    isActive ? 'bg-[#083B39]' : ''
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <PrayerIcon id={item.id} tone="teal" />
                    <span className="truncate text-[15px] font-semibold text-white">
                      {isEn ? item.labelEn : item.labelBn}
                    </span>
                    {isActive ? (
                      <span className="shrink-0 rounded-full bg-[#2DD4BF]/20 px-2 py-0.5 text-[10px] font-bold text-[#5EEAD4]">
                        {isEn ? 'Now' : 'এখন'}
                      </span>
                    ) : null}
                  </div>
                  <CenterMark tone="teal" />
                  <span className="shrink-0 font-mono text-[13px] font-semibold text-[#4FD1C5] tabular-nums sm:text-sm">
                    {item.timeText}
                  </span>
                </li>
              );
            })}
          </ul>

          {/* Forbidden Times Section */}
          <div className="border-y border-[#2B3036] bg-[#23272C] px-4 py-2.5 text-center">
            <h3 className="text-sm font-bold text-[#F87171]">
              {isEn ? 'Forbidden Prayer Times' : 'নামাযের নিষিদ্ধ সময়'}
            </h3>
          </div>
          <ul className="divide-y divide-[#2B3036]">
            {forbiddenRows.map((item) => {
              const isActive = schedule.currentPeriod?.id === item.id;
              return (
                <li
                  key={item.id}
                  className={`flex items-center justify-between gap-2 px-4 py-3.5 transition-colors ${
                    isActive ? 'bg-[#3D1D1E]' : ''
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <PrayerIcon id={item.id} tone="red" />
                    <span className="truncate text-[15px] font-semibold text-[#FCA5A5]">
                      {isEn ? item.labelEn : item.labelBn}
                    </span>
                    {isActive ? (
                      <span className="shrink-0 rounded-full bg-[#F87171]/25 px-2 py-0.5 text-[10px] font-bold text-[#FCA5A5]">
                        {isEn ? 'Now' : 'এখন'}
                      </span>
                    ) : null}
                  </div>
                  <CenterMark tone="red" />
                  <span className="shrink-0 font-mono text-[13px] font-semibold text-[#4FD1C5] tabular-nums sm:text-sm">
                    {item.timeText}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Inline Settings Panel (when gear or Azan bell tapped) */}
        {showSettings ? (
          <div className="max-h-[48vh] shrink-0 space-y-3 overflow-y-auto border-t border-[#2E343B] bg-[#23272C] px-4 py-3">
            {/* Azan Alert Section */}
            <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#1B1F24] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {azanPrefs.enabled ? (
                    <Bell className="h-4 w-4 text-[#4FD1C5]" />
                  ) : (
                    <BellOff className="h-4 w-4 text-white/50" />
                  )}
                  <span className="text-xs font-bold text-white">
                    {isEn ? 'Auto Azan Alert' : 'নামাজের সময় হলে আযান'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextEnabled = !azanPrefs.enabled;
                    const updated: AzanPreferences = { ...azanPrefs, enabled: nextEnabled };
                    setAzanPrefs(updated);
                    saveAzanPrefs(updated);
                    if (nextEnabled) {
                      unlockAzanAudio();
                      void precacheOfflineAzan();
                      void requestAzanNotificationPermission();
                    } else {
                      stopAzan();
                    }
                  }}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                    azanPrefs.enabled
                      ? 'bg-[#067A60] text-white'
                      : 'bg-[#2E343B] text-white/70 hover:text-white'
                  }`}
                >
                  {azanPrefs.enabled ? (isEn ? 'ON' : 'চালু') : isEn ? 'OFF' : 'বন্ধ'}
                </button>
              </div>

              {azanPrefs.enabled ? (
                <div className="flex flex-wrap gap-1.5">
                  {FARD_WAQT_LIST.map((w) => {
                    const active = azanPrefs.waqts[w.id];
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          const updated: AzanPreferences = {
                            ...azanPrefs,
                            waqts: { ...azanPrefs.waqts, [w.id]: !active },
                          };
                          setAzanPrefs(updated);
                          saveAzanPrefs(updated);
                        }}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'bg-[#067A60]/35 text-[#6EE7B7] ring-1 ring-[#4FD1C5]/40'
                            : 'bg-[#262B31] text-white/45'
                        }`}
                      >
                        {isEn ? w.labelEn : w.labelBn}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {/* Voice Selector: Madinah vs Classic */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-white/75">
                  {isEn ? 'Azan Voice' : 'আযানের কণ্ঠ নির্বাচন করুন'}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {AZAN_VOICE_OPTIONS.map((opt) => {
                    const selected = azanPrefs.voice === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          const updated: AzanPreferences = { ...azanPrefs, voice: opt.id };
                          setAzanPrefs(updated);
                          saveAzanPrefs(updated);
                          void precacheOfflineAzan();
                        }}
                        className={`rounded-lg px-2.5 py-2 text-left transition-colors ${
                          selected
                            ? 'bg-[#067A60] text-white ring-1 ring-[#5EEAD4]/60'
                            : 'bg-[#262B31] text-white/75 hover:bg-[#2F363D]'
                        }`}
                      >
                        <span className="block text-[11.5px] font-bold leading-tight">
                          {isEn ? opt.labelEn : opt.labelBn}
                        </span>
                        <span className="mt-0.5 block text-[10px] leading-tight opacity-80">
                          {isEn ? opt.subEn : opt.subBn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dua After Azan Toggle */}
              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#23272C] px-2.5 py-2">
                <span className="text-[11px] font-semibold text-white/85">
                  {isEn ? 'Read Dua After Azan' : 'আযানের পর দোয়া পড়বে'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const updated: AzanPreferences = {
                      ...azanPrefs,
                      playDuaAfter: !azanPrefs.playDuaAfter,
                    };
                    setAzanPrefs(updated);
                    saveAzanPrefs(updated);
                  }}
                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold transition-colors ${
                    azanPrefs.playDuaAfter
                      ? 'bg-[#067A60] text-white'
                      : 'bg-[#343A42] text-white/60 hover:text-white'
                  }`}
                >
                  {azanPrefs.playDuaAfter ? (isEn ? 'ON' : 'চালু') : isEn ? 'OFF' : 'বন্ধ'}
                </button>
              </div>

              {/* Test Azan Button */}
              <button
                type="button"
                onClick={() => {
                  if (azanPlaying.active) {
                    stopAzan();
                  } else {
                    unlockAzanAudio();
                    void precacheOfflineAzan();
                    void requestAzanNotificationPermission().then(() => {
                      void playAzan({
                        labelBn: azanPrefs.voice === 'madinah' ? 'মদিনার আযান টেস্ট' : 'আযান টেস্ট',
                        labelEn: azanPrefs.voice === 'madinah' ? 'Madinah Azan Test' : 'Azan Test',
                        voice: azanPrefs.voice,
                        playDuaAfter: azanPrefs.playDuaAfter,
                        isTest: true,
                        sendNotification: true,
                      });
                    });
                  }
                }}
                className={`flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  azanPlaying.active
                    ? 'bg-[#DC2626]/25 text-[#FCA5A5] hover:bg-[#DC2626]/35'
                    : 'bg-[#067A60] text-white hover:bg-[#055C49]'
                }`}
              >
                {azanPlaying.active ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>
                      {azanPlaying.phase === 'dua'
                        ? isEn
                          ? 'Stop Dua'
                          : 'দোয়া বন্ধ করুন'
                        : isEn
                          ? 'Stop Azan'
                          : 'আযান বন্ধ করুন'}
                    </span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>
                      {isEn
                        ? `Test ${azanPrefs.voice === 'madinah' ? 'Madinah' : 'Classic'} Azan`
                        : azanPrefs.voice === 'madinah'
                          ? 'মদিনার আযান টেস্ট করুন'
                          : 'আযান টেস্ট করুন'}
                    </span>
                  </>
                )}
              </button>

              {/* Azan Dua Card + Listen Button */}
              <div className="space-y-2 rounded-xl border border-[#FACC15]/25 bg-[#122620] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-bold text-[#FEF08A]">
                    {isEn ? AZAN_DUA.titleEn : AZAN_DUA.titleBn}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (azanPlaying.active && azanPlaying.phase === 'dua') {
                        stopAzan();
                      } else {
                        unlockAzanAudio();
                        void precacheOfflineAzan();
                        void playAzanDuaOnly();
                      }
                    }}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                      azanPlaying.active && azanPlaying.phase === 'dua'
                        ? 'bg-[#DC2626]/30 text-[#FCA5A5]'
                        : 'bg-[#FACC15] text-[#1B1E22] hover:bg-[#FEF08A]'
                    }`}
                  >
                    {azanPlaying.active && azanPlaying.phase === 'dua' ? (
                      <>
                        <Square className="h-2.5 w-2.5 fill-current" />
                        <span>{isEn ? 'Stop' : 'বন্ধ করুন'}</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-2.5 w-2.5 fill-current" />
                        <span>{isEn ? 'Listen Dua' : 'দোয়া শুনুন'}</span>
                      </>
                    )}
                  </button>
                </div>
                <p
                  dir="rtl"
                  className="text-right text-[14px] leading-loose font-medium text-white"
                >
                  {AZAN_DUA.arabic}
                </p>
                <p className="text-[11px] leading-relaxed text-[#6EE7B7]">
                  {isEn ? AZAN_DUA.pronunciationEn : AZAN_DUA.pronunciationBn}
                </p>
                <p className="text-[10.5px] leading-relaxed text-white/75">
                  {isEn ? AZAN_DUA.meaningEn : AZAN_DUA.meaningBn}
                </p>
              </div>

              <p className="text-[10.5px] leading-relaxed text-white/55">
                {isEn
                  ? 'Saved offline — plays Madinah/Classic Azan & Dua even without internet while the app is open.'
                  : 'নেট না থাকলেও সময়মতো মদিনার/সাধারণ আযান ও দোয়া বাজবে (অ্যাপ খোলা থাকলে)।'}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white/85">
                {isEn ? 'Asr Calculation' : 'আসর হিসাব (মাযহাব)'}
              </span>
              <div className="inline-flex rounded-lg bg-[#16191D] p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => handleSelectSchool('hanafi')}
                  className={`rounded-md px-3 py-1 transition-colors ${
                    school === 'hanafi'
                      ? 'bg-[#067A60] text-white'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  {isEn ? 'Hanafi' : 'হানাফি'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectSchool('standard')}
                  className={`rounded-md px-3 py-1 transition-colors ${
                    school === 'standard'
                      ? 'bg-[#067A60] text-white'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  {isEn ? 'Shafi’i' : 'শাফেয়ী'}
                </button>
              </div>
            </div>
            {onOpenLocationPicker ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLocationPicker();
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#16191D] px-3 py-2 text-xs font-semibold text-[#FEF08A] hover:bg-white/10"
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>{isEn ? 'Change Area / GPS Location' : 'এলাকা / GPS লোকেশন পরিবর্তন করুন'}</span>
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Bottom Control Bar */}
        <div className="flex shrink-0 items-center justify-between border-t border-[#2B3036] bg-[#16191D] px-6 py-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              aria-label={isEn ? 'Prayer time settings' : 'নামাজের সময় সেটিংস'}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
                showSettings
                  ? 'bg-[#067A60] text-white'
                  : 'bg-[#2B3036] text-white/90 hover:bg-[#3A414A]'
              }`}
            >
              <Settings className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (!showSettings) setShowSettings(true);
                else {
                  const nextEnabled = !azanPrefs.enabled;
                  const updated: AzanPreferences = { ...azanPrefs, enabled: nextEnabled };
                  setAzanPrefs(updated);
                  saveAzanPrefs(updated);
                  if (nextEnabled) {
                    unlockAzanAudio();
                    void precacheOfflineAzan();
                    void requestAzanNotificationPermission();
                  } else {
                    stopAzan();
                  }
                }
              }}
              aria-label={isEn ? 'Azan alert settings' : 'আযান অ্যালার্ট'}
              className={`inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition-colors ${
                azanPrefs.enabled
                  ? 'bg-[#067A60] text-white hover:bg-[#055C49]'
                  : 'bg-[#2B3036] text-white/85 hover:bg-[#3A414A]'
              }`}
            >
              {azanPrefs.enabled ? (
                <Bell className="h-4 w-4 text-[#FEF08A]" />
              ) : (
                <BellOff className="h-4 w-4" />
              )}
              <span>{isEn ? (azanPrefs.enabled ? 'Azan ON' : 'Azan') : azanPrefs.enabled ? 'আযান চালু' : 'আযান'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-white/90 transition-colors hover:bg-white/10"
          >
            <X className="h-6 w-6" />
          </button>
        </div>
      </div>
    </div>
  );
}
