import { signInWithPopup, signOut, type User } from 'firebase/auth';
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
import { auth, db, googleProvider } from '../firebase';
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
  makeEntityId,
  normalizeEmail,
  parseApiUrl,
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

export type FirebaseLoginResult =
  | { kind: 'authenticated'; user: SafeUser }
  | { kind: 'pending_application'; email: string; message: string }
  | { kind: 'rejected_application'; email: string; message: string }
  | { kind: 'needs_application'; email: string; displayName: string; preLinkedShopkeeper?: boolean };

class HttpLikeError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function tsToIso(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return typeof val === 'string' && val ? val : new Date().toISOString();
}

function mapFirestoreErr(err: unknown, op: OperationType, path: string): never {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
    console.warn(`Firestore permission denied on ${op} ${path}`);
    throw new HttpLikeError(
      'এই কাজটি করার অনুমতি নেই। সঠিক Google অ্যাকাউন্ট দিয়ে আবার লগইন করুন।',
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

function requireVerifiedUser(): User {
  const u = auth.currentUser;
  if (!u) {
    throw new HttpLikeError('অনুগ্রহ করে প্রথমে Google অ্যাকাউন্ট দিয়ে লগইন করুন।', 401);
  }
  if (!u.emailVerified) {
    throw new HttpLikeError('আপনার Google ইমেইলটি ভেরিফাই করা নেই।', 403);
  }
  return u;
}

async function checkIsAdminUser(u: User): Promise<boolean> {
  if (!u.emailVerified) return false;
  if (isAdminEmail(u.email)) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', u.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

async function getPublicMarketDoc(): Promise<{
  activeMarketId: string;
  marketName: string;
  address: string;
  currencySymbol: string;
  defaultDueDay: number;
  rentReminderStartDay: number;
  updatedAt?: string;
} | null> {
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
      stepLabelBn: v.stepLabelBn ?? defaults.stepLabelBn,
      stepLabelEn: v.stepLabelEn ?? defaults.stepLabelEn,
      headingBn: v.headingBn ?? defaults.headingBn,
      headingEn: v.headingEn ?? defaults.headingEn,
      introBn: v.introBn ?? defaults.introBn,
      introEn: v.introEn ?? defaults.introEn,
      hadithTitleBn: v.hadithTitleBn ?? defaults.hadithTitleBn,
      hadithTitleEn: v.hadithTitleEn ?? defaults.hadithTitleEn,
      agreeQuestionBn: v.agreeQuestionBn ?? defaults.agreeQuestionBn,
      agreeQuestionEn: v.agreeQuestionEn ?? defaults.agreeQuestionEn,
      pendingMessageBn: v.pendingMessageBn ?? defaults.pendingMessageBn,
      pendingMessageEn: v.pendingMessageEn ?? defaults.pendingMessageEn,
      pledgeLinesBn: Array.isArray(v.pledgeLinesBn) ? v.pledgeLinesBn : defaults.pledgeLinesBn,
      pledgeLinesEn: Array.isArray(v.pledgeLinesEn) ? v.pledgeLinesEn : defaults.pledgeLinesEn,
      rulesBn: Array.isArray(v.rulesBn) ? v.rulesBn : defaults.rulesBn,
      rulesEn: Array.isArray(v.rulesEn) ? v.rulesEn : defaults.rulesEn,
    });
  } catch {
    return undefined;
  }
}

async function resolveAdminMarketId(u: User): Promise<string> {
  const pub = await getPublicMarketDoc();
  if (pub?.activeMarketId) {
    try {
      const mSnap = await getDoc(doc(db, 'markets', pub.activeMarketId));
      if (mSnap.exists()) return pub.activeMarketId;
    } catch {
      // Fall through to own UID market
    }
  }
  await ensureAdminMarketInitialized(u);
  return u.uid;
}

