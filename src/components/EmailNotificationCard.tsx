import React, { useEffect, useRef, useState } from 'react';
import { Mail } from 'lucide-react';
import type { EmailNotificationCategory, EmailNotificationPrefs } from '../types/domain';
import { apiFetch } from '../utils/api';
import { useLanguage } from '../context/LanguageContext';
import { isOfflineLikeError } from '../utils/offlineCache';
import { recordEmailPrefsEdit } from '../utils/persistentEdits';
import {
  EMAIL_NOTIFICATION_CATEGORIES,
  isValidEmailAddress,
  normalizeEmailPrefs,
  normalizeEmailString,
} from '../utils/emailSettings';

interface EmailNotificationCardProps {
  token: string;
  role: 'admin' | 'tenant';
  tenantId?: string;
  initialPrefs?: EmailNotificationPrefs;
  onSaved: () => Promise<void>;
  onNotify: (text: string, tone?: 'ok' | 'err') => void;
}

export function EmailNotificationCard({
  token,
  role,
  tenantId,
  initialPrefs,
  onSaved,
  onNotify,
}: EmailNotificationCardProps) {
  const { isEn } = useLanguage();
  const [prefs, setPrefs] = useState<EmailNotificationPrefs>(() =>
    normalizeEmailPrefs(initialPrefs),
  );
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const lastSyncedRef = useRef<string>(JSON.stringify(normalizeEmailPrefs(initialPrefs)));

  useEffect(() => {
    if (isDirty) return;
    const normalized = normalizeEmailPrefs(initialPrefs);
    const nextJson = JSON.stringify(normalized);
    if (nextJson !== lastSyncedRef.current) {
      lastSyncedRef.current = nextJson;
      setPrefs(normalized);
    }
  }, [initialPrefs, isDirty]);

  function toggleCategory(cat: EmailNotificationCategory) {
    setIsDirty(true);
    setPrefs((prev) => {
      const exists = prev.selected.includes(cat);
      const nextSelected = exists
        ? prev.selected.filter((item) => item !== cat)
        : [...prev.selected, cat];
      return {
        ...prev,
        selected: nextSelected.length > 0 ? nextSelected : prev.selected,
      };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanedEmail = normalizeEmailString(prefs.email);

    if (cleanedEmail && !isValidEmailAddress(cleanedEmail)) {
      onNotify(
        isEn
          ? 'Please enter a valid email address.'
          : 'সঠিক ইমেইল ঠিকানা লিখুন (যেমন: name@gmail.com)।',
        'err',
      );
      return;
    }

    if (prefs.enabled && !isValidEmailAddress(cleanedEmail)) {
      onNotify(
        isEn
          ? 'Enter a valid email address before enabling email notifications.'
          : 'ইমেইল নোটিফিকেশন চালু করতে আগে একটি সঠিক ইমেইল ঠিকানা দিন।',
        'err',
      );
      return;
    }

    const payload: EmailNotificationPrefs = normalizeEmailPrefs({
      email: cleanedEmail,
      enabled: prefs.enabled,
      mode: prefs.mode,
      selected: prefs.selected,
    });

    setSaving(true);
    try {
      const res = await apiFetch<{ ok: boolean; prefs: EmailNotificationPrefs }>(
        '/api/profile/email-prefs',
        {
          method: 'PUT',
          token,
          body: payload,
        },
      );
      const saved = normalizeEmailPrefs(res.prefs);
      recordEmailPrefsEdit(role, tenantId, saved, false);
      lastSyncedRef.current = JSON.stringify(saved);
      setPrefs(saved);
      setIsDirty(false);
      await onSaved();
      onNotify(
        isEn
          ? 'Email settings saved.'
          : 'ইমেইল ও নোটিফিকেশন সেটিংস সংরক্ষিত হয়েছে।',
      );
    } catch (err) {
      if (isOfflineLikeError(err)) {
        recordEmailPrefsEdit(role, tenantId, payload, true);
        lastSyncedRef.current = JSON.stringify(payload);
        setPrefs(payload);
        setIsDirty(false);
        await onSaved();
        onNotify(
          isEn
            ? 'Saved offline — will sync automatically when back online.'
            : 'ইমেইল সেটিংস ফোনে সংরক্ষিত হয়েছে — নেট এলে স্বয়ংক্রিয়ভাবে আপডেট হবে।',
        );
      } else {
        onNotify(err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি।', 'err');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#E8DEC9] bg-[#FFFDF9] p-6">
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FAF4EA] text-[#7D1D23]">
          <Mail className="h-4 w-4" />
        </div>
        <h3 className="font-display text-lg font-bold text-[#2B1B1C]">
          {isEn ? 'Email & Notifications' : 'ইমেইল নোটিফিকেশন'}
        </h3>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
        <div>
          <label htmlFor="profile-email-input" className="block text-sm font-medium text-[#3D2A29]">
            {isEn ? 'Email Address' : 'ইমেইল ঠিকানা'}
          </label>
          <input
            id="profile-email-input"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={prefs.email}
            onChange={(e) => {
              setIsDirty(true);
              setPrefs((prev) => ({ ...prev, email: e.target.value }));
            }}
            placeholder="example@gmail.com"
            className="mt-1 w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2.5 text-sm text-[#2B1B1C] placeholder:text-[#9A887E] outline-none focus:border-[#7D1D23]"
          />
        </div>

        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={prefs.enabled}
            onChange={(e) => {
              setIsDirty(true);
              setPrefs((prev) => ({ ...prev, enabled: e.target.checked }));
            }}
            className="mt-1 h-4.5 w-4.5 shrink-0 rounded accent-[#7D1D23]"
          />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-[#2B1B1C]">
              Email notifications
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-[#6D5B54]">
              {prefs.enabled
                ? isEn
                  ? 'Enabled — selected notifications are saved for this email (phone push is separate).'
                  : 'চালু — নিচে বাছাই করা নোটিফিকেশন ইমেইলের জন্য সংরক্ষিত থাকবে (ফোনের Push আলাদা)।'
                : isEn
                  ? 'Off — turn on to choose which updates you want by email.'
                  : 'বন্ধ — কোন কোন খবর ইমেইলে পেতে চান তা চালু করতে টিক দিন।'}
            </span>
          </span>
        </label>

        <fieldset
          disabled={!prefs.enabled}
          className={`rounded-xl border border-[#E6DAC8] bg-[#FAF4EA] p-4 transition-opacity ${
            prefs.enabled ? 'opacity-100' : 'opacity-65'
          }`}
        >
          <legend className="px-1.5 text-xs font-bold text-[#2B1B1C]">
            {isEn ? 'Which notifications to email' : 'কোন নোটিফিকেশন ইমেইলে পাবেন'}
          </legend>

          <div className="mt-1 space-y-2.5">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#2B1B1C]">
              <input
                type="radio"
                name="email-notif-mode"
                value="all"
                checked={prefs.mode === 'all'}
                onChange={() => {
                  setIsDirty(true);
                  setPrefs((prev) => ({ ...prev, mode: 'all' }));
                }}
                className="h-4 w-4 accent-[#7D1D23]"
              />
              <span>{isEn ? 'All notifications (All)' : 'সব নোটিফিকেশন (All)'}</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#2B1B1C]">
              <input
                type="radio"
                name="email-notif-mode"
                value="selected"
                checked={prefs.mode === 'selected'}
                onChange={() => {
                  setIsDirty(true);
                  setPrefs((prev) => ({ ...prev, mode: 'selected' }));
                }}
                className="h-4 w-4 accent-[#7D1D23]"
              />
              <span>{isEn ? 'Selected only' : 'শুধু নির্বাচিত (Selected only)'}</span>
            </label>
          </div>

          {prefs.mode === 'selected' ? (
            <div className="mt-3 space-y-2 border-t border-[#E6DAC8] pt-3 pl-1">
              {EMAIL_NOTIFICATION_CATEGORIES.map((cat) => (
                <label
                  key={cat.id}
                  className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#3D2A29]"
                >
                  <input
                    type="checkbox"
                    checked={prefs.selected.includes(cat.id)}
                    onChange={() => toggleCategory(cat.id)}
                    className="h-4 w-4 accent-[#7D1D23]"
                  />
                  <span>{isEn ? cat.labelEn : cat.labelBn}</span>
                </label>
              ))}
            </div>
          ) : null}

          <p className="mt-3 text-[11.5px] leading-relaxed text-[#6D5B54]">
            {isEn
              ? 'Email delivery will activate once an email service is connected on the server. App & phone push notifications stay separate.'
              : 'সার্ভারে ইমেইল পাঠানোর সেবা যুক্ত করা হলে এই ঠিকানা ও পছন্দ অনুযায়ী ইমেইল পাঠানো হবে (অ্যাপ ও ফোনের Push আলাদা)।'}
          </p>
        </fieldset>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-[#7D1D23] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#64151B] disabled:opacity-60"
        >
          {saving
            ? isEn
              ? 'Saving...'
              : 'সংরক্ষণ হচ্ছে...'
            : isEn
              ? 'Save Email Settings'
              : 'ইমেইল সেটিংস সংরক্ষণ করুন'}
        </button>
      </form>
    </section>
  );
}
