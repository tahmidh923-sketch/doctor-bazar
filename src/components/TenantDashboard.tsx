import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  CreditCard,
  KeyRound,
  LogOut,
  Printer,
  Send,
  Store,
  User,
} from 'lucide-react';
import type {
  ComputedInvoice,
  Payment,
  PaymentMethod,
  SafeUser,
  TenantDashboardPayload,
} from '../types/domain';
import { apiFetch } from '../utils/api';
import {
  computeDefaultDueDate,
  computeInvoices,
  formatDateBn,
  formatMonthLabel,
  formatTaka,
  getInvoiceLateInfo,
  getInvoiceStatusLabel,
  getMethodLabel,
  getPaymentStatusLabel,
  toBanglaDigits,
} from '../utils/rentLogic';
import { Modal } from './Modal';
import { ReceiptModal } from './ReceiptModal';
import { PWAInstallButton } from './PWAInstallButton';
import { ProfileCard } from './ProfileCard';
import { LateRentBanner } from './LateRentBanner';
import { FontSelectorCard, ThemeSelectorCard, ThemeToggleButton } from './ThemeToggleButton';
import { LanguageSelectorCard } from './LanguageToggleButton';
import { GreetingHeader } from './GreetingHeader';
import { useLanguage } from '../context/LanguageContext';
import { AppLogo } from './AppLogo';
import { TenantPaymentQrDisplay } from './PaymentQrSection';
import { PaymentSmsCard } from './PaymentSmsCard';
import { normalizeApplicationAgreement } from '../utils/agreementConfig';
import { RentNotificationCard } from './RentNotificationCard';
import { getBangladeshTodayIso } from '../utils/monthlyRollover';
import {
  buildRentReminderState,
  DEFAULT_REMINDER_START_DAY,
  loadLastNotifDay,
  loadRentNotifEnabled,
  saveLastNotifDay,
  saveRentNotifEnabled,
  shouldFireDailyNotification,
} from '../utils/rentReminder';
import {
  getNotificationPermissionState,
  requestRentNotificationPermission,
  showPhoneRentNotification,
  type BrowserNotificationPermission,
} from '../utils/rentNotificationBrowser';
import { useDashboardHistory } from '../hooks/useAppHistory';
import { EmailNotificationCard } from './EmailNotificationCard';
import { LocationPickerModal } from './LocationPickerModal';
import { loadSavedLocation, type SavedLocation } from '../utils/bdLocations';
import { TenantPromoQuickFeatures } from './TenantPromoQuickFeatures';

type TenantTab = 'shop' | 'payments' | 'notices' | 'password';

interface TenantDashboardProps {
  token: string;
  user: SafeUser;
  data: TenantDashboardPayload;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
}