async function ensureAdminMarketInitialized(u: User): Promise<string> {
  const marketId = u.uid;
  const marketRef = doc(db, 'markets', marketId);
  const existing = await getDoc(marketRef).catch((err) => mapFirestoreErr(err, OperationType.GET, `markets/${marketId}`));

  if (!existing.exists()) {
    const defaults = {
      ownerId: marketId,
      marketName: DEFAULT_MARKET_NAME,
      address: DEFAULT_ADDRESS,
      ownerName: cleanText(u.displayName, 100) || DEFAULT_OWNER_NAME,
      ownerPhone: '',
      currencySymbol: '৳',
      defaultDueDay: 5,
      rentReminderStartDay: 4,
      bkashNumber: '01796221450',
      nagadNumber: '01796221450',
      autoMonthlyBilling: true,
      receiptSeq: DEFAULT_RECEIPT_SEQ,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(marketRef, defaults);
    } catch (err) {
      mapFirestoreErr(err, OperationType.WRITE, `markets/${marketId}`);
    }
    await syncPublicMarketPointers(marketId, {
      marketName: defaults.marketName,
      address: defaults.address,
      currencySymbol: defaults.currencySymbol,
      defaultDueDay: defaults.defaultDueDay,
      rentReminderStartDay: defaults.rentReminderStartDay,
      bkashNumber: defaults.bkashNumber,
      nagadNumber: defaults.nagadNumber,
    });
    const agPayload = buildPublicAgreementPayload(marketId, cloneDefaultAgreement());
    await setDoc(doc(db, 'markets', marketId, 'config', 'agreement'), {
      ...agPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    await setDoc(doc(db, 'publicConfig', 'agreement'), {
      ...agPayload,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  } else {
    const d = existing.data();
    const pub = await getPublicMarketDoc();
    if (!pub || pub.activeMarketId !== marketId) {
      await syncPublicMarketPointers(marketId, {
        marketName: String(d.marketName || DEFAULT_MARKET_NAME),
        address: String(d.address || DEFAULT_ADDRESS),
        currencySymbol: String(d.currencySymbol || '৳'),
        defaultDueDay: Number(d.defaultDueDay) || 5,
        rentReminderStartDay: Number(d.rentReminderStartDay) || 4,
        bkashNumber: String(d.bkashNumber || ''),
        nagadNumber: String(d.nagadNumber || ''),
      });
    }
    const pubAg = await getPublicAgreementDoc();
    if (!pubAg) {
      const localAgSnap = await getDoc(doc(db, 'markets', marketId, 'config', 'agreement')).catch(() => null);
      const agData = localAgSnap?.exists()
        ? buildPublicAgreementPayload(marketId, localAgSnap.data() as unknown as ApplicationAgreement)
        : buildPublicAgreementPayload(marketId, cloneDefaultAgreement());
      await setDoc(doc(db, 'publicConfig', 'agreement'), {
        ...agData,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }
  return marketId;
}

async function syncPublicMarketPointers(
  marketId: string,
  fields: {
    marketName: string;
    address: string;
    currencySymbol: string;
    defaultDueDay: number;
    rentReminderStartDay: number;
    bkashNumber: string;
    nagadNumber: string;
  },
): Promise<void> {
  await setDoc(doc(db, 'publicConfig', 'market'), {
    activeMarketId: marketId,
    marketName: cleanText(fields.marketName || DEFAULT_MARKET_NAME, 120) || DEFAULT_MARKET_NAME,
    address: cleanText(fields.address, 200),
    currencySymbol: cleanText(fields.currencySymbol || '৳', 8) || '৳',
    defaultDueDay: Math.min(31, Math.max(1, Math.round(fields.defaultDueDay || 5))),
    rentReminderStartDay: Math.min(31, Math.max(1, Math.round(fields.rentReminderStartDay || 4))),
    updatedAt: serverTimestamp(),
  }).catch((err) => {
    console.warn('Could not sync publicConfig/market:', err);
  });

  await setDoc(doc(db, 'markets', marketId, 'paymentConfig', 'info'), {
    ownerId: marketId,
    bkashNumber: cleanText(fields.bkashNumber, 24),
    nagadNumber: cleanText(fields.nagadNumber, 24),
    updatedAt: serverTimestamp(),
  }).catch((err) => {
    console.warn('Could not sync paymentConfig/info:', err);
  });
}

async function getMemberRecord(
  marketId: string,
  uid: string,
): Promise<{ tenantId: string; shopId: string; isActive: boolean; email: string } | null> {
  try {
    const snap = await getDoc(doc(db, 'markets', marketId, 'tenantMembers', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      tenantId: String(d.tenantId || ''),
      shopId: String(d.shopId || ''),
      isActive: d.isActive === true,
      email: String(d.email || ''),
    };
  } catch {
    return null;
  }
}

async function loadMediaDataUrl(marketId: string, mediaId: string): Promise<{ dataUrl: string; updatedAtStr?: string }> {
  try {
    const snap = await getDoc(doc(db, 'markets', marketId, 'media', mediaId));
    if (!snap.exists()) return { dataUrl: '' };
    const d = snap.data();
    return {
      dataUrl: typeof d.dataUrl === 'string' ? d.dataUrl : '',
      updatedAtStr: typeof d.updatedAtStr === 'string' ? d.updatedAtStr : undefined,
    };
  } catch {
    return { dataUrl: '' };
  }
}

async function loadEmailPrefsDoc(marketId: string, uid: string): Promise<EmailNotificationPrefs> {
  try {
    const snap = await getDoc(doc(db, 'markets', marketId, 'emailPrefs', uid));
    if (!snap.exists()) return normalizeEmailPrefs(undefined);
    const d = snap.data();
    return normalizeEmailPrefs({
      email: d.email,
      enabled: d.enabled,
      mode: d.mode,
      selected: d.selected,
    });
  } catch {
    return normalizeEmailPrefs(undefined);
  }
}

async function nextFirestoreReceiptNo(marketId: string): Promise<string> {
  const ref = doc(db, 'markets', marketId);
  try {
    const seq = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists() && typeof snap.data().receiptSeq === 'number'
        ? (snap.data().receiptSeq as number)
        : DEFAULT_RECEIPT_SEQ;
      tx.update(ref, { receiptSeq: current + 1, updatedAt: serverTimestamp() });
      return current;
    });
    return `BK-${seq}`;
  } catch {
    return `BK-${DEFAULT_RECEIPT_SEQ + (Date.now() % 10000)}`;
  }
}

export async function resolveFirebaseAuthStatus(): Promise<OfflineAuthStatus> {
  const pubMarket = await getPublicMarketDoc();
  const pubAgreement = await getPublicAgreementDoc();
  const u = auth.currentUser;

  let user: SafeUser | null = null;
  if (u && u.emailVerified) {
    const admin = await checkIsAdminUser(u);
    if (admin) {
      const marketId = pubMarket?.activeMarketId || u.uid;
      let marketName = pubMarket?.marketName || DEFAULT_MARKET_NAME;
      let ownerName = u.displayName || DEFAULT_OWNER_NAME;
      let ownerPhone = '';
      try {
        const mSnap = await getDoc(doc(db, 'markets', marketId));
        if (mSnap.exists()) {
          const md = mSnap.data();
          marketName = String(md.marketName || marketName);
          ownerName = String(md.ownerName || ownerName);
          ownerPhone = String(md.ownerPhone || '');
        }
      } catch {
        // Use fallback public metadata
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
    } else if (pubMarket?.activeMarketId) {
      const member = await getMemberRecord(pubMarket.activeMarketId, u.uid);
      if (member?.isActive && member.tenantId) {
        try {
          const tSnap = await getDoc(doc(db, 'markets', pubMarket.activeMarketId, 'tenants', member.tenantId));
          if (tSnap.exists() && tSnap.data().isActive !== false) {
            const td = tSnap.data();
            user = {
              id: member.tenantId,
              role: 'tenant',
              name: String(td.name || u.displayName || 'দোকানদার'),
              phone: String(td.phone || ''),
              email: u.email || undefined,
              authUid: u.uid,
              tenantId: member.tenantId,
              shopId: td.shopId ? String(td.shopId) : undefined,
              marketName: pubMarket.marketName,
            };
          }
        } catch {
          // Tenant doc inaccessible
        }
      }
    }
  }

  return {
    setupRequired: false,
    marketName: pubMarket?.marketName || DEFAULT_MARKET_NAME,
    address: pubMarket?.address || DEFAULT_ADDRESS,
    applicationAgreement: pubAgreement,
    settingsUpdatedAt: pubMarket?.updatedAt,
    user,
  };
}

export async function signInWithGoogleForApp(roleHint?: 'admin' | 'tenant'): Promise<FirebaseLoginResult> {
  let u: User;
  try {
    const res = await signInWithPopup(auth, googleProvider);
    u = res.user;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new HttpLikeError('Google লগইন বাতিল করা হয়েছে। আবার চেষ্টা করুন।', 400);
    }
    if (code === 'auth/unauthorized-domain') {
      throw new HttpLikeError(
        'এই ডোমেইনটি Firebase Console-এ Authorized Domains তালিকায় যুক্ত নেই। অনুগ্রহ করে যোগ করে আবার চেষ্টা করুন।',
        403,
      );
    }
    throw new HttpLikeError('Google দিয়ে লগইন করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।', 500);
  }

  if (!u.emailVerified) {
    throw new HttpLikeError('আপনার Google ইমেইলটি ভেরিফাই করা নেই।', 403);
  }

  const admin = await checkIsAdminUser(u);
  if (admin) {
    if (roleHint === 'tenant') {
      // Allow admin to sign into admin panel cleanly even if tenant tab was selected
    }
    const marketId = await ensureAdminMarketInitialized(u);
    const mSnap = await getDoc(doc(db, 'markets', marketId));
    const md = mSnap.exists() ? mSnap.data() : {};
    return {
      kind: 'authenticated',
      user: {
        id: u.uid,
        role: 'admin',
        name: String(md.ownerName || u.displayName || DEFAULT_OWNER_NAME),
        phone: String(md.ownerPhone || ''),
        email: u.email || undefined,
        authUid: u.uid,
        marketName: String(md.marketName || DEFAULT_MARKET_NAME),
      },
    };
  }

  if (roleHint === 'admin') {
    await signOut(auth).catch(() => {});
    throw new HttpLikeError('এই Google অ্যাকাউন্টটি অ্যাডমিন হিসেবে অনুমোদিত নয়। অ্যাডমিন ইমেইল দিয়ে লগইন করুন অথবা "দোকানদার (ভাড়াটিয়া)" ট্যাব নির্বাচন করুন।', 403);
  }

  const pub = await getPublicMarketDoc();
  if (!pub?.activeMarketId) {
    throw new HttpLikeError('মার্কেট এখনো সেটআপ হয়নি। অনুগ্রহ করে অ্যাডমিনকে একবার Google দিয়ে লগইন করতে বলুন।', 404);
  }

  const member = await getMemberRecord(pub.activeMarketId, u.uid);
  if (member?.isActive && member.tenantId) {
    const tSnap = await getDoc(doc(db, 'markets', pub.activeMarketId, 'tenants', member.tenantId));
    if (tSnap.exists() && tSnap.data().isActive !== false) {
      const td = tSnap.data();
      return {
        kind: 'authenticated',
        user: {
          id: member.tenantId,
          role: 'tenant',
          name: String(td.name || u.displayName || 'দোকানদার'),
          phone: String(td.phone || ''),
          email: u.email || undefined,
          authUid: u.uid,
          tenantId: member.tenantId,
          shopId: td.shopId ? String(td.shopId) : undefined,
          marketName: pub.marketName,
        },
      };
    }
  }

  // Check existing application
  try {
    const appSnap = await getDoc(doc(db, 'markets', pub.activeMarketId, 'applications', u.uid));
    if (appSnap.exists()) {
      const ad = appSnap.data();
      if (ad.status === 'pending') {
        const ag = await getPublicAgreementDoc();
        return {
          kind: 'pending_application',
          email: u.email || '',
          message:
            ag?.pendingMessageBn ||
            'আপনার আবেদন ও চুক্তিনামা এখনো অনুমোদনের অপেক্ষায় আছে। অ্যাডমিন অনুমোদন করলে এই Google অ্যাকাউন্ট দিয়ে ঢুকতে পারবেন।',
        };
      }
      if (ad.status === 'rejected') {
        return {
          kind: 'rejected_application',
          email: u.email || '',
          message: 'আপনার আগের আবেদনটি বাতিল করা হয়েছিল। আপনি আবার নতুন করে আবেদন জমা দিতে পারেন।',
        };
      }
    }
  } catch {
    // No application yet
  }

  // Check if admin pre-linked this Google email on a tenant doc
  let preLinkedShopkeeper = false;
  const emailLower = normalizeEmail(u.email);
  if (emailLower) {
    try {
      const tq = query(
        collection(db, 'markets', pub.activeMarketId, 'tenants'),
        where('googleEmail', '==', emailLower),
        limit(1),
      );
      const tSnap = await getDocs(tq);
      preLinkedShopkeeper = !tSnap.empty;
    } catch {
      preLinkedShopkeeper = false;
    }
  }

  return {
    kind: 'needs_application',
    email: u.email || '',
    displayName: u.displayName || '',
    preLinkedShopkeeper,
  };
}

function mapShopDoc(id: string, v: Record<string, unknown>): Shop {
  return {
    id,
    code: String(v.code || id),
    name: String(v.name || ''),
    floor: String(v.floor || 'নিচ তলা'),
    areaSqFt: Number(v.areaSqFt) || 0,
    monthlyRent: Number(v.monthlyRent) || 0,
    defaultServiceCharge: Number(v.defaultServiceCharge) || 0,
    status: v.status === 'occupied' ? 'occupied' : 'vacant',
    tenantId: v.tenantId ? String(v.tenantId) : null,
    tenantAuthUid: v.tenantAuthUid ? String(v.tenantAuthUid) : '',
    createdAt: String(v.createdAtStr || ''),
  };
}

function mapTenantDoc(id: string, v: Record<string, unknown>): Tenant {
  return {
    id,
    name: String(v.name || ''),
    businessName: String(v.businessName || ''),
    phone: String(v.phone || ''),
    nid: String(v.nid || ''),
    address: String(v.address || ''),
    shopId: v.shopId ? String(v.shopId) : null,
    authUid: v.authUid ? String(v.authUid) : '',
    googleEmail: v.googleEmail ? String(v.googleEmail) : '',
    advancePaid: Number(v.advancePaid) || 0,
    moveInDate: String(v.moveInDate || ''),
    hasPassword: Boolean(v.hasPassword),
    isActive: v.isActive !== false,
    approvalStatus:
      v.approvalStatus === 'pending' || v.approvalStatus === 'rejected' ? v.approvalStatus : 'approved',
    agreedToTerms: Boolean(v.agreedToTerms),
    agreedAt: v.agreedAt ? String(v.agreedAt) : undefined,
    reviewedAt: v.reviewedAt ? String(v.reviewedAt) : undefined,
    profileUpdatedAt: v.profileUpdatedAt ? String(v.profileUpdatedAt) : undefined,
    avatarUpdatedAt: v.avatarUpdatedAt ? String(v.avatarUpdatedAt) : undefined,
    emailPrefsUpdatedAt: v.emailPrefsUpdatedAt ? String(v.emailPrefsUpdatedAt) : undefined,
    createdAt: String(v.createdAtStr || ''),
  };
}

function mapInvoiceDoc(id: string, v: Record<string, unknown>): Invoice {
  return {
    id,
    shopId: String(v.shopId || ''),
    tenantId: String(v.tenantId || ''),
    tenantAuthUid: v.tenantAuthUid ? String(v.tenantAuthUid) : '',
    month: String(v.month || ''),
    baseRent: Number(v.baseRent) || 0,
    electricityBill: Number(v.electricityBill) || 0,
    waterBill: Number(v.waterBill) || 0,
    serviceCharge: Number(v.serviceCharge) || 0,
    otherCharge: Number(v.otherCharge) || 0,
    previousDue: Number(v.previousDue) || 0,
    note: String(v.note || ''),
    dueDate: String(v.dueDate || ''),
    createdAt: String(v.createdAtStr || ''),
  };
}

function mapPaymentDoc(id: string, v: Record<string, unknown>): Payment {
  return {
    id,
    receiptNo: String(v.receiptNo || ''),
    invoiceId: String(v.invoiceId || ''),
    shopId: String(v.shopId || ''),
    tenantId: String(v.tenantId || ''),
    tenantAuthUid: v.tenantAuthUid ? String(v.tenantAuthUid) : '',
    month: String(v.month || ''),
    amount: Number(v.amount) || 0,
    method: ALLOWED_METHODS.includes(v.method as PaymentMethod) ? (v.method as PaymentMethod) : 'cash',
    transactionId: String(v.transactionId || ''),
    note: String(v.note || ''),
    status: v.status === 'pending' || v.status === 'rejected' ? v.status : 'approved',
    submittedBy: v.submittedBy === 'tenant' ? 'tenant' : 'admin',
    paidAt: String(v.paidAt || ''),
    reviewedAt: v.reviewedAt ? String(v.reviewedAt) : undefined,
    reviewedBy: v.reviewedBy ? String(v.reviewedBy) : undefined,
    rejectReason: v.rejectReason ? String(v.rejectReason) : undefined,
  };
}

function mapNoticeDoc(id: string, v: Record<string, unknown>): Notice {
  return {
    id,
    title: String(v.title || ''),
    body: String(v.body || ''),
    priority: v.priority === 'urgent' ? 'urgent' : 'normal',
    createdAt: String(v.createdAtStr || ''),
    createdBy: String(v.createdBy || ''),
  };
}

function mapComplaintDoc(id: string, v: Record<string, unknown>): Complaint {
  return {
    id,
    shopId: String(v.shopId || ''),
    tenantId: String(v.tenantId || ''),
    tenantAuthUid: v.tenantAuthUid ? String(v.tenantAuthUid) : '',
    subject: String(v.subject || ''),
    description: String(v.description || ''),
    status: v.status === 'in_progress' || v.status === 'resolved' ? v.status : 'open',
    adminReply: String(v.adminReply || ''),
    createdAt: String(v.createdAtStr || ''),
    updatedAt: String(v.updatedAtStr || ''),
  };
}

async function fetchReverseGeocodeClient(lat: number, lng: number): Promise<{ labelBn: string; labelEn: string }> {
  async function fetchLang(lang: 'bn' | 'en') {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat.toFixed(6),
    )}&lon=${encodeURIComponent(lng.toFixed(6))}&zoom=18&addressdetails=1`;
    const res = await fetch(url, {
      headers: { 'Accept-Language': lang },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return '';
    const json = (await res.json()) as {
      address?: Record<string, string | undefined>;
      name?: string;
      display_name?: string;
    };
    const picked = pickNominatimLabel(json.address);
    if (picked) return picked;
    if (typeof json.name === 'string' && json.name.trim()) return json.name.trim();
    if (typeof json.display_name === 'string') {
      return json.display_name
        .split(',')
        .slice(0, 2)
        .map((s) => cleanLocationCity(s))
        .filter(Boolean)
        .join(', ');
    }
    return '';
  }

  const labelBn = await fetchLang('bn').catch(() => '');
  const labelEn = labelBn
    ? await fetchLang('en').catch(() => labelBn)
    : await fetchLang('en').catch(() => '');
  if (!labelBn && !labelEn) {
    throw new HttpLikeError('এলাকার নাম পাওয়া যায়নি।', 404);
  }
  return { labelBn: labelBn || labelEn, labelEn: labelEn || labelBn };
}

async function backfillTenantAuthUid(
  marketId: string,
  tenantId: string,
  authUid: string,
): Promise<void> {
  if (!tenantId || !authUid) return;
  const cols = ['invoices', 'payments', 'complaints'] as const;
  const updates: Array<{ col: (typeof cols)[number]; id: string }> = [];
  for (const col of cols) {
    try {
      const snap = await getDocs(
        query(
          collection(db, 'markets', marketId, col),
          where('tenantId', '==', tenantId),
          limit(MAX_DOCS),
        ),
      );
      for (const d of snap.docs) {
        if (d.data().tenantAuthUid !== authUid) {
          updates.push({ col, id: d.id });
        }
      }
    } catch {
      // Ignore backfill failure
    }
  }
  for (let i = 0; i < updates.length; i += MAX_BATCH) {
    const batch = writeBatch(db);
    for (const u of updates.slice(i, i + MAX_BATCH)) {
      batch.update(doc(db, 'markets', marketId, u.col, u.id), {
        tenantAuthUid: authUid,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit().catch(() => {});
  }
}

async function loadAdminDashboard(): Promise<AdminDashboardPayload> {
  const u = requireVerifiedUser();
  if (!(await checkIsAdminUser(u))) {
    throw new HttpLikeError('এই কাজটি শুধুমাত্র অ্যাডমিন করতে পারবেন।', 403);
  }
  const marketId = await resolveAdminMarketId(u);

  const [marketSnap, shopsSnap, tenantsSnap, appsSnap, invoicesSnap, paymentsSnap, noticesSnap, complaintsSnap, agDoc, ownerAv, bkashQr, nagadQr, adminEmailPrefs] =
    await Promise.all([
      getDoc(doc(db, 'markets', marketId)),
      getDocs(query(collection(db, 'markets', marketId, 'shops'), where('ownerId', '==', marketId), limit(MAX_DOCS))),
      getDocs(query(collection(db, 'markets', marketId, 'tenants'), where('ownerId', '==', marketId), limit(MAX_DOCS))),
      getDocs(query(collection(db, 'markets', marketId, 'applications'), where('ownerId', '==', marketId), limit(MAX_DOCS))),
      getDocs(query(collection(db, 'markets', marketId, 'invoices'), where('ownerId', '==', marketId), limit(MAX_DOCS))),
      getDocs(query(collection(db, 'markets', marketId, 'payments'), where('ownerId', '==', marketId), limit(MAX_DOCS))),
      getDocs(query(collection(db, 'markets', marketId, 'notices'), where('ownerId', '==', marketId), limit(MAX_DOCS))),
      getDocs(query(collection(db, 'markets', marketId, 'complaints'), where('ownerId', '==', marketId), limit(MAX_DOCS))),
      getPublicAgreementDoc(),
      loadMediaDataUrl(marketId, 'ownerAvatar'),
      loadMediaDataUrl(marketId, 'bkashQr'),
      loadMediaDataUrl(marketId, 'nagadQr'),
      loadEmailPrefsDoc(marketId, u.uid),
    ]);

  const md = marketSnap.exists() ? marketSnap.data() : {};
  const settings: MarketSettings = {
    marketName: String(md.marketName || DEFAULT_MARKET_NAME),
    address: String(md.address || DEFAULT_ADDRESS),
    ownerName: String(md.ownerName || u.displayName || DEFAULT_OWNER_NAME),
    ownerPhone: String(md.ownerPhone || ''),
    ownerAvatar: ownerAv.dataUrl || '/owner-avatar.jpg',
    ownerAvatarUpdatedAt: md.ownerAvatarUpdatedAt ? String(md.ownerAvatarUpdatedAt) : ownerAv.updatedAtStr,
    currencySymbol: String(md.currencySymbol || '৳'),
    defaultDueDay: Number(md.defaultDueDay) || 5,
    rentReminderStartDay: Number(md.rentReminderStartDay) || 4,
    bkashNumber: String(md.bkashNumber || ''),
    nagadNumber: String(md.nagadNumber || ''),
    bkashQr: bkashQr.dataUrl || '',
    nagadQr: nagadQr.dataUrl || '',
    applicationAgreement: agDoc ?? cloneDefaultAgreement(),
    autoMonthlyBilling: md.autoMonthlyBilling !== false,
    lastAutoBillingMonth: md.lastAutoBillingMonth ? String(md.lastAutoBillingMonth) : undefined,
    lastAutoBillingAt: md.lastAutoBillingAt ? String(md.lastAutoBillingAt) : undefined,
    lastAutoBillingCreated:
      typeof md.lastAutoBillingCreated === 'number' ? md.lastAutoBillingCreated : undefined,
    updatedAt: md.updatedAt ? tsToIso(md.updatedAt) : undefined,
    agreementUpdatedAt: md.agreementUpdatedAt ? String(md.agreementUpdatedAt) : undefined,
  };

  const shops = shopsSnap.docs.map((d) => mapShopDoc(d.id, d.data()));
  const baseTenants = tenantsSnap.docs.map((d) => mapTenantDoc(d.id, d.data()));
  const linkedUids = new Set(baseTenants.map((t) => t.authUid).filter(Boolean));
  const pendingApps: Tenant[] = appsSnap.docs
    .filter((d) => d.data().status === 'pending' && !linkedUids.has(d.id))
    .map((d) => {
      const a = d.data();
      return {
        id: `${APP_ID_PREFIX}${d.id}`,
        name: String(a.name || ''),
        businessName: String(a.businessName || ''),
        phone: String(a.phone || ''),
        nid: String(a.nid || ''),
        address: String(a.address || ''),
        shopId: null,
        authUid: d.id,
        googleEmail: String(a.email || ''),
        advancePaid: 0,
        moveInDate: String(a.createdAtStr || getBangladeshTodayIso()),
        hasPassword: false,
        isActive: false,
        approvalStatus: 'pending',
        agreedToTerms: Boolean(a.agreedToTerms),
        agreedAt: String(a.agreedAt || a.createdAtStr || ''),
        createdAt: String(a.createdAtStr || getBangladeshTodayIso()),
      };
    });

  const tenants = [...baseTenants, ...pendingApps];
  const invoices = invoicesSnap.docs.map((d) => mapInvoiceDoc(d.id, d.data()));
  const payments = paymentsSnap.docs.map((d) => mapPaymentDoc(d.id, d.data()));
  const notices = noticesSnap.docs
    .map((d) => mapNoticeDoc(d.id, d.data()))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const complaints = complaintsSnap.docs
    .map((d) => mapComplaintDoc(d.id, d.data()))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  // Auto-generate current Bangladesh month bills if enabled
  if (settings.autoMonthlyBilling !== false) {
    const targetMonth = getBangladeshMonthKey();
    const occupiedCount = shops.filter((s) => s.status === 'occupied' && Boolean(s.tenantId)).length;
    if (occupiedCount > 0 && settings.lastAutoBillingMonth !== targetMonth) {
      const plan = planMonthlyInvoices({
        shops,
        invoices,
        payments,
        targetMonth,
        defaultDueDay: settings.defaultDueDay || 5,
        todayIso: getBangladeshTodayIso(),
        makeId: () => makeEntityId('inv'),
      });
      const tenantById = new Map(baseTenants.map((t) => [t.id, t]));
      if (plan.created.length > 0) {
        const batch = writeBatch(db);
        for (const inv of plan.created) {
          const authUid = tenantById.get(inv.tenantId)?.authUid || '';
          batch.set(doc(db, 'markets', marketId, 'invoices', inv.id), {
            ownerId: marketId,
            shopId: inv.shopId,
            tenantId: inv.tenantId,
            tenantAuthUid: authUid,
            month: inv.month,
            baseRent: inv.baseRent,
            electricityBill: inv.electricityBill,
            waterBill: inv.waterBill,
            serviceCharge: inv.serviceCharge,
            otherCharge: inv.otherCharge,
            previousDue: inv.previousDue,
            note: cleanText(inv.note, 300),
            dueDate: inv.dueDate,
            createdAtStr: inv.createdAt,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        const nowIso = new Date().toISOString();
        batch.update(doc(db, 'markets', marketId), {
          lastAutoBillingMonth: targetMonth,
          lastAutoBillingAt: nowIso,
          lastAutoBillingCreated: plan.created.length,
          updatedAt: serverTimestamp(),
        });
        await batch.commit().catch(() => {});
        invoices.push(...plan.created);
        settings.lastAutoBillingMonth = targetMonth;
        settings.lastAutoBillingAt = nowIso;
        settings.lastAutoBillingCreated = plan.created.length;
      } else {
        const nowIso = new Date().toISOString();
        await updateDoc(doc(db, 'markets', marketId), {
          lastAutoBillingMonth: targetMonth,
          lastAutoBillingAt: nowIso,
          lastAutoBillingCreated: 0,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }
  }

  return {
    settings,
    shops,
    tenants,
    invoices,
    payments,
    notices,
    complaints,
    adminEmailPrefs,
  };
}

async function loadTenantDashboard(): Promise<TenantDashboardPayload> {
  const u = requireVerifiedUser();
  const pub = await getPublicMarketDoc();
  if (!pub?.activeMarketId) {
    throw new HttpLikeError('মার্কেট পাওয়া যায়নি।', 404);
  }
  const marketId = pub.activeMarketId;
  const member = await getMemberRecord(marketId, u.uid);
  if (!member?.isActive || !member.tenantId) {
    throw new HttpLikeError('দোকানদারের অ্যাকাউন্টটি সক্রিয় নয়।', 403);
  }

  const [tenantSnap, shopsSnap, invoicesSnap, paymentsSnap, noticesSnap, complaintsSnap, payCfgSnap, agDoc, bkashQr, nagadQr, ownerAv, tenantAv, emailPrefs] =
    await Promise.all([
      getDoc(doc(db, 'markets', marketId, 'tenants', member.tenantId)),
      getDocs(query(collection(db, 'markets', marketId, 'shops'), where('tenantAuthUid', '==', u.uid), limit(5))),
      getDocs(query(collection(db, 'markets', marketId, 'invoices'), where('tenantAuthUid', '==', u.uid), limit(MAX_DOCS))),
      getDocs(query(collection(db, 'markets', marketId, 'payments'), where('tenantAuthUid', '==', u.uid), limit(MAX_DOCS))),
      getDocs(query(collection(db, 'markets', marketId, 'notices'), where('ownerId', '==', marketId), limit(100))),
      getDocs(query(collection(db, 'markets', marketId, 'complaints'), where('tenantAuthUid', '==', u.uid), limit(MAX_DOCS))),
      getDoc(doc(db, 'markets', marketId, 'paymentConfig', 'info')).catch(() => null),
      getPublicAgreementDoc(),
      loadMediaDataUrl(marketId, 'bkashQr'),
      loadMediaDataUrl(marketId, 'nagadQr'),
      loadMediaDataUrl(marketId, 'ownerAvatar'),
      loadMediaDataUrl(marketId, `tenant_${u.uid}`),
      loadEmailPrefsDoc(marketId, u.uid),
    ]);

  if (!tenantSnap.exists() || tenantSnap.data().isActive === false) {
    throw new HttpLikeError('দোকানদারের তথ্য পাওয়া যায়নি বা অ্যাকাউন্ট নিষ্ক্রিয়।', 404);
  }

  const tenant = mapTenantDoc(tenantSnap.id, tenantSnap.data());
  tenant.avatarUrl = tenantAv.dataUrl || '';
  tenant.emailPrefs = emailPrefs;

  const shop = shopsSnap.empty ? null : mapShopDoc(shopsSnap.docs[0].id, shopsSnap.docs[0].data());
  const invoices = invoicesSnap.docs.map((d) => mapInvoiceDoc(d.id, d.data()));
  const payments = paymentsSnap.docs
    .map((d) => mapPaymentDoc(d.id, d.data()))
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const notices = noticesSnap.docs
    .map((d) => mapNoticeDoc(d.id, d.data()))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const complaints = complaintsSnap.docs
    .map((d) => mapComplaintDoc(d.id, d.data()))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const pc = payCfgSnap?.exists() ? payCfgSnap.data() : {};
  const settings: MarketSettings = {
    marketName: pub.marketName,
    address: pub.address,
    ownerName: DEFAULT_OWNER_NAME,
    ownerPhone: '',
    ownerAvatar: ownerAv.dataUrl || '/owner-avatar.jpg',
    currencySymbol: pub.currencySymbol,
    defaultDueDay: pub.defaultDueDay,
    rentReminderStartDay: pub.rentReminderStartDay,
    bkashNumber: String(pc.bkashNumber || ''),
    nagadNumber: String(pc.nagadNumber || ''),
    bkashQr: bkashQr.dataUrl || '',
    nagadQr: nagadQr.dataUrl || '',
    applicationAgreement: agDoc ?? cloneDefaultAgreement(),
    autoMonthlyBilling: true,
  };

  return {
    settings,
    tenant,
    shop,
    invoices,
    payments,
    notices,
    complaints,
  };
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
    // Public health & download info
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

    // Reverse geocoding directly via Nominatim HTTPS
    if (pathname === '/api/location/reverse' && method === 'GET') {
      const lat = Number(params.get('lat'));
      const lng = Number(params.get('lng'));
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        throw new HttpLikeError('সঠিক লোকেশন কো-অর্ডিনেট দিন।', 400);
      }
      return (await fetchReverseGeocodeClient(lat, lng)) as T;
    }

    // Auth status
    if (pathname === '/api/auth/status' && method === 'GET') {
      return (await resolveFirebaseAuthStatus()) as T;
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      await signOut(auth).catch(() => {});
      return { ok: true } as T;
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      throw new HttpLikeError(
        'অনলাইনে (Vercel) ঢুকতে উপরের "Google দিয়ে লগইন করুন" বাটন ব্যবহার করুন।',
        400,
      );
    }

    if (pathname === '/api/auth/change-password' && method === 'POST') {
      throw new HttpLikeError(
        'আপনি Google অ্যাকাউন্ট দিয়ে লগইন করেছেন — পাসওয়ার্ড পরিবর্তন Google অ্যাকাউন্ট থেকেই পরিচালিত হয়।',
        400,
      );
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const status = await resolveFirebaseAuthStatus();
      if (!status.user) {
        throw new HttpLikeError('অনুগ্রহ করে প্রথমে লগইন করুন।', 401);
      }
      return { user: status.user } as T;
    }

    // Tenant self-registration (Google-verified)
    if (pathname === '/api/auth/register-tenant' && method === 'POST') {
      const u = requireVerifiedUser();
      const pub = await getPublicMarketDoc();
      if (!pub?.activeMarketId) {
        throw new HttpLikeError('মার্কেট এখনো প্রস্তুত নয়। অ্যাডমিনকে প্রথমে লগইন করতে বলুন।', 404);
      }
      const marketId = pub.activeMarketId;
      const name = cleanText(body.name, 120);
      const businessName = cleanText(body.businessName, 120);
      const address = cleanText(body.address, 200);
      const phone = normalizePhone(cleanText(body.phone, 24));
      const agreedToTerms = body.agreedToTerms === true;

      if (!agreedToTerms) {
        throw new HttpLikeError('আবেদন জমা দিতে প্রথমে নির্দেশনা ও চুক্তিনামায় "হ্যাঁ" টিক দিয়ে সম্মতি দিন।', 400);
      }
      if (!name) {
        throw new HttpLikeError('আপনার নাম লিখুন।', 400);
      }
      if (!isValidBangladeshiPhone(phone)) {
        throw new HttpLikeError('সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন (যেমন: 017XXXXXXXX)।', 400);
      }
      const today = getBangladeshTodayIso();
      const appRef = doc(db, 'markets', marketId, 'applications', u.uid);
      const existingSnap = await getDoc(appRef).catch(() => null);
      if (existingSnap?.exists()) {
        const st = existingSnap.data().status;
        if (st === 'pending') {
          throw new HttpLikeError('এই Google অ্যাকাউন্ট দিয়ে আগেই আবেদন করা হয়েছে—অ্যাডমিন অনুমোদনের অপেক্ষায় আছে।', 409);
        }
        if (st === 'approved') {
          throw new HttpLikeError('আপনার আবেদন আগেই অনুমোদিত হয়েছে। লগইন করুন।', 409);
        }
        await updateDoc(appRef, {
          name,
          businessName,
          phone,
          address: address || pub.address || '',
          agreedToTerms: true,
          agreedAt: today,
          status: 'pending',
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(appRef, {
          ownerId: marketId,
          applicantUid: u.uid,
          email: normalizeEmail(u.email),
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
      }
      const ag = await getPublicAgreementDoc();
      return {
        pendingApproval: true,
        message:
          ag?.pendingMessageBn ||
          'আপনার আবেদন ও চুক্তিনামা বাজার কর্তৃপক্ষের কাছে পাঠানো হয়েছে। অ্যাডমিন অনুমোদন করলে এই Google অ্যাকাউন্ট দিয়ে ঢুকতে পারবেন।',
      } as T;
    }

    // Profile avatar
    if (pathname === '/api/profile/avatar' && method === 'POST') {
      const u = requireVerifiedUser();
      const raw = typeof body.avatarData === 'string' ? body.avatarData.trim() : '';
      if (!isValidMediaDataUrl(raw, 200_000)) {
        throw new HttpLikeError('সঠিক JPG, PNG অথবা WebP ছবি নির্বাচন করুন (সর্বোচ্চ ২০০ কেবি)।', 400);
      }
      const admin = await checkIsAdminUser(u);
      const nowIso = new Date().toISOString();
      if (admin) {
        const marketId = await resolveAdminMarketId(u);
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
      const pub = await getPublicMarketDoc();
      if (!pub?.activeMarketId) throw new HttpLikeError('মার্কেট পাওয়া যায়নি।', 404);
      const member = await getMemberRecord(pub.activeMarketId, u.uid);
      if (!member?.isActive) throw new HttpLikeError('অনুমোদিত নয়।', 403);
      await setDoc(doc(db, 'markets', pub.activeMarketId, 'media', `tenant_${u.uid}`), {
        ownerId: pub.activeMarketId,
        kind: 'tenantAvatar',
        tenantAuthUid: u.uid,
        dataUrl: raw,
        updatedAtStr: nowIso,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'markets', pub.activeMarketId, 'tenants', member.tenantId), {
        avatarUpdatedAt: nowIso,
        updatedAt: serverTimestamp(),
      });
      return { ok: true, avatarUrl: raw, updatedAt: nowIso } as T;
    }

    // Profile email prefs
    if (pathname === '/api/profile/email-prefs' && method === 'GET') {
      const u = requireVerifiedUser();
      const admin = await checkIsAdminUser(u);
      const pub = await getPublicMarketDoc();
      const marketId = admin ? await resolveAdminMarketId(u) : pub?.activeMarketId || '';
      if (!marketId) throw new HttpLikeError('মার্কেট পাওয়া যায়নি।', 404);
      const prefs = await loadEmailPrefsDoc(marketId, u.uid);
      return { prefs } as T;
    }
    if (pathname === '/api/profile/email-prefs' && method === 'PUT') {
      const u = requireVerifiedUser();
      const rawEmail = normalizeEmailString(body.email);
      const rawEnabled = Boolean(body.enabled);
      if (rawEmail && !isValidEmailAddress(rawEmail)) {
        throw new HttpLikeError('সঠিক ইমেইল ঠিকানা লিখুন (যেমন: name@gmail.com)।', 400);
      }
      if (rawEnabled && !isValidEmailAddress(rawEmail)) {
        throw new HttpLikeError('ইমেইল নোটিফিকেশন চালু করতে আগে একটি সঠিক ইমেইল ঠিকানা দিন।', 400);
      }
      const admin = await checkIsAdminUser(u);
      const pub = await getPublicMarketDoc();
      const marketId = admin ? await resolveAdminMarketId(u) : pub?.activeMarketId || '';
      if (!marketId) throw new HttpLikeError('মার্কেট পাওয়া যায়নি।', 404);
      const prefs = normalizeEmailPrefs({
        email: rawEmail,
        enabled: rawEnabled,
        mode: body.mode,
        selected: sanitizeEmailCategories(body.selected),
      });
      const nowIso = new Date().toISOString();
      await setDoc(doc(db, 'markets', marketId, 'emailPrefs', u.uid), {
        ownerId: marketId,
        authUid: u.uid,
        email: prefs.email,
        enabled: prefs.enabled,
        mode: prefs.mode,
        selected: prefs.selected,
        updatedAtStr: nowIso,
        updatedAt: serverTimestamp(),
      });
      if (!admin) {
        const member = await getMemberRecord(marketId, u.uid);
        if (member?.tenantId) {
          await updateDoc(doc(db, 'markets', marketId, 'tenants', member.tenantId), {
            emailPrefsUpdatedAt: nowIso,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
      return { ok: true, prefs, updatedAt: nowIso } as T;
    }

    // ======================
    // ADMIN ROUTES
    // ======================
    if (pathname === '/api/admin/dashboard' && method === 'GET') {
      return (await loadAdminDashboard()) as T;
    }

    if (pathname.startsWith('/api/admin/')) {
      const u = requireVerifiedUser();
      if (!(await checkIsAdminUser(u))) {
        throw new HttpLikeError('এই কাজটি শুধুমাত্র অ্যাডমিন করতে পারবেন।', 403);
      }
      const marketId = await resolveAdminMarketId(u);

      if (pathname === '/api/admin/settings' && method === 'PUT') {
        const marketSnap = await getDoc(doc(db, 'markets', marketId));
        const prev = marketSnap.exists() ? marketSnap.data() : {};
        const marketName = cleanText(body.marketName, 120) || String(prev.marketName || DEFAULT_MARKET_NAME);
        const address = cleanText(body.address, 200);
        const ownerName = cleanText(body.ownerName, 100) || String(prev.ownerName || DEFAULT_OWNER_NAME);
        const bkashRaw = cleanText(body.bkashNumber, 24);
        const nagadRaw = cleanText(body.nagadNumber, 24);
        const bkashNumber = bkashRaw ? normalizePhone(bkashRaw) : '';
        const nagadNumber = nagadRaw ? normalizePhone(nagadRaw) : '';
        const defaultDueDay = Math.min(28, Math.max(1, Math.round(Number(body.defaultDueDay) || 5)));
        const rentReminderStartDay =
          body.rentReminderStartDay !== undefined && body.rentReminderStartDay !== ''
            ? Math.min(28, Math.max(1, Math.round(Number(body.rentReminderStartDay) || 4)))
            : Number(prev.rentReminderStartDay) || 4;
        const autoMonthlyBilling =
          typeof body.autoMonthlyBilling === 'boolean'
            ? body.autoMonthlyBilling
            : prev.autoMonthlyBilling !== false;

        await updateDoc(doc(db, 'markets', marketId), {
          marketName,
          address,
          ownerName,
          bkashNumber,
          nagadNumber,
          defaultDueDay,
          rentReminderStartDay,
          autoMonthlyBilling,
          updatedAt: serverTimestamp(),
        });
        await syncPublicMarketPointers(marketId, {
          marketName,
          address,
          currencySymbol: String(prev.currencySymbol || '৳'),
          defaultDueDay,
          rentReminderStartDay,
          bkashNumber,
          nagadNumber,
        });
        const nowIso = new Date().toISOString();
        return {
          settings: {
            marketName,
            address,
            ownerName,
            ownerPhone: String(prev.ownerPhone || ''),
            currencySymbol: String(prev.currencySymbol || '৳'),
            defaultDueDay,
            rentReminderStartDay,
            bkashNumber,
            nagadNumber,
            autoMonthlyBilling,
            updatedAt: nowIso,
          },
        } as T;
      }

      if (pathname === '/api/admin/agreement' && method === 'PUT') {
        const normalized = normalizeApplicationAgreement(body.agreement);
        const agPayload = buildPublicAgreementPayload(marketId, normalized);
        const agRef = doc(db, 'markets', marketId, 'config', 'agreement');
        const agSnap = await getDoc(agRef).catch(() => null);
        if (agSnap?.exists()) {
          await updateDoc(agRef, {
            ...agPayload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(agRef, {
            ...agPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await setDoc(doc(db, 'publicConfig', 'agreement'), {
          ...agPayload,
          updatedAt: serverTimestamp(),
        });
        const nowIso = new Date().toISOString();
        await updateDoc(doc(db, 'markets', marketId), {
          agreementUpdatedAt: nowIso,
          updatedAt: serverTimestamp(),
        });
        return {
          applicationAgreement: normalized,
          settings: { agreementUpdatedAt: nowIso },
        } as T;
      }

      if (pathname === '/api/admin/payment-qr' && method === 'POST') {
        const pm = body.method === 'bkash' ? 'bkash' : body.method === 'nagad' ? 'nagad' : null;
        if (!pm) throw new HttpLikeError('সঠিক মাধ্যম নির্বাচন করুন (বিকাশ বা নগদ)।', 400);
        const raw = typeof body.qrData === 'string' ? body.qrData.trim() : '';
        if (!isValidMediaDataUrl(raw, 300_000)) {
          throw new HttpLikeError('সঠিক JPG, PNG অথবা WebP QR ছবি নির্বাচন করুন (সর্বোচ্চ ৩০০ কেবি)।', 400);
        }
        const mediaId = pm === 'bkash' ? 'bkashQr' : 'nagadQr';
        await setDoc(doc(db, 'markets', marketId, 'media', mediaId), {
          ownerId: marketId,
          kind: mediaId,
          tenantAuthUid: '',
          dataUrl: raw,
          updatedAtStr: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        });
        return { ok: true, method: pm, qrUrl: raw } as T;
      }

      // Shops
      if (pathname === '/api/admin/shops' && method === 'POST') {
        const code = cleanText(body.code, 40);
        const name = cleanText(body.name, 120);
        const floor = cleanText(body.floor, 60) || 'নিচ তলা';
        const areaSqFt = cleanAmount(body.areaSqFt, 100_000);
        const monthlyRent = cleanAmount(body.monthlyRent);
        const defaultServiceCharge = cleanAmount(body.defaultServiceCharge);
        if (!code || !name) throw new HttpLikeError('দোকান নাম্বার ও দোকানের নাম আবশ্যক।', 400);

        const existingShopsSnap = await getDocs(
          query(collection(db, 'markets', marketId, 'shops'), where('ownerId', '==', marketId), limit(MAX_DOCS)),
        );
        if (existingShopsSnap.docs.some((d) => String(d.data().code || '').toLowerCase() === code.toLowerCase())) {
          throw new HttpLikeError('এই দোকান নাম্বারটি আগেই যুক্ত করা হয়েছে।', 409);
        }

        const shopId = makeEntityId('shop');
        const today = getBangladeshTodayIso();
        let createdTenantId: string | null = null;
        let createdTenant: Tenant | null = null;
        const batch = writeBatch(db);

        const tPayload = body.tenant && typeof body.tenant === 'object' ? (body.tenant as Record<string, unknown>) : null;
        if (tPayload && cleanText(tPayload.name, 120)) {
          const tName = cleanText(tPayload.name, 120);
          const tPhone = normalizePhone(cleanText(tPayload.phone, 24));
          if (!isValidBangladeshiPhone(tPhone)) {
            throw new HttpLikeError('দোকানদারের সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন।', 400);
          }
          createdTenantId = makeEntityId('ten');
          const googleEmail = normalizeEmail(tPayload.googleEmail);
          batch.set(doc(db, 'markets', marketId, 'tenants', createdTenantId), {
            ownerId: marketId,
            name: tName,
            businessName: cleanText(tPayload.businessName, 120) || name,
            phone: tPhone,
            nid: cleanText(tPayload.nid, 40),
            address: cleanText(tPayload.address, 200),
            shopId,
            authUid: '',
            googleEmail,
            advancePaid: cleanAmount(tPayload.advancePaid),
            moveInDate: cleanText(tPayload.moveInDate, 32) || today,
            hasPassword: false,
            isActive: true,
            approvalStatus: 'approved',
            agreedToTerms: false,
            createdAtStr: today,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          createdTenant = {
            id: createdTenantId,
            name: tName,
            businessName: cleanText(tPayload.businessName, 120) || name,
            phone: tPhone,
            nid: cleanText(tPayload.nid, 40),
            address: cleanText(tPayload.address, 200),
            shopId,
            authUid: '',
            googleEmail,
            advancePaid: cleanAmount(tPayload.advancePaid),
            moveInDate: cleanText(tPayload.moveInDate, 32) || today,
            hasPassword: false,
            isActive: true,
            approvalStatus: 'approved',
            createdAt: today,
          };
        }

        batch.set(doc(db, 'markets', marketId, 'shops', shopId), {
          ownerId: marketId,
          code,
          name,
          floor,
          areaSqFt,
          monthlyRent,
          defaultServiceCharge,
          status: createdTenantId ? 'occupied' : 'vacant',
          tenantId: createdTenantId || '',
          tenantAuthUid: '',
          createdAtStr: today,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        const shop: Shop = {
          id: shopId,
          code,
          name,
          floor,
          areaSqFt,
          monthlyRent,
          defaultServiceCharge,
          status: createdTenantId ? 'occupied' : 'vacant',
          tenantId: createdTenantId,
          createdAt: today,
        };
        return { shop, tenant: createdTenant } as T;
      }

      if (segments[0] === 'api' && segments[1] === 'admin' && segments[2] === 'shops' && segments.length === 4) {
        const shopId = sanitizeId(segments[3], 'shop');
        const shopRef = doc(db, 'markets', marketId, 'shops', shopId);
        const shopSnap = await getDoc(shopRef);
        if (!shopSnap.exists()) throw new HttpLikeError('দোকানটি পাওয়া যায়নি।', 404);
        const curShop = mapShopDoc(shopSnap.id, shopSnap.data());

        if (method === 'DELETE') {
          const batch = writeBatch(db);
          if (curShop.tenantId) {
            batch.update(doc(db, 'markets', marketId, 'tenants', curShop.tenantId), {
              shopId: '',
              updatedAt: serverTimestamp(),
            });
          }
          batch.delete(shopRef);
          for (const col of ['invoices', 'payments', 'complaints'] as const) {
            const snap = await getDocs(
              query(collection(db, 'markets', marketId, col), where('shopId', '==', shopId), limit(MAX_DOCS)),
            );
            for (const d of snap.docs) batch.delete(d.ref);
          }
          await batch.commit();
          return { ok: true } as T;
        }

        if (method === 'PUT') {
          const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
          const code = cleanText(body.code, 40);
          const name = cleanText(body.name, 120);
          const floor = cleanText(body.floor, 60);
          if (code) updates.code = code;
          if (name) updates.name = name;
          if (floor) updates.floor = floor;
          if (body.areaSqFt !== undefined) updates.areaSqFt = cleanAmount(body.areaSqFt, 100_000);
          if (body.monthlyRent !== undefined) updates.monthlyRent = cleanAmount(body.monthlyRent);
          if (body.defaultServiceCharge !== undefined) {
            updates.defaultServiceCharge = cleanAmount(body.defaultServiceCharge);
          }

          let tenantOut: Tenant | null = null;
          if (body.tenant && typeof body.tenant === 'object') {
            const t = body.tenant as Record<string, unknown>;
            const tName = cleanText(t.name, 120);
            const tPhoneRaw = cleanText(t.phone, 24);
            const tPhone = tPhoneRaw ? normalizePhone(tPhoneRaw) : '';
            if (tPhone && !isValidBangladeshiPhone(tPhone)) {
              throw new HttpLikeError('দোকানদারের সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন।', 400);
            }
            if (curShop.tenantId) {
              const tRef = doc(db, 'markets', marketId, 'tenants', curShop.tenantId);
              const tUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
              if (tName) tUpdates.name = tName;
              if (t.businessName !== undefined) tUpdates.businessName = cleanText(t.businessName, 120);
              if (t.address !== undefined) tUpdates.address = cleanText(t.address, 200);
              if (tPhone) tUpdates.phone = tPhone;
              if (t.advancePaid !== undefined) tUpdates.advancePaid = cleanAmount(t.advancePaid);
              if (t.googleEmail !== undefined) tUpdates.googleEmail = normalizeEmail(t.googleEmail);
              await updateDoc(tRef, tUpdates);
              const fresh = await getDoc(tRef);
              if (fresh.exists()) tenantOut = mapTenantDoc(fresh.id, fresh.data());
            } else if (tName && tPhone) {
              const tenId = makeEntityId('ten');
              const today = getBangladeshTodayIso();
              const googleEmail = normalizeEmail(t.googleEmail);
              await setDoc(doc(db, 'markets', marketId, 'tenants', tenId), {
                ownerId: marketId,
                name: tName,
                businessName: cleanText(t.businessName, 120) || curShop.name,
                phone: tPhone,
                nid: '',
                address: cleanText(t.address, 200),
                shopId,
                authUid: '',
                googleEmail,
                advancePaid: cleanAmount(t.advancePaid),
                moveInDate: today,
                hasPassword: false,
                isActive: true,
                approvalStatus: 'approved',
                agreedToTerms: false,
                createdAtStr: today,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              updates.tenantId = tenId;
              updates.status = 'occupied';
            }
          }
          await updateDoc(shopRef, updates);
          const freshShop = await getDoc(shopRef);
          return {
            shop: mapShopDoc(freshShop.id, freshShop.data()!),
            tenant: tenantOut,
          } as T;
        }
      }

      // Tenants
      if (pathname === '/api/admin/tenants' && method === 'POST') {
        const name = cleanText(body.name, 120);
        const businessName = cleanText(body.businessName, 120);
        const phone = normalizePhone(cleanText(body.phone, 24));
        const shopId = cleanText(body.shopId, 60) || '';
        const googleEmail = normalizeEmail(body.googleEmail);
        if (!name) throw new HttpLikeError('দোকানদারের নাম লিখুন।', 400);
        if (!isValidBangladeshiPhone(phone)) {
          throw new HttpLikeError('সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন।', 400);
        }
        const tenId = makeEntityId('ten');
        const today = getBangladeshTodayIso();
        const batch = writeBatch(db);
        if (shopId) {
          const shopSnap = await getDoc(doc(db, 'markets', marketId, 'shops', shopId));
          if (!shopSnap.exists()) throw new HttpLikeError('নির্বাচিত দোকানটি পাওয়া যায়নি।', 404);
          const prevTid = shopSnap.data().tenantId;
          if (prevTid) {
            batch.update(doc(db, 'markets', marketId, 'tenants', String(prevTid)), {
              shopId: '',
              updatedAt: serverTimestamp(),
            });
          }
          batch.update(shopSnap.ref, {
            tenantId: tenId,
            tenantAuthUid: '',
            status: 'occupied',
            updatedAt: serverTimestamp(),
          });
        }
        batch.set(doc(db, 'markets', marketId, 'tenants', tenId), {
          ownerId: marketId,
          name,
          businessName,
          phone,
          nid: cleanText(body.nid, 40),
          address: cleanText(body.address, 200),
          shopId,
          authUid: '',
          googleEmail,
          advancePaid: cleanAmount(body.advancePaid),
          moveInDate: cleanText(body.moveInDate, 32) || today,
          hasPassword: false,
          isActive: true,
          approvalStatus: 'approved',
          agreedToTerms: false,
          createdAtStr: today,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        return {
          tenant: {
            id: tenId,
            name,
            businessName,
            phone,
            nid: cleanText(body.nid, 40),
            address: cleanText(body.address, 200),
            shopId: shopId || null,
            googleEmail,
            advancePaid: cleanAmount(body.advancePaid),
            moveInDate: cleanText(body.moveInDate, 32) || today,
            hasPassword: false,
            isActive: true,
            approvalStatus: 'approved',
            createdAt: today,
          },
        } as T;
      }

      if (segments[0] === 'api' && segments[1] === 'admin' && segments[2] === 'tenants' && segments.length >= 4) {
        const rawId = segments[3];
        const subAction = segments[4];

        if (subAction === 'reset-password' && method === 'POST') {
          throw new HttpLikeError(
            'অনলাইন (Google) লগইনে আলাদা অ্যাপ পাসওয়ার্ডের প্রয়োজন নেই — দোকানদার নিজের Google অ্যাকাউন্ট দিয়েই ঢুকবেন।',
            400,
          );
        }

        if (subAction === 'application' && method === 'PUT') {
          const name = cleanText(body.name, 120);
          const businessName = cleanText(body.businessName, 120);
          const phone = normalizePhone(cleanText(body.phone, 24));
          const address = cleanText(body.address, 200);
          const nid = cleanText(body.nid, 40);
          if (!name) throw new HttpLikeError('দোকানদারের নাম লিখুন।', 400);
          if (!isValidBangladeshiPhone(phone)) {
            throw new HttpLikeError('সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন।', 400);
          }
          if (rawId.startsWith(APP_ID_PREFIX)) {
            const applicantUid = sanitizeId(rawId.slice(APP_ID_PREFIX.length), 'uid');
            const appRef = doc(db, 'markets', marketId, 'applications', applicantUid);
            await updateDoc(appRef, {
              name,
              businessName,
              phone,
              address,
              nid,
              updatedAt: serverTimestamp(),
            });
            return { ok: true } as T;
          }
          const tRef = doc(db, 'markets', marketId, 'tenants', sanitizeId(rawId, 'ten'));
          await updateDoc(tRef, {
            name,
            businessName,
            phone,
            address,
            nid,
            updatedAt: serverTimestamp(),
          });
          return { ok: true } as T;
        }

        if (subAction === 'review' && method === 'POST') {
          const decision = body.decision === 'approve' ? 'approve' : body.decision === 'reject' ? 'reject' : null;
          if (!decision) throw new HttpLikeError('সঠিক সিদ্ধান্ত (approve/reject) দিন।', 400);
          const requestedShopId = cleanText(body.shopId, 60);
          const today = getBangladeshTodayIso();

          if (rawId.startsWith(APP_ID_PREFIX)) {
            const applicantUid = sanitizeId(rawId.slice(APP_ID_PREFIX.length), 'uid');
            const appRef = doc(db, 'markets', marketId, 'applications', applicantUid);
            const appSnap = await getDoc(appRef);
            if (!appSnap.exists()) throw new HttpLikeError('আবেদনকারী পাওয়া যায়নি।', 404);
            const ad = appSnap.data();

            const batch = writeBatch(db);
            if (decision === 'approve') {
              const tenId = makeEntityId('ten');
              let finalShopId = '';
              if (requestedShopId) {
                const shopSnap = await getDoc(doc(db, 'markets', marketId, 'shops', requestedShopId));
                if (!shopSnap.exists()) throw new HttpLikeError('নির্বাচিত দোকানটি পাওয়া যায়নি।', 404);
                if (shopSnap.data().tenantId) {
                  throw new HttpLikeError('এই দোকানে আগেই অন্য দোকানদার বরাদ্দ আছেন।', 409);
                }
                finalShopId = requestedShopId;
                batch.update(shopSnap.ref, {
                  tenantId: tenId,
                  tenantAuthUid: applicantUid,
                  status: 'occupied',
                  updatedAt: serverTimestamp(),
                });
              }
              batch.set(doc(db, 'markets', marketId, 'tenants', tenId), {
                ownerId: marketId,
                name: String(ad.name || ''),
                businessName: String(ad.businessName || ''),
                phone: String(ad.phone || ''),
                nid: String(ad.nid || ''),
                address: String(ad.address || ''),
                shopId: finalShopId,
                authUid: applicantUid,
                googleEmail: normalizeEmail(ad.email),
                advancePaid: 0,
                moveInDate: today,
                hasPassword: false,
                isActive: true,
                approvalStatus: 'approved',
                agreedToTerms: Boolean(ad.agreedToTerms),
                agreedAt: String(ad.agreedAt || today),
                reviewedAt: today,
                createdAtStr: String(ad.createdAtStr || today),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              batch.set(doc(db, 'markets', marketId, 'tenantMembers', applicantUid), {
                ownerId: marketId,
                authUid: applicantUid,
                tenantId: tenId,
                shopId: finalShopId,
                email: normalizeEmail(ad.email),
                isActive: true,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              batch.update(appRef, {
                status: 'approved',
                tenantId: tenId,
                updatedAt: serverTimestamp(),
              });
              await batch.commit();
              return { ok: true } as T;
            }
            batch.update(appRef, {
              status: 'rejected',
              updatedAt: serverTimestamp(),
            });
            await batch.commit();
            return { ok: true } as T;
          }

          // Existing tenant doc review
          const tenId = sanitizeId(rawId, 'ten');
          const tRef = doc(db, 'markets', marketId, 'tenants', tenId);
          const tSnap = await getDoc(tRef);
          if (!tSnap.exists()) throw new HttpLikeError('দোকানদার পাওয়া যায়নি।', 404);
          const td = tSnap.data();
          const authUid = td.authUid ? String(td.authUid) : '';
          const batch = writeBatch(db);
          if (decision === 'approve') {
            let finalShopId = String(td.shopId || '');
            if (requestedShopId) {
              const sSnap = await getDoc(doc(db, 'markets', marketId, 'shops', requestedShopId));
              if (!sSnap.exists()) throw new HttpLikeError('নির্বাচিত দোকানটি পাওয়া যায়নি।', 404);
              finalShopId = requestedShopId;
              batch.update(sSnap.ref, {
                tenantId: tenId,
                tenantAuthUid: authUid,
                status: 'occupied',
                updatedAt: serverTimestamp(),
              });
            }
            batch.update(tRef, {
              approvalStatus: 'approved',
              isActive: true,
              reviewedAt: today,
              shopId: finalShopId,
              updatedAt: serverTimestamp(),
            });
            if (authUid) {
              batch.set(doc(db, 'markets', marketId, 'tenantMembers', authUid), {
                ownerId: marketId,
                authUid,
                tenantId: tenId,
                shopId: finalShopId,
                email: normalizeEmail(td.googleEmail),
                isActive: true,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            await batch.commit();
            if (authUid) await backfillTenantAuthUid(marketId, tenId, authUid);
          } else {
            batch.update(tRef, {
              approvalStatus: 'rejected',
              isActive: false,
              reviewedAt: today,
              shopId: '',
              updatedAt: serverTimestamp(),
            });
            if (authUid) {
              batch.delete(doc(db, 'markets', marketId, 'tenantMembers', authUid));
            }
            if (td.shopId) {
              batch.update(doc(db, 'markets', marketId, 'shops', String(td.shopId)), {
                tenantId: '',
                tenantAuthUid: '',
                status: 'vacant',
                updatedAt: serverTimestamp(),
              });
            }
            await batch.commit();
          }
          return { ok: true } as T;
        }

        if (segments.length === 4 && method === 'PUT') {
          const tenId = sanitizeId(rawId, 'ten');
          const tRef = doc(db, 'markets', marketId, 'tenants', tenId);
          const tSnap = await getDoc(tRef);
          if (!tSnap.exists()) throw new HttpLikeError('দোকানদার পাওয়া যায়নি।', 404);
          const td = tSnap.data();
          const authUid = td.authUid ? String(td.authUid) : '';
          const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
          if (body.name) updates.name = cleanText(body.name, 120);
          if (body.businessName !== undefined) updates.businessName = cleanText(body.businessName, 120);
          if (body.phone) {
            const p = normalizePhone(cleanText(body.phone, 24));
            if (!isValidBangladeshiPhone(p)) throw new HttpLikeError('সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন।', 400);
            updates.phone = p;
          }
          if (body.nid !== undefined) updates.nid = cleanText(body.nid, 40);
          if (body.address !== undefined) updates.address = cleanText(body.address, 200);
          if (body.advancePaid !== undefined) updates.advancePaid = cleanAmount(body.advancePaid);
          if (body.googleEmail !== undefined) updates.googleEmail = normalizeEmail(body.googleEmail);
          if (body.isActive !== undefined) updates.isActive = Boolean(body.isActive);

          const batch = writeBatch(db);
          if (body.shopId !== undefined) {
            const newShopId = cleanText(body.shopId, 60);
            const oldShopId = String(td.shopId || '');
            if (oldShopId && oldShopId !== newShopId) {
              batch.update(doc(db, 'markets', marketId, 'shops', oldShopId), {
                tenantId: '',
                tenantAuthUid: '',
                status: 'vacant',
                updatedAt: serverTimestamp(),
              });
            }
            if (newShopId) {
              batch.update(doc(db, 'markets', marketId, 'shops', newShopId), {
                tenantId: tenId,
                tenantAuthUid: authUid,
                status: 'occupied',
                updatedAt: serverTimestamp(),
              });
            }
            updates.shopId = newShopId;
          }
          batch.update(tRef, updates);
          if (authUid && (body.isActive !== undefined || body.shopId !== undefined)) {
            const mRef = doc(db, 'markets', marketId, 'tenantMembers', authUid);
            const mSnap = await getDoc(mRef).catch(() => null);
            if (mSnap?.exists()) {
              batch.update(mRef, {
                isActive: body.isActive !== undefined ? Boolean(body.isActive) : td.isActive !== false,
                shopId: body.shopId !== undefined ? cleanText(body.shopId, 60) : String(td.shopId || ''),
                updatedAt: serverTimestamp(),
              });
            }
          }
          await batch.commit();
          const fresh = await getDoc(tRef);
          return { tenant: mapTenantDoc(fresh.id, fresh.data()!) } as T;
        }

        if (segments.length === 4 && method === 'DELETE') {
          if (rawId.startsWith(APP_ID_PREFIX)) {
            const applicantUid = sanitizeId(rawId.slice(APP_ID_PREFIX.length), 'uid');
            await deleteDoc(doc(db, 'markets', marketId, 'applications', applicantUid));
            return { ok: true } as T;
          }
          const tenId = sanitizeId(rawId, 'ten');
          const tRef = doc(db, 'markets', marketId, 'tenants', tenId);
          const tSnap = await getDoc(tRef);
          if (!tSnap.exists()) throw new HttpLikeError('দোকানদার পাওয়া যায়নি।', 404);
          const td = tSnap.data();
          const batch = writeBatch(db);
          if (td.shopId) {
            batch.update(doc(db, 'markets', marketId, 'shops', String(td.shopId)), {
              tenantId: '',
              tenantAuthUid: '',
              status: 'vacant',
              updatedAt: serverTimestamp(),
            });
          }
          if (td.authUid) {
            batch.delete(doc(db, 'markets', marketId, 'tenantMembers', String(td.authUid)));
          }
          batch.delete(tRef);
          await batch.commit();
          return { ok: true } as T;
        }
      }

      // Invoices
      if (pathname === '/api/admin/invoices/generate' && method === 'POST') {
        const month = isMonthKey(body.month) ? body.month : getBangladeshMonthKey();
        const [mSnap, sSnap, tSnap, iSnap, pSnap] = await Promise.all([
          getDoc(doc(db, 'markets', marketId)),
          getDocs(query(collection(db, 'markets', marketId, 'shops'), where('ownerId', '==', marketId), limit(MAX_DOCS))),
          getDocs(query(collection(db, 'markets', marketId, 'tenants'), where('ownerId', '==', marketId), limit(MAX_DOCS))),
          getDocs(query(collection(db, 'markets', marketId, 'invoices'), where('ownerId', '==', marketId), limit(MAX_DOCS))),
          getDocs(query(collection(db, 'markets', marketId, 'payments'), where('ownerId', '==', marketId), limit(MAX_DOCS))),
        ]);
        const shops = sSnap.docs.map((d) => mapShopDoc(d.id, d.data()));
        const tenants = tSnap.docs.map((d) => mapTenantDoc(d.id, d.data()));
        const tenantAuthMap = new Map(tenants.map((t) => [t.id, t.authUid || '']));
        const invoices = iSnap.docs.map((d) => mapInvoiceDoc(d.id, d.data()));
        const payments = pSnap.docs.map((d) => mapPaymentDoc(d.id, d.data()));
        const defaultDueDay = Number(mSnap.data()?.defaultDueDay) || 5;

        const plan = planMonthlyInvoices({
          shops,
          invoices,
          payments,
          targetMonth: month,
          defaultDueDay,
          todayIso: getBangladeshTodayIso(),
          makeId: () => makeEntityId('inv'),
        });
        if (plan.created.length > 0) {
          const batch = writeBatch(db);
          for (const inv of plan.created) {
            batch.set(doc(db, 'markets', marketId, 'invoices', inv.id), {
              ownerId: marketId,
              shopId: inv.shopId,
              tenantId: inv.tenantId,
              tenantAuthUid: tenantAuthMap.get(inv.tenantId) || '',
              month: inv.month,
              baseRent: inv.baseRent,
              electricityBill: inv.electricityBill,
              waterBill: inv.waterBill,
              serviceCharge: inv.serviceCharge,
              otherCharge: inv.otherCharge,
              previousDue: inv.previousDue,
              note: cleanText(inv.note, 300),
              dueDate: inv.dueDate,
              createdAtStr: inv.createdAt,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
        return { createdCount: plan.created.length, month } as T;
      }

      if (pathname === '/api/admin/invoices' && method === 'POST') {
        const shopId = cleanText(body.shopId, 60);
        const month = isMonthKey(body.month) ? body.month : getCurrentMonthKey();
        const sSnap = await getDoc(doc(db, 'markets', marketId, 'shops', shopId));
        if (!sSnap.exists() || !sSnap.data().tenantId) {
          throw new HttpLikeError('ভাড়া দেওয়া একটি দোকান নির্বাচন করুন।', 400);
        }
        const shop = mapShopDoc(sSnap.id, sSnap.data());
        const mSnap = await getDoc(doc(db, 'markets', marketId));
        const dueDay = String(Number(mSnap.data()?.defaultDueDay) || 5).padStart(2, '0');
        const invId = makeEntityId('inv');
        const today = getBangladeshTodayIso();
        const inv: Invoice = {
          id: invId,
          shopId: shop.id,
          tenantId: shop.tenantId!,
          tenantAuthUid: shop.tenantAuthUid || '',
          month,
          baseRent: cleanAmount(body.baseRent ?? shop.monthlyRent),
          electricityBill: cleanAmount(body.electricityBill),
          waterBill: cleanAmount(body.waterBill),
          serviceCharge: cleanAmount(body.serviceCharge ?? shop.defaultServiceCharge),
          otherCharge: cleanAmount(body.otherCharge),
          previousDue: cleanAmount(body.previousDue),
          note: cleanText(body.note, 300),
          dueDate: cleanText(body.dueDate, 32) || `${month}-${dueDay}`,
          createdAt: today,
        };
        await setDoc(doc(db, 'markets', marketId, 'invoices', invId), {
          ownerId: marketId,
          shopId: inv.shopId,
          tenantId: inv.tenantId,
          tenantAuthUid: inv.tenantAuthUid || '',
          month: inv.month,
          baseRent: inv.baseRent,
          electricityBill: inv.electricityBill,
          waterBill: inv.waterBill,
          serviceCharge: inv.serviceCharge,
          otherCharge: inv.otherCharge,
          previousDue: inv.previousDue,
          note: inv.note,
          dueDate: inv.dueDate,
          createdAtStr: today,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return { invoice: inv } as T;
      }

      if (segments[0] === 'api' && segments[1] === 'admin' && segments[2] === 'invoices' && segments.length === 4 && method === 'PUT') {
        const invId = sanitizeId(segments[3], 'inv');
        const ref = doc(db, 'markets', marketId, 'invoices', invId);
        const snap = await getDoc(ref);
        if (!snap.exists()) throw new HttpLikeError('বিলটি পাওয়া যায়নি।', 404);
        const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (body.baseRent !== undefined) updates.baseRent = cleanAmount(body.baseRent);
        if (body.electricityBill !== undefined) updates.electricityBill = cleanAmount(body.electricityBill);
        if (body.waterBill !== undefined) updates.waterBill = cleanAmount(body.waterBill);
        if (body.serviceCharge !== undefined) updates.serviceCharge = cleanAmount(body.serviceCharge);
        if (body.otherCharge !== undefined) updates.otherCharge = cleanAmount(body.otherCharge);
        if (body.previousDue !== undefined) updates.previousDue = cleanAmount(body.previousDue);
        if (body.note !== undefined) updates.note = cleanText(body.note, 300);
        if (body.dueDate !== undefined) updates.dueDate = cleanText(body.dueDate, 32);
        await updateDoc(ref, updates);
        const fresh = await getDoc(ref);
        return { invoice: mapInvoiceDoc(fresh.id, fresh.data()!) } as T;
      }

      // Payments
      if (pathname === '/api/admin/payments' && method === 'POST') {
        const invoiceId = cleanText(body.invoiceId, 60);
        const amount = cleanAmount(body.amount);
        const pm = ALLOWED_METHODS.includes(body.method as PaymentMethod) ? (body.method as PaymentMethod) : 'cash';
        if (amount <= 0) throw new HttpLikeError('সঠিক টাকার পরিমাণ লিখুন।', 400);
        const invSnap = await getDoc(doc(db, 'markets', marketId, 'invoices', invoiceId));
        if (!invSnap.exists()) throw new HttpLikeError('বিলটি পাওয়া যায়নি।', 404);
        const inv = mapInvoiceDoc(invSnap.id, invSnap.data());
        const payId = makeEntityId('pay');
        const receiptNo = await nextFirestoreReceiptNo(marketId);
        const paidAt = cleanText(body.paidAt, 40) || getBangladeshTodayIso();
        const today = getBangladeshTodayIso();
        await setDoc(doc(db, 'markets', marketId, 'payments', payId), {
          ownerId: marketId,
          receiptNo,
          invoiceId: inv.id,
          shopId: inv.shopId,
          tenantId: inv.tenantId,
          tenantAuthUid: inv.tenantAuthUid || '',
          month: inv.month,
          amount,
          method: pm,
          transactionId: cleanText(body.transactionId, 80),
          note: cleanText(body.note, 300),
          status: 'approved',
          submittedBy: 'admin',
          paidAt,
          reviewedAt: today,
          reviewedBy: cleanText(u.displayName || 'অ্যাডমিন', 100),
          rejectReason: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const payment: Payment = {
          id: payId,
          receiptNo,
          invoiceId: inv.id,
          shopId: inv.shopId,
          tenantId: inv.tenantId,
          tenantAuthUid: inv.tenantAuthUid || '',
          month: inv.month,
          amount,
          method: pm,
          transactionId: cleanText(body.transactionId, 80),
          note: cleanText(body.note, 300),
          status: 'approved',
          submittedBy: 'admin',
          paidAt,
          reviewedAt: today,
          reviewedBy: cleanText(u.displayName || 'অ্যাডমিন', 100),
        };
        return { payment } as T;
      }

      if (
        segments[0] === 'api' &&
        segments[1] === 'admin' &&
        segments[2] === 'payments' &&
        segments[4] === 'review' &&
        method === 'POST'
      ) {
        const payId = sanitizeId(segments[3], 'pay');
        const decision = body.decision;
        if (decision !== 'approve' && decision !== 'reject') {
          throw new HttpLikeError('সঠিক সিদ্ধান্ত নির্বাচন করুন।', 400);
        }
        const ref = doc(db, 'markets', marketId, 'payments', payId);
        await updateDoc(ref, {
          status: decision === 'approve' ? 'approved' : 'rejected',
          reviewedAt: getBangladeshTodayIso(),
          reviewedBy: cleanText(u.displayName || 'অ্যাডমিন', 100),
          rejectReason: decision === 'reject' ? cleanText(body.reason, 200) : '',
          updatedAt: serverTimestamp(),
        });
        const fresh = await getDoc(ref);
        return { payment: mapPaymentDoc(fresh.id, fresh.data()!) } as T;
      }

      // Notices
      if (pathname === '/api/admin/notices' && method === 'POST') {
        const title = cleanText(body.title, 160);
        const bodyText = cleanText(body.body, 2000);
        const priority = body.priority === 'urgent' ? 'urgent' : 'normal';
        if (!title || !bodyText) throw new HttpLikeError('নোটিশের শিরোনাম ও বিবরণ লিখুন।', 400);
        const id = makeEntityId('ntc');
        const today = getBangladeshTodayIso();
        await setDoc(doc(db, 'markets', marketId, 'notices', id), {
          ownerId: marketId,
          title,
          body: bodyText,
          priority,
          createdAtStr: today,
          createdBy: cleanText(u.displayName || 'অ্যাডমিন', 100),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return {
          notice: {
            id,
            title,
            body: bodyText,
            priority,
            createdAt: today,
            createdBy: cleanText(u.displayName || 'অ্যাডমিন', 100),
          },
        } as T;
      }

      if (segments[0] === 'api' && segments[1] === 'admin' && segments[2] === 'notices' && segments.length === 4 && method === 'DELETE') {
        await deleteDoc(doc(db, 'markets', marketId, 'notices', sanitizeId(segments[3], 'ntc')));
        return { ok: true } as T;
      }

      // Complaints
      if (segments[0] === 'api' && segments[1] === 'admin' && segments[2] === 'complaints' && segments.length === 4 && method === 'PUT') {
        const cmpId = sanitizeId(segments[3], 'cmp');
        const ref = doc(db, 'markets', marketId, 'complaints', cmpId);
        const today = getBangladeshTodayIso();
        const updates: Record<string, unknown> = {
          updatedAtStr: today,
          updatedAt: serverTimestamp(),
        };
        if (ALLOWED_COMPLAINT_STATUSES.includes(body.status as ComplaintStatus)) {
          updates.status = body.status;
        }
        if (body.adminReply !== undefined) {
          updates.adminReply = cleanText(body.adminReply, 1000);
        }
        await updateDoc(ref, updates);
        const fresh = await getDoc(ref);
        return { complaint: mapComplaintDoc(fresh.id, fresh.data()!) } as T;
      }

      // Cloud restore (already in Firestore — simply acknowledge cleanly!)
      if (pathname === '/api/admin/cloud-restore' && method === 'POST') {
        return { ok: true, mode: body.mode === 'merge' ? 'merge' : 'replace', restoredMissingCount: 0 } as T;
      }
    }

    // ======================
    // TENANT ROUTES
    // ======================
    if (pathname === '/api/tenant/dashboard' && method === 'GET') {
      return (await loadTenantDashboard()) as T;
    }

    if (pathname.startsWith('/api/tenant/')) {
      const u = requireVerifiedUser();
      const pub = await getPublicMarketDoc();
      if (!pub?.activeMarketId) throw new HttpLikeError('মার্কেট পাওয়া যায়নি।', 404);
      const marketId = pub.activeMarketId;
      const member = await getMemberRecord(marketId, u.uid);
      if (!member?.isActive || !member.tenantId) {
        throw new HttpLikeError('এই তথ্য শুধুমাত্র অনুমোদিত দোকানদারের জন্য।', 403);
      }

      if (pathname === '/api/tenant/profile' && method === 'PUT') {
        const name = cleanText(body.name, 120);
        if (!name) throw new HttpLikeError('আপনার নাম লিখুন।', 400);
        const nowIso = new Date().toISOString();
        const tRef = doc(db, 'markets', marketId, 'tenants', member.tenantId);
        await updateDoc(tRef, {
          name,
          businessName: cleanText(body.businessName, 120),
          address: cleanText(body.address, 200),
          profileUpdatedAt: nowIso,
          updatedAt: serverTimestamp(),
        });
        const fresh = await getDoc(tRef);
        return { tenant: mapTenantDoc(fresh.id, fresh.data()!) } as T;
      }

      if (pathname === '/api/tenant/payments' && method === 'POST') {
        const invoiceId = cleanText(body.invoiceId, 60);
        const amount = cleanAmount(body.amount);
        const pm = ALLOWED_METHODS.includes(body.method as PaymentMethod) ? (body.method as PaymentMethod) : 'bkash';
        const transactionId = cleanText(body.transactionId, 80);
        if (amount <= 0) throw new HttpLikeError('সঠিক টাকার পরিমাণ লিখুন।', 400);
        if ((pm === 'bkash' || pm === 'nagad' || pm === 'rocket' || pm === 'bank') && !transactionId) {
          throw new HttpLikeError('ট্রানজেকশন আইডি (TrxID) লিখুন।', 400);
        }
        const invSnap = await getDoc(doc(db, 'markets', marketId, 'invoices', invoiceId));
        if (!invSnap.exists() || invSnap.data().tenantAuthUid !== u.uid) {
          throw new HttpLikeError('আপনার বিলটি পাওয়া যায়নি।', 404);
        }
        const inv = mapInvoiceDoc(invSnap.id, invSnap.data());
        const payId = makeEntityId('pay');
        const receiptNo = `REQ-${Date.now().toString().slice(-6)}`;
        const today = getBangladeshTodayIso();
        await setDoc(doc(db, 'markets', marketId, 'payments', payId), {
          ownerId: marketId,
          receiptNo,
          invoiceId: inv.id,
          shopId: inv.shopId,
          tenantId: member.tenantId,
          tenantAuthUid: u.uid,
          month: inv.month,
          amount,
          method: pm,
          transactionId,
          note: cleanText(body.note, 300),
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
            invoiceId: inv.id,
            shopId: inv.shopId,
            tenantId: member.tenantId,
            tenantAuthUid: u.uid,
            month: inv.month,
            amount,
            method: pm,
            transactionId,
            note: cleanText(body.note, 300),
            status: 'pending',
            submittedBy: 'tenant',
            paidAt: today,
          },
        } as T;
      }

      if (pathname === '/api/tenant/payment-message' && method === 'POST') {
        const senderPhone = normalizePhone(cleanText(body.senderPhone, 24));
        const amount = cleanAmount(body.amount);
        const pm = ALLOWED_METHODS.includes(body.method as PaymentMethod) ? (body.method as PaymentMethod) : 'bkash';
        const transactionId = cleanText(body.transactionId, 80);
        const extraNote = cleanText(body.note, 150);
        if (senderPhone.length < 6) {
          throw new HttpLikeError('যে নাম্বার থেকে টাকা পাঠিয়েছেন তা সঠিকভাবে লিখুন।', 400);
        }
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
        const noteParts = [`পাঠানো নাম্বার: ${senderPhone}`];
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
