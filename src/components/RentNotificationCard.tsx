import React from 'react';
import { Bell, BellOff, BellRing, CheckCircle2 } from 'lucide-react';
import { toBanglaDigits } from '../utils/rentLogic';
import type { BrowserNotificationPermission } from '../utils/rentNotificationBrowser';
import { useLanguage } from '../context/LanguageContext';

interface RentNotificationCardProps {
  reminderStartDay: number;
  dueDay: number;
  permission: BrowserNotificationPermission;
  enabled: boolean;
  onEnable: () => Promise<void>;
  onDisable: () => void;
  onTest: () => Promise<void>;
}

export function RentNotificationCard({
  reminderStartDay,
  dueDay,
  permission,
  enabled,
  onEnable,
  onDisable,
  onTest,
}: RentNotificationCardProps) {
  const { isEn } = useLanguage();
  const isActive = permission === 'granted' && enabled;

  return (
    <section
      aria-label={isEn ? 'Monthly rent phone notification' : 'মাসিক ভাড়া ফোন নোটিফিকেশন'}
      className={`rounded-2xl border p-4 sm:p-5 ${
        isActive
          ? 'border-[#BBD9C7] bg-[#EDF7F1]'
          : 'border-[#E7D9C6] bg-[#FAF4EA]'
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              isActive ? 'bg-[#1B6B4A] text-white' : 'bg-[#7D1D23] text-white'
            }`}
          >
            {isActive ? <BellRing className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-[#2B1B1C] sm:text-base">
                {isEn
                  ? `Monthly Rent Reminder (from ${reminderStartDay}th)`
                  : `মাসিক ভাড়া ফোন নোটিফিকেশন (${toBanglaDigits(reminderStartDay)} তারিখ থেকে)`}
              </h3>
              {isActive ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-[#BBD9C7] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#145338]">
                  <CheckCircle2 className="h-3 w-3" />
                  {isEn ? 'On' : 'চালু আছে'}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-[#5F4B43]">
              {permission === 'unsupported'
                ? isEn
                  ? `This browser does not support phone notifications, but in-app reminders will still appear from the ${reminderStartDay}th of every month.`
                  : `এই ব্রাউজারে ফোনের পপ-আপ নোটিফিকেশন সাপোর্ট করে না, তবে প্রতি মাসের ${toBanglaDigits(reminderStartDay)} তারিখ থেকে অ্যাপের ভেতরে রিমাইন্ডার দেখাবে।`
                : permission === 'denied'
                  ? isEn
                    ? 'Notifications are blocked in your phone browser. Please allow them from browser site settings (lock icon).'
                    : 'আপনার ফোনের ব্রাউজারে নোটিফিকেশন ব্লক করা আছে। ব্রাউজারের সেটিংস (লক আইকন) থেকে Allow করে দিন।'
                  : isActive
                    ? isEn
                      ? `Active! Starting on the ${reminderStartDay}th of each month (due by the ${dueDay}th), your phone will alert you if rent is unpaid.`
                      : `চালু আছে! প্রতি মাসের ${toBanglaDigits(reminderStartDay)} তারিখ থেকে (${toBanglaDigits(dueDay)} তারিখ শেষ দিন) ভাড়া বাকি থাকলে ফোনে নোটিফিকেশন আসবে।`
                    : isEn
                      ? `Turn on phone notifications to get an automatic rent reminder starting on the ${reminderStartDay}th of every month.`
                      : `প্রতি মাসের ${toBanglaDigits(reminderStartDay)} তারিখ থেকে ভাড়ার কথা মনে করিয়ে দিতে এক ক্লিকে ফোনের নোটিফিকেশন চালু রাখুন।`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {permission !== 'unsupported' && permission !== 'denied' ? (
            isActive ? (
              <>
                <button
                  type="button"
                  onClick={() => void onTest()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#BBD9C7] bg-white px-3 py-1.5 text-xs font-semibold text-[#145338] transition-colors hover:bg-[#FAF4EA] whitespace-nowrap"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span>{isEn ? 'Test Alert' : 'টেস্ট নোটিফিকেশন'}</span>
                </button>
                <button
                  type="button"
                  onClick={onDisable}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#DFD3C1] bg-white px-3 py-1.5 text-xs font-medium text-[#4E3A32] transition-colors hover:bg-[#F3EADD] whitespace-nowrap"
                >
                  <BellOff className="h-3.5 w-3.5" />
                  <span>{isEn ? 'Turn Off' : 'বন্ধ করুন'}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void onEnable()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#7D1D23] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#64151B] whitespace-nowrap"
              >
                <BellRing className="h-4 w-4" />
                <span>{isEn ? 'Turn On Notifications' : 'নোটিফিকেশন চালু করুন'}</span>
              </button>
            )
          ) : null}
        </div>
      </div>
    </section>
  );
}
