import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileText,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  Printer,
  ScrollText,
  Search,
  Settings,
  Store,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type {
  AdminDashboardPayload,
  ComplaintStatus,
  ComputedInvoice,
  MarketSettings,
  Payment,
  PaymentMethod,
  SafeUser,
  Shop,
  Tenant,
} from '../types/domain';
import { apiFetch, isFirebaseApiMode } from '../utils/api';
import {
  computeDashboardSummary,
  computeDefaultDueDate,
  computeInvoices,
  formatDateBn,
  formatMonthLabel,
  formatTaka,
  getCurrentMonthKey,
  getInvoiceLateInfo,
  getInvoiceStatusLabel,
  getMethodLabel,
  getPaymentStatusLabel,
  shiftMonthKey,
  toBanglaDigits,
} from '../utils/rentLogic';
import {
  AddShopModal,
  AssignTenantModal,
  EditInvoiceModal,
  EditShopModal,
  RecordPaymentModal,
  ResetPasswordModal,
} from './AdminModals';
import { ReceiptModal } from './ReceiptModal';
import { Modal } from './Modal';
import { PWAInstallButton } from './PWAInstallButton';
import { ProfileCard } from './ProfileCard';
import { LateRentBanner } from './LateRentBanner';
import { FontSelectorCard, ThemeSelectorCard, ThemeToggleButton } from './ThemeToggleButton';
import { LanguageSelectorCard } from './LanguageToggleButton';
import { GreetingHeader } from './GreetingHeader';
import { useLanguage } from '../context/LanguageContext';
import { AdminPaymentQrCard } from './PaymentQrSection';
import { AppLogo } from './AppLogo';
import { PendingTenantsCard } from './PendingTenantsCard';
import { ApplicationAgreementEditor } from './ApplicationAgreementEditor';
import { EditApplicantModal, type ApplicantFormPayload } from './EditApplicantModal';
import { useDashboardHistory } from '../hooks/useAppHistory';
import { EmailNotificationCard } from './EmailNotificationCard';
import { CloudBackupCard } from './CloudBackupCard';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import {
  backupAdminDataToCloud,
  computeSyncFingerprint,
  deleteCloudEntity,
  hasMissingCloudRecords,
  restoreAdminDataFromCloud,
} from '../services/cloudSync';
import { isOfflineLikeError } from '../utils/offlineCache';
import {
  SETTINGS_DRAFT_KEY,
  clearLocalDraft,
  loadLocalDraft,
  recordSettingsEdit,
  saveLocalDraft,
} from '../utils/persistentEdits';
import { LocationPickerModal } from './LocationPickerModal';
import { loadSavedLocation, type SavedLocation } from '../utils/bdLocations';

type AdminTab = 'overview' | 'shops' | 'invoices' | 'payments' | 'notices' | 'agreement' | 'settings';

interface AdminDashboardProps {
  token: string;
  user: SafeUser;
  data: AdminDashboardPayload;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
}

const NAV_ITEMS: {
  id: AdminTab;
  label: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'shops', label: 'দোকান ও দোকানদার', labelEn: 'Shops & Tenants', icon: Store },
  { id: 'invoices', label: 'ভাড়া ও বিল', labelEn: 'Rent & Bills', icon: FileText },
  { id: 'payments', label: 'পেমেন্ট অনুরোধ', labelEn: 'Payments', icon: CreditCard },
  { id: 'notices', label: 'নোটিশ ও অভিযোগ', labelEn: 'Notices & Issues', icon: Bell },
  { id: 'agreement', label: 'আবেদন ও চুক্তিনামা', labelEn: 'Application Text', icon: ScrollText },
  { id: 'settings', label: 'সেটিংস', labelEn: 'Settings', icon: Settings },
  { id: 'overview', label: 'ড্যাশবোর্ড', labelEn: 'Dashboard', icon: LayoutDashboard },
];

