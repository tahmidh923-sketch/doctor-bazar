import { getApps, initializeApp } from 'firebase/app';
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, db } from '../firebase';
import type {
  AdminDashboardPayload,
  ApplicationAgreement,
  Complaint,
  ComplaintStatus,
  EmailNotificationPrefs,
  Invoice,
  MarketSettings,
  Notice,
  Payment,
  PaymentMethod,
  SafeUser,
  Shop,
  Tenant,
  TenantDashboardPayload,
} from '../types/domain';
import { cloneDefaultAgreement, normalizeApplicationAgreement } from '../utils/agreementConfig';
import {
  isValidEmailAddress,
  normalizeEmailPrefs,
  normalizeEmailString,
} from '../utils/emailSettings';
import {
  getBangladeshMonthKey,
  getBangladeshTodayIso,
  planMonthlyInvoices,
} from '../utils/monthlyRollover';
import type { OfflineAuthStatus } from '../utils/offlineCache';
import {
  calculateInvoiceTotal,
  getCurrentMonthKey,
  isValidBangladeshiPhone,
  normalizePhone,
} from '../utils/rentLogic';
import {
  ALLOWED_COMPLAINT_STATUSES,
  ALLOWED_METHODS,
  buildPublicAgreementPayload,
  cleanAmount,
  cleanLocationCity,
  cleanText,
  isAdminEmail,
  isMonthKey,
  isValidMediaDataUrl,
  isValidPaymentQrDataUrl,
  makeEntityId,
  normalizeEmail,
  parseApiUrl,
  phoneToAuthEmail,
  pickNominatimLabel,
  sanitizeEmailCategories,
  sanitizeId,
} from './firebaseBackendHelpers';
import { handleFirestoreError, OperationType } from './firestoreErrors';

const MAX_DOCS = 500;
const MAX_BATCH = 400;
const DEFAULT_MARKET_NAME = 'ডাক্তার বাজার';
const DEFAULT_ADDRESS = 'মৃধারহাট, মুলাদী, বরিশাল';
const DEFAULT_OWNER_NAME = 'Safayet Hossain Tahmid';
const DEFAULT_RECEIPT_SEQ = 26106;
const APP_ID_PREFIX = 'app_';
const SECONDARY_APP_NAME = 'tenant-provisioner';

class HttpLikeError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function getSecondaryAuth() {
  const existing = getApps().find((a) => a.name === SECONDARY_APP_NAME);
  const secondaryApp = existing ?? initializeApp(firebaseConfig, SECONDARY_APP_NAME);
  return getAuth(secondaryApp);
}

function tsToIso(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return typeof val === 'string' && val ? val : new Date().toISOString();
}

function mapAuthError(err: unknown, context: 'login' | 'register' | 'password'): never {
  const code = (err as { code?: string })?.code || '';
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-login-credentials'
  ) {
    throw new HttpLikeError('মোবাইল নাম্বার অথবা পাসওয়ার্ড সঠিক নয়।', 401);
  }
  if (code === 'auth/email-already-in-use') {
    throw new HttpLikeError(
      context === 'register'
        ? 'এই মোবাইল নাম্বার দিয়ে আগেই অ্যাকাউন্ট তৈরি করা হয়েছে। লগইন করুন।'
        : 'এই মোবাইল নাম্বারটি আগেই নিবন্ধিত আছে।',
      409,
    );
  }
  if (code === 'auth/weak-password') {
    throw new HttpLikeError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।', 400);
  }
  if (code === 'auth/too-many-requests') {
    throw new HttpLikeError('অনেকবার ভুল চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।', 429);
  }
  if (code === 'auth/operation-not-allowed') {
    throw new HttpLikeError('Firebase Console-এ Email/Password লগইন চালু করা নেই।', 403);
  }
  if (code === 'auth/network-request-failed') {
    throw new HttpLikeError('ইন্টারনেট সংযোগ নেই। সংযোগ দেখে আবার চেষ্টা করুন।', 0);
  }
  if (err instanceof HttpLikeError) throw err;
  throw new HttpLikeError(
    context === 'password'
      ? 'পাসওয়ার্ড পরিবর্তন করা যায়নি। বর্তমান পাসওয়ার্ডটি সঠিক কিনা দেখুন।'
      : 'কাজটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।',
    500,
  );
}

function mapFirestoreErr(err: unknown, op: OperationType, path: string): never {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
    console.warn(`Firestore permission denied on ${op} ${path}`);
    throw new HttpLikeError(
      'এই কাজটি করার অনুমতি নেই। সঠিক অ্যাকাউন্ট দিয়ে আবার লগইন করুন।',
      403,
    );
  }
  if (raw.includes('Quota exceeded')) {
    throw new HttpLikeError('আজকের ডেটাবেস লিমিট শেষ হয়েছে। অনুগ্রহ করে পরে আবার চেষ্টা করুন।', 429);
  }
  if (raw.includes('offline') || raw.includes('network') || raw.includes('unavailable')) {
    throw new HttpLikeError('ইন্টারনেট সংযোগ নেই। সংযোগ দিয়ে আবার চেষ্টা করুন।', 0);
  }
  try {
    handleFirestoreError(err, op, path);
  } catch {
    throw new HttpLikeError('কাজটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।', 500);
  }
}

function requireSignedInUser(): User {
  const u = auth.currentUser;
  if (!u) {
    throw new HttpLikeError('অনুগ্রহ করে প্রথমে মোবাইল নাম্বার ও পাসওয়ার্ড দিয়ে লগইন করুন।', 401);
  }
  return u;
}

interface PublicMarketDoc {
  activeMarketId: string;
  marketName: string;
  address: string;
  currencySymbol: string;
  defaultDueDay: number;
  rentReminderStartDay: number;
  updatedAt?: string;
}

async function getPublicMarketDoc(): Promise<PublicMarketDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'publicConfig', 'market'));
    if (!snap.exists()) return null;
    const d = snap.data();
    if (typeof d.activeMarketId !== 'string' || !d.activeMarketId) return null;
    return {
      activeMarketId: d.activeMarketId,
      marketName: String(d.marketName || DEFAULT_MARKET_NAME),
      address: String(d.address || DEFAULT_ADDRESS),
      currencySymbol: String(d.currencySymbol || '৳'),
      defaultDueDay: Number(d.defaultDueDay) || 5,
      rentReminderStartDay: Number(d.rentReminderStartDay) || 4,
      updatedAt: d.updatedAt ? tsToIso(d.updatedAt) : undefined,
    };
  } catch {
    return null;
  }
}

async function getPublicAgreementDoc(): Promise<ApplicationAgreement | undefined> {
  try {
    const snap = await getDoc(doc(db, 'publicConfig', 'agreement'));
    if (!snap.exists()) return undefined;
    const v = snap.data();
    const defaults = cloneDefaultAgreement();
    return normalizeApplicationAgreement({
      ...defaults,
      stepLabelBn: typeof v.stepLabelBn === 'string' ? v.stepLabelBn : defaults.stepLabelBn,
      stepLabelEn: typeof v.stepLabelEn === 'string' ? v.stepLabelEn : defaults.stepLabelEn,
      headingBn: typeof v.headingBn === 'string' ? v.headingBn : defaults.headingBn,
      headingEn: typeof v.headingEn === 'string' ? v.headingEn : defaults.headingEn,
      introBn: typeof v.introBn === 'string' ? v.introBn : defaults.introBn,
      introEn: typeof v.introEn === 'string' ? v.introEn : defaults.introEn,
      hadithTitleBn: typeof v.hadithTitleBn === 'string' ? v.hadithTitleBn : defaults.hadithTitleBn,
      hadithTitleEn: typeof v.hadithTitleEn === 'string' ? v.hadithTitleEn : defaults.hadithTitleEn,
      agreeQuestionBn: typeof v.agreeQuestionBn === 'string' ? v.agreeQuestionBn : defaults.agreeQuestionBn,
      agreeQuestionEn: typeof v.agreeQuestionEn === 'string' ? v.agreeQuestionEn : defaults.agreeQuestionEn,
      pendingMessageBn: typeof v.pendingMessageBn === 'string' ? v.pendingMessageBn : defaults.pendingMessageBn,
      pendingMessageEn: typeof v.pendingMessageEn === 'string' ? v.pendingMessageEn : defaults.pendingMessageEn,
      pledgeLinesBn: Array.isArray(v.pledgeLinesBn) ? v.pledgeLinesBn.map(String) : defaults.pledgeLinesBn,
      pledgeLinesEn: Array.isArray(v.pledgeLinesEn) ? v.pledgeLinesEn.map(String) : defaults.pledgeLinesEn,
      rulesBn: Array.isArray(v.rulesBn) ? v.rulesBn.map(String) : defaults.rulesBn,
      rulesEn: Array.isArray(v.rulesEn) ? v.rulesEn.map(String) : defaults.rulesEn,
    });
  } catch {
    return undefined;
  }
}

