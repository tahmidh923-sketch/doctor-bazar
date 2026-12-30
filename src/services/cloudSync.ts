import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import type {
  AdminDashboardPayload,
  ApplicationAgreement,
  Complaint,
  Invoice,
  MarketSettings,
  Notice,
  Payment,
  Shop,
  Tenant,
} from '../types/domain';
import { cloneDefaultAgreement, normalizeApplicationAgreement } from '../utils/agreementConfig';
import { handleFirestoreError, OperationType } from './firestoreErrors';

const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const MAX_DOCS_PER_COLLECTION = 500;
const MAX_BATCH_OPS = 400;

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  if (cleaned && ID_REGEX.test(cleaned)) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`;
}

function clampStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.slice(0, maxLen);
}

function clampNum(val: unknown, maxVal: number): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, maxVal);
}

function clampStrList(arr: unknown, maxItems: number, maxLen = 400): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((x): x is string => typeof x === 'string')
    .slice(0, maxItems)
    .map((s) => s.slice(0, maxLen));
}

function tsToIso(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

export interface CloudBackupCounts {
  shops: number;
  tenants: number;
  invoices: number;
  payments: number;
  notices: number;
  complaints: number;
}

export interface CloudBackupSnapshot {
  settings: Partial<MarketSettings>;
  applicationAgreement?: ApplicationAgreement;
  shops: Shop[];
  tenants: Tenant[];
  invoices: Invoice[];
  payments: Payment[];
  notices: Notice[];
  complaints: Complaint[];
  savedAt: string;
}

export interface CloudBackupMeta {
  exists: boolean;
  savedAt: string | null;
  marketName: string | null;
}

export function computeSyncFingerprint(data: AdminDashboardPayload): string {
  const s = data.settings;
  return JSON.stringify({
    s: [
      s.marketName,
      s.address,
      s.ownerName,
      s.ownerPhone,
      s.defaultDueDay,
      s.rentReminderStartDay,
      s.bkashNumber,
      s.nagadNumber,
      Boolean(s.autoMonthlyBilling),
    ],
    ag: s.applicationAgreement
      ? [
          s.applicationAgreement.headingBn,
          s.applicationAgreement.rulesBn,
          s.applicationAgreement.pledgeLinesBn,
          s.applicationAgreement.pendingMessageBn,
        ]
      : null,
    sh: data.shops.map((x) => [x.id, x.code, x.name, x.monthlyRent, x.status, x.tenantId]),
    te: data.tenants.map((x) => [
      x.id,
      x.name,
      x.businessName,
      x.phone,
      x.address,
      x.shopId,
      x.advancePaid,
      x.approvalStatus,
      x.isActive,
    ]),
    in: data.invoices.map((x) => [
      x.id,
      x.shopId,
      x.month,
      x.baseRent,
      x.electricityBill,
      x.waterBill,
      x.serviceCharge,
      x.otherCharge,
      x.previousDue,
      x.dueDate,
    ]),
    pa: data.payments.map((x) => [x.id, x.invoiceId, x.amount, x.status, x.method, x.transactionId]),
    no: data.notices.map((x) => [x.id, x.title, x.body, x.priority]),
    co: data.complaints.map((x) => [x.id, x.status, x.adminReply, x.subject]),
  });
}

export async function getCloudBackupMeta(uid: string): Promise<CloudBackupMeta> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return { exists: false, savedAt: null, marketName: null };
  }
  const path = `markets/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'markets', uid));
    if (!snap.exists()) {
      return { exists: false, savedAt: null, marketName: null };
    }
    const d = snap.data();
    return {
      exists: true,
      savedAt: d.updatedAt ? tsToIso(d.updatedAt) : null,
      marketName: typeof d.marketName === 'string' ? d.marketName : null,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function backupAdminDataToCloud(
  uid: string,
  data: AdminDashboardPayload,
): Promise<{ savedAt: string; counts: CloudBackupCounts }> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('প্রথমে Google অ্যাকাউন্টে লগইন করুন।');
  }
  if (!auth.currentUser.emailVerified) {
    throw new Error('আপনার Google ইমেইলটি ভেরিফাই করা নেই।');
  }

  const marketPath = `markets/${uid}`;
  const marketRef = doc(db, 'markets', uid);
  let marketCreated = false;
  try {
    const existingSnap = await getDoc(marketRef);
    marketCreated = existingSnap.exists();
    const s = data.settings;
    const marketPayload = {
      ownerId: uid,
      marketName: clampStr(s.marketName || 'ডাক্তার বাজার', 120) || 'ডাক্তার বাজার',
      address: clampStr(s.address, 200),
      ownerName: clampStr(s.ownerName, 100),
      ownerPhone: clampStr(s.ownerPhone, 24),
      currencySymbol: clampStr(s.currencySymbol || '৳', 8),
      defaultDueDay: clampNum(s.defaultDueDay || 5, 31),
      rentReminderStartDay: clampNum(s.rentReminderStartDay || 4, 31),
      bkashNumber: clampStr(s.bkashNumber, 24),
      nagadNumber: clampStr(s.nagadNumber, 24),
      autoMonthlyBilling: Boolean(s.autoMonthlyBilling),
      ...(marketCreated ? {} : { createdAt: serverTimestamp() }),
      updatedAt: serverTimestamp(),
    };
    await setDoc(marketRef, marketPayload, { merge: marketCreated });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, marketPath);
  }

  // Gather existing subcollection IDs so we preserve immutable createdAt on update
  const subcollections = ['shops', 'tenants', 'invoices', 'payments', 'notices', 'complaints', 'config'] as const;
  const existingIdsByCol = new Map<string, Set<string>>();
  for (const col of subcollections) {
    const colPath = `markets/${uid}/${col}`;
    try {
      const q = query(collection(db, 'markets', uid, col), where('ownerId', '==', uid), limit(MAX_DOCS_PER_COLLECTION));
      const snap = await getDocs(q);
      existingIdsByCol.set(col, new Set(snap.docs.map((d) => d.id)));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colPath);
    }
  }

  type BatchOp = {
    col: (typeof subcollections)[number];
    id: string;
    payload: Record<string, unknown>;
    isUpdate: boolean;
  };
  const ops: BatchOp[] = [];

  for (const shop of data.shops.slice(0, MAX_DOCS_PER_COLLECTION)) {
    const id = sanitizeId(shop.id, 'shop');
    const isUpdate = Boolean(existingIdsByCol.get('shops')?.has(id));
    ops.push({
      col: 'shops',
      id,
      isUpdate,
      payload: {
        ownerId: uid,
        code: clampStr(shop.code || id, 40) || id,
        name: clampStr(shop.name || 'দোকান', 120) || 'দোকান',
        floor: clampStr(shop.floor, 60),
        areaSqFt: clampNum(shop.areaSqFt, 1_000_000),
        monthlyRent: clampNum(shop.monthlyRent, 100_000_000),
        defaultServiceCharge: clampNum(shop.defaultServiceCharge, 10_000_000),
        status: shop.status === 'occupied' ? 'occupied' : 'vacant',
        tenantId: clampStr(shop.tenantId ?? '', 128),
        createdAtStr: clampStr(shop.createdAt, 32),
        ...(isUpdate ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const tenant of data.tenants.slice(0, MAX_DOCS_PER_COLLECTION)) {
    const id = sanitizeId(tenant.id, 'ten');
    const isUpdate = Boolean(existingIdsByCol.get('tenants')?.has(id));
    const approvalStatus =
      tenant.approvalStatus === 'pending' || tenant.approvalStatus === 'rejected'
        ? tenant.approvalStatus
        : 'approved';
    ops.push({
      col: 'tenants',
      id,
      isUpdate,
      payload: {
        ownerId: uid,
        name: clampStr(tenant.name || 'দোকানদার', 120) || 'দোকানদার',
        businessName: clampStr(tenant.businessName, 120),
        phone: clampStr(tenant.phone, 30),
        nid: clampStr(tenant.nid, 40),
        address: clampStr(tenant.address, 200),
        shopId: clampStr(tenant.shopId ?? '', 128),
        advancePaid: clampNum(tenant.advancePaid, 100_000_000),
        moveInDate: clampStr(tenant.moveInDate, 32),
        hasPassword: Boolean(tenant.hasPassword),
        isActive: tenant.isActive !== false,
        approvalStatus,
        agreedToTerms: Boolean(tenant.agreedToTerms),
        createdAtStr: clampStr(tenant.createdAt, 32),
        ...(isUpdate ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const inv of data.invoices.slice(0, MAX_DOCS_PER_COLLECTION)) {
    const id = sanitizeId(inv.id, 'inv');
    const isUpdate = Boolean(existingIdsByCol.get('invoices')?.has(id));
    ops.push({
      col: 'invoices',
      id,
      isUpdate,
      payload: {
        ownerId: uid,
        shopId: clampStr(inv.shopId || 'unknown', 128) || 'unknown',
        tenantId: clampStr(inv.tenantId || 'unknown', 128) || 'unknown',
        month: clampStr(inv.month || '2026-01', 10),
        baseRent: clampNum(inv.baseRent, 100_000_000),
        electricityBill: clampNum(inv.electricityBill, 10_000_000),
        waterBill: clampNum(inv.waterBill, 10_000_000),
        serviceCharge: clampNum(inv.serviceCharge, 10_000_000),
        otherCharge: clampNum(inv.otherCharge, 10_000_000),
        previousDue: clampNum(inv.previousDue, 100_000_000),
        note: clampStr(inv.note, 300),
        dueDate: clampStr(inv.dueDate, 32),
        createdAtStr: clampStr(inv.createdAt, 32),
        ...(isUpdate ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const pay of data.payments.slice(0, MAX_DOCS_PER_COLLECTION)) {
    const id = sanitizeId(pay.id, 'pay');
    const isUpdate = Boolean(existingIdsByCol.get('payments')?.has(id));
    const method = ['cash', 'bkash', 'nagad', 'rocket', 'bank'].includes(pay.method) ? pay.method : 'cash';
    const status = pay.status === 'pending' || pay.status === 'rejected' ? pay.status : 'approved';
    ops.push({
      col: 'payments',
      id,
      isUpdate,
      payload: {
        ownerId: uid,
        receiptNo: clampStr(pay.receiptNo, 40),
        invoiceId: clampStr(pay.invoiceId || 'unknown', 128) || 'unknown',
        shopId: clampStr(pay.shopId || 'unknown', 128) || 'unknown',
        tenantId: clampStr(pay.tenantId || 'unknown', 128) || 'unknown',
        month: clampStr(pay.month || '2026-01', 10),
        amount: clampNum(pay.amount, 100_000_000),
        method,
        transactionId: clampStr(pay.transactionId, 80),
        note: clampStr(pay.note, 300),
        status,
        submittedBy: pay.submittedBy === 'tenant' ? 'tenant' : 'admin',
        paidAt: clampStr(pay.paidAt, 40),
        rejectReason: clampStr(pay.rejectReason, 200),
        ...(isUpdate ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const notice of data.notices.slice(0, MAX_DOCS_PER_COLLECTION)) {
    const id = sanitizeId(notice.id, 'not');
    const isUpdate = Boolean(existingIdsByCol.get('notices')?.has(id));
    ops.push({
      col: 'notices',
      id,
      isUpdate,
      payload: {
        ownerId: uid,
        title: clampStr(notice.title || 'নোটিশ', 160) || 'নোটিশ',
        body: clampStr(notice.body, 2000),
        priority: notice.priority === 'urgent' ? 'urgent' : 'normal',
        createdAtStr: clampStr(notice.createdAt, 40),
        createdBy: clampStr(notice.createdBy, 100),
        ...(isUpdate ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const cmp of data.complaints.slice(0, MAX_DOCS_PER_COLLECTION)) {
    const id = sanitizeId(cmp.id, 'cmp');
    const isUpdate = Boolean(existingIdsByCol.get('complaints')?.has(id));
    const status = cmp.status === 'in_progress' || cmp.status === 'resolved' ? cmp.status : 'open';
    ops.push({
      col: 'complaints',
      id,
      isUpdate,
      payload: {
        ownerId: uid,
        shopId: clampStr(cmp.shopId, 128),
        tenantId: clampStr(cmp.tenantId, 128),
        subject: clampStr(cmp.subject || 'অভিযোগ', 160) || 'অভিযোগ',
        description: clampStr(cmp.description, 2000),
        status,
        adminReply: clampStr(cmp.adminReply, 1000),
        createdAtStr: clampStr(cmp.createdAt, 40),
        updatedAtStr: clampStr(cmp.updatedAt, 40),
        ...(isUpdate ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
    });
  }

  if (data.settings.applicationAgreement) {
    const ag = normalizeApplicationAgreement(data.settings.applicationAgreement);
    const isUpdate = Boolean(existingIdsByCol.get('config')?.has('agreement'));
    ops.push({
      col: 'config',
      id: 'agreement',
      isUpdate,
      payload: {
        ownerId: uid,
        stepLabelBn: clampStr(ag.stepLabelBn, 120),
        stepLabelEn: clampStr(ag.stepLabelEn, 120),
        headingBn: clampStr(ag.headingBn, 160),
        headingEn: clampStr(ag.headingEn, 160),
        introBn: clampStr(ag.introBn, 400),
        introEn: clampStr(ag.introEn, 400),
        hadithTitleBn: clampStr(ag.hadithTitleBn, 160),
        hadithTitleEn: clampStr(ag.hadithTitleEn, 160),
        agreeQuestionBn: clampStr(ag.agreeQuestionBn, 240),
        agreeQuestionEn: clampStr(ag.agreeQuestionEn, 240),
        pendingMessageBn: clampStr(ag.pendingMessageBn, 600),
        pendingMessageEn: clampStr(ag.pendingMessageEn, 600),
        pledgeLinesBn: clampStrList(ag.pledgeLinesBn, 25),
        pledgeLinesEn: clampStrList(ag.pledgeLinesEn, 25),
        rulesBn: clampStrList(ag.rulesBn, 30),
        rulesEn: clampStrList(ag.rulesEn, 30),
        ...(isUpdate ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const chunk = ops.slice(i, i + MAX_BATCH_OPS);
    const batch = writeBatch(db);
    for (const op of chunk) {
      const ref = doc(db, 'markets', uid, op.col, op.id);
      if (op.isUpdate) {
        const { ownerId: _o, createdAt: _c, ...updateFields } = op.payload;
        batch.update(ref, updateFields);
      } else {
        batch.set(ref, op.payload);
      }
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `markets/${uid}/batch`);
    }
  }

  return {
    savedAt: new Date().toISOString(),
    counts: {
      shops: data.shops.length,
      tenants: data.tenants.length,
      invoices: data.invoices.length,
      payments: data.payments.length,
      notices: data.notices.length,
      complaints: data.complaints.length,
    },
  };
}

export async function restoreAdminDataFromCloud(uid: string): Promise<CloudBackupSnapshot | null> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('প্রথমে Google অ্যাকাউন্টে লগইন করুন।');
  }
  if (!auth.currentUser.emailVerified) {
    throw new Error('আপনার Google ইমেইলটি ভেরিফাই করা নেই।');
  }

  const marketRef = doc(db, 'markets', uid);
  let marketSnap;
  try {
    marketSnap = await getDoc(marketRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `markets/${uid}`);
  }
  if (!marketSnap.exists()) {
    return null;
  }

  const md = marketSnap.data();
  const savedAt = md.updatedAt ? tsToIso(md.updatedAt) : new Date().toISOString();

  async function loadCol(colName: string) {
    const colPath = `markets/${uid}/${colName}`;
    try {
      const q = query(
        collection(db, 'markets', uid, colName),
        where('ownerId', '==', uid),
        limit(MAX_DOCS_PER_COLLECTION),
      );
      return await getDocs(q);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colPath);
    }
  }

  const [shopsSnap, tenantsSnap, invoicesSnap, paymentsSnap, noticesSnap, complaintsSnap, configSnap] =
    await Promise.all([
      loadCol('shops'),
      loadCol('tenants'),
      loadCol('invoices'),
      loadCol('payments'),
      loadCol('notices'),
      loadCol('complaints'),
      loadCol('config'),
    ]);

  const shops: Shop[] = shopsSnap.docs.map((d) => {
    const v = d.data();
    return {
      id: d.id,
      code: String(v.code || d.id),
      name: String(v.name || ''),
      floor: String(v.floor || 'নিচ তলা'),
      areaSqFt: Number(v.areaSqFt) || 0,
      monthlyRent: Number(v.monthlyRent) || 0,
      defaultServiceCharge: Number(v.defaultServiceCharge) || 0,
      status: v.status === 'occupied' ? 'occupied' : 'vacant',
      tenantId: v.tenantId ? String(v.tenantId) : null,
      createdAt: String(v.createdAtStr || ''),
    };
  });

  const tenants: Tenant[] = tenantsSnap.docs.map((d) => {
    const v = d.data();
    return {
      id: d.id,
      name: String(v.name || ''),
      businessName: String(v.businessName || ''),
      phone: String(v.phone || ''),
      nid: String(v.nid || ''),
      address: String(v.address || ''),
      shopId: v.shopId ? String(v.shopId) : null,
      advancePaid: Number(v.advancePaid) || 0,
      moveInDate: String(v.moveInDate || ''),
      hasPassword: Boolean(v.hasPassword),
      isActive: v.isActive !== false,
      approvalStatus:
        v.approvalStatus === 'pending' || v.approvalStatus === 'rejected' ? v.approvalStatus : 'approved',
      agreedToTerms: Boolean(v.agreedToTerms),
      createdAt: String(v.createdAtStr || ''),
    };
  });

  const invoices: Invoice[] = invoicesSnap.docs.map((d) => {
    const v = d.data();
    return {
      id: d.id,
      shopId: String(v.shopId || ''),
      tenantId: String(v.tenantId || ''),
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
  });

  const payments: Payment[] = paymentsSnap.docs.map((d) => {
    const v = d.data();
    return {
      id: d.id,
      receiptNo: String(v.receiptNo || ''),
      invoiceId: String(v.invoiceId || ''),
      shopId: String(v.shopId || ''),
      tenantId: String(v.tenantId || ''),
      month: String(v.month || ''),
      amount: Number(v.amount) || 0,
      method: (['cash', 'bkash', 'nagad', 'rocket', 'bank'].includes(v.method) ? v.method : 'cash') as Payment['method'],
      transactionId: String(v.transactionId || ''),
      note: String(v.note || ''),
      status: v.status === 'pending' || v.status === 'rejected' ? v.status : 'approved',
      submittedBy: v.submittedBy === 'tenant' ? 'tenant' : 'admin',
      paidAt: String(v.paidAt || ''),
      rejectReason: v.rejectReason ? String(v.rejectReason) : undefined,
    };
  });

  const notices: Notice[] = noticesSnap.docs.map((d) => {
    const v = d.data();
    return {
      id: d.id,
      title: String(v.title || ''),
      body: String(v.body || ''),
      priority: v.priority === 'urgent' ? 'urgent' : 'normal',
      createdAt: String(v.createdAtStr || ''),
      createdBy: String(v.createdBy || ''),
    };
  });

  const complaints: Complaint[] = complaintsSnap.docs.map((d) => {
    const v = d.data();
    return {
      id: d.id,
      shopId: String(v.shopId || ''),
      tenantId: String(v.tenantId || ''),
      subject: String(v.subject || ''),
      description: String(v.description || ''),
      status: v.status === 'in_progress' || v.status === 'resolved' ? v.status : 'open',
      adminReply: String(v.adminReply || ''),
      createdAt: String(v.createdAtStr || ''),
      updatedAt: String(v.updatedAtStr || ''),
    };
  });

  let applicationAgreement: ApplicationAgreement | undefined;
  const agDoc = configSnap.docs.find((d) => d.id === 'agreement');
  if (agDoc) {
    const v = agDoc.data();
    const defaults = cloneDefaultAgreement();
    applicationAgreement = normalizeApplicationAgreement({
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
  }

  return {
    settings: {
      marketName: String(md.marketName || 'ডাক্তার বাজার'),
      address: String(md.address || ''),
      ownerName: String(md.ownerName || ''),
      ownerPhone: String(md.ownerPhone || ''),
      currencySymbol: String(md.currencySymbol || '৳'),
      defaultDueDay: Number(md.defaultDueDay) || 5,
      rentReminderStartDay: Number(md.rentReminderStartDay) || 4,
      bkashNumber: String(md.bkashNumber || ''),
      nagadNumber: String(md.nagadNumber || ''),
      autoMonthlyBilling: Boolean(md.autoMonthlyBilling),
      updatedAt: savedAt,
    },
    applicationAgreement,
    shops,
    tenants,
    invoices,
    payments,
    notices,
    complaints,
    savedAt,
  };
}

export function hasMissingCloudRecords(
  cloud: CloudBackupSnapshot,
  current: AdminDashboardPayload,
): boolean {
  const shopIds = new Set(current.shops.map((x) => x.id));
  if (cloud.shops.some((x) => !shopIds.has(x.id))) return true;

  const tenantIds = new Set(current.tenants.map((x) => x.id));
  const tenantPhones = new Set(current.tenants.map((x) => x.phone).filter(Boolean));
  if (
    cloud.tenants.some(
      (x) => !tenantIds.has(x.id) && (!x.phone || !tenantPhones.has(x.phone)),
    )
  ) {
    return true;
  }

  const invoiceIds = new Set(current.invoices.map((x) => x.id));
  if (cloud.invoices.some((x) => !invoiceIds.has(x.id))) return true;

  const paymentIds = new Set(current.payments.map((x) => x.id));
  if (cloud.payments.some((x) => !paymentIds.has(x.id))) return true;

  const noticeIds = new Set(current.notices.map((x) => x.id));
  if (cloud.notices.some((x) => !noticeIds.has(x.id))) return true;

  const complaintIds = new Set(current.complaints.map((x) => x.id));
  if (cloud.complaints.some((x) => !complaintIds.has(x.id))) return true;

  return false;
}

export async function deleteCloudEntity(
  uid: string,
  col: 'shops' | 'tenants' | 'notices',
  id: string,
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const safeId = sanitizeId(id, col);
  const path = `markets/${uid}/${col}/${safeId}`;
  try {
    await deleteDoc(doc(db, 'markets', uid, col, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