export function AdminDashboard({ token, user, data, onRefresh, onLogout }: AdminDashboardProps) {
  const { isEn } = useLanguage();
  const [tab, setTabState] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [month, setMonth] = useState(getCurrentMonthKey());
  const [monthDir, setMonthDir] = useState<'prev' | 'next' | null>(null);
  const monthNumber = Math.min(12, Math.max(1, Number(month.split('-')[1]) || 1));
  const monthAnimClass =
    monthDir === 'next' ? 'month-anim-next' : monthDir === 'prev' ? 'month-anim-prev' : '';
  function handleShiftMonth(delta: -1 | 1) {
    setMonthDir(delta === 1 ? 'next' : 'prev');
    setMonth((m) => shiftMonthKey(m, delta));
  }
  const [statusFilter, setStatusFilter] = useState<'all' | 'due' | 'partial' | 'paid'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  // Modals
  const [showAddShop, setShowAddShop] = useState(false);
  const [editShop, setEditShop] = useState<Shop | null>(null);
  const [assignShop, setAssignShop] = useState<Shop | null>(null);
  const [resetTenant, setResetTenant] = useState<Tenant | null>(null);
  const [editApplicant, setEditApplicant] = useState<Tenant | null>(null);
  const [payInvoice, setPayInvoice] = useState<ComputedInvoice | null>(null);
  const [editInvoice, setEditInvoice] = useState<ComputedInvoice | null>(null);
  const [receiptTarget, setReceiptTarget] = useState<{
    invoice: ComputedInvoice;
    payment?: Payment | null;
  } | null>(null);
  const [savedLocation, setSavedLocation] = useState<SavedLocation | null>(() => loadSavedLocation());
  const [locationOpen, setLocationOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'shop' | 'tenant';
    id: string;
    label: string;
  } | null>(null);
  const [deletingTarget, setDeletingTarget] = useState(false);

  // Notice form
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticePriority, setNoticePriority] = useState<'normal' | 'urgent'>('normal');

  // Settings form
  const [settingsForm, setSettingsForm] = useState(() => {
    const savedDraft = loadLocalDraft<{
      marketName: string;
      address: string;
      ownerName: string;
      bkashNumber: string;
      nagadNumber: string;
      defaultDueDay: string;
      rentReminderStartDay: string;
      autoMonthlyBilling: boolean;
    }>(SETTINGS_DRAFT_KEY);
    if (savedDraft) return savedDraft;
    return {
      marketName: data.settings.marketName,
      address: data.settings.address,
      ownerName: data.settings.ownerName,
      bkashNumber: data.settings.bkashNumber,
      nagadNumber: data.settings.nagadNumber,
      defaultDueDay: String(data.settings.defaultDueDay || 5),
      rentReminderStartDay: String(data.settings.rentReminderStartDay || 4),
      autoMonthlyBilling: data.settings.autoMonthlyBilling !== false,
    };
  });
  const [settingsDirty, setSettingsDirty] = useState(() =>
    Boolean(loadLocalDraft(SETTINGS_DRAFT_KEY)),
  );
  const [passForm, setPassForm] = useState({ currentPassword: '', newPassword: '' });

  useEffect(() => {
    if (settingsDirty) return;
    setSettingsForm({
      marketName: data.settings.marketName,
      address: data.settings.address,
      ownerName: data.settings.ownerName,
      bkashNumber: data.settings.bkashNumber,
      nagadNumber: data.settings.nagadNumber,
      defaultDueDay: String(data.settings.defaultDueDay || 5),
      rentReminderStartDay: String(data.settings.rentReminderStartDay || 4),
      autoMonthlyBilling: data.settings.autoMonthlyBilling !== false,
    });
  }, [
    settingsDirty,
    data.settings.marketName,
    data.settings.address,
    data.settings.ownerName,
    data.settings.bkashNumber,
    data.settings.nagadNumber,
    data.settings.defaultDueDay,
    data.settings.rentReminderStartDay,
    data.settings.autoMonthlyBilling,
  ]);

  useEffect(() => {
    if (settingsDirty) {
      saveLocalDraft(SETTINGS_DRAFT_KEY, settingsForm);
    }
  }, [settingsDirty, settingsForm]);

  // Complaint reply drafts
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Firebase cloud backup auto-recovery + auto-sync
  const [cloudUserUid, setCloudUserUid] = useState<string | null>(() => {
    const u = auth.currentUser;
    return u && u.emailVerified ? u.uid : null;
  });
  const lastCloudFingerprintRef = useRef<string>('');
  const cloudHydratedUidRef = useRef<string | null>(null);
  const immediateSyncRef = useRef<boolean>(false);
  const latestDataRef = useRef<AdminDashboardPayload>(data);
  latestDataRef.current = data;
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;
  const tokenRef = useRef(token);
  tokenRef.current = token;

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (u && u.emailVerified) {
        setCloudUserUid(u.uid);
      } else {
        cloudHydratedUidRef.current = null;
        lastCloudFingerprintRef.current = '';
        setCloudUserUid(null);
      }
    });
    return unsub;
  }, []);

  // Hydrate missing records from Firestore before enabling auto-backup so a
  // server restart/reset never wipes saved shops or shopkeepers.
  useEffect(() => {
    if (!cloudUserUid) return;
    if (isFirebaseApiMode() || tokenRef.current === 'firebase') return;
    if (cloudHydratedUidRef.current === cloudUserUid) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    let cancelled = false;
    void (async () => {
      try {
        const cloudSnap = await restoreAdminDataFromCloud(cloudUserUid);
        if (cancelled) return;
        if (cloudSnap && hasMissingCloudRecords(cloudSnap, latestDataRef.current)) {
          const mergeRes = await apiFetch<{ ok: boolean; restoredMissingCount?: number }>(
            '/api/admin/cloud-restore',
            {
              method: 'POST',
              token: tokenRef.current,
              body: { ...cloudSnap, mode: 'merge' },
            },
          );
          if (cancelled) return;
          if ((mergeRes.restoredMissingCount ?? 0) > 0) {
            await onRefreshRef.current();
            showToast(
              isEn
                ? 'Saved shops and shopkeepers were restored automatically from online backup.'
                : 'অনলাইন থেকে আপনার সেভ করা দোকান ও দোকানদার স্বয়ংক্রিয়ভাবে ফিরিয়ে আনা হয়েছে।',
            );
          }
        }
      } catch {
        // Never block normal usage if cloud check fails transiently
      } finally {
        if (!cancelled) {
          cloudHydratedUidRef.current = cloudUserUid;
          lastCloudFingerprintRef.current = computeSyncFingerprint(latestDataRef.current);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [cloudUserUid, isEn]);

  const cloudSyncFingerprint = useMemo(() => computeSyncFingerprint(data), [data]);

  useEffect(() => {
    if (!cloudUserUid) return;
    if (isFirebaseApiMode() || tokenRef.current === 'firebase') return;
    if (cloudHydratedUidRef.current !== cloudUserUid) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (!lastCloudFingerprintRef.current) {
      lastCloudFingerprintRef.current = cloudSyncFingerprint;
      return;
    }
    if (cloudSyncFingerprint === lastCloudFingerprintRef.current && !immediateSyncRef.current) return;

    const delayMs = immediateSyncRef.current ? 150 : 1500;
    const timer = window.setTimeout(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const snapshotData = latestDataRef.current;
      const fp = computeSyncFingerprint(snapshotData);
      if (fp === lastCloudFingerprintRef.current && !immediateSyncRef.current) return;
      immediateSyncRef.current = false;
      void backupAdminDataToCloud(cloudUserUid, snapshotData)
        .then(() => {
          lastCloudFingerprintRef.current = fp;
        })
        .catch(() => {
          // Silently ignore background auto-backup errors so normal workflows continue
        });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [cloudUserUid, cloudSyncFingerprint]);

  function showToast(text: string, tone: 'ok' | 'err' = 'ok') {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }

  const {
    navigateTab: setTab,
    openDrawer,
    closeDrawer,
  } = useDashboardHistory<AdminTab>({
    scope: 'admin',
    homeTab: 'overview',
    tab,
    setTabState,
    setDrawerOpenState: setMobileMenuOpen,
    onExitPrompt: () =>
      showToast(isEn ? 'Press back again to exit' : 'অ্যাপ থেকে বের হতে আবার ব্যাক চাপুন'),
  });

  const allComputedInvoices = useMemo(
    () => computeInvoices(data.invoices, data.payments, data.shops, data.tenants),
    [data.invoices, data.payments, data.shops, data.tenants],
  );

  const monthInvoices = useMemo(
    () => allComputedInvoices.filter((inv) => inv.month === month),
    [allComputedInvoices, month],
  );

  const filteredMonthInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthInvoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (!q) return true;
      return (
        inv.shopCode.toLowerCase().includes(q) ||
        inv.shopName.toLowerCase().includes(q) ||
        inv.tenantName.toLowerCase().includes(q) ||
        inv.tenantPhone.includes(q)
      );
    });
  }, [monthInvoices, statusFilter, searchQuery]);

  const summary = useMemo(
    () => computeDashboardSummary(month, data.shops, allComputedInvoices, data.payments, data.complaints),
    [month, data.shops, allComputedInvoices, data.payments, data.complaints],
  );

  const pendingPayments = useMemo(
    () => data.payments.filter((p) => p.status === 'pending'),
    [data.payments],
  );

  const pendingTenants = useMemo(
    () => data.tenants.filter((t) => t.approvalStatus === 'pending'),
    [data.tenants],
  );

  const approvedUnassignedTenants = useMemo(
    () =>
      data.tenants.filter(
        (t) => !t.shopId && t.approvalStatus !== 'pending' && t.approvalStatus !== 'rejected',
      ),
    [data.tenants],
  );

  const vacantShops = useMemo(
    () => data.shops.filter((s) => s.status === 'vacant' || !s.tenantId),
    [data.shops],
  );

  const tenantMap = useMemo(
    () => new Map(data.tenants.map((t) => [t.id, t])),
    [data.tenants],
  );

  const shopMap = useMemo(
    () => new Map(data.shops.map((s) => [s.id, s])),
    [data.shops],
  );

  const invoiceMap = useMemo(
    () => new Map(allComputedInvoices.map((inv) => [inv.id, inv])),
    [allComputedInvoices],
  );

  const defaultDueDay = data.settings.defaultDueDay || 5;
  const getDueDate = (inv: ComputedInvoice) => inv.dueDate || computeDefaultDueDate(inv.month, defaultDueDay);

  const lateMonthInvoices = useMemo(
    () =>
      monthInvoices
        .filter((inv) => inv.dueAmount > 0 && getInvoiceLateInfo(getDueDate(inv)).isLate)
        .sort((a, b) => getDueDate(a).localeCompare(getDueDate(b))),
    [monthInvoices, defaultDueDay],
  );

  const lateAllInvoices = useMemo(
    () =>
      allComputedInvoices
        .filter((inv) => inv.dueAmount > 0 && getInvoiceLateInfo(getDueDate(inv)).isLate)
        .sort((a, b) => getDueDate(a).localeCompare(getDueDate(b))),
    [allComputedInvoices, defaultDueDay],
  );

  const overviewLateInvoices = lateMonthInvoices.length > 0 ? lateMonthInvoices : lateAllInvoices;
  const worstLateInvoice = overviewLateInvoices[0] ?? null;
  const worstLateInfo = worstLateInvoice ? getInvoiceLateInfo(getDueDate(worstLateInvoice)) : null;

  const latePendingRequests = useMemo(
    () =>
      pendingPayments
        .map((p) => {
          const inv = invoiceMap.get(p.invoiceId);
          const due = inv ? getDueDate(inv) : computeDefaultDueDate(p.month, defaultDueDay);
          return { payment: p, late: getInvoiceLateInfo(due, p.paidAt) };
        })
        .filter((x) => x.late.isLate)
        .sort((a, b) => b.late.daysLate - a.late.daysLate),
    [pendingPayments, invoiceMap, defaultDueDay],
  );

  async function handleGenerateMonthInvoices() {
    try {
      const res = await apiFetch<{ createdCount: number }>('/api/admin/invoices/generate', {
        method: 'POST',
        token,
        body: { month },
      });
      await onRefresh();
      showToast(
        res.createdCount > 0
          ? `${formatMonthLabel(month)}-এর জন্য ${toBanglaDigits(res.createdCount)}টি দোকানের বিল তৈরি হয়েছে।`
          : `${formatMonthLabel(month)}-এর সব দোকানের বিল আগেই তৈরি আছে।`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'বিল তৈরি করা যায়নি।', 'err');
    }
  }

  async function handleAddShop(payload: {
    code: string;
    name: string;
    floor: string;
    areaSqFt: number;
    monthlyRent: number;
    defaultServiceCharge: number;
    tenant?: {
      name: string;
      businessName: string;
      phone: string;
      password: string;
      advancePaid: number;
    };
  }) {
    await apiFetch('/api/admin/shops', {
      method: 'POST',
      token,
      body: payload,
    });
    immediateSyncRef.current = true;
    await onRefresh();
    showToast('নতুন দোকান সফলভাবে যুক্ত হয়েছে।');
  }

  async function handleAssignTenant(payload: {
    name: string;
    businessName: string;
    phone: string;
    password: string;
    advancePaid: number;
    shopId: string;
  }) {
    await apiFetch('/api/admin/tenants', {
      method: 'POST',
      token,
      body: payload,
    });
    immediateSyncRef.current = true;
    await onRefresh();
    showToast('দোকানদার বরাদ্দ ও লগইন পাসওয়ার্ড সেট হয়েছে।');
  }

  async function handleEditShop(
    shopId: string,
    payload: {
      code: string;
      name: string;
      floor: string;
      areaSqFt: number;
      monthlyRent: number;
      defaultServiceCharge: number;
      tenant?: {
        name: string;
        businessName: string;
        phone: string;
        address: string;
        advancePaid: number;
        password?: string;
      };
    },
  ) {
    await apiFetch(`/api/admin/shops/${shopId}`, {
      method: 'PUT',
      token,
      body: payload,
    });
    immediateSyncRef.current = true;
    await onRefresh();
    showToast('দোকান ও দোকানদারের তথ্য আপডেট হয়েছে।');
  }

  async function handleDeleteShop(shopId: string) {
    await apiFetch(`/api/admin/shops/${shopId}`, {
      method: 'DELETE',
      token,
    });
    if (cloudUserUid && !isFirebaseApiMode() && token !== 'firebase') {
      void deleteCloudEntity(cloudUserUid, 'shops', shopId).catch(() => {});
    }
    immediateSyncRef.current = true;
    await onRefresh();
    showToast('দোকানটি তালিকা থেকে মুছে ফেলা হয়েছে।');
  }

  async function handleDeleteTenant(tenantId: string) {
    await apiFetch(`/api/admin/tenants/${tenantId}`, {
      method: 'DELETE',
      token,
    });
    if (cloudUserUid && !isFirebaseApiMode() && token !== 'firebase') {
      void deleteCloudEntity(cloudUserUid, 'tenants', tenantId).catch(() => {});
    }
    immediateSyncRef.current = true;
    await onRefresh();
    showToast('দোকানদারটি তালিকা থেকে মুছে ফেলা হয়েছে।');
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    setDeletingTarget(true);
    try {
      if (confirmDelete.kind === 'shop') {
        await handleDeleteShop(confirmDelete.id);
      } else {
        await handleDeleteTenant(confirmDelete.id);
      }
      setConfirmDelete(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'মুছে ফেলা যায়নি। আবার চেষ্টা করুন।', 'err');
    } finally {
      setDeletingTarget(false);
    }
  }

  async function handleResetPassword(tenantId: string, password: string) {
    await apiFetch(`/api/admin/tenants/${tenantId}/reset-password`, {
      method: 'POST',
      token,
      body: { password },
    });
    await onRefresh();
    showToast('দোকানদারের পাসওয়ার্ড সফলভাবে আপডেট হয়েছে।');
  }

  async function handleRecordPayment(payload: {
    invoiceId: string;
    amount: number;
    method: PaymentMethod;
    transactionId: string;
    note: string;
  }) {
    const res = await apiFetch<{ payment: Payment }>('/api/admin/payments', {
      method: 'POST',
      token,
      body: payload,
    });
    await onRefresh();
    showToast(`পেমেন্ট জমা হয়েছে (রসিদ: ${res.payment.receiptNo})।`);
  }

  async function handleEditInvoice(
    invoiceId: string,
    payload: {
      baseRent: number;
      electricityBill: number;
      waterBill: number;
      serviceCharge: number;
      otherCharge: number;
      previousDue: number;
      note: string;
    },
  ) {
    await apiFetch(`/api/admin/invoices/${invoiceId}`, {
      method: 'PUT',
      token,
      body: payload,
    });
    await onRefresh();
    showToast('মাসিক বিল আপডেট করা হয়েছে।');
  }

  async function handleReviewPayment(paymentId: string, decision: 'approve' | 'reject') {
    try {
      await apiFetch(`/api/admin/payments/${paymentId}/review`, {
        method: 'POST',
        token,
        body: { decision },
      });
      await onRefresh();
      showToast(decision === 'approve' ? 'পেমেন্ট অনুমোদন করা হয়েছে।' : 'পেমেন্ট অনুরোধ বাতিল করা হয়েছে।');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'সিদ্ধান্ত সংরক্ষণ করা যায়নি।', 'err');
    }
  }

  async function handleReviewTenant(
    tenantId: string,
    decision: 'approve' | 'reject',
    shopId?: string,
  ) {
    try {
      await apiFetch(`/api/admin/tenants/${tenantId}/review`, {
        method: 'POST',
        token,
        body: { decision, shopId },
      });
      immediateSyncRef.current = true;
      await onRefresh();
      showToast(
        decision === 'approve'
          ? 'নতুন দোকানদার অনুমোদন করা হয়েছে। এখন সে নাম্বার ও পাসওয়ার্ড দিয়ে ঢুকতে পারবেন।'
          : 'দোকানদারের আবেদন বাতিল করা হয়েছে।',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'সিদ্ধান্ত সংরক্ষণ করা যায়নি।', 'err');
    }
  }

  async function handleUpdateApplicantForm(tenantId: string, payload: ApplicantFormPayload) {
    await apiFetch(`/api/admin/tenants/${tenantId}/application`, {
      method: 'PUT',
      token,
      body: payload,
    });
    immediateSyncRef.current = true;
    await onRefresh();
    showToast(isEn ? 'Application form updated.' : 'আবেদন ফর্মের তথ্য আপডেট হয়েছে।');
  }

  async function handlePublishNotice(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/notices', {
        method: 'POST',
        token,
        body: { title: noticeTitle, body: noticeBody, priority: noticePriority },
      });
      setNoticeTitle('');
      setNoticeBody('');
      setNoticePriority('normal');
      immediateSyncRef.current = true;
      await onRefresh();
      showToast('নতুন নোটিশ প্রকাশিত হয়েছে।');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'নোটিশ প্রকাশ করা যায়নি।', 'err');
    }
  }

  async function handleDeleteNotice(id: string) {
    try {
      await apiFetch(`/api/admin/notices/${id}`, { method: 'DELETE', token });
      if (cloudUserUid && !isFirebaseApiMode() && token !== 'firebase') {
        void deleteCloudEntity(cloudUserUid, 'notices', id).catch(() => {});
      }
      immediateSyncRef.current = true;
      await onRefresh();
      showToast('নোটিশ মুছে ফেলা হয়েছে।');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'নোটিশ মোছা যায়নি।', 'err');
    }
  }

  async function handleUpdateComplaint(id: string, status: ComplaintStatus) {
    try {
      await apiFetch(`/api/admin/complaints/${id}`, {
        method: 'PUT',
        token,
        body: { status, adminReply: replyDrafts[id] },
      });
      await onRefresh();
      showToast('অভিযোগের অবস্থা আপডেট হয়েছে।');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'আপডেট করা যায়নি।', 'err');
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      ...settingsForm,
      defaultDueDay: Number(settingsForm.defaultDueDay) || 5,
      rentReminderStartDay: Number(settingsForm.rentReminderStartDay) || 4,
    };
    try {
      const res = await apiFetch<{ settings?: MarketSettings }>('/api/admin/settings', {
        method: 'PUT',
        token,
        body: payload,
      });
      recordSettingsEdit(payload, false, undefined, res.settings?.updatedAt);
      clearLocalDraft(SETTINGS_DRAFT_KEY);
      setSettingsDirty(false);
      await onRefresh();
      showToast('মার্কেট সেটিংস সংরক্ষিত হয়েছে।');
    } catch (err) {
      if (isOfflineLikeError(err)) {
        recordSettingsEdit(payload, true);
        clearLocalDraft(SETTINGS_DRAFT_KEY);
        setSettingsDirty(false);
        await onRefresh();
        showToast('সেটিংস ফোনে সংরক্ষিত হয়েছে — নেট এলে স্বয়ংক্রিয়ভাবে আপডেট হবে।');
      } else {
        showToast(err instanceof Error ? err.message : 'সেটিংস সংরক্ষণ করা যায়নি।', 'err');
      }
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        token,
        body: passForm,
      });
      setPassForm({ currentPassword: '', newPassword: '' });
      showToast('আপনার পাসওয়ার্ড সফলভাবে পরিবর্তিত হয়েছে।');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'পাসওয়ার্ড পরিবর্তন করা যায়নি।', 'err');
    }
  }

  const activeNavItem = NAV_ITEMS.find((i) => i.id === tab);
  const activeNavTitle = activeNavItem ? (isEn ? activeNavItem.labelEn : activeNavItem.label) : isEn ? 'Dashboard' : 'ড্যাশবোর্ড';

  return (
    <div className="no-print min-h-screen bg-[#FBF6EE] text-[#2B1B1C] lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#E8DEC9] bg-white lg:sticky lg:top-0 lg:flex lg:h-screen xl:w-72">
        <div className="flex h-16 items-center gap-2.5 border-b border-[#EFE6D8] px-6">
          <AppLogo className="h-8 w-8" />
          <span className="market-brand-glow-surface truncate text-lg font-bold">
            {data.settings.marketName}
          </span>
        </div>

        <div className="border-b border-[#EFE6D8] p-3">
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors ${
              tab === 'settings' ? 'bg-[#F9ECEC]' : 'hover:bg-[#FAF4EA]'
            }`}
          >
            <img
              src={data.settings.ownerAvatar || '/owner-avatar.jpg'}
              alt={data.settings.ownerName || user.name}
              referrerPolicy="no-referrer"
              className="avatar-side-glow h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-[#E8DEC9]"
            />
            <div className="min-w-0">
              <div className="profile-name-glow truncate pr-0.5 text-sm font-bold">
                {data.settings.ownerName || user.name}
              </div>
              <div className="mt-0.5 font-mono text-xs text-[#78645B] tabular-nums">
                অ্যাডমিন · {toBanglaDigits(user.phone)}
              </div>
            </div>
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="প্রধান নেভিগেশন">
          {NAV_ITEMS.filter((item) => item.id !== 'overview').map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            const count =
              item.id === 'payments'
                ? summary.pendingPaymentsCount
                : item.id === 'shops'
                  ? pendingTenants.length
                  : item.id === 'notices'
                    ? summary.openComplaintsCount + pendingTenants.length
                    : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex min-h-[42px] w-full items-center justify-between rounded-lg px-3.5 py-2 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#F9ECEC] text-[#7D1D23]'
                    : 'text-[#5F4B43] hover:bg-[#F5ECE0] hover:text-[#2B1B1C]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{isEn ? item.labelEn : item.label}</span>
                </span>
                {count > 0 ? (
                  <span className="font-mono text-xs font-semibold text-[#B45309] tabular-nums">
                    {toBanglaDigits(count)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#EFE6D8] p-4 space-y-2.5">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`flex min-h-[42px] w-full items-center gap-2.5 rounded-lg px-3.5 py-2 text-left text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === 'overview'
                ? 'bg-[#F9ECEC] text-[#7D1D23]'
                : 'text-[#5F4B43] hover:bg-[#F5ECE0] hover:text-[#2B1B1C]'
            }`}
          >
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            <span>{isEn ? 'Dashboard' : 'ড্যাশবোর্ড'}</span>
          </button>
          <PWAInstallButton fullWidth />
          <button
            type="button"
            onClick={onLogout}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm font-medium text-[#4E3A32] transition-colors hover:bg-[#F3EADD]"
          >
            <LogOut className="h-4 w-4" />
            লগআউট
          </button>
        </div>
      </aside>

      {/* Mobile More Bottom Sheet */}
      {mobileMenuOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeDrawer();
          }}
        >
          <div className="fixed inset-0 bg-[#2B1B1C]/45 backdrop-blur-[2px]" onClick={closeDrawer} />
          <div className="relative flex max-h-[82vh] w-full flex-col rounded-t-3xl border-t border-[#E8DEC9] bg-white pb-6 shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-[#EFE6D8] px-5">
              <span className="flex items-center gap-2 text-base font-bold text-[#7D1D23]">
                <AppLogo className="h-7 w-7" />
                <span className="truncate">{data.settings.marketName}</span>
              </span>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="মেনু বন্ধ করুন"
                className="rounded-lg p-2 text-[#6D5B54]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="border-b border-[#EFE6D8] p-3">
              <button
                type="button"
                onClick={() => setTab('settings', { closeDrawer: true })}
                className={`flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors ${
                  tab === 'settings' ? 'bg-[#F9ECEC]' : 'hover:bg-[#FAF4EA]'
                }`}
              >
                <img
                  src={data.settings.ownerAvatar || '/owner-avatar.jpg'}
                  alt={data.settings.ownerName || user.name}
                  referrerPolicy="no-referrer"
                  className="avatar-side-glow h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-[#E8DEC9]"
                />
                <div className="min-w-0">
                  <div className="profile-name-glow truncate pr-0.5 text-sm font-bold">
                    {data.settings.ownerName || user.name}
                  </div>
                  <div className="mt-0.5 font-mono text-xs text-[#78645B] tabular-nums">
                    অ্যাডমিন · {toBanglaDigits(user.phone)}
                  </div>
                </div>
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {NAV_ITEMS.filter((item) => item.id !== 'overview').map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id, { closeDrawer: true })}
                    className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3.5 py-2 text-sm font-medium ${
                      active ? 'bg-[#F9ECEC] text-[#7D1D23]' : 'text-[#5F4B43]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{isEn ? item.labelEn : item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-[#EFE6D8] p-4 space-y-2.5">
              <button
                type="button"
                onClick={() => setTab('overview', { closeDrawer: true })}
                className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3.5 py-2 text-sm font-semibold ${
                  tab === 'overview' ? 'bg-[#F9ECEC] text-[#7D1D23]' : 'text-[#5F4B43]'
                }`}
              >
                <LayoutDashboard className="h-4 w-4" />
                <span>{isEn ? 'Dashboard' : 'ড্যাশবোর্ড'}</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#DFD3C1] text-sm font-medium text-[#4E3A32]"
              >
                <LogOut className="h-4 w-4" />
                লগআউট
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Colored Theme-Matched Top Bar */}
        <header className="app-top-header sticky top-0 z-30">
          <div className="flex h-16 items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <AppLogo className="h-8 w-8 shrink-0 ring-2 ring-white/25 lg:hidden" />
              <div className="flex min-w-0 items-center gap-2 text-sm">
                <span className="market-brand-glow hidden truncate font-semibold sm:inline">
                  {data.settings.marketName}
                </span>
                <span className="app-header-sep hidden sm:inline">/</span>
                <h1 className="app-header-title truncate text-base font-bold">{activeNavTitle}</h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              {(tab === 'overview' || tab === 'invoices') ? (
                <div
                  className={`month-switcher-pill month-pill-${monthNumber} hidden items-center rounded-xl border sm:flex`}
                >
                  <button
                    type="button"
                    onClick={() => handleShiftMonth(-1)}
                    aria-label="আগের মাস"
                    className="p-2 transition-transform active:scale-90"
                  >
                    <ChevronLeft className="h-4 w-4 stroke-[2.5]" />
                  </button>
                  <span
                    key={month}
                    className={`month-switcher-label ${monthAnimClass} min-w-[126px] px-1 text-center text-[15px] whitespace-nowrap`}
                  >
                    {formatMonthLabel(month)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleShiftMonth(1)}
                    aria-label="পরের মাস"
                    className="p-2 transition-transform active:scale-90"
                  >
                    <ChevronRight className="h-4 w-4 stroke-[2.5]" />
                  </button>
                </div>
              ) : null}

              <ThemeToggleButton compact />
              <button
                type="button"
                onClick={() => setTab('settings')}
                aria-label="প্রোফাইল ও সেটিংস"
                className="avatar-side-glow shrink-0 overflow-hidden rounded-full ring-2 ring-white/40 transition-opacity hover:opacity-90 lg:hidden"
              >
                <img
                  src={data.settings.ownerAvatar || '/owner-avatar.jpg'}
                  alt={data.settings.ownerName || user.name}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 object-cover"
                />
              </button>
            </div>
          </div>

          {(tab === 'overview' || tab === 'invoices') ? (
            <div className="app-month-strip flex items-center justify-center px-4 py-2 sm:hidden">
              <div
                className={`month-switcher-pill month-pill-${monthNumber} flex w-full max-w-[270px] items-center justify-between rounded-xl border`}
              >
                <button
                  type="button"
                  onClick={() => handleShiftMonth(-1)}
                  aria-label="আগের মাস"
                  className="p-2 transition-transform active:scale-90"
                >
                  <ChevronLeft className="h-4 w-4 stroke-[2.7]" />
                </button>
                <span
                  key={month}
                  className={`month-switcher-label ${monthAnimClass} px-2 text-[15.5px] whitespace-nowrap`}
                >
                  {formatMonthLabel(month)}
                </span>
                <button
                  type="button"
                  onClick={() => handleShiftMonth(1)}
                  aria-label="পরের মাস"
                  className="p-2 transition-transform active:scale-90"
                >
                  <ChevronRight className="h-4 w-4 stroke-[2.7]" />
                </button>
              </div>
            </div>
          ) : null}
        </header>

        {/* Inline Toast Banner */}
        {toast ? (
          <div className="px-4 pt-4 sm:px-6">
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
          </div>
        ) : null}

        <main className="w-full flex-1 p-4 pb-24 sm:p-6 lg:px-8 lg:py-7 lg:pb-7">
          {/* OVERVIEW */}
          {tab === 'overview' ? (
            <div className="space-y-6">
              <GreetingHeader
                name={data.settings.ownerName || user.name}
                subtitle={
                  <span className="inline-flex flex-wrap items-center gap-x-1.5">
                    <span className="market-brand-glow-surface font-bold">
                      {data.settings.marketName}
                    </span>
                    <span className="text-[#78645B]">·</span>
                    <span>{data.settings.address || 'মৃধারহাট, মুলাদী, বরিশাল'}</span>
                  </span>
                }
                avatarUrl={data.settings.ownerAvatar || '/owner-avatar.jpg'}
                locationLabel={
                  savedLocation
                    ? isEn
                      ? savedLocation.labelEn
                      : savedLocation.labelBn
                    : data.settings.address || 'মৃধারহাট, মুলাদী, বরিশাল'
                }
                onLocationClick={() => setLocationOpen(true)}
                notificationCount={
                  summary.pendingPaymentsCount + summary.openComplaintsCount + pendingTenants.length
                }
                onAvatarClick={() => setTab('settings')}
                onBellClick={() => setTab('notices')}
              />

              <PendingTenantsCard
                tenants={pendingTenants}
                vacantShops={vacantShops}
                onReview={handleReviewTenant}
                onEditTenant={(t) => setEditApplicant(t)}
                onEditAgreement={() => setTab('agreement')}
              />

              {worstLateInvoice && worstLateInfo ? (
                <LateRentBanner
                  title={isEn ? 'Late Rent!' : 'দেরিতে ভাড়া!'}
                  message={
                    isEn
                      ? `Rent is due by the ${defaultDueDay}th of each month. ${formatMonthLabel(worstLateInvoice.month)} due date has passed and ${overviewLateInvoices.length} shop(s) still have unpaid rent.`
                      : `প্রতি মাসের ${toBanglaDigits(defaultDueDay)} তারিখের মধ্যে ভাড়া পরিশোধের নিয়ম রয়েছে। ${formatMonthLabel(worstLateInvoice.month)} মাসের নির্ধারিত সময় পার হয়ে গেছে এবং এখনো ${toBanglaDigits(overviewLateInvoices.length)}টি দোকানের ভাড়া বাকি আছে—অনুগ্রহ করে দোকানদারদের সাথে যোগাযোগ করুন।`
                  }
                  detailLine={
                    isEn
                      ? `Due Date: ${worstLateInfo.dueDate} · Today: ${worstLateInfo.referenceDate} (${worstLateInfo.daysLate} days late)`
                      : `শেষ তারিখ: ${formatDateBn(worstLateInfo.dueDate)} · আজ: ${formatDateBn(worstLateInfo.referenceDate)} (${toBanglaDigits(worstLateInfo.daysLate)} দিন দেরি)`
                  }
                  actionLabel={
                    isEn
                      ? `View Due List (${overviewLateInvoices.length} shops)`
                      : `বকেয়া তালিকা দেখুন (${toBanglaDigits(overviewLateInvoices.length)}টি দোকান)`
                  }
                  onAction={() => {
                    setMonth(worstLateInvoice.month);
                    setStatusFilter('all');
                    setTab('invoices');
                  }}
                />
              ) : null}

              {/* 4 KPI Strip */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-[#E8DEC9] bg-white p-5">
                  <div className="text-xs font-medium text-[#6D5B54]">
                    {isEn ? 'Expected Rent' : 'মোট প্রত্যাশিত বিল'} · {formatMonthLabel(month)}
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold text-[#2B1B1C] tabular-nums">
                    {formatTaka(summary.totalExpected)}
                  </div>
                  <div className="mt-1.5 text-xs text-[#78645B]">
                    {isEn
                      ? `Occupied ${summary.occupiedShops} · Vacant ${summary.vacantShops}`
                      : `ভাড়া দেওয়া দোকান ${toBanglaDigits(summary.occupiedShops)}টি · ফাঁকা ${toBanglaDigits(summary.vacantShops)}টি`}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E8DEC9] bg-white p-5">
                  <div className="text-xs font-medium text-[#6D5B54]">
                    {isEn ? 'Collected (Approved)' : 'মোট আদায় (অনুমোদিত)'}
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold text-[#7D1D23] tabular-nums">
                    {formatTaka(summary.totalCollected)}
                  </div>
                  <div className="mt-1.5 text-xs text-[#1B6B4A]">
                    {isEn
                      ? `Paid ${summary.paidShopsCount} · Rate ${summary.collectionRate}%`
                      : `পরিশোধিত ${toBanglaDigits(summary.paidShopsCount)}টি · হার ${toBanglaDigits(summary.collectionRate)}%`}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E8DEC9] bg-white p-5">
                  <div className="text-xs font-medium text-[#6D5B54]">
                    {isEn ? 'Total Due' : 'মোট বকেয়া'}
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold text-[#B4232A] tabular-nums">
                    {formatTaka(summary.totalDue)}
                  </div>
                  <div className="mt-1.5 text-xs text-[#78645B]">
                    {isEn
                      ? `${summary.dueShopsCount} shop(s) pending`
                      : `বাকি আছে ${toBanglaDigits(summary.dueShopsCount)}টি দোকানের`}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E8DEC9] bg-white p-5">
                  <div className="text-xs font-medium text-[#6D5B54]">
                    {isEn ? 'Pending Approval' : 'যাচাইয়ের অপেক্ষায়'}
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold text-[#B45309] tabular-nums">
                    {formatTaka(summary.pendingPaymentsAmount)}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-xs text-[#78645B]">
                    <span>{toBanglaDigits(summary.pendingPaymentsCount)}টি পেমেন্ট অনুরোধ</span>
                    {summary.pendingPaymentsCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => setTab('payments')}
                        className="font-medium text-[#7D1D23] hover:underline"
                      >
                        যাচাই করুন
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Collection Progress Strip */}
              <div className="rounded-xl border border-[#E8DEC9] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[#2B1B1C]">
                      {formatMonthLabel(month)} মাসের আদায় অগ্রগতি
                    </h2>
                    <p className="text-xs text-[#6D5B54]">
                      লক্ষ্যমাত্রা {formatTaka(summary.totalExpected)} এর মধ্যে {formatTaka(summary.totalCollected)} আদায় হয়েছে
                      {data.settings.autoMonthlyBilling !== false ? (
                        <span className="ml-2 font-medium text-[#1B6B4A]">
                          · মাসিক অটো আপডেট চালু
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-lg font-semibold text-[#7D1D23] tabular-nums">
                      {toBanglaDigits(summary.collectionRate)}%
                    </span>
                    <button
                      type="button"
                      onClick={handleGenerateMonthInvoices}
                      className="rounded-lg border border-[#DFD3C1] px-3.5 py-2 text-xs font-medium text-[#3D2A29] transition-colors hover:bg-[#F3EADD] whitespace-nowrap"
                    >
                      সকল দোকানের বিল তৈরি করুন
                    </button>
                  </div>
                </div>
                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#EFE6D8]">
                  <div
                    className="h-full rounded-full bg-[#7D1D23] transition-transform duration-300"
                    style={{ width: `${summary.collectionRate}%` }}
                  />
                </div>
              </div>

              {/* Pending Payments Quick Review */}
              {pendingPayments.length > 0 ? (
                <section className="rounded-xl border border-[#E8DEC9] bg-white">
                  <div className="flex items-center justify-between gap-3 border-b border-[#EFE6D8] px-5 py-4">
                    <h2 className="text-base font-semibold text-[#2B1B1C]">
                      দোকানদারের পাঠানো অপেক্ষমাণ পেমেন্ট ({toBanglaDigits(pendingPayments.length)})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('payments')}
                      className="shrink-0 whitespace-nowrap text-sm font-medium text-[#7D1D23] hover:underline"
                    >
                      সব দেখুন
                    </button>
                  </div>
                  <div className="divide-y divide-[#EFE6D8]">
                    {pendingPayments.slice(0, 3).map((p) => {
                      const shop = shopMap.get(p.shopId);
                      const tenant = tenantMap.get(p.tenantId);
                      const inv = invoiceMap.get(p.invoiceId);
                      const paidLate = inv ? getInvoiceLateInfo(inv.dueDate, p.paidAt) : null;
                      return (
                        <div
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-[#2B1B1C]">
                              {shop?.code ?? '—'} · {tenant?.name ?? 'অজানা'}
                            </div>
                            <div className="mt-0.5 text-xs text-[#6D5B54]">
                              {getMethodLabel(p.method)}
                              {p.transactionId ? ` · TrxID: ${p.transactionId}` : ''} · {formatDateBn(p.paidAt)}
                            </div>
                            {paidLate?.isLate ? (
                              <div className="mt-0.5 text-xs font-semibold text-[#9A3412] tabular-nums">
                                দেরিতে জমা ({toBanglaDigits(paidLate.daysLate)} দিন দেরি)
                              </div>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-sm font-semibold text-[#2B1B1C] tabular-nums">
                              {formatTaka(p.amount)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleReviewPayment(p.id, 'approve')}
                              className="rounded-lg bg-[#7D1D23] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#64151B]"
                            >
                              অনুমোদন
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewPayment(p.id, 'reject')}
                              className="rounded-lg border border-[#E5BCBC] px-3 py-1.5 text-xs font-medium text-[#B4232A] hover:bg-[#FCEAEA]"
                            >
                              বাতিল
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : null}

              {/* Monthly Rent Ledger Preview */}
              <section className="rounded-xl border border-[#E8DEC9] bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE6D8] px-5 py-4">
                  <h2 className="text-base font-semibold text-[#2B1B1C]">
                    চলতি মাসের ভাড়ার তালিকা
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('invoices')}
                    className="text-sm font-medium text-[#7D1D23] hover:underline"
                  >
                    বিস্তারিত দেখুন
                  </button>
                </div>
                {monthInvoices.length === 0 ? (
                  <div className="px-6 py-12 text-center">
                    <p className="text-sm text-[#6D5B54]">
                      {data.shops.length === 0
                        ? 'এখনো কোনো দোকান যুক্ত করা হয়নি। দোকানদাররা আবেদন ফর্ম পূরণ করলে ও আপনি অনুমোদন দিলে এখানে দেখাবে।'
                        : `${formatMonthLabel(month)} মাসের কোনো বিল এখনো তৈরি করা হয়নি।`}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                      {data.shops.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => setShowAddShop(true)}
                          className="rounded-lg bg-[#7D1D23] px-4 py-2 text-sm font-medium text-white hover:bg-[#64151B]"
                        >
                          প্রথম দোকান যোগ করুন
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleGenerateMonthInvoices}
                          className="rounded-lg bg-[#7D1D23] px-4 py-2 text-sm font-medium text-white hover:bg-[#64151B]"
                        >
                          বিল তৈরি করুন
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Mobile Stacked Cards */}
                    <div className="divide-y divide-[#EFE6D8] md:hidden">
                      {monthInvoices.map((inv) => {
                        const invLate = inv.dueAmount > 0 ? getInvoiceLateInfo(inv.dueDate) : null;
                        const targetShop = shopMap.get(inv.shopId) ?? null;
                        return (
                          <div key={inv.id} className="space-y-3 p-4">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="font-semibold text-[#2B1B1C]">
                                  {inv.shopCode} · {inv.shopName}
                                </div>
                                <div className="profile-name-glow mt-0.5 text-sm font-semibold">{inv.tenantName}</div>
                                <div className="font-mono text-xs text-[#78645B] tabular-nums">
                                  {toBanglaDigits(inv.tenantPhone)}
                                </div>
                              </div>
                              <div className="shrink-0 text-right">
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

                            <div className="flex flex-wrap items-center gap-2">
                              {targetShop ? (
                                <button
                                  type="button"
                                  onClick={() => setEditShop(targetShop)}
                                  className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-[#DFD3C1] px-3 py-1.5 text-xs font-medium text-[#3D2A29] hover:bg-[#F3EADD]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  নাম এডিট
                                </button>
                              ) : null}
                              {inv.dueAmount > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => setPayInvoice(inv)}
                                  className="inline-flex min-h-[38px] flex-1 items-center justify-center rounded-lg bg-[#7D1D23] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#64151B]"
                                >
                                  টাকা নিন
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => setReceiptTarget({ invoice: inv })}
                                aria-label={`${inv.shopCode} রসিদ দেখুন`}
                                className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-[#DFD3C1] px-3 py-1.5 text-xs font-medium text-[#5F4B43] hover:bg-[#F3EADD]"
                              >
                                <Printer className="h-4 w-4" />
                                রসিদ
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-[#EFE6D8] bg-[#FAF4EA] text-xs font-medium text-[#6D5B54]">
                            <th className="px-5 py-3">দোকান</th>
                            <th className="px-4 py-3">দোকানদার</th>
                            <th className="px-4 py-3 text-right">মোট বিল</th>
                            <th className="px-4 py-3 text-right">জমা</th>
                            <th className="px-4 py-3 text-right">বকেয়া</th>
                            <th className="px-4 py-3">অবস্থা</th>
                            <th className="px-5 py-3 text-right">পদক্ষেপ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFE6D8]">
                          {monthInvoices.map((inv) => {
                            const invLate = inv.dueAmount > 0 ? getInvoiceLateInfo(inv.dueDate) : null;
                            const targetShop = shopMap.get(inv.shopId) ?? null;
                            return (
                            <tr key={inv.id} className="hover:bg-[#FAF4EA]">
                              <td className="px-5 py-3">
                                <div className="font-medium text-[#2B1B1C]">{inv.shopCode}</div>
                                <div className="text-xs text-[#78645B]">{inv.shopName}</div>
                              </td>
                              <td className="px-4 py-3">
                                <div className="profile-name-glow font-semibold">{inv.tenantName}</div>
                                <div className="font-mono text-xs text-[#78645B] tabular-nums">
                                  {toBanglaDigits(inv.tenantPhone)}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right font-mono whitespace-nowrap tabular-nums">
                                {formatTaka(inv.totalBill)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-[#7D1D23] whitespace-nowrap tabular-nums">
                                {formatTaka(inv.paidAmount)}
                              </td>
                              <td
                                className={`px-4 py-3 text-right font-mono whitespace-nowrap tabular-nums ${
                                  inv.dueAmount > 0 ? 'font-medium text-[#B4232A]' : 'text-[#78645B]'
                                }`}
                              >
                                {formatTaka(inv.dueAmount)}
                              </td>
                              <td className="px-4 py-3">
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
                                    যাচাই বাকি {formatTaka(inv.pendingAmount)}
                                  </div>
                                ) : null}
                              </td>
                              <td className="px-5 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {targetShop ? (
                                    <button
                                      type="button"
                                      onClick={() => setEditShop(targetShop)}
                                      aria-label={`${inv.shopCode} এডিট`}
                                      className="inline-flex items-center gap-1 rounded-lg border border-[#DFD3C1] px-2.5 py-1.5 text-xs font-medium text-[#3D2A29] hover:bg-[#F3EADD] whitespace-nowrap"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                      এডিট
                                    </button>
                                  ) : null}
                                  {inv.dueAmount > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => setPayInvoice(inv)}
                                      className="rounded-lg bg-[#7D1D23] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#64151B] whitespace-nowrap"
                                    >
                                      টাকা নিন
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={() => setReceiptTarget({ invoice: inv })}
                                    aria-label={`${inv.shopCode} রসিদ দেখুন`}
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

          {/* SHOPS & TENANTS */}
          {tab === 'shops' ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[#2B1B1C]">
                    মোট দোকান: {toBanglaDigits(data.shops.length)}টি
                    {approvedUnassignedTenants.length > 0 ? (
                      <span className="ml-2 text-sm font-medium text-[#1B6B4A]">
                        · অনুমোদিত দোকানদার: {toBanglaDigits(approvedUnassignedTenants.length)}জন
                      </span>
                    ) : null}
                  </h2>
                  <p className="text-sm text-[#6D5B54]">
                    যারা আবেদন ফর্ম পূরণ করে অনুমোদন পাবেন তারাই এখানে আসবেন। চাইলে তাদের ফর্মের তথ্য ও পাসওয়ার্ড পরিবর্তন করতে পারবেন।
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddShop(true)}
                  className="add-shop-glow-btn inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
                >
                  <Plus className="h-4 w-4" />
                  নতুন দোকান ও দোকানদার
                </button>
              </div>

              {!cloudUserUid && !isFirebaseApiMode() && token !== 'firebase' ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6C978] bg-[#FFFBF0] px-4 py-3 text-sm text-[#5F4B43]">
                  <span>
                    {isEn
                      ? 'Connect Google online backup in Settings so added shops and shopkeepers never disappear.'
                      : 'দোকান ও দোকানদার স্থায়ীভাবে সেভ রাখতে সেটিংস থেকে Google অনলাইন ব্যাকআপ চালু রাখুন — তাহলে নিজে ডিলিট না করলে আর মুছবে না।'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTab('settings')}
                    className="shrink-0 rounded-lg bg-[#7D1D23] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#64151B]"
                  >
                    {isEn ? 'Open Settings' : 'সেটিংসে যান'}
                  </button>
                </div>
              ) : null}

              <PendingTenantsCard
                tenants={pendingTenants}
                vacantShops={vacantShops}
                onReview={handleReviewTenant}
                onEditTenant={(t) => setEditApplicant(t)}
                onEditAgreement={() => setTab('agreement')}
              />

              {approvedUnassignedTenants.length > 0 ? (
                <section className="rounded-xl border border-[#BBD9C7] bg-[#EDF7F1] p-4 sm:p-5">
                  <div className="border-b border-[#CBE0D3] pb-3">
                    <h3 className="text-sm font-bold text-[#145338] sm:text-base">
                      অনুমোদিত দোকানদার (দোকান বরাদ্দ বাকি) · {toBanglaDigits(approvedUnassignedTenants.length)}জন
                    </h3>
                    <p className="mt-0.5 text-xs text-[#4E3A32]">
                      এই দোকানদাররা ফর্ম পূরণ করে অনুমোদন পেয়েছেন। এখন তাদের ফর্ম এডিট করতে বা পাসওয়ার্ড পরিবর্তন করতে পারবেন।
                    </p>
                  </div>
                  <div className="mt-3 divide-y divide-[#CBE0D3]">
                    {approvedUnassignedTenants.map((t) => (
                      <div
                        key={t.id}
                        className="flex flex-col gap-3 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[#2B1B1C]">{t.name}</span>
                            {t.businessName ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-xs font-medium text-[#4E3A32] ring-1 ring-[#CBE0D3]">
                                <Store className="h-3 w-3" />
                                {t.businessName}
                              </span>
                            ) : null}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5F4B43]">
                            <span className="font-mono tabular-nums">{toBanglaDigits(t.phone)}</span>
                            {t.address ? <span>{t.address}</span> : null}
                            {t.nid ? (
                              <span className="font-mono tabular-nums">NID: {toBanglaDigits(t.nid)}</span>
                            ) : null}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditApplicant(t)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#BBD9C7] bg-white px-3 py-1.5 text-xs font-semibold text-[#145338] hover:bg-[#FAF4EA] whitespace-nowrap"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            ফর্ম এডিট
                          </button>
                          <button
                            type="button"
                            onClick={() => setResetTenant(t)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#DFD3C1] bg-white px-3 py-1.5 text-xs font-medium text-[#3D2A29] hover:bg-[#F3EADD] whitespace-nowrap"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            পাসওয়ার্ড
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({
                                kind: 'tenant',
                                id: t.id,
                                label: t.businessName ? `${t.name} (${t.businessName})` : t.name,
                              })
                            }
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#EAC5C5] bg-[#FCEAEA] px-3 py-1.5 text-xs font-semibold text-[#B4232A] hover:bg-[#F8DADA] whitespace-nowrap"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            ডিলিট
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {data.shops.length === 0 ? (
                approvedUnassignedTenants.length === 0 ? (
                  <div className="rounded-xl border border-[#E8DEC9] bg-white px-6 py-12 text-center">
                    <p className="text-sm text-[#6D5B54]">
                      এখনো কোনো অনুমোদিত দোকান বা দোকানদার নেই। নতুন দোকানদাররা ফর্ম পূরণ করে আবেদন করলে ও আপনি অনুমোদন দিলে এখানে দেখাবে।
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setShowAddShop(true)}
                        className="add-shop-glow-btn rounded-xl px-4 py-2.5 text-sm font-semibold"
                      >
                        প্রথম দোকান যোগ করুন
                      </button>
                    </div>
                  </div>
                ) : null
              ) : (
                <div className="rounded-xl border border-[#E8DEC9] bg-white">
                  {/* Mobile Stacked Cards */}
                  <div className="divide-y divide-[#EFE6D8] md:hidden">
                    {data.shops.map((shop) => {
                      const tenant = shop.tenantId ? tenantMap.get(shop.tenantId) : null;
                      return (
                        <div key={shop.id} className="space-y-3 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-[#2B1B1C]">
                                {shop.code} · {shop.name}
                              </div>
                              {shop.areaSqFt > 0 ? (
                                <div className="mt-0.5 text-xs text-[#78645B]">
                                  {shop.floor} · {toBanglaDigits(shop.areaSqFt)} বর্গফুট
                                </div>
                              ) : null}
                            </div>
                            <div className="shrink-0 text-right">
                              <div className="font-mono text-sm font-semibold tabular-nums">
                                {formatTaka(shop.monthlyRent)}
                              </div>
                              {shop.defaultServiceCharge > 0 ? (
                                <div className="text-[11px] text-[#78645B]">
                                  সার্ভিস {formatTaka(shop.defaultServiceCharge)}
                                </div>
                              ) : null}
                            </div>
                          </div>

                          {tenant ? (
                            <div className="flex items-center gap-2.5 rounded-lg bg-[#FAF4EA] p-2.5">
                              <div className="avatar-side-glow flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-[#E8DEC9]">
                                {tenant.avatarUrl ? (
                                  <img
                                    src={tenant.avatarUrl}
                                    alt={tenant.name}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <User className="h-4 w-4 text-[#9E8B7F]" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="profile-name-glow truncate pr-0.5 text-sm font-bold">
                                  {tenant.name}
                                </div>
                                <div className="font-mono text-xs text-[#6D5B54] tabular-nums">
                                  {toBanglaDigits(tenant.phone)} · অ্যাডভান্স {formatTaka(tenant.advancePaid)}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="text-xs text-[#78645B]">খালি (কোনো দোকানদার বসানো হয়নি)</div>
                          )}

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditShop(shop)}
                              className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#7D1D23] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#64151B]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              এডিট / নাম বদল
                            </button>
                            {tenant ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setEditApplicant(tenant)}
                                  className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-[#DFD3C1] px-3 py-1.5 text-xs font-medium text-[#3D2A29] hover:bg-[#F3EADD]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  ফর্ম এডিট
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setResetTenant(tenant)}
                                  className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-[#DFD3C1] px-3 py-1.5 text-xs font-medium text-[#3D2A29] hover:bg-[#F3EADD]"
                                >
                                  <KeyRound className="h-3.5 w-3.5" />
                                  পাসওয়ার্ড
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setAssignShop(shop)}
                                className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-[#7D1D23] px-3 py-1.5 text-xs font-semibold text-[#7D1D23]"
                              >
                                দোকানদার বসান
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  kind: 'shop',
                                  id: shop.id,
                                  label: `${shop.code} · ${shop.name}`,
                                })
                              }
                              className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-[#EAC5C5] bg-[#FCEAEA] px-3 py-1.5 text-xs font-semibold text-[#B4232A] hover:bg-[#F8DADA]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              ডিলিট
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#EFE6D8] bg-[#FAF4EA] text-xs font-medium text-[#6D5B54]">
                          <th className="px-5 py-3">দোকান</th>
                          <th className="px-4 py-3">ভাড়া ও চার্জ</th>
                          <th className="px-4 py-3">দোকানদার ও লগইন নাম্বার</th>
                          <th className="px-4 py-3">অ্যাডভান্স</th>
                          <th className="px-4 py-3">লগইন অবস্থা</th>
                          <th className="px-5 py-3 text-right">পদক্ষেপ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFE6D8]">
                        {data.shops.map((shop) => {
                          const tenant = shop.tenantId ? tenantMap.get(shop.tenantId) : null;
                          return (
                            <tr key={shop.id} className="hover:bg-[#FAF4EA]">
                              <td className="px-5 py-3.5">
                                <div className="font-semibold text-[#2B1B1C]">
                                  {shop.code} · {shop.name}
                                </div>
                                {shop.areaSqFt > 0 ? (
                                  <div className="mt-0.5 text-xs text-[#78645B]">
                                    {shop.floor} · {toBanglaDigits(shop.areaSqFt)} বর্গফুট
                                  </div>
                                ) : null}
                              </td>
                              <td className="px-4 py-3.5">
                                <div className="font-mono font-medium tabular-nums">
                                  {formatTaka(shop.monthlyRent)}
                                </div>
                                {shop.defaultServiceCharge > 0 ? (
                                  <div className="text-xs text-[#78645B]">
                                    সার্ভিস {formatTaka(shop.defaultServiceCharge)}
                                  </div>
                                ) : null}
                              </td>
                              <td className="px-4 py-3.5">
                                {tenant ? (
                                  <div className="flex items-center gap-2.5">
                                    <div className="avatar-side-glow flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#F3EADD] ring-1 ring-[#E8DEC9]">
                                      {tenant.avatarUrl ? (
                                        <img
                                          src={tenant.avatarUrl}
                                          alt={tenant.name}
                                          referrerPolicy="no-referrer"
                                          className="h-full w-full object-cover"
                                        />
                                      ) : (
                                        <User className="h-4 w-4 text-[#9E8B7F]" />
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="profile-name-glow font-bold">{tenant.name}</div>
                                      <div className="font-mono text-xs text-[#6D5B54] tabular-nums">
                                        {toBanglaDigits(tenant.phone)}
                                      </div>
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-xs text-[#78645B]">খালি (ভাড়া হয়নি)</span>
                                )}
                              </td>
                              <td className="px-4 py-3.5 font-mono tabular-nums">
                                {tenant ? formatTaka(tenant.advancePaid) : '—'}
                              </td>
                              <td className="px-4 py-3.5">
                                {tenant ? (
                                  <span
                                    className={`text-xs font-medium ${
                                      tenant.hasPassword ? 'text-[#1B6B4A]' : 'text-[#B45309]'
                                    }`}
                                  >
                                    {tenant.hasPassword ? 'পাসওয়ার্ড সেট আছে' : 'পাসওয়ার্ড বাকি'}
                                  </span>
                                ) : (
                                  <span className="text-xs text-[#9E8B7F]">—</span>
                                )}
                              </td>
                              <td className="px-5 py-3.5 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditShop(shop)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#7D1D23] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#64151B] whitespace-nowrap"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                    এডিট
                                  </button>
                                  {tenant ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setEditApplicant(tenant)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-[#DFD3C1] px-3 py-1.5 text-xs font-medium text-[#3D2A29] hover:bg-[#F3EADD] whitespace-nowrap"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                        ফর্ম এডিট
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setResetTenant(tenant)}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD3C1] px-3 py-1.5 text-xs font-medium text-[#3D2A29] hover:bg-[#F3EADD] whitespace-nowrap"
                                      >
                                        <KeyRound className="h-3.5 w-3.5" />
                                        {tenant.hasPassword ? 'পাসওয়ার্ড বদল' : 'পাসওয়ার্ড সেট'}
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setAssignShop(shop)}
                                      className="rounded-lg border border-[#7D1D23] px-3 py-1.5 text-xs font-medium text-[#7D1D23] hover:bg-[#F9ECEC] whitespace-nowrap"
                                    >
                                      দোকানদার বসান
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmDelete({
                                        kind: 'shop',
                                        id: shop.id,
                                        label: `${shop.code} · ${shop.name}`,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#EAC5C5] bg-[#FCEAEA] px-3 py-1.5 text-xs font-semibold text-[#B4232A] hover:bg-[#F8DADA] whitespace-nowrap"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    ডিলিট
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {/* INVOICES */}
          {tab === 'invoices' ? (
            <div className="space-y-5">
              {lateMonthInvoices.length > 0 ? (
                <LateRentBanner
                  compact
                  title="দেরিতে ভাড়া!"
                  message={`${formatMonthLabel(month)} মাসের নির্ধারিত ${toBanglaDigits(defaultDueDay)} তারিখ পার হয়ে গেছে। এখনো ${toBanglaDigits(lateMonthInvoices.length)}টি দোকানের ভাড়া বাকি আছে।`}
                  detailLine={`শেষ তারিখ: ${formatDateBn(getInvoiceLateInfo(getDueDate(lateMonthInvoices[0])).dueDate)} · আজ: ${formatDateBn(getInvoiceLateInfo(getDueDate(lateMonthInvoices[0])).referenceDate)} (${toBanglaDigits(getInvoiceLateInfo(getDueDate(lateMonthInvoices[0])).daysLate)} দিন দেরি)`}
                />
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg bg-[#F1E8DA] p-1">
                    {(
                      [
                        ['all', 'সব'],
                        ['due', 'বকেয়া'],
                        ['partial', 'আংশিক'],
                        ['paid', 'পরিশোধিত'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setStatusFilter(key)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          statusFilter === key
                            ? 'bg-white text-[#7D1D23] shadow-sm'
                            : 'text-[#5F4B43] hover:text-[#2B1B1C]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78645B]" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="দোকান বা নাম খুঁজুন"
                      aria-label="দোকান বা দোকানদার খুঁজুন"
                      className="rounded-lg border border-[#DFD3C1] bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#7D1D23]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateMonthInvoices}
                    className="rounded-lg border border-[#7D1D23] px-3.5 py-2 text-xs font-semibold text-[#7D1D23] hover:bg-[#F9ECEC] whitespace-nowrap"
                  >
                    {formatMonthLabel(month)} বিল তৈরি
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#E8DEC9] bg-white">
                {filteredMonthInvoices.length === 0 ? (
                  <div className="px-6 py-12 text-center text-sm text-[#6D5B54]">
                    এই ফিল্টারে কোনো বিল পাওয়া যায়নি।
                  </div>
                ) : (
                  <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#EFE6D8] bg-[#FAF4EA] text-xs font-medium text-[#6D5B54]">
                        <th className="px-5 py-3">দোকান ও দোকানদার</th>
                        <th className="px-4 py-3 text-right">ভাড়া</th>
                        <th className="px-4 py-3 text-right">বিদ্যুৎ/পানি/সার্ভিস</th>
                        <th className="px-4 py-3 text-right">পূর্বের বকেয়া</th>
                        <th className="px-4 py-3 text-right">মোট</th>
                        <th className="px-4 py-3 text-right">বাকি</th>
                        <th className="px-4 py-3">অবস্থা</th>
                        <th className="px-5 py-3 text-right">পদক্ষেপ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE6D8]">
                      {filteredMonthInvoices.map((inv) => {
                        const utilities =
                          inv.electricityBill + inv.waterBill + inv.serviceCharge + inv.otherCharge;
                        const invLate = inv.dueAmount > 0 ? getInvoiceLateInfo(inv.dueDate) : null;
                        const targetShop = shopMap.get(inv.shopId) ?? null;
                        return (
                          <tr key={inv.id} className="hover:bg-[#FAF4EA]">
                            <td className="px-5 py-3">
                              {targetShop ? (
                                <button
                                  type="button"
                                  onClick={() => setEditShop(targetShop)}
                                  className="group text-left"
                                >
                                  <div className="inline-flex items-center gap-1.5 font-medium text-[#2B1B1C] group-hover:text-[#7D1D23]">
                                    <span>{inv.shopCode} · <span className="profile-name-glow font-bold">{inv.tenantName}</span></span>
                                    <Pencil className="h-3 w-3 text-[#9E8B7F] group-hover:text-[#7D1D23]" />
                                  </div>
                                  <div className="text-xs text-[#78645B]">{inv.shopName}</div>
                                </button>
                              ) : (
                                <>
                                  <div className="font-medium text-[#2B1B1C]">
                                    {inv.shopCode} · <span className="profile-name-glow font-bold">{inv.tenantName}</span>
                                  </div>
                                  <div className="text-xs text-[#78645B]">{inv.shopName}</div>
                                </>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-mono whitespace-nowrap tabular-nums">
                              {formatTaka(inv.baseRent)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono whitespace-nowrap tabular-nums">
                              {formatTaka(utilities)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono whitespace-nowrap tabular-nums">
                              {formatTaka(inv.previousDue)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-medium whitespace-nowrap tabular-nums">
                              {formatTaka(inv.totalBill)}
                            </td>
                            <td
                              className={`px-4 py-3 text-right font-mono font-medium whitespace-nowrap tabular-nums ${
                                inv.dueAmount > 0 ? 'text-[#B4232A]' : 'text-[#78645B]'
                              }`}
                            >
                              {formatTaka(inv.dueAmount)}
                            </td>
                            <td className="px-4 py-3">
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
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditInvoice(inv)}
                                  className="rounded-lg border border-[#DFD3C1] px-2.5 py-1.5 text-xs font-medium text-[#3D2A29] hover:bg-[#F3EADD] whitespace-nowrap"
                                >
                                  বিল এডিট
                                </button>
                                {inv.dueAmount > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => setPayInvoice(inv)}
                                    className="rounded-lg bg-[#7D1D23] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#64151B] whitespace-nowrap"
                                  >
                                    জমা নিন
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => setReceiptTarget({ invoice: inv })}
                                  aria-label="রসিদ প্রিন্ট"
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
                )}
              </div>
            </div>
          ) : null}

          {/* PAYMENTS & REQUESTS */}
          {tab === 'payments' ? (
            <div className="space-y-6">
              {latePendingRequests[0] ? (
                <LateRentBanner
                  compact
                  title="দেরিতে ভাড়া জমা!"
                  message={`নির্ধারিত ${toBanglaDigits(defaultDueDay)} তারিখের পরে ${toBanglaDigits(latePendingRequests.length)}টি পেমেন্ট অনুরোধ এসেছে। যাচাই করে নিচে থেকে অনুমোদন বা বাতিল করুন।`}
                  detailLine={`শেষ তারিখ: ${formatDateBn(latePendingRequests[0].late.dueDate)} · জমার তারিখ: ${formatDateBn(latePendingRequests[0].late.referenceDate)} (${toBanglaDigits(latePendingRequests[0].late.daysLate)} দিন দেরি)`}
                />
              ) : null}

              <section className="rounded-xl border border-[#E8DEC9] bg-white">
                <div className="border-b border-[#EFE6D8] px-5 py-4">
                  <h2 className="text-base font-semibold text-[#2B1B1C]">
                    অপেক্ষমাণ পেমেন্ট অনুরোধ ({toBanglaDigits(pendingPayments.length)})
                  </h2>
                </div>
                {pendingPayments.length === 0 ? (
                  <div className="px-5 py-8 text-sm text-[#6D5B54]">
                    কোনো অপেক্ষমাণ পেমেন্ট অনুরোধ নেই।
                  </div>
                ) : (
                  <div className="divide-y divide-[#EFE6D8]">
                    {pendingPayments.map((p) => {
                      const shop = shopMap.get(p.shopId);
                      const tenant = tenantMap.get(p.tenantId);
                      const inv = invoiceMap.get(p.invoiceId);
                      const paidLate = inv ? getInvoiceLateInfo(inv.dueDate, p.paidAt) : null;
                      return (
                        <div
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                        >
                          <div>
                            <div className="font-semibold text-[#2B1B1C]">
                              {shop?.code ? `${shop.code} · ` : 'দোকান বরাদ্দ নেই · '}
                              {tenant?.name ?? '—'} ({formatMonthLabel(p.month)})
                            </div>
                            <div className="mt-1 text-xs text-[#6D5B54]">
                              {getMethodLabel(p.method)}
                              {p.transactionId ? ` · TrxID: ${p.transactionId}` : ''} · {formatDateBn(p.paidAt)}
                            </div>
                            {paidLate?.isLate ? (
                              <div className="mt-1 text-xs font-semibold text-[#9A3412] tabular-nums">
                                দেরিতে জমা ({toBanglaDigits(paidLate.daysLate)} দিন দেরি)
                              </div>
                            ) : null}
                            {p.note ? (
                              <div className="mt-1 text-xs text-[#5F4B43]">মন্তব্য: {p.note}</div>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-base font-semibold tabular-nums">
                              {formatTaka(p.amount)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleReviewPayment(p.id, 'approve')}
                              className="rounded-lg bg-[#7D1D23] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#64151B]"
                            >
                              অনুমোদন করুন
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewPayment(p.id, 'reject')}
                              className="rounded-lg border border-[#E5BCBC] px-3.5 py-2 text-xs font-semibold text-[#B4232A] hover:bg-[#FCEAEA]"
                            >
                              বাতিল
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="overflow-x-auto rounded-xl border border-[#E8DEC9] bg-white">
                <div className="border-b border-[#EFE6D8] px-5 py-4">
                  <h2 className="text-base font-semibold text-[#2B1B1C]">সকল পেমেন্ট ইতিহাস</h2>
                </div>
                <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#EFE6D8] bg-[#FAF4EA] text-xs font-medium text-[#6D5B54]">
                      <th className="px-5 py-3">রসিদ নং ও তারিখ</th>
                      <th className="px-4 py-3">দোকান ও দোকানদার</th>
                      <th className="px-4 py-3">মাস</th>
                      <th className="px-4 py-3">মাধ্যম / TrxID</th>
                      <th className="px-4 py-3 text-right">পরিমাণ</th>
                      <th className="px-4 py-3">অবস্থা</th>
                      <th className="px-5 py-3 text-right">রসিদ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE6D8]">
                    {[...data.payments]
                      .sort((a, b) => b.paidAt.localeCompare(a.paidAt))
                      .map((p) => {
                        const shop = shopMap.get(p.shopId);
                        const tenant = tenantMap.get(p.tenantId);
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
                            <td className="px-4 py-3">
                              <div className="font-medium">{shop?.code ?? '—'}</div>
                              <div className="text-xs text-[#78645B]">{tenant?.name ?? '—'}</div>
                            </td>
                            <td className="px-4 py-3 text-xs">{formatMonthLabel(p.month)}</td>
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
              </section>
            </div>
          ) : null}

          {/* NOTICES & COMPLAINTS */}
          {tab === 'notices' ? (
            <div className="space-y-6">
              <PendingTenantsCard
                tenants={pendingTenants}
                vacantShops={vacantShops}
                onReview={handleReviewTenant}
                onEditTenant={(t) => setEditApplicant(t)}
                onEditAgreement={() => setTab('agreement')}
              />
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-5">
                <section className="rounded-xl border border-[#E8DEC9] bg-white p-5">
                  <h2 className="text-base font-semibold text-[#2B1B1C]">নতুন নোটিশ প্রকাশ করুন</h2>
                  <form onSubmit={handlePublishNotice} className="mt-4 space-y-3.5">
                    <div>
                      <label htmlFor="ntc-title" className="block text-sm font-medium text-[#3D2A29]">
                        শিরোনাম
                      </label>
                      <input
                        id="ntc-title"
                        required
                        value={noticeTitle}
                        onChange={(e) => setNoticeTitle(e.target.value)}
                        placeholder="যেমন: আগামীকাল মার্কেট বন্ধ থাকবে"
                        className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
                      />
                    </div>
                    <div>
                      <label htmlFor="ntc-priority" className="block text-sm font-medium text-[#3D2A29]">
                        গুরুত্ব
                      </label>
                      <select
                        id="ntc-priority"
                        value={noticePriority}
                        onChange={(e) => setNoticePriority(e.target.value as 'normal' | 'urgent')}
                        className="mt-1 w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
                      >
                        <option value="normal">সাধারণ</option>
                        <option value="urgent">জরুরি</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="ntc-body" className="block text-sm font-medium text-[#3D2A29]">
                        বিস্তারিত বার্তা
                      </label>
                      <textarea
                        id="ntc-body"
                        required
                        rows={4}
                        value={noticeBody}
                        onChange={(e) => setNoticeBody(e.target.value)}
                        placeholder="সকল দোকানদারদের জন্য বিস্তারিত লিখুন..."
                        className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full rounded-lg bg-[#7D1D23] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#64151B]"
                    >
                      নোটিশ প্রকাশ করুন
                    </button>
                  </form>
                </section>

                <section className="rounded-xl border border-[#E8DEC9] bg-white">
                  <div className="border-b border-[#EFE6D8] px-5 py-3.5 text-sm font-semibold text-[#2B1B1C]">
                    প্রকাশিত নোটিশসমূহ ({toBanglaDigits(data.notices.length)})
                  </div>
                  <div className="divide-y divide-[#EFE6D8]">
                    {data.notices.map((n) => (
                      <div key={n.id} className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs text-[#78645B]">
                              {n.priority === 'urgent' ? 'জরুরি নোটিশ' : 'সাধারণ নোটিশ'} · {formatDateBn(n.createdAt)}
                            </div>
                            <h3 className="mt-0.5 text-sm font-semibold text-[#2B1B1C]">{n.title}</h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteNotice(n.id)}
                            aria-label="নোটিশ মুছুন"
                            className="rounded p-1.5 text-[#78645B] hover:bg-[#FCEAEA] hover:text-[#B4232A]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[#5F4B43]">{n.body}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              <section className="rounded-xl border border-[#E8DEC9] bg-white lg:col-span-7">
                <div className="border-b border-[#EFE6D8] px-5 py-4">
                  <h2 className="text-base font-semibold text-[#2B1B1C]">
                    দোকানদারদের অভিযোগ ও মেরামত অনুরোধ ({toBanglaDigits(data.complaints.length)})
                  </h2>
                </div>
                {data.complaints.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#6D5B54]">
                    কোনো অভিযোগ বা মেরামত অনুরোধ আসেনি।
                  </div>
                ) : (
                  <div className="divide-y divide-[#EFE6D8]">
                    {data.complaints.map((c) => {
                      const shop = shopMap.get(c.shopId);
                      const tenant = tenantMap.get(c.tenantId);
                      return (
                        <div key={c.id} className="space-y-3 p-5">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="text-xs text-[#78645B]">
                                {shop?.code ?? '—'} · {tenant?.name ?? 'অজানা'} · {formatDateBn(c.createdAt)}
                              </div>
                              <h3 className="mt-0.5 font-semibold text-[#2B1B1C]">{c.subject}</h3>
                            </div>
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
                                  : 'নতুন অভিযোগ'}
                            </span>
                          </div>
                          <p className="text-sm text-[#5F4B43]">{c.description}</p>
                          <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                            <input
                              type="text"
                              value={replyDrafts[c.id] ?? c.adminReply}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))
                              }
                              placeholder="দোকানদারের জন্য উত্তর লিখুন..."
                              className="flex-1 rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleUpdateComplaint(c.id, 'in_progress')}
                                className="rounded-lg border border-[#DFD3C1] px-3 py-2 text-xs font-medium text-[#3D2A29] hover:bg-[#F3EADD] whitespace-nowrap"
                              >
                                কাজ চলছে
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateComplaint(c.id, 'resolved')}
                                className="rounded-lg bg-[#7D1D23] px-3 py-2 text-xs font-medium text-white hover:bg-[#64151B] whitespace-nowrap"
                              >
                                সমাধান হয়েছে
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
              </div>
            </div>
          ) : null}

          {/* APPLICATION AGREEMENT EDITOR */}
          {tab === 'agreement' ? (
            <ApplicationAgreementEditor
              token={token}
              agreement={data.settings.applicationAgreement}
              onSaved={onRefresh}
              onNotify={showToast}
            />
          ) : null}

          {/* SETTINGS & PROFILE */}
          {tab === 'settings' ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-5">
                <ProfileCard
                  token={token}
                  role="admin"
                  name={data.settings.ownerName || user.name}
                  phone={user.phone}
                  roleLabel="মালিক / অ্যাডমিন"
                  marketLabel={`${data.settings.marketName} · ${data.settings.address || 'মৃধারহাট, মুলাদী, বরিশাল'}`}
                  avatarUrl={data.settings.ownerAvatar || '/owner-avatar.jpg'}
                  onUpdated={onRefresh}
                  onNotify={showToast}
                />
                <EmailNotificationCard
                  token={token}
                  role="admin"
                  initialPrefs={data.adminEmailPrefs}
                  onSaved={onRefresh}
                  onNotify={showToast}
                />
                <CloudBackupCard
                  token={token}
                  data={data}
                  onRestored={onRefresh}
                  onNotify={showToast}
                />
              </div>

              <div className="space-y-6 lg:col-span-7">
                <LanguageSelectorCard />
                <ThemeSelectorCard />
                <FontSelectorCard />
                <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E8DEC9] bg-[#FFFDF9] p-5">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-[#2B1B1C]">
                      {isEn ? 'Application & Agreement Text' : 'আবেদন ও চুক্তিনামার লেখা'}
                    </h2>
                    <p className="mt-0.5 text-sm text-[#6D5B54]">
                      {isEn
                        ? 'Edit the pledge, rules, hadith quotes, and confirmation message shown to applicants.'
                        : 'নতুন দোকানদার আবেদনের সময় যে অঙ্গীকারনামা, শর্তাবলি, হাদিস ও বার্তা দেখবে তা পরিবর্তন করুন।'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('agreement')}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-[#7D1D23] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#64151B] whitespace-nowrap"
                  >
                    <Pencil className="h-4 w-4" />
                    <span>{isEn ? 'Edit Text' : 'লেখা এডিট করুন'}</span>
                  </button>
                </section>
                <section className="rounded-2xl border border-[#E8DEC9] bg-[#FFFDF9] p-6">
                <h2 className="text-base font-semibold text-[#2B1B1C]">মার্কেট ও পেমেন্ট তথ্য</h2>
                <p className="mt-1 text-sm text-[#6D5B54]">
                  এখানে দেওয়া বিকাশ ও নগদ নাম্বার দোকানদারদের পেমেন্ট ফর্মে দেখা যাবে।
                </p>
                <form onSubmit={handleSaveSettings} className="mt-5 space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="set-market" className="block text-sm font-medium text-[#3D2A29]">
                        মার্কেটের নাম
                      </label>
                      <input
                        id="set-market"
                        required
                        value={settingsForm.marketName}
                        onChange={(e) => {
                          setSettingsDirty(true);
                          setSettingsForm((s) => ({ ...s, marketName: e.target.value }));
                        }}
                        className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
                      />
                    </div>
                    <div>
                      <label htmlFor="set-owner" className="block text-sm font-medium text-[#3D2A29]">
                        মালিকের নাম
                      </label>
                      <input
                        id="set-owner"
                        value={settingsForm.ownerName}
                        onChange={(e) => {
                          setSettingsDirty(true);
                          setSettingsForm((s) => ({ ...s, ownerName: e.target.value }));
                        }}
                        className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="set-addr" className="block text-sm font-medium text-[#3D2A29]">
                        ঠিকানা
                      </label>
                      <button
                        type="button"
                        onClick={() => setLocationOpen(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DFD3C1] bg-[#FAF4EA] px-2.5 py-1 text-xs font-medium text-[#7D1D23] hover:bg-[#F3EADD]"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>অবস্থান নির্ধারণ</span>
                      </button>
                    </div>
                    <input
                      id="set-addr"
                      value={settingsForm.address}
                      onChange={(e) => {
                        setSettingsDirty(true);
                        setSettingsForm((s) => ({ ...s, address: e.target.value }));
                      }}
                      className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label htmlFor="set-bkash" className="block text-sm font-medium text-[#3D2A29]">
                        বিকাশ নাম্বার
                      </label>
                      <input
                        id="set-bkash"
                        value={settingsForm.bkashNumber}
                        onChange={(e) => {
                          setSettingsDirty(true);
                          setSettingsForm((s) => ({ ...s, bkashNumber: e.target.value }));
                        }}
                        placeholder="017XXXXXXXX"
                        className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
                      />
                      <p className="mt-1 text-[11px] text-[#78645B]">
                        দোকানদার এই নাম্বারে ক্লিক করলে কপি হয়ে বিকাশ অ্যাপে নিয়ে যাবে।
                      </p>
                    </div>
                    <div>
                      <label htmlFor="set-nagad" className="block text-sm font-medium text-[#3D2A29]">
                        নগদ নাম্বার
                      </label>
                      <input
                        id="set-nagad"
                        value={settingsForm.nagadNumber}
                        onChange={(e) => {
                          setSettingsDirty(true);
                          setSettingsForm((s) => ({ ...s, nagadNumber: e.target.value }));
                        }}
                        placeholder="018XXXXXXXX"
                        className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
                      />
                      <p className="mt-1 text-[11px] text-[#78645B]">
                        দোকানদার এই নাম্বারে ক্লিক করলে কপি হয়ে নগদ অ্যাপে নিয়ে যাবে।
                      </p>
                    </div>
                    <div>
                      <label htmlFor="set-reminder-day" className="block text-sm font-medium text-[#3D2A29]">
                        নোটিফিকেশন শুরু (প্রতি মাস)
                      </label>
                      <input
                        id="set-reminder-day"
                        type="number"
                        min={1}
                        max={28}
                        value={settingsForm.rentReminderStartDay}
                        onChange={(e) => {
                          setSettingsDirty(true);
                          setSettingsForm((s) => ({ ...s, rentReminderStartDay: e.target.value }));
                        }}
                        className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
                      />
                      <p className="mt-1 text-[11px] text-[#78645B]">
                        ডিফল্ট ৪ তারিখ থেকে দোকানদারের ফোনে রিমাইন্ডার চালু হবে।
                      </p>
                    </div>
                    <div>
                      <label htmlFor="set-day" className="block text-sm font-medium text-[#3D2A29]">
                        ভাড়ার শেষ তারিখ (প্রতি মাস)
                      </label>
                      <input
                        id="set-day"
                        type="number"
                        min={1}
                        max={28}
                        value={settingsForm.defaultDueDay}
                        onChange={(e) => {
                          setSettingsDirty(true);
                          setSettingsForm((s) => ({ ...s, defaultDueDay: e.target.value }));
                        }}
                        className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
                      />
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E7D9C6] bg-[#FAF4EA] p-4">
                    <label className="flex cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={settingsForm.autoMonthlyBilling}
                        onChange={(e) => {
                          setSettingsDirty(true);
                          setSettingsForm((s) => ({ ...s, autoMonthlyBilling: e.target.checked }));
                        }}
                        className="mt-1 h-4 w-4 accent-[#7D1D23]"
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[#2B1B1C]">
                          প্রতি মাসে অটো ভাড়া বিল আপডেট চালু রাখুন
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-[#6D5B54]">
                          নতুন মাস শুরু হলেই সকল ভাড়া দেওয়া দোকানের চলতি মাসের বিল ও পূর্বের বকেয়া স্বয়ংক্রিয়ভাবে যুক্ত হবে। আপনার আগের তৈরি বা এডিট করা কোনো বিল বদলাবে না।
                          {data.settings.lastAutoBillingMonth ? (
                            <>
                              {' '}
                              সর্বশেষ আপডেট:{' '}
                              <strong className="text-[#3D2A29]">
                                {formatMonthLabel(data.settings.lastAutoBillingMonth)}
                              </strong>
                            </>
                          ) : null}
                        </span>
                      </span>
                    </label>
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#7D1D23] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#64151B]"
                  >
                    সেটিংস সংরক্ষণ করুন
                  </button>
                </form>
              </section>

              <AdminPaymentQrCard
                token={token}
                bkashNumber={data.settings.bkashNumber}
                nagadNumber={data.settings.nagadNumber}
                bkashQr={data.settings.bkashQr}
                nagadQr={data.settings.nagadQr}
                onUpdated={onRefresh}
                onNotify={showToast}
              />

              <section className="rounded-2xl border border-[#E8DEC9] bg-[#FFFDF9] p-6">
                <h2 className="text-base font-semibold text-[#2B1B1C]">অ্যাডমিন পাসওয়ার্ড পরিবর্তন</h2>
                <form onSubmit={handleChangePassword} className="mt-4 space-y-4">
                  <div>
                    <label htmlFor="adm-old-pass" className="block text-sm font-medium text-[#3D2A29]">
                      বর্তমান পাসওয়ার্ড
                    </label>
                    <input
                      id="adm-old-pass"
                      type="password"
                      required
                      value={passForm.currentPassword}
                      onChange={(e) =>
                        setPassForm((p) => ({ ...p, currentPassword: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
                    />
                  </div>
                  <div>
                    <label htmlFor="adm-new-pass" className="block text-sm font-medium text-[#3D2A29]">
                      নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)
                    </label>
                    <input
                      id="adm-new-pass"
                      type="password"
                      required
                      minLength={6}
                      value={passForm.newPassword}
                      onChange={(e) => setPassForm((p) => ({ ...p, newPassword: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-lg border border-[#7D1D23] px-4 py-2.5 text-sm font-semibold text-[#7D1D23] hover:bg-[#F9ECEC]"
                  >
                    পাসওয়ার্ড পরিবর্তন করুন
                  </button>
                </form>
              </section>
              </div>
            </div>
          ) : null}
        </main>
      </div>

      {/* Modals */}
      <AddShopModal
        open={showAddShop}
        onClose={() => setShowAddShop(false)}
        onSubmit={handleAddShop}
      />
      <EditShopModal
        shop={editShop}
        tenant={editShop?.tenantId ? tenantMap.get(editShop.tenantId) ?? null : null}
        onClose={() => setEditShop(null)}
        onSave={handleEditShop}
        onDelete={handleDeleteShop}
      />
      <AssignTenantModal
        shop={assignShop}
        onClose={() => setAssignShop(null)}
        onSubmit={handleAssignTenant}
      />
      <ResetPasswordModal
        tenant={resetTenant}
        onClose={() => setResetTenant(null)}
        onSubmit={handleResetPassword}
      />
      <EditApplicantModal
        tenant={editApplicant}
        onClose={() => setEditApplicant(null)}
        onSubmit={handleUpdateApplicantForm}
      />
      <RecordPaymentModal
        invoice={payInvoice}
        onClose={() => setPayInvoice(null)}
        onSubmit={handleRecordPayment}
      />
      <EditInvoiceModal
        invoice={editInvoice}
        onClose={() => setEditInvoice(null)}
        onSubmit={handleEditInvoice}
      />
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
          setSettingsDirty(true);
          setSettingsForm((s) => ({ ...s, address: loc.labelBn }));
          showToast(`অবস্থান নির্ধারিত হয়েছে: ${loc.labelBn}`);
        }}
      />
      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => {
          if (!deletingTarget) setConfirmDelete(null);
        }}
        title={confirmDelete?.kind === 'shop' ? 'দোকান মুছে ফেলবেন?' : 'দোকানদার মুছে ফেলবেন?'}
        subtitle={
          confirmDelete
            ? `${confirmDelete.label} স্থায়ীভাবে তালিকা থেকে মুছে যাবে।`
            : undefined
        }
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#5F4B43]">
            {confirmDelete?.kind === 'shop'
              ? 'এই দোকান এবং এর সাথে যুক্ত বিল ও পেমেন্ট রেকর্ড মুছে যাবে। আপনি কি নিশ্চিত?'
              : 'এই অনুমোদিত দোকানদারটি তালিকা থেকে স্থায়ীভাবে মুছে যাবে। আপনি কি নিশ্চিত?'}
          </p>
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={deletingTarget}
              onClick={() => setConfirmDelete(null)}
              className="min-h-[40px] rounded-xl border border-[#DFD3C1] bg-white px-4 py-2 text-sm font-medium text-[#3D2A29] hover:bg-[#FAF4EA] disabled:opacity-60"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={deletingTarget}
              onClick={handleConfirmDelete}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#B4232A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#911B21] disabled:opacity-60"
            >
              <Trash2 className="h-4 w-4" />
              {deletingTarget ? 'মুছা হচ্ছে...' : 'হ্যাঁ, ডিলিট করুন'}
            </button>
          </div>
        </div>
      </Modal>
      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label={isEn ? 'Primary mobile navigation' : 'নিচের মেনু'}
        className="app-bottom-nav fixed inset-x-0 bottom-0 z-40 px-2 pb-[calc(env(safe-area-inset-bottom)+6px)] pt-1.5 lg:hidden"
      >
        <div className="mx-auto grid max-w-[540px] grid-cols-5 items-center gap-1">
          {(
            [
              { id: 'overview', label: isEn ? 'Home' : 'ড্যাশবোর্ড', icon: LayoutDashboard, badge: 0 },
              { id: 'shops', label: isEn ? 'Shops' : 'দোকান', icon: Store, badge: pendingTenants.length },
              { id: 'invoices', label: isEn ? 'Bills' : 'বিল', icon: FileText, badge: 0 },
              { id: 'payments', label: isEn ? 'Pay' : 'পেমেন্ট', icon: CreditCard, badge: summary.pendingPaymentsCount },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-[11px] font-semibold ${
                  active ? 'app-bottom-tab-active' : 'app-bottom-tab'
                }`}
              >
                <Icon className="h-[19px] w-[19px] shrink-0" />
                <span className="truncate">{item.label}</span>
                {item.badge > 0 ? (
                  <span className="absolute right-2 top-1 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[#B4232A] px-1 text-[9px] font-bold leading-[16px] text-white tabular-nums">
                    {isEn ? item.badge : toBanglaDigits(item.badge)}
                  </span>
                ) : null}
              </button>
            );
          })}

          <button
            type="button"
            onClick={openDrawer}
            className={`relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-[11px] font-semibold ${
              tab === 'notices' || tab === 'agreement' || tab === 'settings'
                ? 'app-bottom-tab-active'
                : 'app-bottom-tab'
            }`}
          >
            <LayoutGrid className="h-[19px] w-[19px] shrink-0" />
            <span className="truncate">{isEn ? 'More' : 'আরও'}</span>
            {summary.openComplaintsCount > 0 ? (
              <span className="absolute right-2 top-1 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[#B4232A] px-1 text-[9px] font-bold leading-[16px] text-white tabular-nums">
                {isEn ? summary.openComplaintsCount : toBanglaDigits(summary.openComplaintsCount)}
              </span>
            ) : null}
          </button>
        </div>
      </nav>
    </div>
  );
}