async function checkIsAdminUser(u: User, pub?: PublicMarketDoc | null): Promise<boolean> {
  const pubDoc = pub !== undefined ? pub : await getPublicMarketDoc();
  if (pubDoc?.activeMarketId && pubDoc.activeMarketId === u.uid) return true;
  if (u.emailVerified && isAdminEmail(u.email)) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', u.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

async function resolveAdminMarketId(u: User): Promise<string> {
  const pub = await getPublicMarketDoc();
  if (pub?.activeMarketId) return pub.activeMarketId;
  return u.uid;
}

async function getMemberRecord(
  marketId: string,
  uid: string,
): Promise<{ tenantId: string; shopId: string; isActive: boolean } | null> {
  try {
    const snap = await getDoc(doc(db, 'markets', marketId, 'tenantMembers', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      tenantId: String(d.tenantId || ''),
      shopId: String(d.shopId || ''),
      isActive: d.isActive === true,
    };
  } catch {
    return null;
  }
}

async function fetchReverseGeocodeClient(
  lat: number,
  lng: number,
): Promise<{ city: string; district?: string; country?: string }> {
  const fallback = { city: 'মৃধারহাট, বরিশাল', district: 'বরিশাল', country: 'বাংলাদেশ' };
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        String(lat),
      )}&lon=${encodeURIComponent(String(lng))}&accept-language=bn`,
      { headers: { Accept: 'application/json' } },
    );
    if (!res.ok) return fallback;
    const data = (await res.json()) as { address?: Record<string, string | undefined> };
    const label = pickNominatimLabel(data.address);
    const rawDistrict = data.address?.state_district || data.address?.city || '';
    return {
      city: label || fallback.city,
      district: cleanLocationCity(rawDistrict) || undefined,
      country: data.address?.country || 'বাংলাদেশ',
    };
  } catch {
    return fallback;
  }
}

function mapShopDoc(id: string, d: Record<string, unknown>): Shop {
  return {
    id,
    code: String(d.code || id),
    name: String(d.name || ''),
    floor: String(d.floor || ''),
    areaSqFt: Number(d.areaSqFt) || 0,
    monthlyRent: Number(d.monthlyRent) || 0,
    defaultServiceCharge: Number(d.defaultServiceCharge) || 0,
    status: d.status === 'occupied' ? 'occupied' : 'vacant',
    tenantId: d.tenantId ? String(d.tenantId) : null,
    tenantAuthUid: d.tenantAuthUid ? String(d.tenantAuthUid) : undefined,
    createdAt: typeof d.createdAtStr === 'string' && d.createdAtStr ? d.createdAtStr : tsToIso(d.createdAt),
  };
}

function mapTenantDoc(id: string, d: Record<string, unknown>): Tenant {
  return {
    id,
    name: String(d.name || ''),
    businessName: String(d.businessName || ''),
    phone: String(d.phone || ''),
    nid: String(d.nid || ''),
    address: String(d.address || ''),
    shopId: d.shopId ? String(d.shopId) : null,
    authUid: d.authUid ? String(d.authUid) : undefined,
    googleEmail: d.googleEmail ? String(d.googleEmail) : undefined,
    advancePaid: Number(d.advancePaid) || 0,
    moveInDate: String(d.moveInDate || ''),
    hasPassword: Boolean(d.hasPassword),
    isActive: d.isActive !== false,
    approvalStatus:
      d.approvalStatus === 'pending' || d.approvalStatus === 'rejected' ? d.approvalStatus : 'approved',
    agreedToTerms: Boolean(d.agreedToTerms),
    agreedAt: typeof d.agreedAt === 'string' && d.agreedAt ? d.agreedAt : undefined,
    reviewedAt: typeof d.reviewedAt === 'string' && d.reviewedAt ? d.reviewedAt : undefined,
    profileUpdatedAt:
      typeof d.profileUpdatedAt === 'string' && d.profileUpdatedAt ? d.profileUpdatedAt : undefined,
    avatarUpdatedAt:
      typeof d.avatarUpdatedAt === 'string' && d.avatarUpdatedAt ? d.avatarUpdatedAt : undefined,
    emailPrefsUpdatedAt:
      typeof d.emailPrefsUpdatedAt === 'string' && d.emailPrefsUpdatedAt ? d.emailPrefsUpdatedAt : undefined,
    createdAt: typeof d.createdAtStr === 'string' && d.createdAtStr ? d.createdAtStr : tsToIso(d.createdAt),
  };
}

function mapInvoiceDoc(id: string, d: Record<string, unknown>): Invoice {
  return {
    id,
    shopId: String(d.shopId || ''),
    tenantId: String(d.tenantId || ''),
    tenantAuthUid: d.tenantAuthUid ? String(d.tenantAuthUid) : undefined,
    month: String(d.month || getCurrentMonthKey()),
    baseRent: Number(d.baseRent) || 0,
    electricityBill: Number(d.electricityBill) || 0,
    waterBill: Number(d.waterBill) || 0,
    serviceCharge: Number(d.serviceCharge) || 0,
    otherCharge: Number(d.otherCharge) || 0,
    previousDue: Number(d.previousDue) || 0,
    note: String(d.note || ''),
    dueDate: String(d.dueDate || ''),
    createdAt: typeof d.createdAtStr === 'string' && d.createdAtStr ? d.createdAtStr : tsToIso(d.createdAt),
  };
}

function mapPaymentDoc(id: string, d: Record<string, unknown>): Payment {
  const methodRaw = String(d.method || 'cash');
  const method: PaymentMethod = (ALLOWED_METHODS as string[]).includes(methodRaw)
    ? (methodRaw as PaymentMethod)
    : 'cash';
  const statusRaw = String(d.status || 'approved');
  const status = statusRaw === 'pending' || statusRaw === 'rejected' ? statusRaw : 'approved';
  return {
    id,
    receiptNo: String(d.receiptNo || ''),
    invoiceId: String(d.invoiceId || ''),
    shopId: String(d.shopId || ''),
    tenantId: String(d.tenantId || ''),
    tenantAuthUid: d.tenantAuthUid ? String(d.tenantAuthUid) : undefined,
    month: String(d.month || getCurrentMonthKey()),
    amount: Number(d.amount) || 0,
    method,
    transactionId: String(d.transactionId || ''),
    note: String(d.note || ''),
    status,
    submittedBy: d.submittedBy === 'tenant' ? 'tenant' : 'admin',
    paidAt: String(d.paidAt || ''),
    reviewedAt: typeof d.reviewedAt === 'string' && d.reviewedAt ? d.reviewedAt : undefined,
    reviewedBy: typeof d.reviewedBy === 'string' && d.reviewedBy ? d.reviewedBy : undefined,
    rejectReason: typeof d.rejectReason === 'string' && d.rejectReason ? d.rejectReason : undefined,
  };
}

function mapNoticeDoc(id: string, d: Record<string, unknown>): Notice {
  return {
    id,
    title: String(d.title || ''),
    body: String(d.body || ''),
    priority: d.priority === 'urgent' ? 'urgent' : 'normal',
    createdAt: typeof d.createdAtStr === 'string' && d.createdAtStr ? d.createdAtStr : tsToIso(d.createdAt),
    createdBy: String(d.createdBy || 'অ্যাডমিন'),
  };
}

function mapComplaintDoc(id: string, d: Record<string, unknown>): Complaint {
  const statusRaw = String(d.status || 'open');
  const status: ComplaintStatus = (ALLOWED_COMPLAINT_STATUSES as readonly string[]).includes(statusRaw)
    ? (statusRaw as ComplaintStatus)
    : 'open';
  return {
    id,
    shopId: String(d.shopId || ''),
    tenantId: String(d.tenantId || ''),
    tenantAuthUid: d.tenantAuthUid ? String(d.tenantAuthUid) : undefined,
    subject: String(d.subject || ''),
    description: String(d.description || ''),
    status,
    adminReply: String(d.adminReply || ''),
    createdAt: typeof d.createdAtStr === 'string' && d.createdAtStr ? d.createdAtStr : tsToIso(d.createdAt),
    updatedAt: typeof d.updatedAtStr === 'string' && d.updatedAtStr ? d.updatedAtStr : tsToIso(d.updatedAt),
  };
}

function mapMarketSettings(
  md: Record<string, unknown>,
  agreement: ApplicationAgreement,
  mediaMap: Map<string, string>,
  paymentCfg?: { bkashNumber?: string; nagadNumber?: string },
): MarketSettings {
  return {
    marketName: String(md.marketName || DEFAULT_MARKET_NAME),
    address: String(md.address || DEFAULT_ADDRESS),
    ownerName: String(md.ownerName || DEFAULT_OWNER_NAME),
    ownerPhone: String(md.ownerPhone || ''),
    ownerAvatar: mediaMap.get('ownerAvatar') || '/owner-avatar.jpg',
    currencySymbol: String(md.currencySymbol || '৳'),
    defaultDueDay: Number(md.defaultDueDay) || 5,
    rentReminderStartDay: Number(md.rentReminderStartDay) || 4,
    bkashNumber: String(paymentCfg?.bkashNumber ?? md.bkashNumber ?? ''),
    nagadNumber: String(paymentCfg?.nagadNumber ?? md.nagadNumber ?? ''),
    bkashQr: mediaMap.get('bkashQr') || '',
    nagadQr: mediaMap.get('nagadQr') || '',
    applicationAgreement: agreement,
    autoMonthlyBilling: md.autoMonthlyBilling !== false,
    lastAutoBillingMonth: typeof md.lastAutoBillingMonth === 'string' ? md.lastAutoBillingMonth : undefined,
    lastAutoBillingAt: typeof md.lastAutoBillingAt === 'string' ? md.lastAutoBillingAt : undefined,
    lastAutoBillingCreated:
      typeof md.lastAutoBillingCreated === 'number' ? md.lastAutoBillingCreated : undefined,
    updatedAt: md.updatedAt ? tsToIso(md.updatedAt) : undefined,
    agreementUpdatedAt: typeof md.agreementUpdatedAt === 'string' ? md.agreementUpdatedAt : undefined,
    ownerAvatarUpdatedAt: typeof md.ownerAvatarUpdatedAt === 'string' ? md.ownerAvatarUpdatedAt : undefined,
  };
}

function buildUserForTenantDoc(u: User, tenantId: string, td: Record<string, unknown>, marketName: string): SafeUser {
  return {
    id: tenantId,
    role: 'tenant',
    name: String(td.name || 'দোকানদার'),
    phone: String(td.phone || ''),
    email: u.email || undefined,
    authUid: u.uid,
    tenantId,
    shopId: td.shopId ? String(td.shopId) : undefined,
    marketName,
  };
}

export async function resolveFirebaseAuthStatus(): Promise<OfflineAuthStatus> {
  const pubMarket = await getPublicMarketDoc();
  const pubAgreement = await getPublicAgreementDoc();
  const setupRequired = !pubMarket;
  const u = auth.currentUser;

  let user: SafeUser | null = null;
  if (u && pubMarket) {
    const admin = await checkIsAdminUser(u, pubMarket);
    if (admin) {
      let marketName = pubMarket.marketName;
      let ownerName = DEFAULT_OWNER_NAME;
      let ownerPhone = '';
      try {
        const mSnap = await getDoc(doc(db, 'markets', pubMarket.activeMarketId));
        if (mSnap.exists()) {
          const md = mSnap.data();
          marketName = String(md.marketName || marketName);
          ownerName = String(md.ownerName || ownerName);
          ownerPhone = String(md.ownerPhone || '');
        }
      } catch {
        // Fallback to public market metadata
      }
      user = {
        id: u.uid,
        role: 'admin',
        name: ownerName,
        phone: ownerPhone,
        email: u.email || undefined,
        authUid: u.uid,
        marketName,
      };
    } else {
      const member = await getMemberRecord(pubMarket.activeMarketId, u.uid);
      if (member?.isActive && member.tenantId) {
        try {
          const tSnap = await getDoc(doc(db, 'markets', pubMarket.activeMarketId, 'tenants', member.tenantId));
          if (tSnap.exists() && tSnap.data().isActive !== false) {
            user = buildUserForTenantDoc(u, member.tenantId, tSnap.data(), pubMarket.marketName);
          }
        } catch {
          // Tenant doc inaccessible
        }
      }
    }
  }

  return {
    setupRequired,
    marketName: pubMarket?.marketName || DEFAULT_MARKET_NAME,
    address: pubMarket?.address || DEFAULT_ADDRESS,
    applicationAgreement: pubAgreement,
    settingsUpdatedAt: pubMarket?.updatedAt,
    user,
  };
}

async function createAgreementDocPayload(ownerId: string, agreement: ApplicationAgreement) {
  const pubPayload = buildPublicAgreementPayload(ownerId, agreement);
  return {
    ...pubPayload,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

async function syncPublicConfigs(ownerId: string, md: Record<string, unknown>, agreement?: ApplicationAgreement) {
  const pubMarketRef = doc(db, 'publicConfig', 'market');
  const pubSnap = await getDoc(pubMarketRef).catch(() => null);
  const marketPayload = {
    activeMarketId: ownerId,
    marketName: cleanText(md.marketName, 120) || DEFAULT_MARKET_NAME,
    address: cleanText(md.address, 200),
    currencySymbol: cleanText(md.currencySymbol, 8) || '৳',
    defaultDueDay: Math.max(1, Math.min(31, Number(md.defaultDueDay) || 5)),
    rentReminderStartDay: Math.max(1, Math.min(31, Number(md.rentReminderStartDay) || 4)),
    updatedAt: serverTimestamp(),
  };
  if (pubSnap?.exists()) {
    await updateDoc(pubMarketRef, marketPayload);
  } else {
    await setDoc(pubMarketRef, marketPayload);
  }

  await setDoc(doc(db, 'markets', ownerId, 'paymentConfig', 'info'), {
    ownerId,
    bkashNumber: cleanText(md.bkashNumber, 24),
    nagadNumber: cleanText(md.nagadNumber, 24),
    updatedAt: serverTimestamp(),
  });

  if (agreement) {
    const pubAg = buildPublicAgreementPayload(ownerId, agreement);
    await setDoc(doc(db, 'publicConfig', 'agreement'), {
      ...pubAg,
      updatedAt: serverTimestamp(),
    });
  }
}

async function loadAgreementFromMarket(marketId: string): Promise<ApplicationAgreement> {
  try {
    const snap = await getDoc(doc(db, 'markets', marketId, 'config', 'agreement'));
    if (snap.exists()) {
      const v = snap.data();
      const defaults = cloneDefaultAgreement();
      return normalizeApplicationAgreement({
        ...defaults,
        stepLabelBn: typeof v.stepLabelBn === 'string' ? v.stepLabelBn : defaults.stepLabelBn,
        stepLabelEn: typeof v.stepLabelEn === 'string' ? v.stepLabelEn : defaults.stepLabelEn,
        headingBn: typeof v.headingBn === 'string' ? v.headingBn : defaults.headingBn,
        headingEn: typeof v.headingEn === 'string' ? v.headingEn : defaults.headingEn,
        introBn: typeof v.introBn === 'string' ? v.introBn : defaults.introBn,
        introEn: typeof v.introEn === 'string' ? v.introEn : defaults.introEn,
        hadithTitleBn: typeof v.hadithTitleBn === 'string' ? v.hadithTitleBn : defaults.hadithTitleBn,
        hadithTitleEn: typeof v.hadithTitleEn === 'string' ? v.hadithTitleEn : defaults.hadithTitleEn,
        agreeQuestionBn: typeof v.agreeQuestionBn === 'string' ? v.agreeQuestionBn : defaults.agreeQuestionBn,
        agreeQuestionEn: typeof v.agreeQuestionEn === 'string' ? v.agreeQuestionEn : defaults.agreeQuestionEn,
        pendingMessageBn: typeof v.pendingMessageBn === 'string' ? v.pendingMessageBn : defaults.pendingMessageBn,
        pendingMessageEn: typeof v.pendingMessageEn === 'string' ? v.pendingMessageEn : defaults.pendingMessageEn,
        pledgeLinesBn: Array.isArray(v.pledgeLinesBn) ? v.pledgeLinesBn.map(String) : defaults.pledgeLinesBn,
        pledgeLinesEn: Array.isArray(v.pledgeLinesEn) ? v.pledgeLinesEn.map(String) : defaults.pledgeLinesEn,
        rulesBn: Array.isArray(v.rulesBn) ? v.rulesBn.map(String) : defaults.rulesBn,
        rulesEn: Array.isArray(v.rulesEn) ? v.rulesEn.map(String) : defaults.rulesEn,
      });
    }
  } catch {
    // Fallback to public or default agreement
  }
  return (await getPublicAgreementDoc()) ?? cloneDefaultAgreement();
}

async function commitBatchedWrites(
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>,
): Promise<void> {
  for (let i = 0; i < ops.length; i += MAX_BATCH) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + MAX_BATCH)) {
      op(batch);
    }
    await batch.commit();
  }
}

async function nextReceiptNo(marketId: string): Promise<string> {
  const mRef = doc(db, 'markets', marketId);
  const seq = await runTransaction(db, async (tx) => {
    const snap = await tx.get(mRef);
    const current = Number(snap.data()?.receiptSeq) || DEFAULT_RECEIPT_SEQ;
    const next = current + 1;
    tx.update(mRef, { receiptSeq: next, updatedAt: serverTimestamp() });
    return next;
  });
  return `SR-${new Date().getFullYear()}-${seq}`;
}

async function backfillTenantAuthUid(marketId: string, tenantId: string, authUid: string): Promise<void> {
  if (!authUid) return;
  const [invSnap, paySnap, cmpSnap] = await Promise.all([
    getDocs(query(collection(db, 'markets', marketId, 'invoices'), where('tenantId', '==', tenantId), limit(MAX_DOCS))),
    getDocs(query(collection(db, 'markets', marketId, 'payments'), where('tenantId', '==', tenantId), limit(MAX_DOCS))),
    getDocs(query(collection(db, 'markets', marketId, 'complaints'), where('tenantId', '==', tenantId), limit(MAX_DOCS))),
  ]);
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  invSnap.forEach((d) => {
    if (d.data().tenantAuthUid !== authUid) {
      ops.push((b) => b.update(d.ref, { tenantAuthUid: authUid, updatedAt: serverTimestamp() }));
    }
  });
  paySnap.forEach((d) => {
    if (d.data().tenantAuthUid !== authUid) {
      ops.push((b) => b.update(d.ref, { tenantAuthUid: authUid, updatedAt: serverTimestamp() }));
    }
  });
  cmpSnap.forEach((d) => {
    if (d.data().tenantAuthUid !== authUid) {
      ops.push((b) => b.update(d.ref, { tenantAuthUid: authUid, updatedAt: serverTimestamp() }));
    }
  });
  if (ops.length > 0) {
    await commitBatchedWrites(ops);
  }
}

async function generateMonthlyInvoices(
  marketId: string,
  targetMonth: string,
  shops: Shop[],
  tenants: Tenant[],
  invoices: Invoice[],
  payments: Payment[],
  defaultDueDay: number,
  _isAuto: boolean,
): Promise<number> {
  const today = getBangladeshTodayIso();
  const plan = planMonthlyInvoices({
    targetMonth,
    defaultDueDay,
    todayIso: today,
    shops,
    invoices,
    payments,
    makeId: () => makeEntityId('inv'),
  });
  if (plan.created.length === 0) return 0;

  const tenantMap = new Map(tenants.map((t) => [t.id, t]));
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = plan.created.map((item) => {
    const invId = item.id;
    const tenant = tenantMap.get(item.tenantId);
    return (batch) =>
      batch.set(doc(db, 'markets', marketId, 'invoices', invId), {
        ownerId: marketId,
        shopId: item.shopId,
        tenantId: item.tenantId,
        tenantAuthUid: tenant?.authUid || '',
        month: item.month,
        baseRent: cleanAmount(item.baseRent),
        electricityBill: 0,
        waterBill: 0,
        serviceCharge: cleanAmount(item.serviceCharge),
        otherCharge: 0,
        previousDue: cleanAmount(item.previousDue),
        note: cleanText(item.note, 300),
        dueDate: item.dueDate,
        createdAtStr: item.createdAt || today,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
  });

  await commitBatchedWrites(ops);
  return plan.created.length;
}

async function provisionTenantAuthAccount(phone: string, password: string): Promise<string> {
  const authEmail = phoneToAuthEmail(phone);
  if (!authEmail) {
    throw new HttpLikeError('সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন (যেমন: 017XXXXXXXX)।', 400);
  }
  if (password.length < 6) {
    throw new HttpLikeError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।', 400);
  }
  const secAuth = getSecondaryAuth();
  try {
    const cred = await createUserWithEmailAndPassword(secAuth, authEmail, password);
    const uid = cred.user.uid;
    await signOut(secAuth).catch(() => {});
    return uid;
  } catch (err) {
    await signOut(secAuth).catch(() => {});
    mapAuthError(err, 'register');
  }
}

export async function handleFirebaseApiRequest<T>(
  url: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const body = (options.body && typeof options.body === 'object'
    ? options.body
    : {}) as Record<string, unknown>;
  const { pathname, params, segments } = parseApiUrl(url);

  try {
    if (pathname === '/api/health' && method === 'GET') {
      return { ok: true, mode: 'firebase' } as T;
    }

    if (pathname === '/api/app/download-info' && method === 'GET') {
      return {
        hasApk: false,
        filename: null,
        sizeBytes: null,
        downloadUrl: '/download',
        installUrl: '/?install=1',
      } as T;
    }

    if (pathname === '/api/location/reverse' && method === 'GET') {
      const lat = Number(params.get('lat'));
      const lng = Number(params.get('lng'));
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        throw new HttpLikeError('সঠিক লোকেশন কো-অর্ডিনেট দিন।', 400);
      }
      return (await fetchReverseGeocodeClient(lat, lng)) as T;
    }

    if (pathname === '/api/auth/status' && method === 'GET') {
      return (await resolveFirebaseAuthStatus()) as T;
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      await signOut(auth).catch(() => {});
      return { ok: true } as T;
    }

    // First-run Admin Setup (Phone + Password -> Firebase Auth + locks publicConfig/market permanently)
    if (pathname === '/api/auth/setup-admin' && method === 'POST') {
      const pubExisting = await getPublicMarketDoc();
      if (pubExisting) {
        throw new HttpLikeError('অ্যাডমিন অ্যাকাউন্ট আগেই তৈরি করা হয়েছে। লগইন করুন।', 409);
      }

      const ownerName = cleanText(body.name, 100);
      const marketName = cleanText(body.marketName, 120) || DEFAULT_MARKET_NAME;
      const address = cleanText(body.address, 200) || DEFAULT_ADDRESS;
      const phone = normalizePhone(cleanText(body.phone, 24));
      const password = typeof body.password === 'string' ? body.password : '';

      if (!ownerName) throw new HttpLikeError('মালিকের নাম লিখুন।', 400);
      if (!isValidBangladeshiPhone(phone)) {
        throw new HttpLikeError('সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন (যেমন: 017XXXXXXXX)।', 400);
      }
      if (password.length < 6) {
        throw new HttpLikeError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।', 400);
      }

      const authEmail = phoneToAuthEmail(phone);
      let u: User;
      try {
        const cred = await createUserWithEmailAndPassword(auth, authEmail, password);
        u = cred.user;
      } catch (err) {
        mapAuthError(err, 'register');
      }

      const defaults = cloneDefaultAgreement();
      const pubAg = buildPublicAgreementPayload(u.uid, defaults);
      const nowIso = new Date().toISOString();

      const batch1 = writeBatch(db);
      batch1.set(doc(db, 'markets', u.uid), {
        ownerId: u.uid,
        marketName,
        address,
        ownerName,
        ownerPhone: phone,
        currencySymbol: '৳',
        defaultDueDay: 5,
        rentReminderStartDay: 4,
        bkashNumber: '',
        nagadNumber: '',
        autoMonthlyBilling: true,
        receiptSeq: DEFAULT_RECEIPT_SEQ,
        ownerAvatarUpdatedAt: nowIso,
        agreementUpdatedAt: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch1.set(doc(db, 'publicConfig', 'market'), {
        activeMarketId: u.uid,
        marketName,
        address,
        currencySymbol: '৳',
        defaultDueDay: 5,
        rentReminderStartDay: 4,
        updatedAt: serverTimestamp(),
      });
      batch1.set(doc(db, 'publicConfig', 'agreement'), {
        ...pubAg,
        updatedAt: serverTimestamp(),
      });
      await batch1.commit();

      const batch2 = writeBatch(db);
      batch2.set(doc(db, 'markets', u.uid, 'paymentConfig', 'info'), {
        ownerId: u.uid,
        bkashNumber: '',
        nagadNumber: '',
        updatedAt: serverTimestamp(),
      });
      batch2.set(doc(db, 'markets', u.uid, 'config', 'agreement'), await createAgreementDocPayload(u.uid, defaults));
      await batch2.commit();

      const user: SafeUser = {
        id: u.uid,
        role: 'admin',
        name: ownerName,
        phone,
        email: authEmail,
        authUid: u.uid,
        marketName,
      };
      return { token: 'firebase', user } as T;
    }

    // Mobile Number + Password Login (Admin & Shopkeeper)
    if (pathname === '/api/auth/login' && method === 'POST') {
      const phone = normalizePhone(cleanText(body.phone, 24));
      const password = typeof body.password === 'string' ? body.password : '';
      const requestedRole = body.role === 'tenant' ? 'tenant' : 'admin';

      if (!isValidBangladeshiPhone(phone)) {
        throw new HttpLikeError('সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন (যেমন: 017XXXXXXXX)।', 400);
      }
      if (!password) {
        throw new HttpLikeError('পাসওয়ার্ড লিখুন।', 400);
      }

      const authEmail = phoneToAuthEmail(phone);
      let u: User;
      try {
        const cred = await signInWithEmailAndPassword(auth, authEmail, password);
        u = cred.user;
      } catch (err) {
        mapAuthError(err, 'login');
      }

      const pub = await getPublicMarketDoc();
      if (!pub?.activeMarketId) {
        await signOut(auth).catch(() => {});
        throw new HttpLikeError('প্রথমে অ্যাডমিন সেটআপ সম্পন্ন করুন।', 404);
      }

      const admin = await checkIsAdminUser(u, pub);
      if (admin) {
        if (requestedRole === 'tenant') {
          // Admin credentials signed in while on tenant tab — sign them in safely as admin
        }
        const mSnap = await getDoc(doc(db, 'markets', pub.activeMarketId));
        const md = mSnap.exists() ? mSnap.data() : {};
        return {
          token: 'firebase',
          user: {
            id: u.uid,
            role: 'admin',
            name: String(md.ownerName || DEFAULT_OWNER_NAME),
            phone: String(md.ownerPhone || phone),
            email: u.email || undefined,
            authUid: u.uid,
            marketName: String(md.marketName || pub.marketName),
          },
        } as T;
      }

      if (requestedRole === 'admin') {
        await signOut(auth).catch(() => {});
        throw new HttpLikeError(
          'এই নাম্বারটি অ্যাডমিন অ্যাকাউন্ট নয়। ভাড়াটিয়া হলে "দোকানদার (ভাড়াটিয়া)" ট্যাব থেকে লগইন করুন।',
          403,
        );
      }

      const member = await getMemberRecord(pub.activeMarketId, u.uid);
      if (member?.isActive && member.tenantId) {
        const tSnap = await getDoc(doc(db, 'markets', pub.activeMarketId, 'tenants', member.tenantId));
        if (tSnap.exists() && tSnap.data().isActive !== false) {
          return {
            token: 'firebase',
            user: buildUserForTenantDoc(u, member.tenantId, tSnap.data(), pub.marketName),
          } as T;
        }
        await signOut(auth).catch(() => {});
        throw new HttpLikeError('আপনার অ্যাকাউন্টটি সাময়িকভাবে বন্ধ আছে। বাজার কর্তৃপক্ষের সাথে যোগাযোগ করুন।', 403);
      }

      // Check application status so pending/rejected applicants get helpful feedback
      const appSnap = await getDoc(doc(db, 'markets', pub.activeMarketId, 'applications', u.uid)).catch(() => null);
      await signOut(auth).catch(() => {});
      if (appSnap?.exists()) {
        const st = appSnap.data().status;
        if (st === 'pending') {
          throw new HttpLikeError(
            'আপনার আবেদনটি এখনো অ্যাডমিন অনুমোদনের অপেক্ষায় আছে। অনুমোদন হলে লগইন করতে পারবেন।',
            403,
          );
        }
        if (st === 'rejected') {
          throw new HttpLikeError(
            'আপনার আগের আবেদনটি বাতিল করা হয়েছিল। অনুগ্রহ করে বাজার কর্তৃপক্ষের সাথে যোগাযোগ করুন।',
            403,
          );
        }
      }

      throw new HttpLikeError(
        'এই নাম্বারটি এখনো অনুমোদিত দোকানদার তালিকায় নেই। নতুন হলে আবেদন করুন।',
        403,
      );
    }

    // Password change for currently signed-in user (Admin or Shopkeeper)
    if (pathname === '/api/auth/change-password' && method === 'POST') {
      const u = requireSignedInUser();
      const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
      if (!currentPassword) {
        throw new HttpLikeError('বর্তমান পাসওয়ার্ড লিখুন।', 400);
      }
      if (newPassword.length < 6) {
        throw new HttpLikeError('নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।', 400);
      }
      if (!u.email) {
        throw new HttpLikeError('অ্যাকাউন্টের ইমেইল তথ্য পাওয়া যায়নি।', 400);
      }
      try {
        const cred = EmailAuthProvider.credential(u.email, currentPassword);
        await reauthenticateWithCredential(u, cred);
        await updatePassword(u, newPassword);
        return { ok: true } as T;
      } catch (err) {
        mapAuthError(err, 'password');
      }
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const status = await resolveFirebaseAuthStatus();
      if (!status.user) {
        throw new HttpLikeError('অনুগ্রহ করে প্রথমে লগইন করুন।', 401);
      }
      return { user: status.user } as T;
    }

    // Shopkeeper self-registration with Mobile Number + Password
    if (pathname === '/api/auth/register-tenant' && method === 'POST') {
      const pub = await getPublicMarketDoc();
      if (!pub?.activeMarketId) {
        throw new HttpLikeError('মার্কেট এখনো প্রস্তুত নয়। প্রথমে অ্যাডমিন সেটআপ সম্পন্ন করুন।', 404);
      }
      const marketId = pub.activeMarketId;
      const name = cleanText(body.name, 120);
      const businessName = cleanText(body.businessName, 120);
      const address = cleanText(body.address, 200);
      const phone = normalizePhone(cleanText(body.phone, 24));
      const password = typeof body.password === 'string' ? body.password : '';
      const agreedToTerms = body.agreedToTerms === true;

      if (!agreedToTerms) {
        throw new HttpLikeError('আবেদন জমা দিতে প্রথমে নির্দেশনা ও চুক্তিনামায় "হ্যাঁ" টিক দিয়ে সম্মতি দিন।', 400);
      }
      if (!name) throw new HttpLikeError('আপনার নাম লিখুন।', 400);
      if (!isValidBangladeshiPhone(phone)) {
        throw new HttpLikeError('সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন (যেমন: 017XXXXXXXX)।', 400);
      }
      if (password.length < 6) {
        throw new HttpLikeError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।', 400);
      }

      const authEmail = phoneToAuthEmail(phone);
      let applicantUid = '';
      try {
        const cred = await createUserWithEmailAndPassword(auth, authEmail, password);
        applicantUid = cred.user.uid;
      } catch (err) {
        mapAuthError(err, 'register');
      }

      const today = getBangladeshTodayIso();
      await setDoc(doc(db, 'markets', marketId, 'applications', applicantUid), {
        ownerId: marketId,
        applicantUid,
        email: authEmail,
        name,
        businessName,
        phone,
        nid: '',
        address: address || pub.address || '',
        agreedToTerms: true,
        agreedAt: today,
        status: 'pending',
        tenantId: '',
        createdAtStr: today,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await signOut(auth).catch(() => {});

      const ag = await getPublicAgreementDoc();
      return {
        pendingApproval: true,
        message:
          ag?.pendingMessageBn ||
          'আপনার আবেদন ও চুক্তিনামা বাজার কর্তৃপক্ষের কাছে পাঠানো হয়েছে। অ্যাডমিন অনুমোদন করলে মোবাইল নাম্বার ও পাসওয়ার্ড দিয়ে ঢুকতে পারবেন।',
      } as T;
    }

    // Profile avatar
    if (pathname === '/api/profile/avatar' && method === 'POST') {
      const u = requireSignedInUser();
      const raw = typeof body.avatarData === 'string' ? body.avatarData.trim() : '';
      if (!isValidMediaDataUrl(raw, 200_000)) {
        throw new HttpLikeError('সঠিক JPG, PNG অথবা WebP ছবি নির্বাচন করুন (সর্বোচ্চ ২০০ কেবি)।', 400);
      }
      const pub = await getPublicMarketDoc();
      if (!pub?.activeMarketId) throw new HttpLikeError('মার্কেট পাওয়া যায়নি।', 404);
      const marketId = pub.activeMarketId;
      const admin = await checkIsAdminUser(u, pub);
      const nowIso = new Date().toISOString();

      if (admin) {
        const value = raw || '/owner-avatar.jpg';
        await setDoc(doc(db, 'markets', marketId, 'media', 'ownerAvatar'), {
          ownerId: marketId,
          kind: 'ownerAvatar',
          tenantAuthUid: '',
          dataUrl: value,
          updatedAtStr: nowIso,
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'markets', marketId), {
          ownerAvatarUpdatedAt: nowIso,
          updatedAt: serverTimestamp(),
        });
        return { ok: true, avatarUrl: value, updatedAt: nowIso } as T;
      }

      const member = await getMemberRecord(marketId, u.uid);
      if (!member?.isActive || !member.tenantId) {
        throw new HttpLikeError('অনুমোদিত দোকানদার অ্যাকাউন্ট পাওয়া যায়নি।', 403);
      }
      await setDoc(doc(db, 'markets', marketId, 'media', `tenant_${u.uid}`), {
        ownerId: marketId,
        kind: 'tenantAvatar',
        tenantAuthUid: u.uid,
        dataUrl: raw,
        updatedAtStr: nowIso,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'markets', marketId, 'tenants', member.tenantId), {
        avatarUpdatedAt: nowIso,
        updatedAt: serverTimestamp(),
      });
      return { ok: true, avatarUrl: raw, updatedAt: nowIso } as T;
    }

    // Email notification preferences
    if (pathname === '/api/profile/email-prefs' && method === 'PUT') {
      const u = requireSignedInUser();
      const pub = await getPublicMarketDoc();
      if (!pub?.activeMarketId) throw new HttpLikeError('মার্কেট পাওয়া যায়নি।', 404);
      const marketId = pub.activeMarketId;
      const email = normalizeEmailString(body.email);
      const enabled = body.enabled === true;
      const modeVal = body.mode === 'selected' ? 'selected' : 'all';
      const selected = sanitizeEmailCategories(body.selected);
      if (enabled && !isValidEmailAddress(email)) {
        throw new HttpLikeError('সঠিক ইমেইল ঠিকানা লিখুন।', 400);
      }
      const nowIso = new Date().toISOString();
      await setDoc(doc(db, 'markets', marketId, 'emailPrefs', u.uid), {
        ownerId: marketId,
        authUid: u.uid,
        email,
        enabled,
        mode: modeVal,
        selected,
        updatedAtStr: nowIso,
        updatedAt: serverTimestamp(),
      });
      const prefs: EmailNotificationPrefs = { email, enabled, mode: modeVal, selected };
      return { ok: true, emailPrefs: prefs, updatedAt: nowIso } as T;
    }

    // ------------------------------------------------------------------
    // ADMIN ROUTES
    // ------------------------------------------------------------------
    if (pathname.startsWith('/api/admin/')) {
      const u = requireSignedInUser();
      const pub = await getPublicMarketDoc();
      const admin = await checkIsAdminUser(u, pub);
      if (!admin) {
        throw new HttpLikeError('এই কাজটি শুধুমাত্র অ্যাডমিন করতে পারবেন।', 403);
      }
      const marketId = pub?.activeMarketId || (await resolveAdminMarketId(u));

      if (pathname === '/api/admin/dashboard' && method === 'GET') {
        const [mSnap, payCfgSnap, sSnap, tSnap, appSnap, iSnap, pSnap, nSnap, cSnap, mediaSnap, prefSnap] =
          await Promise.all([
            getDoc(doc(db, 'markets', marketId)),
            getDoc(doc(db, 'markets', marketId, 'paymentConfig', 'info')).catch(() => null),
            getDocs(query(collection(db, 'markets', marketId, 'shops'), limit(MAX_DOCS))),
            getDocs(query(collection(db, 'markets', marketId, 'tenants'), limit(MAX_DOCS))),
            getDocs(query(collection(db, 'markets', marketId, 'applications'), limit(MAX_DOCS))),
            getDocs(query(collection(db, 'markets', marketId, 'invoices'), limit(MAX_DOCS))),
            getDocs(query(collection(db, 'markets', marketId, 'payments'), limit(MAX_DOCS))),
            getDocs(query(collection(db, 'markets', marketId, 'notices'), limit(MAX_DOCS))),
            getDocs(query(collection(db, 'markets', marketId, 'complaints'), limit(MAX_DOCS))),
            getDocs(query(collection(db, 'markets', marketId, 'media'), limit(MAX_DOCS))),
            getDoc(doc(db, 'markets', marketId, 'emailPrefs', u.uid)).catch(() => null),
          ]);

        const md = mSnap.exists() ? mSnap.data() : {};
        const paymentCfg = payCfgSnap?.exists()
          ? (payCfgSnap.data() as { bkashNumber?: string; nagadNumber?: string })
          : undefined;
        const agreement = await loadAgreementFromMarket(marketId);

        const mediaMap = new Map<string, string>();
        mediaSnap.forEach((d) => {
          const v = d.data();
          if (typeof v.dataUrl === 'string') {
            mediaMap.set(d.id, v.dataUrl);
          }
        });

        const shops = sSnap.docs
          .map((d) => mapShopDoc(d.id, d.data()))
          .sort((a, b) => a.code.localeCompare(b.code));
        const tenants: Tenant[] = tSnap.docs.map((d) => {
          const t = mapTenantDoc(d.id, d.data());
          if (t.authUid && mediaMap.has(`tenant_${t.authUid}`)) {
            t.avatarUrl = mediaMap.get(`tenant_${t.authUid}`);
          }
          return t;
        });

        appSnap.forEach((d) => {
          const ad = d.data();
          if (ad.status === 'pending' || ad.status === 'rejected') {
            tenants.push({
              id: `${APP_ID_PREFIX}${d.id}`,
              name: String(ad.name || ''),
              businessName: String(ad.businessName || ''),
              phone: String(ad.phone || ''),
              nid: String(ad.nid || ''),
              address: String(ad.address || ''),
              shopId: null,
              authUid: d.id,
              googleEmail: String(ad.email || ''),
              advancePaid: 0,
              moveInDate: String(ad.createdAtStr || getBangladeshTodayIso()),
              hasPassword: true,
              isActive: false,
              approvalStatus: ad.status === 'rejected' ? 'rejected' : 'pending',
              agreedToTerms: ad.agreedToTerms === true,
              agreedAt: typeof ad.agreedAt === 'string' ? ad.agreedAt : undefined,
              createdAt: typeof ad.createdAtStr === 'string' ? ad.createdAtStr : tsToIso(ad.createdAt),
            });
          }
        });

        let invoices = iSnap.docs
          .map((d) => mapInvoiceDoc(d.id, d.data()))
          .sort((a, b) => b.month.localeCompare(a.month));
        const payments = pSnap.docs
          .map((d) => mapPaymentDoc(d.id, d.data()))
          .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
        const notices = nSnap.docs
          .map((d) => mapNoticeDoc(d.id, d.data()))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const complaints = cSnap.docs
          .map((d) => mapComplaintDoc(d.id, d.data()))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

        const currentMonth = getBangladeshMonthKey();
        if (md.autoMonthlyBilling !== false && md.lastAutoBillingMonth !== currentMonth && shops.length > 0) {
          const created = await generateMonthlyInvoices(
            marketId,
            currentMonth,
            shops,
            tenants.filter((t) => !t.id.startsWith(APP_ID_PREFIX)),
            invoices,
            payments,
            Number(md.defaultDueDay) || 5,
            true,
          );
          const nowIso = new Date().toISOString();
          await updateDoc(doc(db, 'markets', marketId), {
            lastAutoBillingMonth: currentMonth,
            lastAutoBillingAt: nowIso,
            lastAutoBillingCreated: created,
            updatedAt: serverTimestamp(),
          });
          md.lastAutoBillingMonth = currentMonth;
          md.lastAutoBillingAt = nowIso;
          md.lastAutoBillingCreated = created;
          if (created > 0) {
            const refreshedInv = await getDocs(
              query(collection(db, 'markets', marketId, 'invoices'), limit(MAX_DOCS)),
            );
            invoices = refreshedInv.docs
              .map((d) => mapInvoiceDoc(d.id, d.data()))
              .sort((a, b) => b.month.localeCompare(a.month));
          }
        }

        const adminEmailPrefs = prefSnap?.exists()
          ? normalizeEmailPrefs(prefSnap.data())
          : undefined;

        const payload: AdminDashboardPayload = {
          settings: mapMarketSettings(md, agreement, mediaMap, paymentCfg),
          shops,
          tenants,
          invoices,
          payments,
          notices,
          complaints,
          adminEmailPrefs,
        };
        return payload as T;
      }

      if (pathname === '/api/admin/settings' && method === 'PUT') {
        const mRef = doc(db, 'markets', marketId);
        const mSnap = await getDoc(mRef);
        const current = mSnap.exists() ? mSnap.data() : {};
        const nowIso = new Date().toISOString();
        const updates: Record<string, unknown> = {
          marketName: cleanText(body.marketName, 120) || String(current.marketName || DEFAULT_MARKET_NAME),
          address: body.address !== undefined ? cleanText(body.address, 200) : String(current.address || DEFAULT_ADDRESS),
          ownerName: body.ownerName !== undefined ? cleanText(body.ownerName, 100) : String(current.ownerName || DEFAULT_OWNER_NAME),
          ownerPhone: body.ownerPhone !== undefined ? normalizePhone(cleanText(body.ownerPhone, 24)) : String(current.ownerPhone || ''),
          currencySymbol: cleanText(body.currencySymbol, 8) || String(current.currencySymbol || '৳'),
          defaultDueDay: Math.max(1, Math.min(31, Number(body.defaultDueDay ?? current.defaultDueDay) || 5)),
          rentReminderStartDay: Math.max(1, Math.min(31, Number(body.rentReminderStartDay ?? current.rentReminderStartDay) || 4)),
          bkashNumber: body.bkashNumber !== undefined ? normalizePhone(cleanText(body.bkashNumber, 24)) : String(current.bkashNumber || ''),
          nagadNumber: body.nagadNumber !== undefined ? normalizePhone(cleanText(body.nagadNumber, 24)) : String(current.nagadNumber || ''),
          autoMonthlyBilling:
            body.autoMonthlyBilling !== undefined
              ? Boolean(body.autoMonthlyBilling)
              : current.autoMonthlyBilling !== false,
          updatedAt: serverTimestamp(),
        };
        await updateDoc(mRef, updates);

        if (typeof body.bkashQr === 'string' && isValidPaymentQrDataUrl(body.bkashQr.trim(), 300_000)) {
          await setDoc(doc(db, 'markets', marketId, 'media', 'bkashQr'), {
            ownerId: marketId,
            kind: 'bkashQr',
            tenantAuthUid: '',
            dataUrl: body.bkashQr.trim(),
            updatedAtStr: nowIso,
            updatedAt: serverTimestamp(),
          });
        }
        if (typeof body.nagadQr === 'string' && isValidPaymentQrDataUrl(body.nagadQr.trim(), 300_000)) {
          await setDoc(doc(db, 'markets', marketId, 'media', 'nagadQr'), {
            ownerId: marketId,
            kind: 'nagadQr',
            tenantAuthUid: '',
            dataUrl: body.nagadQr.trim(),
            updatedAtStr: nowIso,
            updatedAt: serverTimestamp(),
          });
        }

        await syncPublicConfigs(marketId, { ...current, ...updates });

        const agreement = await loadAgreementFromMarket(marketId);
        const mediaMap = new Map<string, string>();
        const mediaSnap = await getDocs(query(collection(db, 'markets', marketId, 'media'), limit(50)));
        mediaSnap.forEach((d) => {
          if (typeof d.data().dataUrl === 'string') mediaMap.set(d.id, d.data().dataUrl);
        });
        return {
          ok: true,
          settings: mapMarketSettings({ ...current, ...updates, updatedAt: nowIso }, agreement, mediaMap),
        } as T;
      }

      if (pathname === '/api/admin/payment-qr' && method === 'POST') {
        const qrMethod = body.method === 'bkash' ? 'bkash' : body.method === 'nagad' ? 'nagad' : null;
        if (!qrMethod) {
          throw new HttpLikeError('সঠিক মাধ্যম নির্বাচন করুন (বিকাশ বা নগদ)।', 400);
        }

        const raw = typeof body.qrData === 'string' ? body.qrData.trim() : '';
        if (!isValidPaymentQrDataUrl(raw, 300_000)) {
          throw new HttpLikeError('সঠিক JPG, PNG অথবা WebP QR ছবি নির্বাচন করুন (সর্বোচ্চ ৩০০ কেবি)।', 400);
        }

        const qrDocId = qrMethod === 'bkash' ? 'bkashQr' : 'nagadQr';
        const nowIso = new Date().toISOString();
        await setDoc(doc(db, 'markets', marketId, 'media', qrDocId), {
          ownerId: marketId,
          kind: qrDocId,
          tenantAuthUid: '',
          dataUrl: raw,
          updatedAtStr: nowIso,
          updatedAt: serverTimestamp(),
        });

        const [mSnap, payCfgSnap, agreement, mediaSnap] = await Promise.all([
          getDoc(doc(db, 'markets', marketId)),
          getDoc(doc(db, 'markets', marketId, 'paymentConfig', 'info')).catch(() => null),
          loadAgreementFromMarket(marketId),
          getDocs(query(collection(db, 'markets', marketId, 'media'), limit(50))),
        ]);
        const mediaMap = new Map<string, string>();
        mediaSnap.forEach((d) => {
          if (typeof d.data().dataUrl === 'string') mediaMap.set(d.id, d.data().dataUrl);
        });
        mediaMap.set(qrDocId, raw);
        const payCfg = payCfgSnap?.exists()
          ? {
              bkashNumber: String(payCfgSnap.data().bkashNumber || ''),
              nagadNumber: String(payCfgSnap.data().nagadNumber || ''),
            }
          : undefined;
        const current = mSnap.exists() ? mSnap.data() : {};
        return {
          ok: true,
          method: qrMethod,
          qrUrl: raw,
          updatedAt: nowIso,
          settings: mapMarketSettings(current, agreement, mediaMap, payCfg),
        } as T;
      }

      if (pathname === '/api/admin/agreement' && method === 'PUT') {
        const nextAg = normalizeApplicationAgreement(body.agreement ?? body);
        const nowIso = new Date().toISOString();
        await setDoc(doc(db, 'markets', marketId, 'config', 'agreement'), await createAgreementDocPayload(marketId, nextAg));
        await setDoc(doc(db, 'publicConfig', 'agreement'), {
          ...buildPublicAgreementPayload(marketId, nextAg),
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'markets', marketId), {
          agreementUpdatedAt: nowIso,
          updatedAt: serverTimestamp(),
        });
        const mSnap = await getDoc(doc(db, 'markets', marketId));
        return {
          ok: true,
          applicationAgreement: nextAg,
          settings: mSnap.exists()
            ? mapMarketSettings({ ...mSnap.data(), agreementUpdatedAt: nowIso }, nextAg, new Map())
            : undefined,
        } as T;
      }

      if (pathname === '/api/admin/shops' && method === 'POST') {
        const code = cleanText(body.code, 40);
        const name = cleanText(body.name, 120);
        if (!code || !name) throw new HttpLikeError('দোকান কোড ও নাম লিখুন।', 400);
        const shopId = makeEntityId('shop');
        const today = getBangladeshTodayIso();
        await setDoc(doc(db, 'markets', marketId, 'shops', shopId), {
          ownerId: marketId,
          code,
          name,
          floor: cleanText(body.floor, 60),
          areaSqFt: cleanAmount(body.areaSqFt, 1_000_000),
          monthlyRent: cleanAmount(body.monthlyRent),
          defaultServiceCharge: cleanAmount(body.defaultServiceCharge),
          status: 'vacant',
          tenantId: '',
          tenantAuthUid: '',
          createdAtStr: today,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return { ok: true, id: shopId } as T;
      }

      if (segments[0] === 'api' && segments[1] === 'admin' && segments[2] === 'shops' && segments[3]) {
        const shopId = sanitizeId(segments[3], 'shop');
        const sRef = doc(db, 'markets', marketId, 'shops', shopId);
        if (method === 'PUT') {
          const sSnap = await getDoc(sRef);
          if (!sSnap.exists()) throw new HttpLikeError('দোকান পাওয়া যায়নি।', 404);
          const cur = sSnap.data();
          const nextTenantId =
            body.tenantId !== undefined ? (body.tenantId ? sanitizeId(String(body.tenantId), 't') : '') : String(cur.tenantId || '');
          let nextAuthUid = String(cur.tenantAuthUid || '');
          if (body.tenantId !== undefined) {
            if (nextTenantId) {
              const tSnap = await getDoc(doc(db, 'markets', marketId, 'tenants', nextTenantId));
              nextAuthUid = tSnap.exists() ? String(tSnap.data().authUid || '') : '';
            } else {
              nextAuthUid = '';
            }
          }
          await updateDoc(sRef, {
            code: cleanText(body.code, 40) || String(cur.code || shopId),
            name: cleanText(body.name, 120) || String(cur.name || ''),
            floor: body.floor !== undefined ? cleanText(body.floor, 60) : String(cur.floor || ''),
            areaSqFt: body.areaSqFt !== undefined ? cleanAmount(body.areaSqFt, 1_000_000) : Number(cur.areaSqFt) || 0,
            monthlyRent: body.monthlyRent !== undefined ? cleanAmount(body.monthlyRent) : Number(cur.monthlyRent) || 0,
            defaultServiceCharge:
              body.defaultServiceCharge !== undefined
                ? cleanAmount(body.defaultServiceCharge)
                : Number(cur.defaultServiceCharge) || 0,
            status: nextTenantId ? 'occupied' : 'vacant',
            tenantId: nextTenantId,
            tenantAuthUid: nextAuthUid,
            updatedAt: serverTimestamp(),
          });
          return { ok: true } as T;
        }
        if (method === 'DELETE') {
          const sSnap = await getDoc(sRef);
          const tenantId = sSnap.exists() ? String(sSnap.data().tenantId || '') : '';
          await deleteDoc(sRef);
          if (tenantId) {
            await updateDoc(doc(db, 'markets', marketId, 'tenants', tenantId), {
              shopId: '',
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
          return { ok: true } as T;
        }
      }

      if (pathname === '/api/admin/tenants' && method === 'POST') {
        const name = cleanText(body.name, 120);
        const phone = normalizePhone(cleanText(body.phone, 24));
        const password = typeof body.password === 'string' ? body.password : '';
        if (!name) throw new HttpLikeError('দোকানদারের নাম লিখুন।', 400);
        if (!isValidBangladeshiPhone(phone)) {
          throw new HttpLikeError('সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন (যেমন: 017XXXXXXXX)।', 400);
        }

        let authUid = '';
        if (password) {
          authUid = await provisionTenantAuthAccount(phone, password);
        }

        const tenantId = makeEntityId('t');
        const shopId = body.shopId ? sanitizeId(String(body.shopId), 'shop') : '';
        const today = getBangladeshTodayIso();

        const batch = writeBatch(db);
        batch.set(doc(db, 'markets', marketId, 'tenants', tenantId), {
          ownerId: marketId,
          name,
          businessName: cleanText(body.businessName, 120),
          phone,
          nid: cleanText(body.nid, 40),
          address: cleanText(body.address, 200),
          shopId,
          authUid,
          googleEmail: authUid ? phoneToAuthEmail(phone) : '',
          advancePaid: cleanAmount(body.advancePaid),
          moveInDate: cleanText(body.moveInDate, 32) || today,
          hasPassword: Boolean(authUid),
          isActive: true,
          approvalStatus: 'approved',
          agreedToTerms: true,
          agreedAt: today,
          reviewedAt: today,
          createdAtStr: today,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (authUid) {
          batch.set(doc(db, 'markets', marketId, 'tenantMembers', authUid), {
            ownerId: marketId,
            authUid,
            tenantId,
            shopId,
            email: phoneToAuthEmail(phone),
            isActive: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (shopId) {
          batch.update(doc(db, 'markets', marketId, 'shops', shopId), {
            status: 'occupied',
            tenantId,
            tenantAuthUid: authUid,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        return { ok: true, id: tenantId } as T;
      }

      if (segments[0] === 'api' && segments[1] === 'admin' && segments[2] === 'tenants' && segments[3]) {
        const rawTenantId = segments[3];
        const subAction = segments[4] || '';
        const isApp = rawTenantId.startsWith(APP_ID_PREFIX);
        const appUid = isApp ? sanitizeId(rawTenantId.slice(APP_ID_PREFIX.length), 'app') : '';
        const tenantId = isApp ? '' : sanitizeId(rawTenantId, 't');

        if (subAction === 'review' && method === 'POST') {
          const decision = body.decision === 'reject' || body.action === 'reject' ? 'rejected' : 'approved';
          if (isApp) {
            const appRef = doc(db, 'markets', marketId, 'applications', appUid);
            const appSnap = await getDoc(appRef);
            if (!appSnap.exists()) throw new HttpLikeError('আবেদন পাওয়া যায়নি।', 404);
            const ad = appSnap.data();
            const today = getBangladeshTodayIso();
            if (decision === 'rejected') {
              await updateDoc(appRef, { status: 'rejected', updatedAt: serverTimestamp() });
              return { ok: true, status: 'rejected' } as T;
            }
            const newTenantId = makeEntityId('t');
            const shopId = body.shopId ? sanitizeId(String(body.shopId), 'shop') : '';
            const batch = writeBatch(db);
            batch.set(doc(db, 'markets', marketId, 'tenants', newTenantId), {
              ownerId: marketId,
              name: cleanText(ad.name, 120),
              businessName: cleanText(ad.businessName, 120),
              phone: normalizePhone(cleanText(ad.phone, 24)),
              nid: cleanText(ad.nid, 40),
              address: cleanText(ad.address, 200),
              shopId,
              authUid: appUid,
              googleEmail: normalizeEmail(ad.email),
              advancePaid: cleanAmount(body.advancePaid),
              moveInDate: cleanText(body.moveInDate, 32) || today,
              hasPassword: true,
              isActive: true,
              approvalStatus: 'approved',
              agreedToTerms: true,
              agreedAt: String(ad.agreedAt || today),
              reviewedAt: today,
              createdAtStr: today,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            batch.set(doc(db, 'markets', marketId, 'tenantMembers', appUid), {
              ownerId: marketId,
              authUid: appUid,
              tenantId: newTenantId,
              shopId,
              email: normalizeEmail(ad.email),
              isActive: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            batch.update(appRef, {
              status: 'approved',
              tenantId: newTenantId,
              updatedAt: serverTimestamp(),
            });
            if (shopId) {
              batch.update(doc(db, 'markets', marketId, 'shops', shopId), {
                status: 'occupied',
                tenantId: newTenantId,
                tenantAuthUid: appUid,
                updatedAt: serverTimestamp(),
              });
            }
            await batch.commit();
            return { ok: true, tenantId: newTenantId, status: 'approved' } as T;
          }

          const tRef = doc(db, 'markets', marketId, 'tenants', tenantId);
          await updateDoc(tRef, {
            approvalStatus: decision,
            isActive: decision === 'approved',
            reviewedAt: getBangladeshTodayIso(),
            updatedAt: serverTimestamp(),
          });
          return { ok: true, status: decision } as T;
        }

        if (subAction === 'application' && method === 'PUT' && isApp) {
          const appRef = doc(db, 'markets', marketId, 'applications', appUid);
          await updateDoc(appRef, {
            name: cleanText(body.name, 120),
            businessName: cleanText(body.businessName, 120),
            phone: normalizePhone(cleanText(body.phone, 24)),
            nid: cleanText(body.nid, 40),
            address: cleanText(body.address, 200),
            updatedAt: serverTimestamp(),
          });
          return { ok: true } as T;
        }

        if (subAction === 'reset-password' && method === 'POST') {
          throw new HttpLikeError(
            'ক্লায়েন্ট-ভিত্তিক Firebase-এ অ্যাডমিন সরাসরি অন্যের পাসওয়ার্ড পরিবর্তন করতে পারেন না — দোকানদার নিজেই লগইন করে পাসওয়ার্ড পরিবর্তন করতে পারবেন।',
            400,
          );
        }

        if (method === 'PUT' && !isApp) {
          const tRef = doc(db, 'markets', marketId, 'tenants', tenantId);
          const tSnap = await getDoc(tRef);
          if (!tSnap.exists()) throw new HttpLikeError('দোকানদার পাওয়া যায়নি।', 404);
          const cur = tSnap.data();
          const newShopId = body.shopId !== undefined ? (body.shopId ? sanitizeId(String(body.shopId), 'shop') : '') : String(cur.shopId || '');
          const oldShopId = String(cur.shopId || '');
          const authUid = String(cur.authUid || '');

          const batch = writeBatch(db);
          batch.update(tRef, {
            name: cleanText(body.name, 120) || String(cur.name || ''),
            businessName: body.businessName !== undefined ? cleanText(body.businessName, 120) : String(cur.businessName || ''),
            phone: body.phone !== undefined ? normalizePhone(cleanText(body.phone, 24)) : String(cur.phone || ''),
            nid: body.nid !== undefined ? cleanText(body.nid, 40) : String(cur.nid || ''),
            address: body.address !== undefined ? cleanText(body.address, 200) : String(cur.address || ''),
            shopId: newShopId,
            advancePaid: body.advancePaid !== undefined ? cleanAmount(body.advancePaid) : Number(cur.advancePaid) || 0,
            moveInDate: body.moveInDate !== undefined ? cleanText(body.moveInDate, 32) : String(cur.moveInDate || ''),
            isActive: body.isActive !== undefined ? Boolean(body.isActive) : cur.isActive !== false,
            updatedAt: serverTimestamp(),
          });
          if (oldShopId && oldShopId !== newShopId) {
            batch.update(doc(db, 'markets', marketId, 'shops', oldShopId), {
              status: 'vacant',
              tenantId: '',
              tenantAuthUid: '',
              updatedAt: serverTimestamp(),
            });
          }
          if (newShopId && newShopId !== oldShopId) {
            batch.update(doc(db, 'markets', marketId, 'shops', newShopId), {
              status: 'occupied',
              tenantId,
              tenantAuthUid: authUid,
              updatedAt: serverTimestamp(),
            });
          }
          if (authUid) {
            batch.update(doc(db, 'markets', marketId, 'tenantMembers', authUid), {
              shopId: newShopId,
              isActive: body.isActive !== undefined ? Boolean(body.isActive) : cur.isActive !== false,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
          if (authUid) {
            await backfillTenantAuthUid(marketId, tenantId, authUid).catch(() => {});
          }
          return { ok: true } as T;
        }

        if (method === 'DELETE') {
          if (isApp) {
            await deleteDoc(doc(db, 'markets', marketId, 'applications', appUid));
            return { ok: true } as T;
          }
          const tRef = doc(db, 'markets', marketId, 'tenants', tenantId);
          const tSnap = await getDoc(tRef);
          const shopId = tSnap.exists() ? String(tSnap.data().shopId || '') : '';
          const authUid = tSnap.exists() ? String(tSnap.data().authUid || '') : '';
          const batch = writeBatch(db);
          batch.delete(tRef);
          if (shopId) {
            batch.update(doc(db, 'markets', marketId, 'shops', shopId), {
              status: 'vacant',
              tenantId: '',
              tenantAuthUid: '',
              updatedAt: serverTimestamp(),
            });
          }
          if (authUid) {
            batch.delete(doc(db, 'markets', marketId, 'tenantMembers', authUid));
          }
          await batch.commit();
          return { ok: true } as T;
        }
      }

      if (pathname === '/api/admin/invoices/generate' && method === 'POST') {
        const month = isMonthKey(body.month) ? body.month : getBangladeshMonthKey();
        const [mSnap, sSnap, tSnap, iSnap, pSnap] = await Promise.all([
          getDoc(doc(db, 'markets', marketId)),
          getDocs(query(collection(db, 'markets', marketId, 'shops'), limit(MAX_DOCS))),
          getDocs(query(collection(db, 'markets', marketId, 'tenants'), limit(MAX_DOCS))),
          getDocs(query(collection(db, 'markets', marketId, 'invoices'), limit(MAX_DOCS))),
          getDocs(query(collection(db, 'markets', marketId, 'payments'), limit(MAX_DOCS))),
        ]);
        const createdCount = await generateMonthlyInvoices(
          marketId,
          month,
          sSnap.docs.map((d) => mapShopDoc(d.id, d.data())),
          tSnap.docs.map((d) => mapTenantDoc(d.id, d.data())),
          iSnap.docs.map((d) => mapInvoiceDoc(d.id, d.data())),
          pSnap.docs.map((d) => mapPaymentDoc(d.id, d.data())),
          Number(mSnap.data()?.defaultDueDay) || 5,
          false,
        );
        return { ok: true, createdCount } as T;
      }

      if (segments[0] === 'api' && segments[1] === 'admin' && segments[2] === 'invoices' && segments[3] && method === 'PUT') {
        const invoiceId = sanitizeId(segments[3], 'inv');
        const iRef = doc(db, 'markets', marketId, 'invoices', invoiceId);
        const iSnap = await getDoc(iRef);
        if (!iSnap.exists()) throw new HttpLikeError('বিল পাওয়া যায়নি।', 404);
        const cur = iSnap.data();
        await updateDoc(iRef, {
          baseRent: body.baseRent !== undefined ? cleanAmount(body.baseRent) : Number(cur.baseRent) || 0,
          electricityBill: body.electricityBill !== undefined ? cleanAmount(body.electricityBill) : Number(cur.electricityBill) || 0,
          waterBill: body.waterBill !== undefined ? cleanAmount(body.waterBill) : Number(cur.waterBill) || 0,
          serviceCharge: body.serviceCharge !== undefined ? cleanAmount(body.serviceCharge) : Number(cur.serviceCharge) || 0,
          otherCharge: body.otherCharge !== undefined ? cleanAmount(body.otherCharge) : Number(cur.otherCharge) || 0,
          previousDue: body.previousDue !== undefined ? cleanAmount(body.previousDue) : Number(cur.previousDue) || 0,
          note: body.note !== undefined ? cleanText(body.note, 300) : String(cur.note || ''),
          dueDate: body.dueDate !== undefined ? cleanText(body.dueDate, 32) : String(cur.dueDate || ''),
          updatedAt: serverTimestamp(),
        });
        return { ok: true } as T;
      }

      if (pathname === '/api/admin/payments' && method === 'POST') {
        const invoiceId = body.invoiceId ? sanitizeId(String(body.invoiceId), 'inv') : '';
        const amount = cleanAmount(body.amount);
        if (amount <= 0) throw new HttpLikeError('সঠিক টাকার পরিমাণ লিখুন।', 400);
        const methodRaw = String(body.method || 'cash');
        const pm: PaymentMethod = (ALLOWED_METHODS as string[]).includes(methodRaw)
          ? (methodRaw as PaymentMethod)
          : 'cash';

        let shopId = body.shopId ? sanitizeId(String(body.shopId), 'shop') : '';
        let tenantId = body.tenantId ? sanitizeId(String(body.tenantId), 't') : '';
        let tenantAuthUid = '';
        let month = isMonthKey(body.month) ? body.month : getBangladeshMonthKey();

        if (invoiceId) {
          const iSnap = await getDoc(doc(db, 'markets', marketId, 'invoices', invoiceId));
          if (iSnap.exists()) {
            const iv = iSnap.data();
            shopId = String(iv.shopId || shopId);
            tenantId = String(iv.tenantId || tenantId);
            tenantAuthUid = String(iv.tenantAuthUid || '');
            month = String(iv.month || month);
          }
        }
        if (!tenantId) throw new HttpLikeError('দোকানদার নির্বাচন করুন।', 400);
        if (!tenantAuthUid) {
          const tSnap = await getDoc(doc(db, 'markets', marketId, 'tenants', tenantId));
          tenantAuthUid = tSnap.exists() ? String(tSnap.data().authUid || '') : '';
        }

        const payId = makeEntityId('pay');
        const receiptNo = await nextReceiptNo(marketId);
        const today = getBangladeshTodayIso();
        const paymentObj: Payment = {
          id: payId,
          receiptNo,
          invoiceId,
          shopId,
          tenantId,
          tenantAuthUid: tenantAuthUid || undefined,
          month,
          amount,
          method: pm,
          transactionId: cleanText(body.transactionId, 80),
          note: cleanText(body.note, 300),
          status: 'approved',
          submittedBy: 'admin',
          paidAt: cleanText(body.paidAt, 40) || today,
          reviewedAt: today,
          reviewedBy: 'অ্যাডমিন',
        };
        await setDoc(doc(db, 'markets', marketId, 'payments', payId), {
          ownerId: marketId,
          receiptNo,
          invoiceId,
          shopId,
          tenantId,
          tenantAuthUid,
          month,
          amount,
          method: pm,
          transactionId: paymentObj.transactionId,
          note: paymentObj.note,
          status: 'approved',
          submittedBy: 'admin',
          paidAt: paymentObj.paidAt,
          reviewedAt: today,
          reviewedBy: 'অ্যাডমিন',
          rejectReason: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return { payment: paymentObj } as T;
      }

      if (
        segments[0] === 'api' &&
        segments[1] === 'admin' &&
        segments[2] === 'payments' &&
        segments[3] &&
        segments[4] === 'review' &&
        method === 'POST'
      ) {
        const payId = sanitizeId(segments[3], 'pay');
        const approve = body.decision === 'approve' || body.action === 'approve' || body.status === 'approved';
        const today = getBangladeshTodayIso();
        const updates: Record<string, unknown> = {
          status: approve ? 'approved' : 'rejected',
          reviewedAt: today,
          reviewedBy: 'অ্যাডমিন',
          rejectReason: approve ? '' : cleanText(body.rejectReason, 200),
          updatedAt: serverTimestamp(),
        };
        if (approve) {
          updates.receiptNo = await nextReceiptNo(marketId);
        }
        await updateDoc(doc(db, 'markets', marketId, 'payments', payId), updates);
        return { ok: true } as T;
      }

      if (pathname === '/api/admin/notices' && method === 'POST') {
        const title = cleanText(body.title, 160);
        const text = cleanText(body.body, 2000);
        if (!title || !text) throw new HttpLikeError('নোটিশের শিরোনাম ও বিবরণ লিখুন।', 400);
        const id = makeEntityId('ntc');
        const today = getBangladeshTodayIso();
        await setDoc(doc(db, 'markets', marketId, 'notices', id), {
          ownerId: marketId,
          title,
          body: text,
          priority: body.priority === 'urgent' ? 'urgent' : 'normal',
          createdAtStr: today,
          createdBy: 'অ্যাডমিন',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return { ok: true, id } as T;
      }

      if (segments[0] === 'api' && segments[1] === 'admin' && segments[2] === 'notices' && segments[3] && method === 'DELETE') {
        await deleteDoc(doc(db, 'markets', marketId, 'notices', sanitizeId(segments[3], 'ntc')));
        return { ok: true } as T;
      }

      if (segments[0] === 'api' && segments[1] === 'admin' && segments[2] === 'complaints' && segments[3] && method === 'PUT') {
        const id = sanitizeId(segments[3], 'cmp');
        const statusRaw = String(body.status || 'in_progress');
        const status: ComplaintStatus = (ALLOWED_COMPLAINT_STATUSES as readonly string[]).includes(statusRaw)
          ? (statusRaw as ComplaintStatus)
          : 'in_progress';
        await updateDoc(doc(db, 'markets', marketId, 'complaints', id), {
          status,
          adminReply: cleanText(body.adminReply, 1000),
          updatedAtStr: getBangladeshTodayIso(),
          updatedAt: serverTimestamp(),
        });
        return { ok: true } as T;
      }
    }

    // ------------------------------------------------------------------
    // TENANT (SHOPKEEPER) ROUTES
    // ------------------------------------------------------------------
    if (pathname.startsWith('/api/tenant/')) {
      const u = requireSignedInUser();
      const pub = await getPublicMarketDoc();
      if (!pub?.activeMarketId) throw new HttpLikeError('মার্কেট পাওয়া যায়নি।', 404);
      const marketId = pub.activeMarketId;
      const member = await getMemberRecord(marketId, u.uid);
      if (!member?.isActive || !member.tenantId) {
        throw new HttpLikeError('আপনার অ্যাকাউন্টটি এখনো অনুমোদিত নয়।', 403);
      }

      if (pathname === '/api/tenant/dashboard' && method === 'GET') {
        const [tSnap, payCfgSnap, iSnap, pSnap, nSnap, cSnap, ownerAvatarSnap, tenantAvatarSnap, bkashQrSnap, nagadQrSnap, prefSnap] =
          await Promise.all([
            getDoc(doc(db, 'markets', marketId, 'tenants', member.tenantId)),
            getDoc(doc(db, 'markets', marketId, 'paymentConfig', 'info')).catch(() => null),
            getDocs(query(collection(db, 'markets', marketId, 'invoices'), where('tenantAuthUid', '==', u.uid), limit(MAX_DOCS))),
            getDocs(query(collection(db, 'markets', marketId, 'payments'), where('tenantAuthUid', '==', u.uid), limit(MAX_DOCS))),
            getDocs(query(collection(db, 'markets', marketId, 'notices'), limit(MAX_DOCS))),
            getDocs(query(collection(db, 'markets', marketId, 'complaints'), where('tenantAuthUid', '==', u.uid), limit(MAX_DOCS))),
            getDoc(doc(db, 'markets', marketId, 'media', 'ownerAvatar')).catch(() => null),
            getDoc(doc(db, 'markets', marketId, 'media', `tenant_${u.uid}`)).catch(() => null),
            getDoc(doc(db, 'markets', marketId, 'media', 'bkashQr')).catch(() => null),
            getDoc(doc(db, 'markets', marketId, 'media', 'nagadQr')).catch(() => null),
            getDoc(doc(db, 'markets', marketId, 'emailPrefs', u.uid)).catch(() => null),
          ]);

        if (!tSnap.exists()) throw new HttpLikeError('দোকানদারের তথ্য পাওয়া যায়নি।', 404);
        const tenant = mapTenantDoc(tSnap.id, tSnap.data());
        if (tenantAvatarSnap?.exists() && typeof tenantAvatarSnap.data().dataUrl === 'string') {
          tenant.avatarUrl = tenantAvatarSnap.data().dataUrl;
        }
        if (prefSnap?.exists()) {
          tenant.emailPrefs = normalizeEmailPrefs(prefSnap.data());
        }

        let shop: Shop | null = null;
        if (tenant.shopId) {
          const sSnap = await getDoc(doc(db, 'markets', marketId, 'shops', tenant.shopId)).catch(() => null);
          if (sSnap?.exists()) shop = mapShopDoc(sSnap.id, sSnap.data());
        }

        const agreement = (await getPublicAgreementDoc()) ?? cloneDefaultAgreement();
        const payCfg = payCfgSnap?.exists() ? payCfgSnap.data() : {};
        const settings: MarketSettings = {
          marketName: pub.marketName,
          address: pub.address,
          ownerName: DEFAULT_OWNER_NAME,
          ownerPhone: '',
          ownerAvatar:
            ownerAvatarSnap?.exists() && typeof ownerAvatarSnap.data().dataUrl === 'string'
              ? ownerAvatarSnap.data().dataUrl
              : '/owner-avatar.jpg',
          currencySymbol: pub.currencySymbol,
          defaultDueDay: pub.defaultDueDay,
          rentReminderStartDay: pub.rentReminderStartDay,
          bkashNumber: String(payCfg.bkashNumber || ''),
          nagadNumber: String(payCfg.nagadNumber || ''),
          bkashQr:
            bkashQrSnap?.exists() && typeof bkashQrSnap.data().dataUrl === 'string'
              ? bkashQrSnap.data().dataUrl
              : '',
          nagadQr:
            nagadQrSnap?.exists() && typeof nagadQrSnap.data().dataUrl === 'string'
              ? nagadQrSnap.data().dataUrl
              : '',
          applicationAgreement: agreement,
        };

        const payload: TenantDashboardPayload = {
          settings,
          tenant,
          shop,
          invoices: iSnap.docs
            .map((d) => mapInvoiceDoc(d.id, d.data()))
            .sort((a, b) => b.month.localeCompare(a.month)),
          payments: pSnap.docs
            .map((d) => mapPaymentDoc(d.id, d.data()))
            .sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
          notices: nSnap.docs
            .map((d) => mapNoticeDoc(d.id, d.data()))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
          complaints: cSnap.docs
            .map((d) => mapComplaintDoc(d.id, d.data()))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        };
        return payload as T;
      }

      if (pathname === '/api/tenant/profile' && method === 'PUT') {
        const name = cleanText(body.name, 120);
        const businessName = cleanText(body.businessName, 120);
        const address = cleanText(body.address, 200);
        if (!name) throw new HttpLikeError('আপনার নাম লিখুন।', 400);
        const nowIso = new Date().toISOString();
        await updateDoc(doc(db, 'markets', marketId, 'tenants', member.tenantId), {
          name,
          businessName,
          address,
          profileUpdatedAt: nowIso,
          updatedAt: serverTimestamp(),
        });
        return { ok: true, tenant: { name, businessName, address, profileUpdatedAt: nowIso } } as T;
      }

      if (pathname === '/api/tenant/payments' && method === 'POST') {
        const amount = cleanAmount(body.amount);
        if (amount <= 0) throw new HttpLikeError('সঠিক টাকার পরিমাণ লিখুন।', 400);
        const methodRaw = String(body.method || 'bkash');
        const pm: PaymentMethod = (ALLOWED_METHODS as string[]).includes(methodRaw)
          ? (methodRaw as PaymentMethod)
          : 'bkash';
        const transactionId = cleanText(body.transactionId, 80);
        const note = cleanText(body.note, 300);
        const invoiceId = body.invoiceId ? sanitizeId(String(body.invoiceId), 'inv') : '';
        const month = isMonthKey(body.month) ? body.month : getBangladeshMonthKey();
        const payId = makeEntityId('pay');
        const today = getBangladeshTodayIso();
        await setDoc(doc(db, 'markets', marketId, 'payments', payId), {
          ownerId: marketId,
          receiptNo: `REQ-${Date.now().toString().slice(-6)}`,
          invoiceId,
          shopId: member.shopId || '',
          tenantId: member.tenantId,
          tenantAuthUid: u.uid,
          month,
          amount,
          method: pm,
          transactionId,
          note,
          status: 'pending',
          submittedBy: 'tenant',
          paidAt: today,
          rejectReason: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return { ok: true, id: payId } as T;
      }

      if (pathname === '/api/tenant/payment-sms' && method === 'POST') {
        const amount = cleanAmount(body.amount);
        const senderPhone = cleanText(body.senderPhone, 24);
        const transactionId = cleanText(body.transactionId, 80);
        const extraNote = cleanText(body.note, 200);
        const methodRaw = String(body.method || 'bkash');
        const pm: PaymentMethod = (ALLOWED_METHODS as string[]).includes(methodRaw)
          ? (methodRaw as PaymentMethod)
          : 'bkash';
        if (amount <= 0) throw new HttpLikeError('সঠিক টাকার পরিমাণ লিখুন।', 400);

        const [iSnap, pSnap] = await Promise.all([
          getDocs(query(collection(db, 'markets', marketId, 'invoices'), where('tenantAuthUid', '==', u.uid), limit(MAX_DOCS))),
          getDocs(query(collection(db, 'markets', marketId, 'payments'), where('tenantAuthUid', '==', u.uid), limit(MAX_DOCS))),
        ]);
        const myInvoices = iSnap.docs.map((d) => mapInvoiceDoc(d.id, d.data())).sort((a, b) => a.month.localeCompare(b.month));
        const myPayments = pSnap.docs.map((d) => mapPaymentDoc(d.id, d.data()));
        const openInvoice = myInvoices.find((inv) => {
          const paid = myPayments.filter((p) => p.invoiceId === inv.id && p.status === 'approved').reduce((s, p) => s + p.amount, 0);
          return paid < calculateInvoiceTotal(inv);
        });
        const noteParts = senderPhone ? [`পাঠানো নাম্বার: ${senderPhone}`] : [];
        if (extraNote) noteParts.push(extraNote);
        const payId = makeEntityId('pay');
        const receiptNo = `MSG-${Date.now().toString().slice(-6)}`;
        const today = getBangladeshTodayIso();
        const note = noteParts.join(' · ').slice(0, 300);
        await setDoc(doc(db, 'markets', marketId, 'payments', payId), {
          ownerId: marketId,
          receiptNo,
          invoiceId: openInvoice?.id || '',
          shopId: openInvoice?.shopId || member.shopId || '',
          tenantId: member.tenantId,
          tenantAuthUid: u.uid,
          month: openInvoice?.month || getBangladeshMonthKey(),
          amount,
          method: pm,
          transactionId,
          note,
          status: 'pending',
          submittedBy: 'tenant',
          paidAt: today,
          rejectReason: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return {
          payment: {
            id: payId,
            receiptNo,
            invoiceId: openInvoice?.id || '',
            shopId: openInvoice?.shopId || member.shopId || '',
            tenantId: member.tenantId,
            tenantAuthUid: u.uid,
            month: openInvoice?.month || getBangladeshMonthKey(),
            amount,
            method: pm,
            transactionId,
            note,
            status: 'pending',
            submittedBy: 'tenant',
            paidAt: today,
          },
        } as T;
      }

      if (pathname === '/api/tenant/complaints' && method === 'POST') {
        const subject = cleanText(body.subject, 160);
        const description = cleanText(body.description, 2000);
        if (!subject || !description) throw new HttpLikeError('অভিযোগের বিষয় ও বিস্তারিত লিখুন।', 400);
        const cmpId = makeEntityId('cmp');
        const today = getBangladeshTodayIso();
        await setDoc(doc(db, 'markets', marketId, 'complaints', cmpId), {
          ownerId: marketId,
          shopId: member.shopId || '',
          tenantId: member.tenantId,
          tenantAuthUid: u.uid,
          subject,
          description,
          status: 'open',
          adminReply: '',
          createdAtStr: today,
          updatedAtStr: today,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const complaint: Complaint = {
          id: cmpId,
          shopId: member.shopId || '',
          tenantId: member.tenantId,
          tenantAuthUid: u.uid,
          subject,
          description,
          status: 'open',
          adminReply: '',
          createdAt: today,
          updatedAt: today,
        };
        return { complaint } as T;
      }
    }

    throw new HttpLikeError('অনুরোধটি পাওয়া যায়নি।', 404);
  } catch (err) {
    if (err instanceof HttpLikeError) throw err;
    mapFirestoreErr(err, method === 'GET' ? OperationType.GET : OperationType.WRITE, pathname);
  }
}