export function TenantDashboard({ token, user, data, onRefresh, onLogout }: TenantDashboardProps) {
  const { isEn } = useLanguage();
  const [tab, setTabState] = useState<TenantTab>('shop');
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [payInvoice, setPayInvoice] = useState<ComputedInvoice | null>(null);
  const [receiptTarget, setReceiptTarget] = useState<{
    invoice: ComputedInvoice;
    payment?: Payment | null;
  } | null>(null);

  // Payment submission form
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('bkash');
  const [trxId, setTrxId] = useState('');
  const [payNote, setPayNote] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);

  // Complaint form
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submittingCmp, setSubmittingCmp] = useState(false);

  // Password change form
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');

  // Phone rent notification state (starts on the 4th of each month by default)
  const [notifPermission, setNotifPermission] = useState<BrowserNotificationPermission>(() =>
    getNotificationPermissionState(),
  );
  const [notifEnabled, setNotifEnabled] = useState<boolean>(() => loadRentNotifEnabled());
  const [savedLocation, setSavedLocation] = useState<SavedLocation | null>(() => loadSavedLocation());
  const [locationOpen, setLocationOpen] = useState(false);

  function showToast(text: string, tone: 'ok' | 'err' = 'ok') {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }

  const { navigateTab: setTab } = useDashboardHistory<TenantTab>({
    scope: 'tenant',
    homeTab: 'shop',
    tab,
    setTabState,
    onExitPrompt: () =>
      showToast(isEn ? 'Press back again to exit' : 'অ্যাপ থেকে বের হতে আবার ব্যাক চাপুন'),
  });

  const computedInvoices = useMemo(
    () =>
      computeInvoices(
        data.invoices,
        data.payments,
        data.shop ? [data.shop] : [],
        [data.tenant],
      ).sort((a, b) => b.month.localeCompare(a.month)),
    [data.invoices, data.payments, data.shop, data.tenant],
  );

  const invoiceMap = useMemo(
    () => new Map(computedInvoices.map((inv) => [inv.id, inv])),
    [computedInvoices],
  );

  const totalDue = computedInvoices.reduce((s, inv) => s + inv.dueAmount, 0);
  const totalPending = data.payments
    .filter((p) => p.status === 'pending')
    .reduce((s, p) => s + p.amount, 0);

  const defaultDueDay = data.settings.defaultDueDay || 5;
  const reminderStartDay = data.settings.rentReminderStartDay || DEFAULT_REMINDER_START_DAY;
  const getDueDate = (inv: ComputedInvoice) => inv.dueDate || computeDefaultDueDate(inv.month, defaultDueDay);

  const overdueInvoices = useMemo(
    () =>
      computedInvoices
        .filter((inv) => inv.dueAmount > 0 && getInvoiceLateInfo(getDueDate(inv)).isLate)
        .sort((a, b) => getDueDate(a).localeCompare(getDueDate(b))),
    [computedInvoices, defaultDueDay],
  );
  const primaryOverdue = overdueInvoices[0] ?? null;
  const primaryOverdueLate = primaryOverdue ? getInvoiceLateInfo(getDueDate(primaryOverdue)) : null;

  const primaryDueInvoice = useMemo(
    () =>
      computedInvoices
        .filter((inv) => inv.dueAmount > 0)
        .sort((a, b) => getDueDate(a).localeCompare(getDueDate(b)))[0] ?? null,
    [computedInvoices, defaultDueDay],
  );

  const todayIso = getBangladeshTodayIso();
  const rentReminder = useMemo(
    () =>
      buildRentReminderState({
        totalDue,
        pendingAmount: totalPending,
        dueDay: defaultDueDay,
        reminderStartDay,
        todayIso,
        latestDueMonth: primaryDueInvoice?.month,
        marketName: data.settings.marketName,
      }),
    [totalDue, totalPending, defaultDueDay, reminderStartDay, todayIso, primaryDueInvoice?.month, data.settings.marketName],
  );

  useEffect(() => {
    if (
      !shouldFireDailyNotification({
        enabled: notifEnabled,
        permission: notifPermission,
        lastSentDay: loadLastNotifDay(),
        todayIso,
        hasReminder: Boolean(rentReminder),
      }) ||
      !rentReminder
    ) {
      return;
    }

    const title = isEn ? rentReminder.titleEn : rentReminder.titleBn;
    const body = isEn ? rentReminder.bodyEn : rentReminder.bodyBn;
    void showPhoneRentNotification(title, body, rentReminder.tag).then((shown) => {
      if (shown) {
        saveLastNotifDay(todayIso);
      }
    });
  }, [notifEnabled, notifPermission, todayIso, rentReminder, isEn]);

  async function handleEnableNotifications() {
    const perm = await requestRentNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      setNotifEnabled(true);
      saveRentNotifEnabled(true);
      const confirmTitle = isEn
        ? `${data.settings.marketName} — Notifications On`
        : `${data.settings.marketName} — নোটিফিকেশন চালু হয়েছে`;
      const confirmBody = isEn
        ? `You will receive rent reminders starting on the ${reminderStartDay}th of every month.`
        : `প্রতি মাসের ${toBanglaDigits(reminderStartDay)} তারিখ থেকে ভাড়া বাকি থাকলে আপনার ফোনে নোটিফিকেশন আসবে।`;
      await showPhoneRentNotification(confirmTitle, confirmBody, `rent-notif-enabled-${todayIso}`);
      showToast(
        isEn
          ? 'Phone rent notifications turned on!'
          : `${toBanglaDigits(reminderStartDay)} তারিখ থেকে ভাড়ার ফোন নোটিফিকেশন চালু হয়েছে!`,
      );
    } else if (perm === 'denied') {
      showToast(
        isEn
          ? 'Notifications are blocked in your browser settings.'
          : 'ব্রাউজারের সেটিংস থেকে নোটিফিকেশন Allow করুন।',
        'err',
      );
    }
  }

  function handleDisableNotifications() {
    setNotifEnabled(false);
    saveRentNotifEnabled(false);
    showToast(isEn ? 'Notifications paused.' : 'ফোন নোটিফিকেশন বন্ধ করা হয়েছে।');
  }

  async function handleTestNotification() {
    const title = rentReminder
      ? isEn
        ? rentReminder.titleEn
        : rentReminder.titleBn
      : isEn
        ? `${data.settings.marketName} — Test Rent Reminder`
        : `${data.settings.marketName} — টেস্ট ভাড়া নোটিফিকেশন`;
    const body = rentReminder
      ? isEn
        ? rentReminder.bodyEn
        : rentReminder.bodyBn
      : isEn
        ? `Reminders will notify you starting from the ${reminderStartDay}th of every month when rent is due.`
        : `প্রতি মাসের ${toBanglaDigits(reminderStartDay)} তারিখ থেকে ভাড়া বাকি থাকলে এভাবেই আপনার ফোনে নোটিফিকেশন আসবে।`;
    const ok = await showPhoneRentNotification(title, body, `rent-notif-test-${Date.now()}`);
    if (ok) {
      showToast(isEn ? 'Test notification sent!' : 'টেস্ট নোটিফিকেশন পাঠানো হয়েছে!');
    } else {
      showToast(
        isEn
          ? 'Could not show notification. Check browser permission.'
          : 'নোটিফিকেশন দেখানো যায়নি—ব্রাউজারের অনুমতি চেক করুন।',
        'err',
      );
    }
  }

  const latePendingPayments = useMemo(
    () =>
      data.payments
        .filter((p) => p.status === 'pending')
        .map((p) => {
          const inv = invoiceMap.get(p.invoiceId);
          const due = inv ? getDueDate(inv) : computeDefaultDueDate(p.month, defaultDueDay);
          return { payment: p, late: getInvoiceLateInfo(due, p.paidAt) };
        })
        .filter((x) => x.late.isLate)
        .sort((a, b) => b.late.daysLate - a.late.daysLate),
    [data.payments, invoiceMap, defaultDueDay],
  );

  function openPayModal(inv: ComputedInvoice) {
    setPayInvoice(inv);
    setPayAmount(String(inv.dueAmount > 0 ? inv.dueAmount : inv.totalBill));
    setPayMethod('bkash');
    setTrxId('');
    setPayNote('');
  }

  async function handleSubmitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payInvoice) return;
    setSubmittingPay(true);
    try {
      await apiFetch('/api/tenant/payments', {
        method: 'POST',
        token,
        body: {
          invoiceId: payInvoice.id,
          amount: Number(payAmount) || 0,
          method: payMethod,
          transactionId: trxId.trim(),
          note: payNote.trim(),
        },
      });
      setPayInvoice(null);
      await onRefresh();
      showToast('আপনার পেমেন্ট তথ্য পাঠানো হয়েছে। অ্যাডমিন যাচাই করে অনুমোদন দেবেন।');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'পেমেন্ট তথ্য পাঠানো যায়নি।', 'err');
    } finally {
      setSubmittingPay(false);
    }
  }

  async function handleSubmitComplaint(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingCmp(true);
    try {
      await apiFetch('/api/tenant/complaints', {
        method: 'POST',
        token,
        body: { subject: subject.trim(), description: description.trim() },
      });
      setSubject('');
      setDescription('');
      await onRefresh();
      showToast('আপনার অভিযোগ/অনুরোধ মালিকের কাছে পাঠানো হয়েছে।');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'পাঠানো যায়নি।', 'err');
    } finally {
      setSubmittingCmp(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        token,
        body: { currentPassword: oldPass, newPassword: newPass },
      });
      setOldPass('');
      setNewPass('');
      showToast('আপনার পাসওয়ার্ড সফলভাবে পরিবর্তিত হয়েছে।');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'পাসওয়ার্ড পরিবর্তন করা যায়নি।', 'err');
    }
  }

  return (
    <div className="no-print min-h-screen bg-[#FBF6EE] text-[#2B1B1C]">
      {/* Colored Theme-Matched 3-Zone Top Bar */}
      <header className="app-top-header sticky top-0 z-30">
        <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <span className="app-header-brand flex items-center gap-2 text-lg font-bold whitespace-nowrap shrink-0">
            <AppLogo className="h-8 w-8 ring-2 ring-white/25" />
            <span className="market-brand-glow font-bold">{data.settings.marketName}</span>
          </span>

          <nav className="hidden items-center gap-6 text-sm font-medium text-white/80 md:flex">
            {(
              [
                ['password', isEn ? 'Profile' : 'প্রোফাইল'],
                ['payments', isEn ? 'Payments' : 'পেমেন্ট ইতিহাস'],
                ['notices', isEn ? 'Notices' : 'নোটিশ ও অভিযোগ'],
                ['shop', isEn ? 'My Shop' : 'আমার দোকান'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`border-b-2 py-5 transition-colors whitespace-nowrap shrink-0 ${
                  tab === id
                    ? 'border-[#FDE047] font-bold text-white'
                    : 'border-transparent hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggleButton compact />
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onLogout}
              className="app-header-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4" />
              {isEn ? 'Logout' : 'লগআউট'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1600px] space-y-6 p-4 pb-24 sm:p-6 md:pb-7 lg:px-8 lg:py-7">
        {toast ? (
          <div
            role="status"
            className={`rounded-lg border px-4 py-2.5 text-sm font-medium ${
              toast.tone === 'ok'
                ? 'border-[#CBE0D3] bg-[#EFF7F2] text-[#1B5E3F]'
                : 'border-[#EAC5C5] bg-[#FCEAEA] text-[#B4232A]'
            }`}
          >
            {toast.text}
          </div>
        ) : null}

        {/* Salam, Date, Time & Tenant Identity Header */}
        <GreetingHeader
          name={data.tenant.name}
          subtitle={
            data.shop
              ? isEn
                ? `${data.shop.code} · ${data.shop.name}`
                : `দোকান ${data.shop.code} · ${data.shop.name}`
              : isEn
                ? 'No shop assigned yet'
                : 'এখনো কোনো দোকান বরাদ্দ হয়নি'
          }
          avatarUrl={data.tenant.avatarUrl}
          locationLabel={
            savedLocation
              ? isEn
                ? savedLocation.labelEn
                : savedLocation.labelBn
              : data.tenant.address || data.settings.address || 'মৃধারহাট, মুলাদী, বরিশাল'
          }
          onLocationClick={() => setLocationOpen(true)}
          notificationCount={data.notices.filter((n) => n.priority === 'urgent').length}
          onAvatarClick={() => setTab('password')}
          onBellClick={() => setTab('notices')}
        />

        {/* MY SHOP TAB */}
        {tab === 'shop' ? (
          <div className="space-y-6">
            {primaryOverdue && primaryOverdueLate ? (
              <LateRentBanner
                title={
                  primaryOverdue.pendingAmount >= primaryOverdue.dueAmount
                    ? 'দেরিতে ভাড়া জমা!'
                    : 'দেরিতে ভাড়া!'
                }
                message={
                  primaryOverdue.pendingAmount >= primaryOverdue.dueAmount
                    ? `${formatMonthLabel(primaryOverdue.month)} মাসের ভাড়ার পেমেন্ট নির্ধারিত তারিখের পরে পাঠানো হয়েছে। বাজার মালিকের সাথে যোগাযোগ করে অনুমোদন নিন; অনুমোদন হলে বকেয়া পরিশোধিত হিসেবে দেখাবে।`
                    : `প্রতি মাসের ${toBanglaDigits(data.settings.defaultDueDay || 5)} তারিখের মধ্যে ভাড়া পরিশোধের নিয়ম রয়েছে। ${formatMonthLabel(primaryOverdue.month)} মাসের নির্ধারিত সময় পার হয়ে গেছে—অনুগ্রহ করে মালিকের সাথে যোগাযোগ করুন অথবা এখনই বকেয়া ভাড়া জমা দিন।`
                }
                detailLine={`শেষ তারিখ: ${formatDateBn(primaryOverdueLate.dueDate)} · আজ: ${formatDateBn(primaryOverdueLate.referenceDate)} (${toBanglaDigits(primaryOverdueLate.daysLate)} দিন দেরি)`}
                actionLabel={
                  primaryOverdue.pendingAmount >= primaryOverdue.dueAmount
                    ? 'পেমেন্ট ইতিহাস দেখুন'
                    : `এখনই ভাড়া পরিশোধ করুন (${formatTaka(primaryOverdue.dueAmount)})`
                }
                onAction={
                  primaryOverdue.pendingAmount >= primaryOverdue.dueAmount
                    ? () => setTab('payments')
                    : () => openPayModal(primaryOverdue)
                }
              />
            ) : rentReminder && primaryDueInvoice ? (
              <div className="rounded-2xl border-2 border-[#E6C978] bg-[#FFFBF0] p-4 shadow-sm sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <h2 className="text-sm font-bold text-[#2B1B1C] sm:text-base">
                      {isEn ? rentReminder.titleEn : rentReminder.titleBn}
                    </h2>
                    <p className="text-xs leading-relaxed text-[#5F4B43] sm:text-sm">
                      {isEn ? rentReminder.bodyEn : rentReminder.bodyBn}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openPayModal(primaryDueInvoice)}
                    className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-lg bg-[#7D1D23] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#64151B] whitespace-nowrap"
                  >
                    {isEn
                      ? `Pay Now (${formatTaka(rentReminder.unpaidAmount)})`
                      : `এখনই ভাড়া দিন (${formatTaka(rentReminder.unpaidAmount)})`}
                  </button>
                </div>
              </div>
            ) : null}

            <TenantPromoQuickFeatures
              hasDueInvoice={Boolean(primaryDueInvoice)}
              urgentNoticeCount={data.notices.filter((n) => n.priority === 'urgent').length}
              onPayRent={() => {
                if (primaryDueInvoice) openPayModal(primaryDueInvoice);
                else setTab('payments');
              }}
              onOpenPayments={() => setTab('payments')}
              onOpenNotices={() => setTab('notices')}
              onOpenProfile={() => setTab('password')}
            />

            <RentNotificationCard
              reminderStartDay={reminderStartDay}
              dueDay={defaultDueDay}
              permission={notifPermission}
              enabled={notifEnabled}
              onEnable={handleEnableNotifications}
              onDisable={handleDisableNotifications}
              onTest={handleTestNotification}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-[#E8DEC9] bg-white p-5">
                <div className="text-xs font-medium text-[#6D5B54]">মোট বকেয়া ভাড়া</div>
                <div
                  className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                    totalDue > 0 ? 'text-[#B4232A]' : 'text-[#1B6B4A]'
                  }`}
                >
                  {formatTaka(totalDue)}
                </div>
                <div className="mt-1 text-xs text-[#78645B]">
                  {totalDue > 0 ? 'অনুগ্রহ করে নির্ধারিত সময়ে পরিশোধ করুন' : 'কোনো বকেয়া নেই'}
                </div>
              </div>

              <div className="rounded-xl border border-[#E8DEC9] bg-white p-5">
                <div className="text-xs font-medium text-[#6D5B54]">মাসিক নির্ধারিত ভাড়া</div>
                <div className="mt-2 font-mono text-2xl font-semibold text-[#2B1B1C] tabular-nums">
                  {data.shop ? formatTaka(data.shop.monthlyRent) : '৳ ০'}
                </div>
                {data.shop && data.shop.defaultServiceCharge > 0 ? (
                  <div className="mt-1 text-xs text-[#78645B]">
                    সার্ভিস চার্জ {formatTaka(data.shop.defaultServiceCharge)}
                  </div>
                ) : null}
              </div>

              <div className="rounded-xl border border-[#E8DEC9] bg-white p-5">
                <div className="text-xs font-medium text-[#6D5B54]">জামানত / অ্যাডভান্স</div>
                <div className="mt-2 font-mono text-2xl font-semibold text-[#7D1D23] tabular-nums">
                  {formatTaka(data.tenant.advancePaid)}
                </div>
                <div className="mt-1 text-xs text-[#78645B]">
                  {totalPending > 0
                    ? `যাচাই অপেক্ষায় ${formatTaka(totalPending)}`
                    : `ভাড়ার তারিখ: প্রতি মাসের ${toBanglaDigits(data.settings.defaultDueDay)} তারিখ`}
                </div>
              </div>
            </div>

            <TenantPaymentQrDisplay
              bkashNumber={data.settings.bkashNumber}
              nagadNumber={data.settings.nagadNumber}
              bkashQr={data.settings.bkashQr}
              nagadQr={data.settings.nagadQr}
            />

            {(() => {
              const agreement = normalizeApplicationAgreement(data.settings.applicationAgreement);
              const hadiths = isEn ? agreement.hadithsEn : agreement.hadithsBn;
              const title = isEn ? agreement.hadithTitleEn : agreement.hadithTitleBn;
              const visibleHadiths = hadiths.filter((h) => h.quote.trim().length > 0);
              if (visibleHadiths.length === 0) return null;
              const cardBorderColors = [
                'border-l-[#146344]',
                'border-l-[#1D4E89]',
                'border-l-[#891E24]',
                'border-l-[#B45309]',
              ];
              const quoteTextColors = [
                'text-[#0E4A33] decoration-[#146344]',
                'text-[#143763] decoration-[#1D4E89]',
                'text-[#6B151A] decoration-[#891E24]',
                'text-[#78350F] decoration-[#B45309]',
              ];
              return (
                <section className="hadith-box tenant-hadith-card rounded-2xl border-2 border-[#BBD9C7] bg-[#EDF7F1] p-5 shadow-sm">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#146344] text-white">
                      <BookOpen className="h-4.5 w-4.5" />
                    </div>
                    <h2 className="hadith-title text-base font-bold text-[#145338]">
                      {title}
                    </h2>
                  </div>
                  <ul className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
                    {visibleHadiths.map((item, idx) => (
                      <li
                        key={`tenant-hadith-${idx}`}
                        className={`rounded-xl border border-[#CBE0D3] border-l-4 bg-white/95 p-3.5 shadow-sm tenant-hadith-item ${
                          cardBorderColors[idx % cardBorderColors.length]
                        }`}
                      >
                        <p
                          className={`hadith-quote text-[14.5px] font-bold leading-relaxed underline decoration-2 underline-offset-4 ${
                            quoteTextColors[idx % quoteTextColors.length]
                          }`}
                        >
                          {item.quote}
                        </p>
                        {item.reference ? (
                          <span className="hadith-ref mt-2 block text-xs font-semibold text-[#1B6B4A]">
                            {item.reference}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })()}

            {data.notices.length > 0 ? (
              <section className="rounded-xl border border-[#E8DEC9] bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F9ECEC] text-[#7D1D23]">
                      <Bell className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#78645B]">
                        {data.notices[0].priority === 'urgent' ? 'জরুরি নোটিশ' : 'সাধারণ নোটিশ'} · {formatDateBn(data.notices[0].createdAt)}
                      </div>
                      <h2 className="mt-0.5 text-sm font-semibold text-[#2B1B1C]">
                        {data.notices[0].title}
                      </h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('notices')}
                    className="shrink-0 whitespace-nowrap rounded-lg border border-[#DFD3C1] px-3 py-1.5 text-xs font-medium text-[#7D1D23] hover:bg-[#F9ECEC]"
                  >
                    সব নোটিশ দেখুন
                  </button>
                </div>
                <p className="mt-3 line-clamp-4 whitespace-pre-line text-sm leading-relaxed text-[#5F4B43]">
                  {data.notices[0].body}
                </p>
              </section>
            ) : null}

            <section className="rounded-xl border border-[#E8DEC9] bg-white">
              <div className="border-b border-[#EFE6D8] px-5 py-4">
                <h2 className="text-base font-semibold text-[#2B1B1C]">মাসিক ভাড়া ও বিলের তালিকা</h2>
              </div>
              {computedInvoices.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-[#6D5B54]">
                  এখনো কোনো মাসিক বিল তৈরি হয়নি।
                </div>
              ) : (
                <>
                  {/* Mobile Stacked Cards (prevents horizontal overflow and currency wrapping) */}
                  <div className="divide-y divide-[#EFE6D8] md:hidden">
                    {computedInvoices.map((inv) => {
                      const invLate = inv.dueAmount > 0 ? getInvoiceLateInfo(inv.dueDate) : null;
                      return (
                      <div key={inv.id} className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-[#2B1B1C]">
                              {formatMonthLabel(inv.month)}
                            </div>
                            <div className="text-xs text-[#78645B]">
                              শেষ তারিখ: {formatDateBn(inv.dueDate)}
                            </div>
                          </div>
                          <div className="text-right">
                            <span
                              className={`text-xs font-semibold ${
                                inv.status === 'paid'
                                  ? 'text-[#1B6B4A]'
                                  : inv.status === 'partial'
                                    ? 'text-[#B45309]'
                                    : 'text-[#B4232A]'
                              }`}
                            >
                              {getInvoiceStatusLabel(inv.status)}
                            </span>
                            {invLate?.isLate ? (
                              <div className="text-[11px] font-semibold text-[#9A3412] tabular-nums">
                                {toBanglaDigits(invLate.daysLate)} দিন দেরি
                              </div>
                            ) : null}
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 rounded-lg bg-[#FAF4EA] p-3 text-xs">
                          <div>
                            <div className="text-[#78645B]">মোট বিল</div>
                            <div className="mt-0.5 font-mono font-semibold text-[#2B1B1C] whitespace-nowrap tabular-nums">
                              {formatTaka(inv.totalBill)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#78645B]">জমা</div>
                            <div className="mt-0.5 font-mono font-semibold text-[#7D1D23] whitespace-nowrap tabular-nums">
                              {formatTaka(inv.paidAmount)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#78645B]">বাকি</div>
                            <div
                              className={`mt-0.5 font-mono font-semibold whitespace-nowrap tabular-nums ${
                                inv.dueAmount > 0 ? 'text-[#B4232A]' : 'text-[#78645B]'
                              }`}
                            >
                              {formatTaka(inv.dueAmount)}
                            </div>
                          </div>
                        </div>

                        {inv.pendingAmount > 0 ? (
                          <div className="text-xs text-[#B45309]">
                            যাচাই চলছে: {formatTaka(inv.pendingAmount)}
                          </div>
                        ) : null}

                        <div className="flex items-center gap-2">
                          {inv.dueAmount > 0 ? (
                            <button
                              type="button"
                              onClick={() => openPayModal(inv)}
                              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#7D1D23] px-3 py-2 text-xs font-semibold text-white hover:bg-[#64151B]"
                            >
                              <Send className="h-3.5 w-3.5" />
                              ভাড়া পরিশোধ
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setReceiptTarget({ invoice: inv })}
                            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[#DFD3C1] px-3.5 py-2 text-xs font-medium text-[#3D2A29] hover:bg-[#F3EADD] ${
                              inv.dueAmount > 0 ? '' : 'flex-1'
                            }`}
                          >
                            <Printer className="h-4 w-4" />
                            রসিদ দেখুন
                          </button>
                        </div>
                      </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[660px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#EFE6D8] bg-[#FAF4EA] text-xs font-medium text-[#6D5B54]">
                          <th className="px-5 py-3">মাস</th>
                          <th className="px-4 py-3 text-right">মোট বিল</th>
                          <th className="px-4 py-3 text-right">জমা</th>
                          <th className="px-4 py-3 text-right">বাকি</th>
                          <th className="px-4 py-3">অবস্থা</th>
                          <th className="px-5 py-3 text-right">পদক্ষেপ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFE6D8]">
                        {computedInvoices.map((inv) => {
                          const invLate = inv.dueAmount > 0 ? getInvoiceLateInfo(inv.dueDate) : null;
                          return (
                          <tr key={inv.id} className="hover:bg-[#FAF4EA]">
                            <td className="px-5 py-3.5">
                              <div className="font-medium text-[#2B1B1C]">
                                {formatMonthLabel(inv.month)}
                              </div>
                              <div className="text-xs text-[#78645B]">
                                শেষ তারিখ: {formatDateBn(inv.dueDate)}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono whitespace-nowrap tabular-nums">
                              {formatTaka(inv.totalBill)}
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono text-[#7D1D23] whitespace-nowrap tabular-nums">
                              {formatTaka(inv.paidAmount)}
                            </td>
                            <td
                              className={`px-4 py-3.5 text-right font-mono whitespace-nowrap tabular-nums ${
                                inv.dueAmount > 0 ? 'font-medium text-[#B4232A]' : 'text-[#78645B]'
                              }`}
                            >
                              {formatTaka(inv.dueAmount)}
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`text-xs font-semibold ${
                                  inv.status === 'paid'
                                    ? 'text-[#1B6B4A]'
                                    : inv.status === 'partial'
                                      ? 'text-[#B45309]'
                                      : 'text-[#B4232A]'
                                }`}
                              >
                                {getInvoiceStatusLabel(inv.status)}
                              </span>
                              {invLate?.isLate ? (
                                <div className="text-[11px] font-semibold text-[#9A3412] tabular-nums">
                                  {toBanglaDigits(invLate.daysLate)} দিন দেরি
                                </div>
                              ) : null}
                              {inv.pendingAmount > 0 ? (
                                <div className="text-[11px] text-[#B45309]">
                                  যাচাই চলছে {formatTaka(inv.pendingAmount)}
                                </div>
                              ) : null}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <div className="inline-flex items-center gap-2">
                                {inv.dueAmount > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => openPayModal(inv)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#7D1D23] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#64151B] whitespace-nowrap"
                                  >
                                    <Send className="h-3.5 w-3.5" />
                                    ভাড়া পরিশোধ
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => setReceiptTarget({ invoice: inv })}
                                  aria-label="রসিদ দেখুন"
                                  className="rounded-lg border border-[#DFD3C1] p-1.5 text-[#5F4B43] hover:bg-[#F3EADD]"
                                >
                                  <Printer className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          </div>
        ) : null}

        {/* PAYMENTS TAB */}
        {tab === 'payments' ? (
          <div className="space-y-6">
            <TenantPaymentQrDisplay
              bkashNumber={data.settings.bkashNumber}
              nagadNumber={data.settings.nagadNumber}
              bkashQr={data.settings.bkashQr}
              nagadQr={data.settings.nagadQr}
            />
            {latePendingPayments[0] ? (
              <LateRentBanner
                compact
                title="দেরিতে ভাড়া জমা!"
                message={`নির্ধারিত ${toBanglaDigits(defaultDueDay)} তারিখের পরে আপনার ভাড়ার পেমেন্ট তথ্য পাঠানো হয়েছে। বাজার মালিক যাচাই করে অনুমোদন দিলে বকেয়া পরিশোধিত দেখাবে।`}
                detailLine={`শেষ তারিখ: ${formatDateBn(latePendingPayments[0].late.dueDate)} · জমার তারিখ: ${formatDateBn(latePendingPayments[0].late.referenceDate)} (${toBanglaDigits(latePendingPayments[0].late.daysLate)} দিন দেরি)`}
              />
            ) : null}
            <section className="overflow-x-auto rounded-xl border border-[#E8DEC9] bg-white">
              <div className="border-b border-[#EFE6D8] px-5 py-4">
                <h2 className="text-base font-semibold text-[#2B1B1C]">আমার পেমেন্ট ইতিহাস</h2>
              </div>
            {data.payments.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-[#6D5B54]">
                এখনো কোনো পেমেন্ট রেকর্ড নেই।
              </div>
            ) : (
              <table className="w-full min-w-[620px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#EFE6D8] bg-[#FAF4EA] text-xs font-medium text-[#6D5B54]">
                    <th className="px-5 py-3">রসিদ ও তারিখ</th>
                    <th className="px-4 py-3">মাস</th>
                    <th className="px-4 py-3">মাধ্যম / TrxID</th>
                    <th className="px-4 py-3 text-right">পরিমাণ</th>
                    <th className="px-4 py-3">অবস্থা</th>
                    <th className="px-5 py-3 text-right">রসিদ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE6D8]">
                  {data.payments.map((p) => {
                    const inv = invoiceMap.get(p.invoiceId);
                    const paidLate = inv ? getInvoiceLateInfo(inv.dueDate, p.paidAt) : null;
                    return (
                      <tr key={p.id} className="hover:bg-[#FAF4EA]">
                        <td className="px-5 py-3">
                          <div className="font-mono text-xs font-medium tabular-nums">
                            {p.receiptNo}
                          </div>
                          <div className="text-xs text-[#78645B]">{formatDateBn(p.paidAt)}</div>
                        </td>
                        <td className="px-4 py-3">{formatMonthLabel(p.month)}</td>
                        <td className="px-4 py-3 text-xs">
                          <div>{getMethodLabel(p.method)}</div>
                          {p.transactionId ? (
                            <div className="font-mono text-[#78645B]">{p.transactionId}</div>
                          ) : null}
                          {p.note ? (
                            <div className="mt-0.5 text-[11px] leading-snug text-[#5F4B43]">
                              {p.note}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium tabular-nums">
                          {formatTaka(p.amount)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`text-xs font-semibold ${
                              p.status === 'approved'
                                ? 'text-[#1B6B4A]'
                                : p.status === 'pending'
                                  ? 'text-[#B45309]'
                                  : 'text-[#B4232A]'
                            }`}
                          >
                            {getPaymentStatusLabel(p.status)}
                          </span>
                          {paidLate?.isLate ? (
                            <div className="text-[11px] font-semibold text-[#9A3412] tabular-nums">
                              দেরিতে জমা ({toBanglaDigits(paidLate.daysLate)} দিন দেরি)
                            </div>
                          ) : null}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {inv ? (
                            <button
                              type="button"
                              onClick={() => setReceiptTarget({ invoice: inv, payment: p })}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#DFD3C1] px-2.5 py-1.5 text-xs font-medium text-[#3D2A29] hover:bg-[#F3EADD]"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              রসিদ
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            </section>

            <PaymentSmsCard
              token={token}
              tenantName={data.tenant.name}
              tenantPhone={data.tenant.phone}
              adminPhone={data.settings.ownerPhone || data.settings.bkashNumber}
              onSubmitted={onRefresh}
              onNotify={showToast}
            />
          </div>
        ) : null}

        {/* NOTICES & COMPLAINTS TAB */}
        {tab === 'notices' ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-xl border border-[#E8DEC9] bg-white lg:col-span-6">
              <div className="border-b border-[#EFE6D8] px-5 py-4">
                <h2 className="text-base font-semibold text-[#2B1B1C]">মার্কেট নোটিশ বোর্ড</h2>
              </div>
              {data.notices.length === 0 ? (
                <div className="p-6 text-sm text-[#6D5B54]">বর্তমানে কোনো নোটিশ নেই।</div>
              ) : (
                <div className="divide-y divide-[#EFE6D8]">
                  {data.notices.map((n) => (
                    <div key={n.id} className="p-5">
                      <div className="text-xs text-[#78645B]">
                        {n.priority === 'urgent' ? 'জরুরি নোটিশ' : 'সাধারণ নোটিশ'} · {formatDateBn(n.createdAt)}
                      </div>
                      <h3 className="mt-1 font-semibold text-[#2B1B1C]">{n.title}</h3>
                      <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[#5F4B43]">{n.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <div className="space-y-5 lg:col-span-6">
              <section className="rounded-xl border border-[#E8DEC9] bg-white p-5">
                <h2 className="text-base font-semibold text-[#2B1B1C]">অভিযোগ বা মেরামত অনুরোধ</h2>
                <form onSubmit={handleSubmitComplaint} className="mt-4 space-y-3.5">
                  <div>
                    <label htmlFor="cmp-sub" className="block text-sm font-medium text-[#3D2A29]">
                      বিষয়
                    </label>
                    <input
                      id="cmp-sub"
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="যেমন: বৈদ্যুতিক সুইচ বা পানির লাইন সমস্যা"
                      className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cmp-desc" className="block text-sm font-medium text-[#3D2A29]">
                      বিস্তারিত বিবরণ
                    </label>
                    <textarea
                      id="cmp-desc"
                      required
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="সমস্যাটি সংক্ষেপে লিখুন..."
                      className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submittingCmp}
                    className="w-full rounded-lg bg-[#7D1D23] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#64151B] disabled:opacity-60"
                  >
                    {submittingCmp ? 'পাঠানো হচ্ছে...' : 'অনুরোধ পাঠান'}
                  </button>
                </form>
              </section>

              {data.complaints.length > 0 ? (
                <section className="rounded-xl border border-[#E8DEC9] bg-white divide-y divide-[#EFE6D8]">
                  {data.complaints.map((c) => (
                    <div key={c.id} className="p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-sm font-semibold text-[#2B1B1C]">{c.subject}</div>
                        <span
                          className={`text-xs font-semibold ${
                            c.status === 'resolved'
                              ? 'text-[#1B6B4A]'
                              : c.status === 'in_progress'
                                ? 'text-[#B45309]'
                                : 'text-[#B4232A]'
                          }`}
                        >
                          {c.status === 'resolved'
                            ? 'সমাধান হয়েছে'
                            : c.status === 'in_progress'
                              ? 'কাজ চলছে'
                              : 'অপেক্ষমাণ'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#6D5B54]">{c.description}</p>
                      {c.adminReply ? (
                        <div className="mt-2 rounded-lg bg-[#F5EDE1] px-3 py-2 text-xs text-[#4E3A32]">
                          মালিকের উত্তর: {c.adminReply}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </section>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* PROFILE & PASSWORD TAB */}
        {tab === 'password' ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-5">
              <ProfileCard
                token={token}
                role="tenant"
                name={data.tenant.name}
                phone={data.tenant.phone}
                roleLabel={data.shop ? `দোকানদার · ${data.shop.code}` : 'দোকানদার'}
                marketLabel={data.settings.marketName}
                avatarUrl={data.tenant.avatarUrl}
                businessName={data.tenant.businessName}
                address={data.tenant.address}
                tenantId={data.tenant.id}
                subtitle="নিজের পরিষ্কার ছবি দিন, যাতে বাজার কর্তৃপক্ষ সহজে চিনতে পারেন।"
                onSaveInfo={async (info) => {
                  const res = await apiFetch<{ tenant?: { profileUpdatedAt?: string } }>(
                    '/api/tenant/profile',
                    {
                      method: 'PUT',
                      token,
                      body: info,
                    },
                  );
                  return { updatedAt: res.tenant?.profileUpdatedAt };
                }}
                onUpdated={onRefresh}
                onNotify={showToast}
              />
              <EmailNotificationCard
                token={token}
                role="tenant"
                tenantId={data.tenant.id}
                initialPrefs={data.tenant.emailPrefs}
                onSaved={onRefresh}
                onNotify={showToast}
              />
            </div>

            <div className="space-y-6 lg:col-span-7">
              <LanguageSelectorCard />
              <ThemeSelectorCard />
              <FontSelectorCard />
              <section className="h-fit rounded-2xl border border-[#E8DEC9] bg-[#FFFDF9] p-6">
                <h2 className="font-display text-lg font-bold text-[#2B1B1C]">পাসওয়ার্ড পরিবর্তন করুন</h2>
              <form onSubmit={handleChangePassword} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="ten-old-pass" className="block text-sm font-medium text-[#3D2A29]">
                    বর্তমান পাসওয়ার্ড
                  </label>
                  <input
                    id="ten-old-pass"
                    type="password"
                    required
                    value={oldPass}
                    onChange={(e) => setOldPass(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#7D1D23]"
                  />
                </div>
                <div>
                  <label htmlFor="ten-new-pass" className="block text-sm font-medium text-[#3D2A29]">
                    নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)
                  </label>
                  <input
                    id="ten-new-pass"
                    type="password"
                    required
                    minLength={6}
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#7D1D23]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#7D1D23] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#64151B]"
                >
                  পাসওয়ার্ড আপডেট করুন
                </button>
              </form>
              </section>
            </div>
          </div>
        ) : null}
      </main>

      {/* Tenant Submit Payment Request Modal */}
      <Modal
        open={Boolean(payInvoice)}
        onClose={() => setPayInvoice(null)}
        title="ভাড়া পরিশোধের তথ্য পাঠান"
        subtitle={payInvoice ? `${formatMonthLabel(payInvoice.month)} · বকেয়া ${formatTaka(payInvoice.dueAmount)}` : ''}
      >
        <form onSubmit={handleSubmitPayment} className="space-y-4">
          {payInvoice && getInvoiceLateInfo(getDueDate(payInvoice)).isLate ? (
            <LateRentBanner
              compact
              title="দেরিতে ভাড়া!"
              message={`প্রতি মাসের ${toBanglaDigits(defaultDueDay)} তারিখের মধ্যে ভাড়া দেওয়ার নিয়ম রয়েছে। নির্ধারিত সময় পার হয়ে গেছে—তথ্য পাঠানোর পর মালিকের অনুমোদন নিলে জমা রেকর্ড হয়ে যাবে।`}
              detailLine={`শেষ তারিখ: ${formatDateBn(getInvoiceLateInfo(getDueDate(payInvoice)).dueDate)} · আজ: ${formatDateBn(getInvoiceLateInfo(getDueDate(payInvoice)).referenceDate)} (${toBanglaDigits(getInvoiceLateInfo(getDueDate(payInvoice)).daysLate)} দিন দেরি)`}
            />
          ) : null}
          <p className="text-sm text-[#5F4B43]">
            বিকাশ, নগদ, রকেট বা ব্যাংকে টাকা পাঠানোর পর ট্রানজেকশন আইডি (TrxID) এখানে দিন। মালিক যাচাই করে অনুমোদন দেবেন।
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ten-pay-amount" className="block text-sm font-medium text-[#3D2A29]">
                পাঠানো টাকার পরিমাণ (৳)
              </label>
              <input
                id="ten-pay-amount"
                type="number"
                min={1}
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
              />
            </div>
            <div>
              <label htmlFor="ten-pay-method" className="block text-sm font-medium text-[#3D2A29]">
                মাধ্যম
              </label>
              <select
                id="ten-pay-method"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
              >
                <option value="bkash">বিকাশ</option>
                <option value="nagad">নগদ (অ্যাপ)</option>
                <option value="rocket">রকেট</option>
                <option value="bank">ব্যাংক</option>
                <option value="cash">নগদ হাতে দিয়েছি</option>
              </select>
            </div>
          </div>
          {payMethod === 'bkash' || payMethod === 'nagad' ? (
            <TenantPaymentQrDisplay
              bkashNumber={data.settings.bkashNumber}
              nagadNumber={data.settings.nagadNumber}
              bkashQr={data.settings.bkashQr}
              nagadQr={data.settings.nagadQr}
              onlyMethod={payMethod}
              compact
            />
          ) : null}
          <div>
            <label htmlFor="ten-pay-trx" className="block text-sm font-medium text-[#3D2A29]">
              ট্রানজেকশন আইডি (TrxID)
            </label>
            <input
              id="ten-pay-trx"
              required={payMethod !== 'cash'}
              value={trxId}
              onChange={(e) => setTrxId(e.target.value)}
              placeholder="যেমন: BKS92A45M1"
              className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm outline-none focus:border-[#7D1D23]"
            />
          </div>
          <div>
            <label htmlFor="ten-pay-note" className="block text-sm font-medium text-[#3D2A29]">
              মন্তব্য (ঐচ্ছিক)
            </label>
            <input
              id="ten-pay-note"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              placeholder="যেমন: আমার বিকাশ নাম্বার ০১৭..."
              className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setPayInvoice(null)}
              className="rounded-lg border border-[#DFD3C1] px-4 py-2 text-sm font-medium text-[#4E3A32]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={submittingPay}
              className="rounded-lg bg-[#7D1D23] px-5 py-2 text-sm font-semibold text-white hover:bg-[#64151B] disabled:opacity-60"
            >
              {submittingPay ? 'পাঠানো হচ্ছে...' : 'জমার তথ্য পাঠান'}
            </button>
          </div>
        </form>
      </Modal>

      <ReceiptModal
        open={Boolean(receiptTarget)}
        onClose={() => setReceiptTarget(null)}
        settings={data.settings}
        invoice={receiptTarget?.invoice ?? null}
        payment={receiptTarget?.payment ?? null}
      />
      <LocationPickerModal
        open={locationOpen}
        onClose={() => setLocationOpen(false)}
        onSelect={(loc) => {
          setSavedLocation(loc);
          showToast(
            isEn ? `Location set: ${loc.labelEn}` : `অবস্থান নির্ধারিত হয়েছে: ${loc.labelBn}`,
          );
        }}
      />
      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label={isEn ? 'Primary mobile navigation' : 'নিচের মেনু'}
        className="app-bottom-nav fixed inset-x-0 bottom-0 z-40 px-2 pb-[calc(env(safe-area-inset-bottom)+6px)] pt-1.5 md:hidden"
      >
        <div className="mx-auto grid max-w-[480px] grid-cols-4 items-center gap-1.5">
          {(
            [
              ['password', isEn ? 'Profile' : 'প্রোফাইল', KeyRound],
              ['payments', isEn ? 'Pay' : 'পেমেন্ট', CreditCard],
              ['notices', isEn ? 'Notice' : 'নোটিশ', Bell],
              ['shop', isEn ? 'Shop' : 'দোকান', Store],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-[11px] font-semibold ${
                  active ? 'app-bottom-tab-active' : 'app-bottom-tab'
                }`}
              >
                <Icon className="h-[19px] w-[19px] shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
