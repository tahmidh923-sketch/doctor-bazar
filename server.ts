import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import type {
  Complaint,
  ComplaintStatus,
  Invoice,
  Payment,
  PaymentMethod,
  SafeUser,
  Shop,
} from './src/types/domain';
import {
  calculateInvoiceTotal,
  getCurrentMonthKey,
  isValidBangladeshiPhone,
  normalizePhone,
} from './src/utils/rentLogic.ts';
import {
  checkLoginThrottle,
  clearFailedLogin,
  clearSessionCookie,
  extractBearerToken,
  extractCookieToken,
  hashPassword,
  recordFailedLogin,
  requireAdmin,
  requireAuth,
  requireTenant,
  revokeToken,
  setSessionCookie,
  signSessionToken,
  verifyEnvSecret,
  verifyPassword,
  verifySessionToken,
  type AuthedRequest,
} from './server/auth.ts';
import { buildSampleMarketData } from './server/seed.ts';
import { getStore, nextReceiptNo, saveStore, toSafeTenant } from './server/store.ts';
import { normalizeApplicationAgreement } from './src/utils/agreementConfig.ts';
import {
  getBangladeshMonthKey,
  getBangladeshTodayIso,
  planMonthlyInvoices,
} from './src/utils/monthlyRollover.ts';
import {
  isValidEmailAddress,
  normalizeEmailPrefs,
  normalizeEmailString,
} from './src/utils/emailSettings.ts';

function runAutomaticMonthlyUpdate(): number {
  const store = getStore();
  if (store.settings.autoMonthlyBilling === false) return 0;

  const targetMonth = getBangladeshMonthKey();
  const occupiedCount = store.shops.filter((s) => s.status === 'occupied' && Boolean(s.tenantId)).length;
  if (occupiedCount === 0) return 0;

  const plan = planMonthlyInvoices({
    shops: store.shops,
    invoices: store.invoices,
    payments: store.payments,
    targetMonth,
    defaultDueDay: store.settings.defaultDueDay || 5,
    todayIso: getBangladeshTodayIso(),
    makeId: () => 'inv_' + crypto.randomUUID().slice(0, 8),
  });

  if (plan.created.length > 0) {
    store.invoices.push(...plan.created);
    store.settings.lastAutoBillingMonth = targetMonth;
    store.settings.lastAutoBillingAt = new Date().toISOString();
    store.settings.lastAutoBillingCreated = plan.created.length;
    saveStore(store);
    return plan.created.length;
  }

  if (store.settings.lastAutoBillingMonth !== targetMonth) {
    store.settings.lastAutoBillingMonth = targetMonth;
    store.settings.lastAutoBillingAt = new Date().toISOString();
    store.settings.lastAutoBillingCreated = 0;
    saveStore(store);
  }
  return 0;
}

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_METHODS: PaymentMethod[] = ['cash', 'bkash', 'nagad', 'rocket', 'bank'];
const ALLOWED_COMPLAINT_STATUSES: ComplaintStatus[] = ['open', 'in_progress', 'resolved'];

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

function cleanAmount(raw: unknown, max = 10_000_000): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(max, Math.round(n));
}

function isMonthKey(raw: unknown): raw is string {
  return typeof raw === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw);
}

function getEnvAdmin(): { phone: string; password: string } | null {
  const rawPhone = (process.env.ADMIN_PHONE || '').trim();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!rawPhone || !password) return null;
  const phone = normalizePhone(rawPhone);
  if (!isValidBangladeshiPhone(phone)) return null;
  return { phone, password };
}

function isSetupRequired(): boolean {
  const envAdmin = getEnvAdmin();
  if (envAdmin) return false;
  return !getStore().admin;
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// Optional native Android APK download endpoint (matches reference /download header behavior).
// Serves a real APK only if one exists on disk; otherwise redirects to the PWA install flow.
const APK_FILENAME = 'shop-rent.apk';

function resolveAvailableApk(): { filePath: string; filename: string; sizeBytes: number } | null {
  const candidates = [
    path.resolve(process.cwd(), 'public', 'downloads', APK_FILENAME),
    path.resolve(process.cwd(), 'dist', 'downloads', APK_FILENAME),
  ];
  for (const filePath of candidates) {
    try {
      const stat = fs.statSync(filePath);
      if (stat.isFile() && stat.size > 0) {
        return { filePath, filename: APK_FILENAME, sizeBytes: stat.size };
      }
    } catch {
      // File not present; continue checking fallbacks
    }
  }
  return null;
}

app.get('/api/app/download-info', (_req: Request, res: Response) => {
  const apk = resolveAvailableApk();
  res.setHeader('Cache-Control', 'no-store');
  if (apk) {
    res.json({
      hasApk: true,
      filename: apk.filename,
      sizeBytes: apk.sizeBytes,
      downloadUrl: '/download',
    });
    return;
  }
  res.json({
    hasApk: false,
    filename: null,
    sizeBytes: null,
    downloadUrl: '/download',
    installUrl: '/?install=1',
  });
});

function handleAppDownload(_req: Request, res: Response) {
  const apk = resolveAvailableApk();
  if (!apk) {
    res.setHeader('Cache-Control', 'no-store');
    res.redirect(302, '/?install=1');
    return;
  }
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', `attachment; filename="${apk.filename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(apk.filePath);
}

app.get('/download', handleAppDownload);
app.get('/api/app/download', handleAppDownload);

// Simple in-memory cache (~100m grid) so repeated GPS refreshes never hit Nominatim rate limits
const reverseGeoCache = new Map<string, { labelBn: string; labelEn: string; expiresAt: number }>();

// Reverse geocode exact GPS coordinates into local area/neighborhood name (bn & en)
app.get('/api/location/reverse', async (req: Request, res: Response) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    res.status(400).json({ error: 'সঠিক লোকেশন কো-অর্ডিনেট দিন।' });
    return;
  }

  const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const cached = reverseGeoCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.json({ labelBn: cached.labelBn, labelEn: cached.labelEn });
    return;
  }

  const cleanCity = (raw: string): string =>
    raw
      .replace(/\s*(District|Division|City Corporation|Metropolitan)\s*$/i, '')
      .replace(/\s*(জেলা|বিভাগ|সিটি কর্পোরেশন|মহানগরী)\s*$/u, '')
      .trim();

  const pickLabel = (addr: Record<string, string | undefined> | undefined): string => {
    if (!addr) return '';
    const area =
      addr.suburb ||
      addr.town ||
      addr.village ||
      addr.quarter ||
      addr.neighbourhood ||
      addr.hamlet ||
      addr.locality ||
      addr.residential ||
      '';
    const rawCity =
      addr.city ||
      addr.municipality ||
      addr.state_district ||
      addr.county ||
      addr.city_district ||
      '';
    const city = cleanCity(rawCity);
    const parts: string[] = [];
    for (const part of [area.trim(), city]) {
      if (part && !parts.some((p) => p.toLowerCase() === part.toLowerCase())) {
        parts.push(part);
      }
    }
    if (parts.length === 0 && addr.road) {
      return addr.road.trim();
    }
    return parts.slice(0, 2).join(', ');
  };

  async function fetchNominatim(lang: 'bn' | 'en') {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat.toFixed(6),
    )}&lon=${encodeURIComponent(lng.toFixed(6))}&zoom=18&addressdetails=1`;
    const response = await fetch(url, {
      headers: {
        'Accept-Language': lang,
        'User-Agent': 'OnlineShopRent27/1.0',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return '';
    const json = (await response.json()) as {
      address?: Record<string, string | undefined>;
      name?: string;
      display_name?: string;
    };
    const picked = pickLabel(json.address);
    if (picked) return picked;
    if (typeof json.name === 'string' && json.name.trim()) return json.name.trim();
    if (typeof json.display_name === 'string') {
      return json.display_name
        .split(',')
        .slice(0, 2)
        .map((s) => cleanCity(s))
        .filter(Boolean)
        .join(', ');
    }
    return '';
  }

  try {
    const labelBn = await fetchNominatim('bn').catch(() => '');
    const labelEn = labelBn
      ? await fetchNominatim('en').catch(() => labelBn)
      : await fetchNominatim('en').catch(() => '');

    if (!labelBn && !labelEn) {
      res.status(404).json({ error: 'এলাকার নাম পাওয়া যায়নি।' });
      return;
    }

    const result = {
      labelBn: labelBn || labelEn,
      labelEn: labelEn || labelBn,
    };
    if (reverseGeoCache.size > 300) {
      const oldestKey = reverseGeoCache.keys().next().value;
      if (oldestKey) reverseGeoCache.delete(oldestKey);
    }
    reverseGeoCache.set(cacheKey, { ...result, expiresAt: Date.now() + 10 * 60_000 });
    res.json(result);
  } catch {
    res.status(502).json({ error: 'লোকেশন সার্ভারে যোগাযোগ করা যায়নি।' });
  }
});

// Auth status (public: only reveals whether first-run setup is needed + market title)
app.get('/api/auth/status', (req: Request, res: Response) => {
  const store = getStore();
  let user: SafeUser | null = null;
  const cookieToken = extractCookieToken(req);
  if (cookieToken) {
    const session = verifySessionToken(cookieToken);
    if (session?.role === 'admin') {
      user = {
        id: session.userId,
        role: 'admin',
        name: session.name,
        phone: session.phone,
        marketName: store.settings.marketName,
      };
    } else if (session?.role === 'tenant' && session.tenantId) {
      const tenant = store.tenants.find((t) => t.id === session.tenantId && t.isActive);
      if (tenant) {
        user = {
          id: tenant.id,
          role: 'tenant',
          name: tenant.name,
          phone: tenant.phone,
          tenantId: tenant.id,
          shopId: tenant.shopId ?? undefined,
          marketName: store.settings.marketName,
        };
      }
    }
  }
  res.json({
    setupRequired: isSetupRequired(),
    marketName: store.settings.marketName,
    address: store.settings.address,
    usingEnvAdmin: Boolean(getEnvAdmin()),
    applicationAgreement: normalizeApplicationAgreement(store.settings.applicationAgreement),
    settingsUpdatedAt: store.settings.updatedAt,
    agreementUpdatedAt: store.settings.agreementUpdatedAt,
    user,
  });
});

// First-run one-time Admin claim (locks once claimed or when env ADMIN_* is set)
app.post('/api/auth/setup-admin', (req: Request, res: Response) => {
  if (!isSetupRequired()) {
    res.status(409).json({ error: 'অ্যাডমিন অ্যাকাউন্ট আগেই তৈরি করা হয়েছে। অনুগ্রহ করে লগইন করুন।' });
    return;
  }

  const name = cleanText(req.body?.name, 80);
  const marketName = cleanText(req.body?.marketName, 100);
  const marketAddress = cleanText(req.body?.address, 160);
  const rawPhone = cleanText(req.body?.phone, 24);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const includeSample = Boolean(req.body?.includeSample);

  const phone = normalizePhone(rawPhone);
  if (!name) {
    res.status(400).json({ error: 'মালিক/অ্যাডমিনের নাম লিখুন।' });
    return;
  }
  if (!isValidBangladeshiPhone(phone)) {
    res.status(400).json({ error: 'সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন (যেমন: 017XXXXXXXX)।' });
    return;
  }
  if (password.length < 6 || password.length > 72) {
    res.status(400).json({ error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
    return;
  }

  const store = getStore();
  const { hash, salt } = hashPassword(password);
  const adminId = 'admin_' + crypto.randomUUID().slice(0, 8);
  const today = new Date().toISOString().slice(0, 10);

  store.admin = {
    id: adminId,
    name,
    phone,
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: today,
  };
  store.settings.ownerName = name;
  store.settings.ownerPhone = phone;
  if (marketName) store.settings.marketName = marketName;
  if (marketAddress) store.settings.address = marketAddress;

  if (includeSample && store.shops.length === 0) {
    const sample = buildSampleMarketData();
    store.shops = sample.shops;
    store.tenants = sample.tenants;
    store.invoices = sample.invoices;
    store.payments = sample.payments;
    store.notices = sample.notices;
    store.complaints = sample.complaints;
  }

  saveStore(store);

  const token = signSessionToken({
    userId: adminId,
    role: 'admin',
    name,
    phone,
  });

  const user: SafeUser = {
    id: adminId,
    role: 'admin',
    name,
    phone,
    marketName: store.settings.marketName,
  };

  setSessionCookie(req, res, token);
  res.status(201).json({ token, user });
});

// Unified Phone + Password Login for Admin and Shopkeeper (দোকানদার)
app.post('/api/auth/login', (req: Request, res: Response) => {
  const rawPhone = cleanText(req.body?.phone, 24);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const requestedRole = req.body?.role === 'admin' || req.body?.role === 'tenant' ? req.body.role : null;
  const phone = normalizePhone(rawPhone);

  if (!isValidBangladeshiPhone(phone)) {
    res.status(400).json({ error: 'সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন।' });
    return;
  }
  if (!password) {
    res.status(400).json({ error: 'পাসওয়ার্ড লিখুন।' });
    return;
  }

  const throttleKey = `${req.ip || 'ip'}:${phone}`;
  if (!checkLoginThrottle(throttleKey)) {
    res.status(429).json({ error: 'অনেকবার ভুল চেষ্টা করা হয়েছে। ৫ মিনিট পর আবার চেষ্টা করুন।' });
    return;
  }

  const store = getStore();
  const envAdmin = getEnvAdmin();

  // Check Admin login (env override takes precedence)
  if (!requestedRole || requestedRole === 'admin') {
    if (envAdmin && phone === envAdmin.phone && verifyEnvSecret(password, envAdmin.password)) {
      clearFailedLogin(throttleKey);
      const adminName = store.settings.ownerName || 'অ্যাডমিন';
      const token = signSessionToken({
        userId: 'env_admin',
        role: 'admin',
        name: adminName,
        phone: envAdmin.phone,
      });
      setSessionCookie(req, res, token);
      res.json({
        token,
        user: {
          id: 'env_admin',
          role: 'admin',
          name: adminName,
          phone: envAdmin.phone,
          marketName: store.settings.marketName,
        } satisfies SafeUser,
      });
      return;
    }

    if (
      !envAdmin &&
      store.admin &&
      phone === store.admin.phone &&
      verifyPassword(password, store.admin.passwordHash, store.admin.passwordSalt)
    ) {
      clearFailedLogin(throttleKey);
      const token = signSessionToken({
        userId: store.admin.id,
        role: 'admin',
        name: store.admin.name,
        phone: store.admin.phone,
      });
      setSessionCookie(req, res, token);
      res.json({
        token,
        user: {
          id: store.admin.id,
          role: 'admin',
          name: store.admin.name,
          phone: store.admin.phone,
          marketName: store.settings.marketName,
        } satisfies SafeUser,
      });
      return;
    }
  }

  // Check Tenant (দোকানদার) login
  if (!requestedRole || requestedRole === 'tenant') {
    const matchedTenant = store.tenants.find((t) => t.phone === phone);
    if (matchedTenant && matchedTenant.passwordHash && matchedTenant.passwordSalt) {
      if (verifyPassword(password, matchedTenant.passwordHash, matchedTenant.passwordSalt)) {
        if (matchedTenant.approvalStatus === 'pending') {
          clearFailedLogin(throttleKey);
          res.status(403).json({
            error:
              'আপনার আবেদন ও চুক্তিনামা এখনো অনুমোদনের অপেক্ষায় আছে। বাজার কর্তৃপক্ষ (অ্যাডমিন) অনুমোদন করলে এই মোবাইল নাম্বার ও পাসওয়ার্ড দিয়ে ঢুকতে পারবেন।',
          });
          return;
        }
        if (matchedTenant.approvalStatus === 'rejected') {
          clearFailedLogin(throttleKey);
          res.status(403).json({
            error:
              'আপনার আবেদনটি বাতিল করা হয়েছে। বিস্তারিত জানতে বাজার কর্তৃপক্ষের সাথে যোগাযোগ করুন।',
          });
          return;
        }
        if (!matchedTenant.isActive) {
          clearFailedLogin(throttleKey);
          res.status(403).json({
            error:
              'এই অ্যাকাউন্টটি বর্তমানে নিষ্ক্রিয় আছে। বাজার কর্তৃপক্ষের সাথে যোগাযোগ করুন।',
          });
          return;
        }
        clearFailedLogin(throttleKey);
        const token = signSessionToken({
          userId: matchedTenant.id,
          role: 'tenant',
          name: matchedTenant.name,
          phone: matchedTenant.phone,
          tenantId: matchedTenant.id,
        });
        setSessionCookie(req, res, token);
        res.json({
          token,
          user: {
            id: matchedTenant.id,
            role: 'tenant',
            name: matchedTenant.name,
            phone: matchedTenant.phone,
            tenantId: matchedTenant.id,
            shopId: matchedTenant.shopId ?? undefined,
            marketName: store.settings.marketName,
          } satisfies SafeUser,
        });
        return;
      }
    }
  }

  recordFailedLogin(throttleKey);
  res.status(401).json({ error: 'মোবাইল নাম্বার অথবা পাসওয়ার্ড সঠিক নয়।' });
});

// New Shopkeeper (দোকানদার) application — requires agreement acceptance & admin approval
app.post('/api/auth/register-tenant', (req: Request, res: Response) => {
  const name = cleanText(req.body?.name, 80);
  const businessName = cleanText(req.body?.businessName, 80);
  const address = cleanText(req.body?.address, 160);
  const rawPhone = cleanText(req.body?.phone, 24);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const agreedToTerms = req.body?.agreedToTerms === true;
  const phone = normalizePhone(rawPhone);

  if (!agreedToTerms) {
    res.status(400).json({
      error: 'আবেদন জমা দিতে প্রথমে নির্দেশনা ও চুক্তিনামায় "হ্যাঁ" টিক দিয়ে সম্মতি দিন।',
    });
    return;
  }
  if (!name) {
    res.status(400).json({ error: 'আপনার নাম লিখুন।' });
    return;
  }
  if (!isValidBangladeshiPhone(phone)) {
    res.status(400).json({ error: 'সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন (যেমন: 017XXXXXXXX)।' });
    return;
  }
  if (password.length < 6 || password.length > 72) {
    res.status(400).json({ error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
    return;
  }

  const store = getStore();
  const envAdmin = getEnvAdmin();
  if ((envAdmin && envAdmin.phone === phone) || (store.admin && store.admin.phone === phone)) {
    res.status(409).json({ error: 'এই মোবাইল নাম্বারটি আগেই নিবন্ধিত আছে। লগইন করুন।' });
    return;
  }

  const existing = store.tenants.find((t) => t.phone === phone && t.approvalStatus !== 'rejected');
  if (existing) {
    if (existing.approvalStatus === 'pending') {
      res.status(409).json({
        error: 'এই মোবাইল নাম্বার দিয়ে আগেই আবেদন করা হয়েছে—অ্যাডমিন অনুমোদনের অপেক্ষায় আছে।',
      });
      return;
    }
    res.status(409).json({
      error: 'এই মোবাইল নাম্বারটি আগেই যুক্ত আছে। লগইন করুন অথবা বাজার কর্তৃপক্ষের সাথে যোগাযোগ করুন।',
    });
    return;
  }

  const { hash, salt } = hashPassword(password);
  const tenantId = 'ten_' + crypto.randomUUID().slice(0, 8);
  const today = new Date().toISOString().slice(0, 10);

  // If previously rejected, replace cleanly with the new pending application
  store.tenants = store.tenants.filter((t) => !(t.phone === phone && t.approvalStatus === 'rejected'));

  store.tenants.push({
    id: tenantId,
    name,
    businessName,
    phone,
    nid: '',
    address: address || store.settings.address || '',
    shopId: null,
    advancePaid: 0,
    moveInDate: today,
    hasPassword: true,
    passwordHash: hash,
    passwordSalt: salt,
    isActive: false,
    approvalStatus: 'pending',
    agreedToTerms: true,
    agreedAt: today,
    createdAt: today,
  });

  saveStore(store);

  const agreement = normalizeApplicationAgreement(store.settings.applicationAgreement);
  res.status(201).json({
    pendingApproval: true,
    message: agreement.pendingMessageBn,
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  const session = req.sessionUser!;
  const store = getStore();
  if (session.role === 'admin') {
    res.json({
      user: {
        id: session.userId,
        role: 'admin',
        name: session.name,
        phone: session.phone,
        marketName: store.settings.marketName,
      } satisfies SafeUser,
    });
    return;
  }

  const tenant = store.tenants.find((t) => t.id === session.tenantId && t.isActive);
  if (!tenant) {
    res.status(401).json({ error: 'দোকানদারের অ্যাকাউন্টটি সক্রিয় নয়।' });
    return;
  }
  res.json({
    user: {
      id: tenant.id,
      role: 'tenant',
      name: tenant.name,
      phone: tenant.phone,
      tenantId: tenant.id,
      shopId: tenant.shopId ?? undefined,
      marketName: store.settings.marketName,
    } satisfies SafeUser,
  });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  const bearer = extractBearerToken(req);
  const cookie = extractCookieToken(req);
  if (bearer) revokeToken(bearer);
  if (cookie) revokeToken(cookie);
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res: Response) => {
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (newPassword.length < 6 || newPassword.length > 72) {
    res.status(400).json({ error: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
    return;
  }

  const store = getStore();
  const session = req.sessionUser!;

  if (session.role === 'admin') {
    if (getEnvAdmin()) {
      res.status(400).json({ error: 'পরিবেশ সেটিংস (ADMIN_PASSWORD) থেকে পাসওয়ার্ড পরিবর্তন করুন।' });
      return;
    }
    if (!store.admin || !verifyPassword(currentPassword, store.admin.passwordHash, store.admin.passwordSalt)) {
      res.status(400).json({ error: 'বর্তমান পাসওয়ার্ড সঠিক নয়।' });
      return;
    }
    const { hash, salt } = hashPassword(newPassword);
    store.admin.passwordHash = hash;
    store.admin.passwordSalt = salt;
    saveStore(store);
    res.json({ ok: true });
    return;
  }

  const tenant = store.tenants.find((t) => t.id === session.tenantId);
  if (!tenant || !verifyPassword(currentPassword, tenant.passwordHash, tenant.passwordSalt)) {
    res.status(400).json({ error: 'বর্তমান পাসওয়ার্ড সঠিক নয়।' });
    return;
  }
  const { hash, salt } = hashPassword(newPassword);
  tenant.passwordHash = hash;
  tenant.passwordSalt = salt;
  tenant.hasPassword = true;
  saveStore(store);
  res.json({ ok: true });
});

// Profile photo upload (strictly validated image data URL, max 200KB)
app.post('/api/profile/avatar', requireAuth, (req: AuthedRequest, res: Response) => {
  const raw = typeof req.body?.avatarData === 'string' ? req.body.avatarData.trim() : '';
  const isValidDataUrl =
    raw === '' ||
    (raw.length <= 200_000 && /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw));
  if (!isValidDataUrl) {
    res.status(400).json({ error: 'সঠিক JPG, PNG অথবা WebP ছবি নির্বাচন করুন (সর্বোচ্চ ২০০ কেবি)।' });
    return;
  }

  const store = getStore();
  const session = req.sessionUser!;
  if (session.role === 'admin') {
    store.settings.ownerAvatar = raw || '/owner-avatar.jpg';
    store.settings.ownerAvatarUpdatedAt = new Date().toISOString();
    saveStore(store);
    res.json({
      ok: true,
      avatarUrl: store.settings.ownerAvatar,
      updatedAt: store.settings.ownerAvatarUpdatedAt,
    });
    return;
  }

  const tenant = store.tenants.find((t) => t.id === session.tenantId && t.isActive);
  if (!tenant) {
    res.status(404).json({ error: 'দোকানদারের অ্যাকাউন্ট পাওয়া যায়নি।' });
    return;
  }
  tenant.avatarUrl = raw;
  tenant.avatarUpdatedAt = new Date().toISOString();
  saveStore(store);
  res.json({ ok: true, avatarUrl: tenant.avatarUrl, updatedAt: tenant.avatarUpdatedAt });
});

// Get/Update signed-in Admin or Tenant email address & email notification preferences
app.get('/api/profile/email-prefs', requireAuth, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const session = req.sessionUser!;

  if (session.role === 'admin') {
    res.json({ prefs: normalizeEmailPrefs(store.admin?.emailPrefs) });
    return;
  }

  const tenant = store.tenants.find((t) => t.id === session.tenantId && t.isActive);
  if (!tenant) {
    res.status(404).json({ error: 'দোকানদারের অ্যাকাউন্ট পাওয়া যায়নি।' });
    return;
  }
  res.json({ prefs: normalizeEmailPrefs(tenant.emailPrefs) });
});

app.put('/api/profile/email-prefs', requireAuth, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const session = req.sessionUser!;
  const rawEmail = normalizeEmailString(req.body?.email);
  const rawEnabled = Boolean(req.body?.enabled);

  if (rawEmail && !isValidEmailAddress(rawEmail)) {
    res.status(400).json({ error: 'সঠিক ইমেইল ঠিকানা লিখুন (যেমন: name@gmail.com)।' });
    return;
  }
  if (rawEnabled && !isValidEmailAddress(rawEmail)) {
    res.status(400).json({ error: 'ইমেইল নোটিফিকেশন চালু করতে আগে একটি সঠিক ইমেইল ঠিকানা দিন।' });
    return;
  }

  const prefs = normalizeEmailPrefs({
    email: rawEmail,
    enabled: rawEnabled,
    mode: req.body?.mode,
    selected: req.body?.selected,
  });

  if (session.role === 'admin') {
    if (!store.admin) {
      res.status(404).json({ error: 'অ্যাডমিন অ্যাকাউন্ট পাওয়া যায়নি।' });
      return;
    }
    store.admin.emailPrefs = prefs;
    saveStore(store);
    res.json({ ok: true, prefs });
    return;
  }

  const tenant = store.tenants.find((t) => t.id === session.tenantId && t.isActive);
  if (!tenant) {
    res.status(404).json({ error: 'দোকানদারের অ্যাকাউন্ট পাওয়া যায়নি।' });
    return;
  }
  tenant.emailPrefs = prefs;
  tenant.emailPrefsUpdatedAt = new Date().toISOString();
  saveStore(store);
  res.json({ ok: true, prefs, updatedAt: tenant.emailPrefsUpdatedAt });
});

// ========================
// ADMIN ROUTES
// ========================
app.get('/api/admin/dashboard', requireAuth, requireAdmin, (_req: AuthedRequest, res: Response) => {
  runAutomaticMonthlyUpdate();
  const store = getStore();
  res.json({
    settings: store.settings,
    shops: store.shops,
    tenants: store.tenants.map(toSafeTenant),
    invoices: store.invoices,
    payments: store.payments,
    notices: [...store.notices].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    complaints: [...store.complaints].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    adminEmailPrefs: normalizeEmailPrefs(store.admin?.emailPrefs),
  });
});

app.post('/api/admin/seed-sample', requireAuth, requireAdmin, (_req: AuthedRequest, res: Response) => {
  const store = getStore();
  if (store.shops.length > 0) {
    res.status(409).json({ error: 'ইতিমধ্যেই দোকানের তথ্য যুক্ত আছে।' });
    return;
  }
  const sample = buildSampleMarketData();
  store.shops = sample.shops;
  store.tenants = sample.tenants;
  store.invoices = sample.invoices;
  store.payments = sample.payments;
  store.notices = sample.notices;
  store.complaints = sample.complaints;
  saveStore(store);
  res.status(201).json({ ok: true, count: store.shops.length });
});

// Settings
app.put('/api/admin/settings', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const marketName = cleanText(req.body?.marketName, 100);
  const address = cleanText(req.body?.address, 180);
  const ownerName = cleanText(req.body?.ownerName, 80);
  const bkashNumber = cleanText(req.body?.bkashNumber, 20);
  const nagadNumber = cleanText(req.body?.nagadNumber, 20);
  const defaultDueDay = Math.min(28, Math.max(1, Math.round(Number(req.body?.defaultDueDay) || 5)));
  const rawReminderDay = req.body?.rentReminderStartDay;
  const rentReminderStartDay =
    rawReminderDay !== undefined && rawReminderDay !== ''
      ? Math.min(28, Math.max(1, Math.round(Number(rawReminderDay) || 4)))
      : store.settings.rentReminderStartDay || 4;

  if (marketName) store.settings.marketName = marketName;
  store.settings.address = address;
  if (ownerName) store.settings.ownerName = ownerName;
  store.settings.bkashNumber = bkashNumber ? normalizePhone(bkashNumber) : '';
  store.settings.nagadNumber = nagadNumber ? normalizePhone(nagadNumber) : '';
  store.settings.defaultDueDay = defaultDueDay;
  store.settings.rentReminderStartDay = rentReminderStartDay;

  if (typeof req.body?.autoMonthlyBilling === 'boolean') {
    store.settings.autoMonthlyBilling = req.body.autoMonthlyBilling;
  }

  store.settings.updatedAt = new Date().toISOString();
  saveStore(store);
  res.json({ settings: store.settings });
});

// Editable shopkeeper application & agreement text
app.put('/api/admin/agreement', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const normalized = normalizeApplicationAgreement(req.body?.agreement);
  store.settings.applicationAgreement = normalized;
  store.settings.agreementUpdatedAt = new Date().toISOString();
  saveStore(store);
  res.json({ applicationAgreement: normalized, settings: store.settings });
});

// Upload or remove bKash / Nagad QR code image (strictly validated image data URL, max 300KB)
app.post('/api/admin/payment-qr', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const method = req.body?.method === 'bkash' ? 'bkash' : req.body?.method === 'nagad' ? 'nagad' : null;
  if (!method) {
    res.status(400).json({ error: 'সঠিক মাধ্যম নির্বাচন করুন (বিকাশ বা নগদ)।' });
    return;
  }

  const raw = typeof req.body?.qrData === 'string' ? req.body.qrData.trim() : '';
  const isValidDataUrl =
    raw === '' ||
    (raw.length <= 300_000 && /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw));
  if (!isValidDataUrl) {
    res.status(400).json({ error: 'সঠিক JPG, PNG অথবা WebP QR ছবি নির্বাচন করুন (সর্বোচ্চ ৩০০ কেবি)।' });
    return;
  }

  const store = getStore();
  if (method === 'bkash') {
    store.settings.bkashQr = raw;
  } else {
    store.settings.nagadQr = raw;
  }
  saveStore(store);
  res.json({ ok: true, method, qrUrl: raw, settings: store.settings });
});

// Shops & optional Tenant creation together
app.post('/api/admin/shops', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const code = cleanText(req.body?.code, 20);
  const name = cleanText(req.body?.name, 80);
  const floor = cleanText(req.body?.floor, 40) || 'নিচ তলা';
  const areaSqFt = cleanAmount(req.body?.areaSqFt, 100_000);
  const monthlyRent = cleanAmount(req.body?.monthlyRent);
  const defaultServiceCharge = cleanAmount(req.body?.defaultServiceCharge);

  if (!code || !name) {
    res.status(400).json({ error: 'দোকান নাম্বার ও দোকানের নাম আবশ্যক।' });
    return;
  }

  const store = getStore();
  if (store.shops.some((s) => s.code.toLowerCase() === code.toLowerCase())) {
    res.status(409).json({ error: 'এই দোকান নাম্বারটি আগেই যুক্ত করা হয়েছে।' });
    return;
  }

  const shopId = 'shop_' + crypto.randomUUID().slice(0, 8);
  const today = new Date().toISOString().slice(0, 10);

  let createdTenantId: string | null = null;
  const tenantPayload = req.body?.tenant;
  if (tenantPayload && cleanText(tenantPayload.name, 80)) {
    const tName = cleanText(tenantPayload.name, 80);
    const tPhone = normalizePhone(cleanText(tenantPayload.phone, 24));
    const tPassword = typeof tenantPayload.password === 'string' ? tenantPayload.password : '';

    if (!isValidBangladeshiPhone(tPhone)) {
      res.status(400).json({ error: 'দোকানদারের সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন।' });
      return;
    }
    if (store.tenants.some((t) => t.phone === tPhone && t.isActive)) {
      res.status(409).json({ error: 'এই মোবাইল নাম্বারটি অন্য দোকানদারের সাথে যুক্ত আছে।' });
      return;
    }
    if (store.admin && store.admin.phone === tPhone) {
      res.status(409).json({ error: 'অ্যাডমিনের মোবাইল নাম্বার দোকানদার হিসেবে ব্যবহার করা যাবে না।' });
      return;
    }
    if (tPassword && (tPassword.length < 4 || tPassword.length > 72)) {
      res.status(400).json({ error: 'দোকানদারের পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।' });
      return;
    }

    const { hash, salt } = tPassword ? hashPassword(tPassword) : { hash: '', salt: '' };
    createdTenantId = 'ten_' + crypto.randomUUID().slice(0, 8);
    store.tenants.push({
      id: createdTenantId,
      name: tName,
      businessName: cleanText(tenantPayload.businessName, 80) || name,
      phone: tPhone,
      nid: cleanText(tenantPayload.nid, 30),
      address: cleanText(tenantPayload.address, 160),
      shopId,
      advancePaid: cleanAmount(tenantPayload.advancePaid),
      moveInDate: cleanText(tenantPayload.moveInDate, 10) || today,
      hasPassword: Boolean(hash),
      passwordHash: hash,
      passwordSalt: salt,
      isActive: true,
      approvalStatus: 'approved',
      createdAt: today,
    });
  }

  const newShop: Shop = {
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
  store.shops.push(newShop);
  saveStore(store);

  res.status(201).json({
    shop: newShop,
    tenant: createdTenantId
      ? toSafeTenant(store.tenants.find((t) => t.id === createdTenantId)!)
      : null,
  });
});

app.put('/api/admin/shops/:id', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const shop = store.shops.find((s) => s.id === req.params.id);
  if (!shop) {
    res.status(404).json({ error: 'দোকানটি পাওয়া যায়নি।' });
    return;
  }

  const code = cleanText(req.body?.code, 20);
  const name = cleanText(req.body?.name, 80);
  const floor = cleanText(req.body?.floor, 40);
  if (code && code.toLowerCase() !== shop.code.toLowerCase()) {
    if (store.shops.some((s) => s.id !== shop.id && s.code.toLowerCase() === code.toLowerCase())) {
      res.status(409).json({ error: 'এই দোকান নাম্বারটি আগেই ব্যবহৃত হয়েছে।' });
      return;
    }
    shop.code = code;
  }
  if (name) shop.name = name;
  if (floor) shop.floor = floor;
  if (req.body?.areaSqFt !== undefined) shop.areaSqFt = cleanAmount(req.body.areaSqFt, 100_000);
  if (req.body?.monthlyRent !== undefined) shop.monthlyRent = cleanAmount(req.body.monthlyRent);
  if (req.body?.defaultServiceCharge !== undefined) {
    shop.defaultServiceCharge = cleanAmount(req.body.defaultServiceCharge);
  }

  let updatedTenant = shop.tenantId ? store.tenants.find((t) => t.id === shop.tenantId) ?? null : null;

  if (req.body?.tenant && typeof req.body.tenant === 'object') {
    const tName = cleanText(req.body.tenant.name, 80);
    const tBiz = cleanText(req.body.tenant.businessName, 80);
    const tAddress = cleanText(req.body.tenant.address, 160);
    const tPhoneRaw = cleanText(req.body.tenant.phone, 24);
    const tPhone = tPhoneRaw ? normalizePhone(tPhoneRaw) : '';
    const tAdvance = req.body.tenant.advancePaid !== undefined
      ? cleanAmount(req.body.tenant.advancePaid)
      : undefined;
    const tPassword = typeof req.body.tenant.password === 'string' ? req.body.tenant.password : '';

    if (tPhone && !isValidBangladeshiPhone(tPhone)) {
      res.status(400).json({ error: 'দোকানদারের সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন।' });
      return;
    }
    if (tPassword && (tPassword.length < 4 || tPassword.length > 72)) {
      res.status(400).json({ error: 'লগইন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।' });
      return;
    }

    if (updatedTenant) {
      if (tPhone && tPhone !== updatedTenant.phone) {
        if (store.tenants.some((t) => t.id !== updatedTenant!.id && t.phone === tPhone && t.isActive)) {
          res.status(409).json({ error: 'এই মোবাইল নাম্বারটি অন্য দোকানদারের সাথে যুক্ত।' });
          return;
        }
        if (store.admin && store.admin.phone === tPhone) {
          res.status(409).json({ error: 'অ্যাডমিনের নাম্বার দোকানদার হিসেবে দেওয়া যাবে না।' });
          return;
        }
        updatedTenant.phone = tPhone;
      }
      if (tName) updatedTenant.name = tName;
      if (req.body.tenant.businessName !== undefined) updatedTenant.businessName = tBiz;
      if (req.body.tenant.address !== undefined) updatedTenant.address = tAddress;
      if (tAdvance !== undefined) updatedTenant.advancePaid = tAdvance;
      if (tPassword) {
        const { hash, salt } = hashPassword(tPassword);
        updatedTenant.passwordHash = hash;
        updatedTenant.passwordSalt = salt;
        updatedTenant.hasPassword = true;
      }
    } else if (tName || tPhone) {
      if (!tName || !tPhone) {
        res.status(400).json({ error: 'নতুন দোকানদার যুক্ত করতে নাম ও মোবাইল নাম্বার দুটোই দিন।' });
        return;
      }
      if (store.tenants.some((t) => t.phone === tPhone && t.isActive)) {
        res.status(409).json({ error: 'এই মোবাইল নাম্বারটি আগেই নিবন্ধিত।' });
        return;
      }
      if (store.admin && store.admin.phone === tPhone) {
        res.status(409).json({ error: 'অ্যাডমিনের নাম্বার দোকানদার হিসেবে দেওয়া যাবে না।' });
        return;
      }
      const { hash, salt } = tPassword ? hashPassword(tPassword) : { hash: '', salt: '' };
      const tenantId = 'ten_' + crypto.randomUUID().slice(0, 8);
      updatedTenant = {
        id: tenantId,
        name: tName,
        businessName: tBiz || shop.name,
        phone: tPhone,
        nid: '',
        address: tAddress,
        shopId: shop.id,
        advancePaid: tAdvance ?? 0,
        moveInDate: new Date().toISOString().slice(0, 10),
        hasPassword: Boolean(tPassword),
        passwordHash: hash,
        passwordSalt: salt,
        isActive: true,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      store.tenants.push(updatedTenant);
      shop.tenantId = tenantId;
      shop.status = 'occupied';
    }
  }

  saveStore(store);
  res.json({ shop, tenant: updatedTenant ? toSafeTenant(updatedTenant) : null });
});

app.delete('/api/admin/shops/:id', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const idx = store.shops.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'দোকানটি পাওয়া যায়নি।' });
    return;
  }
  const shop = store.shops[idx];
  const shopId = shop.id;
  if (shop.tenantId) {
    const tenant = store.tenants.find((t) => t.id === shop.tenantId);
    if (tenant) tenant.shopId = null;
  }
  store.shops.splice(idx, 1);
  store.invoices = store.invoices.filter((inv) => inv.shopId !== shopId);
  store.payments = store.payments.filter((p) => p.shopId !== shopId);
  store.complaints = store.complaints.filter((c) => c.shopId !== shopId);
  saveStore(store);
  res.json({ ok: true });
});

// Tenants (দোকানদার) management
app.post('/api/admin/tenants', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const name = cleanText(req.body?.name, 80);
  const businessName = cleanText(req.body?.businessName, 80);
  const phone = normalizePhone(cleanText(req.body?.phone, 24));
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const shopId = cleanText(req.body?.shopId, 40) || null;
  const nid = cleanText(req.body?.nid, 30);
  const address = cleanText(req.body?.address, 160);
  const advancePaid = cleanAmount(req.body?.advancePaid);
  const moveInDate = cleanText(req.body?.moveInDate, 10) || new Date().toISOString().slice(0, 10);

  if (!name) {
    res.status(400).json({ error: 'দোকানদারের নাম লিখুন।' });
    return;
  }
  if (!isValidBangladeshiPhone(phone)) {
    res.status(400).json({ error: 'সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন।' });
    return;
  }
  if (password.length < 4 || password.length > 72) {
    res.status(400).json({ error: 'লগইন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।' });
    return;
  }

  const store = getStore();
  if (store.tenants.some((t) => t.phone === phone && t.isActive)) {
    res.status(409).json({ error: 'এই মোবাইল নাম্বারটি আগেই নিবন্ধিত।' });
    return;
  }
  if (store.admin && store.admin.phone === phone) {
    res.status(409).json({ error: 'অ্যাডমিনের নাম্বার দোকানদার হিসেবে দেওয়া যাবে না।' });
    return;
  }

  if (shopId) {
    const shop = store.shops.find((s) => s.id === shopId);
    if (!shop) {
      res.status(404).json({ error: 'নির্বাচিত দোকানটি পাওয়া যায়নি।' });
      return;
    }
    if (shop.tenantId) {
      const oldTenant = store.tenants.find((t) => t.id === shop.tenantId);
      if (oldTenant) oldTenant.shopId = null;
    }
  }

  const { hash, salt } = hashPassword(password);
  const tenantId = 'ten_' + crypto.randomUUID().slice(0, 8);
  const tenantRecord = {
    id: tenantId,
    name,
    businessName,
    phone,
    nid,
    address,
    shopId,
    advancePaid,
    moveInDate,
    hasPassword: true,
    passwordHash: hash,
    passwordSalt: salt,
    isActive: true,
    approvalStatus: 'approved' as const,
    createdAt: new Date().toISOString().slice(0, 10),
  };

  store.tenants.push(tenantRecord);

  if (shopId) {
    const shop = store.shops.find((s) => s.id === shopId);
    if (shop) {
      shop.tenantId = tenantId;
      shop.status = 'occupied';
    }
  }

  saveStore(store);
  res.status(201).json({ tenant: toSafeTenant(tenantRecord) });
});

app.put('/api/admin/tenants/:id', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const tenant = store.tenants.find((t) => t.id === req.params.id);
  if (!tenant) {
    res.status(404).json({ error: 'দোকানদার পাওয়া যায়নি।' });
    return;
  }

  const name = cleanText(req.body?.name, 80);
  const businessName = cleanText(req.body?.businessName, 80);
  const phoneRaw = cleanText(req.body?.phone, 24);
  if (phoneRaw) {
    const phone = normalizePhone(phoneRaw);
    if (!isValidBangladeshiPhone(phone)) {
      res.status(400).json({ error: 'সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন।' });
      return;
    }
    if (store.tenants.some((t) => t.id !== tenant.id && t.phone === phone && t.isActive)) {
      res.status(409).json({ error: 'এই মোবাইল নাম্বারটি অন্য দোকানদারের সাথে যুক্ত।' });
      return;
    }
    tenant.phone = phone;
  }

  if (name) tenant.name = name;
  if (req.body?.businessName !== undefined) tenant.businessName = businessName;
  if (req.body?.nid !== undefined) tenant.nid = cleanText(req.body.nid, 30);
  if (req.body?.address !== undefined) tenant.address = cleanText(req.body.address, 160);
  if (req.body?.advancePaid !== undefined) tenant.advancePaid = cleanAmount(req.body.advancePaid);
  if (req.body?.isActive !== undefined) tenant.isActive = Boolean(req.body.isActive);

  if (req.body?.shopId !== undefined) {
    const newShopId = cleanText(req.body.shopId, 40) || null;
    if (tenant.shopId && tenant.shopId !== newShopId) {
      const oldShop = store.shops.find((s) => s.id === tenant.shopId);
      if (oldShop && oldShop.tenantId === tenant.id) {
        oldShop.tenantId = null;
        oldShop.status = 'vacant';
      }
    }
    if (newShopId) {
      const newShop = store.shops.find((s) => s.id === newShopId);
      if (newShop) {
        if (newShop.tenantId && newShop.tenantId !== tenant.id) {
          const prevTenant = store.tenants.find((t) => t.id === newShop.tenantId);
          if (prevTenant) prevTenant.shopId = null;
        }
        newShop.tenantId = tenant.id;
        newShop.status = 'occupied';
      }
    }
    tenant.shopId = newShopId;
  }

  saveStore(store);
  res.json({ tenant: toSafeTenant(tenant) });
});

app.post('/api/admin/tenants/:id/reset-password', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const tenant = store.tenants.find((t) => t.id === req.params.id);
  if (!tenant) {
    res.status(404).json({ error: 'দোকানদার পাওয়া যায়নি।' });
    return;
  }

  const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';
  if (newPassword.length < 4 || newPassword.length > 72) {
    res.status(400).json({ error: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।' });
    return;
  }

  const { hash, salt } = hashPassword(newPassword);
  tenant.passwordHash = hash;
  tenant.passwordSalt = salt;
  tenant.hasPassword = true;
  saveStore(store);
  res.json({ ok: true, tenant: toSafeTenant(tenant) });
});

// Admin edits a shopkeeper's submitted application form fields (name, businessName, phone, address, nid)
app.put('/api/admin/tenants/:id/application', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const tenant = store.tenants.find((t) => t.id === req.params.id);
  if (!tenant) {
    res.status(404).json({ error: 'দোকানদারের আবেদন পাওয়া যায়নি।' });
    return;
  }

  const name = cleanText(req.body?.name, 80);
  const businessName = cleanText(req.body?.businessName, 100);
  const rawPhone = cleanText(req.body?.phone, 24);
  const address = cleanText(req.body?.address, 180);
  const nid = cleanText(req.body?.nid, 40);

  if (!name) {
    res.status(400).json({ error: 'দোকানদারের নাম লিখুন।' });
    return;
  }
  const phone = normalizePhone(rawPhone);
  if (!isValidBangladeshiPhone(phone)) {
    res.status(400).json({ error: 'সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন (যেমন: 017XXXXXXXX)।' });
    return;
  }

  const envAdmin = getEnvAdmin();
  if ((envAdmin && envAdmin.phone === phone) || (store.admin && store.admin.phone === phone)) {
    res.status(409).json({ error: 'এই মোবাইল নাম্বারটি অ্যাডমিনের জন্য ব্যবহৃত হচ্ছে।' });
    return;
  }
  const duplicate = store.tenants.find(
    (t) => t.id !== tenant.id && t.phone === phone && t.approvalStatus !== 'rejected',
  );
  if (duplicate) {
    res.status(409).json({ error: 'এই মোবাইল নাম্বারটি অন্য দোকানদারের জন্য আগেই ব্যবহৃত হয়েছে।' });
    return;
  }

  tenant.name = name;
  tenant.businessName = businessName;
  tenant.phone = phone;
  tenant.address = address;
  tenant.nid = nid;

  saveStore(store);
  res.json({ ok: true, tenant: toSafeTenant(tenant) });
});

app.post('/api/admin/tenants/:id/review', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const tenant = store.tenants.find((t) => t.id === req.params.id);
  if (!tenant) {
    res.status(404).json({ error: 'আবেদনকারী দোকানদার পাওয়া যায়নি।' });
    return;
  }

  const decision = req.body?.decision === 'approve' ? 'approve' : req.body?.decision === 'reject' ? 'reject' : null;
  if (!decision) {
    res.status(400).json({ error: 'সঠিক সিদ্ধান্ত (approve/reject) দিন।' });
    return;
  }

  const today = new Date().toISOString().slice(0, 10);

  if (decision === 'approve') {
    const requestedShopId = cleanText(req.body?.shopId, 60);
    let targetShop = null;
    if (requestedShopId) {
      const shop = store.shops.find((s) => s.id === requestedShopId);
      if (!shop) {
        res.status(404).json({ error: 'নির্বাচিত দোকানটি পাওয়া যায়নি।' });
        return;
      }
      if (shop.tenantId && shop.tenantId !== tenant.id) {
        res.status(409).json({ error: 'এই দোকানে আগেই অন্য দোকানদার বরাদ্দ আছেন।' });
        return;
      }
      targetShop = shop;
    }

    tenant.reviewedAt = today;
    tenant.approvalStatus = 'approved';
    tenant.isActive = true;
    if (targetShop) {
      targetShop.tenantId = tenant.id;
      targetShop.status = 'occupied';
      tenant.shopId = targetShop.id;
    }
  } else {
    tenant.reviewedAt = today;
    tenant.approvalStatus = 'rejected';
    tenant.isActive = false;
    if (tenant.shopId) {
      const linkedShop = store.shops.find((s) => s.id === tenant.shopId && s.tenantId === tenant.id);
      if (linkedShop) {
        linkedShop.tenantId = null;
        linkedShop.status = 'vacant';
      }
      tenant.shopId = null;
    }
  }

  saveStore(store);
  res.json({ ok: true, tenant: toSafeTenant(tenant) });
});

app.delete('/api/admin/tenants/:id', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const idx = store.tenants.findIndex((t) => t.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'দোকানদার পাওয়া যায়নি।' });
    return;
  }
  const tenant = store.tenants[idx];
  const tenantId = tenant.id;
  if (tenant.shopId) {
    const linkedShop = store.shops.find((s) => s.id === tenant.shopId && s.tenantId === tenantId);
    if (linkedShop) {
      linkedShop.tenantId = null;
      linkedShop.status = 'vacant';
    }
  }
  store.tenants.splice(idx, 1);
  saveStore(store);
  res.json({ ok: true });
});

// Restore verified cloud backup records into backend store (preserves admin login credentials & existing tenant passwords)
app.post('/api/admin/cloud-restore', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const body = req.body ?? {};
  const isMerge = body.mode === 'merge';
  let restoredMissingCount = 0;

  if (body.settings && typeof body.settings === 'object' && (!isMerge || !store.settings.updatedAt)) {
    const s = body.settings as Record<string, unknown>;
    const marketName = cleanText(s.marketName, 100);
    if (marketName) store.settings.marketName = marketName;
    if (s.address !== undefined) store.settings.address = cleanText(s.address, 180);
    const ownerName = cleanText(s.ownerName, 80);
    if (ownerName) store.settings.ownerName = ownerName;
    if (s.bkashNumber !== undefined) {
      const b = cleanText(s.bkashNumber, 20);
      store.settings.bkashNumber = b ? normalizePhone(b) : '';
    }
    if (s.nagadNumber !== undefined) {
      const n = cleanText(s.nagadNumber, 20);
      store.settings.nagadNumber = n ? normalizePhone(n) : '';
    }
    if (s.defaultDueDay !== undefined) {
      store.settings.defaultDueDay = Math.min(28, Math.max(1, Math.round(Number(s.defaultDueDay) || 5)));
    }
    if (s.rentReminderStartDay !== undefined) {
      store.settings.rentReminderStartDay = Math.min(
        28,
        Math.max(1, Math.round(Number(s.rentReminderStartDay) || 4)),
      );
    }
    if (typeof s.autoMonthlyBilling === 'boolean') {
      store.settings.autoMonthlyBilling = s.autoMonthlyBilling;
    }
    if (!isMerge) {
      store.settings.updatedAt = new Date().toISOString();
    }
  }

  if (
    body.applicationAgreement &&
    typeof body.applicationAgreement === 'object' &&
    (!isMerge || !store.settings.agreementUpdatedAt)
  ) {
    store.settings.applicationAgreement = normalizeApplicationAgreement(body.applicationAgreement);
    if (!isMerge) {
      store.settings.agreementUpdatedAt = new Date().toISOString();
    }
  }

  if (Array.isArray(body.shops)) {
    const mappedShops = body.shops.slice(0, 500).map((raw: Record<string, unknown>) => ({
      id: cleanText(raw.id, 60) || 'shop_' + crypto.randomUUID().slice(0, 8),
      code: cleanText(raw.code, 40) || 'S-1',
      name: cleanText(raw.name, 120) || 'দোকান',
      floor: cleanText(raw.floor, 60) || 'নিচ তলা',
      areaSqFt: cleanAmount(raw.areaSqFt, 1_000_000),
      monthlyRent: cleanAmount(raw.monthlyRent),
      defaultServiceCharge: cleanAmount(raw.defaultServiceCharge),
      status: (raw.status === 'occupied' ? 'occupied' : 'vacant') as 'occupied' | 'vacant',
      tenantId: raw.tenantId ? cleanText(raw.tenantId, 60) : null,
      createdAt: cleanText(raw.createdAt, 32) || getBangladeshTodayIso(),
    }));
    if (isMerge) {
      const existingShopIds = new Set(store.shops.map((s) => s.id));
      for (const sh of mappedShops) {
        if (!existingShopIds.has(sh.id)) {
          store.shops.push(sh);
          existingShopIds.add(sh.id);
          restoredMissingCount += 1;
        }
      }
    } else {
      store.shops = mappedShops;
    }
  }

  if (Array.isArray(body.tenants)) {
    const existingById = new Map(store.tenants.map((t) => [t.id, t]));
    const existingByPhone = new Map(store.tenants.map((t) => [t.phone, t]));
    const mappedTenants = body.tenants.slice(0, 500).map((raw: Record<string, unknown>) => {
      const id = cleanText(raw.id, 60) || 'ten_' + crypto.randomUUID().slice(0, 8);
      const phone = normalizePhone(cleanText(raw.phone, 24));
      const prev = existingById.get(id) ?? (phone ? existingByPhone.get(phone) : undefined);
      return {
        id,
        name: cleanText(raw.name, 120) || 'দোকানদার',
        businessName: cleanText(raw.businessName, 120),
        phone,
        nid: cleanText(raw.nid, 40),
        address: cleanText(raw.address, 200),
        avatarUrl: prev?.avatarUrl,
        avatarUpdatedAt: prev?.avatarUpdatedAt,
        shopId: raw.shopId ? cleanText(raw.shopId, 60) : null,
        advancePaid: cleanAmount(raw.advancePaid),
        moveInDate: cleanText(raw.moveInDate, 32) || getBangladeshTodayIso(),
        hasPassword: Boolean(prev?.passwordHash && prev?.passwordSalt),
        passwordHash: prev?.passwordHash ?? '',
        passwordSalt: prev?.passwordSalt ?? '',
        isActive: raw.isActive !== false,
        approvalStatus: (raw.approvalStatus === 'pending' || raw.approvalStatus === 'rejected'
          ? raw.approvalStatus
          : 'approved') as 'pending' | 'approved' | 'rejected',
        agreedToTerms: Boolean(raw.agreedToTerms),
        emailPrefs: prev?.emailPrefs,
        createdAt: cleanText(raw.createdAt, 32) || getBangladeshTodayIso(),
      };
    });
    if (isMerge) {
      const existingIds = new Set(store.tenants.map((t) => t.id));
      const existingPhones = new Set(store.tenants.map((t) => t.phone).filter(Boolean));
      for (const ten of mappedTenants) {
        if (!existingIds.has(ten.id) && (!ten.phone || !existingPhones.has(ten.phone))) {
          store.tenants.push(ten);
          existingIds.add(ten.id);
          if (ten.phone) existingPhones.add(ten.phone);
          restoredMissingCount += 1;
        }
      }
    } else {
      store.tenants = mappedTenants;
    }
  }

  if (Array.isArray(body.invoices)) {
    const mappedInvoices = body.invoices.slice(0, 500).map((raw: Record<string, unknown>) => ({
      id: cleanText(raw.id, 60) || 'inv_' + crypto.randomUUID().slice(0, 8),
      shopId: cleanText(raw.shopId, 60),
      tenantId: cleanText(raw.tenantId, 60),
      month: cleanText(raw.month, 10) || getBangladeshMonthKey(),
      baseRent: cleanAmount(raw.baseRent),
      electricityBill: cleanAmount(raw.electricityBill),
      waterBill: cleanAmount(raw.waterBill),
      serviceCharge: cleanAmount(raw.serviceCharge),
      otherCharge: cleanAmount(raw.otherCharge),
      previousDue: cleanAmount(raw.previousDue),
      note: cleanText(raw.note, 300),
      dueDate: cleanText(raw.dueDate, 32) || getBangladeshTodayIso(),
      createdAt: cleanText(raw.createdAt, 32) || getBangladeshTodayIso(),
    }));
    if (isMerge) {
      const existingIds = new Set(store.invoices.map((i) => i.id));
      for (const inv of mappedInvoices) {
        if (!existingIds.has(inv.id)) {
          store.invoices.push(inv);
          existingIds.add(inv.id);
          restoredMissingCount += 1;
        }
      }
    } else {
      store.invoices = mappedInvoices;
    }
  }

  if (Array.isArray(body.payments)) {
    let maxSeq = store.receiptSeq;
    const mappedPayments = body.payments.slice(0, 500).map((raw: Record<string, unknown>) => {
      const receiptNo = cleanText(raw.receiptNo, 40);
      const m = /^BK-(\d+)$/.exec(receiptNo);
      if (m) maxSeq = Math.max(maxSeq, Number(m[1]) + 1);
      return {
        id: cleanText(raw.id, 60) || 'pay_' + crypto.randomUUID().slice(0, 8),
        receiptNo,
        invoiceId: cleanText(raw.invoiceId, 60),
        shopId: cleanText(raw.shopId, 60),
        tenantId: cleanText(raw.tenantId, 60),
        month: cleanText(raw.month, 10) || getBangladeshMonthKey(),
        amount: cleanAmount(raw.amount),
        method: ALLOWED_METHODS.includes(raw.method as PaymentMethod)
          ? (raw.method as PaymentMethod)
          : 'cash',
        transactionId: cleanText(raw.transactionId, 80),
        note: cleanText(raw.note, 300),
        status: (raw.status === 'pending' || raw.status === 'rejected'
          ? raw.status
          : 'approved') as 'approved' | 'pending' | 'rejected',
        submittedBy: (raw.submittedBy === 'tenant' ? 'tenant' : 'admin') as 'admin' | 'tenant',
        paidAt: cleanText(raw.paidAt, 40) || getBangladeshTodayIso(),
        rejectReason: raw.rejectReason ? cleanText(raw.rejectReason, 200) : undefined,
      };
    });
    if (isMerge) {
      const existingIds = new Set(store.payments.map((p) => p.id));
      for (const pay of mappedPayments) {
        if (!existingIds.has(pay.id)) {
          store.payments.push(pay);
          existingIds.add(pay.id);
          restoredMissingCount += 1;
        }
      }
    } else {
      store.payments = mappedPayments;
    }
    store.receiptSeq = maxSeq;
  }

  if (Array.isArray(body.notices)) {
    const mappedNotices = body.notices.slice(0, 500).map((raw: Record<string, unknown>) => ({
      id: cleanText(raw.id, 60) || 'not_' + crypto.randomUUID().slice(0, 8),
      title: cleanText(raw.title, 160) || 'নোটিশ',
      body: cleanText(raw.body, 2000),
      priority: (raw.priority === 'urgent' ? 'urgent' : 'normal') as 'normal' | 'urgent',
      createdAt: cleanText(raw.createdAt, 40) || getBangladeshTodayIso(),
      createdBy: cleanText(raw.createdBy, 100),
    }));
    if (isMerge) {
      const existingIds = new Set(store.notices.map((n) => n.id));
      for (const notice of mappedNotices) {
        if (!existingIds.has(notice.id)) {
          store.notices.push(notice);
          existingIds.add(notice.id);
          restoredMissingCount += 1;
        }
      }
    } else {
      store.notices = mappedNotices;
    }
  }

  if (Array.isArray(body.complaints)) {
    const mappedComplaints = body.complaints.slice(0, 500).map((raw: Record<string, unknown>) => ({
      id: cleanText(raw.id, 60) || 'cmp_' + crypto.randomUUID().slice(0, 8),
      shopId: cleanText(raw.shopId, 60),
      tenantId: cleanText(raw.tenantId, 60),
      subject: cleanText(raw.subject, 160) || 'অভিযোগ',
      description: cleanText(raw.description, 2000),
      status: (raw.status === 'in_progress' || raw.status === 'resolved'
        ? raw.status
        : 'open') as ComplaintStatus,
      adminReply: cleanText(raw.adminReply, 1000),
      createdAt: cleanText(raw.createdAt, 40) || getBangladeshTodayIso(),
      updatedAt: cleanText(raw.updatedAt, 40) || getBangladeshTodayIso(),
    }));
    if (isMerge) {
      const existingIds = new Set(store.complaints.map((c) => c.id));
      for (const cmp of mappedComplaints) {
        if (!existingIds.has(cmp.id)) {
          store.complaints.push(cmp);
          existingIds.add(cmp.id);
          restoredMissingCount += 1;
        }
      }
    } else {
      store.complaints = mappedComplaints;
    }
  }

  saveStore(store);
  res.json({
    ok: true,
    mode: isMerge ? 'merge' : 'replace',
    restoredMissingCount,
    counts: {
      shops: store.shops.length,
      tenants: store.tenants.length,
      invoices: store.invoices.length,
      payments: store.payments.length,
      notices: store.notices.length,
      complaints: store.complaints.length,
    },
  });
});

// Monthly Invoice generation & creation
app.post('/api/admin/invoices/generate', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const month = isMonthKey(req.body?.month) ? req.body.month : getBangladeshMonthKey();
  const store = getStore();
  const plan = planMonthlyInvoices({
    shops: store.shops,
    invoices: store.invoices,
    payments: store.payments,
    targetMonth: month,
    defaultDueDay: store.settings.defaultDueDay || 5,
    todayIso: getBangladeshTodayIso(),
    makeId: () => 'inv_' + crypto.randomUUID().slice(0, 8),
  });

  if (plan.created.length > 0) {
    store.invoices.push(...plan.created);
    if (month === getBangladeshMonthKey()) {
      store.settings.lastAutoBillingMonth = month;
      store.settings.lastAutoBillingAt = new Date().toISOString();
      store.settings.lastAutoBillingCreated = plan.created.length;
    }
    saveStore(store);
  }
  res.json({ createdCount: plan.created.length, month });
});

app.post('/api/admin/invoices', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const shopId = cleanText(req.body?.shopId, 40);
  const month = isMonthKey(req.body?.month) ? req.body.month : getCurrentMonthKey();

  const shop = store.shops.find((s) => s.id === shopId);
  if (!shop || !shop.tenantId) {
    res.status(400).json({ error: 'ভাড়া দেওয়া একটি দোকান নির্বাচন করুন।' });
    return;
  }

  const existing = store.invoices.find((inv) => inv.shopId === shopId && inv.month === month);
  if (existing) {
    res.status(409).json({ error: 'এই দোকানের জন্য নির্বাচিত মাসের বিল আগেই তৈরি হয়েছে।' });
    return;
  }

  const dueDay = String(store.settings.defaultDueDay || 5).padStart(2, '0');
  const invoice: Invoice = {
    id: 'inv_' + crypto.randomUUID().slice(0, 8),
    shopId: shop.id,
    tenantId: shop.tenantId,
    month,
    baseRent: cleanAmount(req.body?.baseRent ?? shop.monthlyRent),
    electricityBill: cleanAmount(req.body?.electricityBill),
    waterBill: cleanAmount(req.body?.waterBill),
    serviceCharge: cleanAmount(req.body?.serviceCharge ?? shop.defaultServiceCharge),
    otherCharge: cleanAmount(req.body?.otherCharge),
    previousDue: cleanAmount(req.body?.previousDue),
    note: cleanText(req.body?.note, 200),
    dueDate: cleanText(req.body?.dueDate, 10) || `${month}-${dueDay}`,
    createdAt: new Date().toISOString().slice(0, 10),
  };

  store.invoices.push(invoice);
  saveStore(store);
  res.status(201).json({ invoice });
});

app.put('/api/admin/invoices/:id', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const invoice = store.invoices.find((inv) => inv.id === req.params.id);
  if (!invoice) {
    res.status(404).json({ error: 'বিলটি পাওয়া যায়নি।' });
    return;
  }

  if (req.body?.baseRent !== undefined) invoice.baseRent = cleanAmount(req.body.baseRent);
  if (req.body?.electricityBill !== undefined) invoice.electricityBill = cleanAmount(req.body.electricityBill);
  if (req.body?.waterBill !== undefined) invoice.waterBill = cleanAmount(req.body.waterBill);
  if (req.body?.serviceCharge !== undefined) invoice.serviceCharge = cleanAmount(req.body.serviceCharge);
  if (req.body?.otherCharge !== undefined) invoice.otherCharge = cleanAmount(req.body.otherCharge);
  if (req.body?.previousDue !== undefined) invoice.previousDue = cleanAmount(req.body.previousDue);
  if (req.body?.note !== undefined) invoice.note = cleanText(req.body.note, 200);
  if (req.body?.dueDate !== undefined) invoice.dueDate = cleanText(req.body.dueDate, 10);

  saveStore(store);
  res.json({ invoice });
});

// Admin Record Payment (auto-approved)
app.post('/api/admin/payments', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const invoiceId = cleanText(req.body?.invoiceId, 40);
  const amount = cleanAmount(req.body?.amount);
  const method = ALLOWED_METHODS.includes(req.body?.method) ? (req.body.method as PaymentMethod) : 'cash';
  const transactionId = cleanText(req.body?.transactionId, 60);
  const note = cleanText(req.body?.note, 200);
  const paidAt = cleanText(req.body?.paidAt, 10) || new Date().toISOString().slice(0, 10);

  const invoice = store.invoices.find((inv) => inv.id === invoiceId);
  if (!invoice) {
    res.status(404).json({ error: 'বিলটি পাওয়া যায়নি।' });
    return;
  }
  if (amount <= 0) {
    res.status(400).json({ error: 'সঠিক টাকার পরিমাণ লিখুন।' });
    return;
  }

  const payment: Payment = {
    id: 'pay_' + crypto.randomUUID().slice(0, 8),
    receiptNo: nextReceiptNo(store),
    invoiceId: invoice.id,
    shopId: invoice.shopId,
    tenantId: invoice.tenantId,
    month: invoice.month,
    amount,
    method,
    transactionId,
    note,
    status: 'approved',
    submittedBy: 'admin',
    paidAt,
    reviewedAt: new Date().toISOString().slice(0, 10),
    reviewedBy: req.sessionUser!.name,
  };

  store.payments.push(payment);
  saveStore(store);
  res.status(201).json({ payment });
});

// Admin Approve or Reject a Shopkeeper's payment request
app.post('/api/admin/payments/:id/review', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const payment = store.payments.find((p) => p.id === req.params.id);
  if (!payment) {
    res.status(404).json({ error: 'পেমেন্ট অনুরোধ পাওয়া যায়নি।' });
    return;
  }

  const decision = req.body?.decision;
  if (decision !== 'approve' && decision !== 'reject') {
    res.status(400).json({ error: 'সঠিক সিদ্ধান্ত নির্বাচন করুন।' });
    return;
  }

  payment.status = decision === 'approve' ? 'approved' : 'rejected';
  payment.reviewedAt = new Date().toISOString().slice(0, 10);
  payment.reviewedBy = req.sessionUser!.name;
  payment.rejectReason = decision === 'reject' ? cleanText(req.body?.reason, 180) : undefined;

  saveStore(store);
  res.json({ payment });
});

// Notices
app.post('/api/admin/notices', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const title = cleanText(req.body?.title, 120);
  const body = cleanText(req.body?.body, 800);
  const priority = req.body?.priority === 'urgent' ? 'urgent' : 'normal';

  if (!title || !body) {
    res.status(400).json({ error: 'নোটিশের শিরোনাম ও বিবরণ লিখুন।' });
    return;
  }

  const store = getStore();
  const notice = {
    id: 'ntc_' + crypto.randomUUID().slice(0, 8),
    title,
    body,
    priority,
    createdAt: new Date().toISOString().slice(0, 10),
    createdBy: req.sessionUser!.name,
  } as const;

  store.notices.unshift({ ...notice });
  saveStore(store);
  res.status(201).json({ notice });
});

app.delete('/api/admin/notices/:id', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  store.notices = store.notices.filter((n) => n.id !== req.params.id);
  saveStore(store);
  res.json({ ok: true });
});

// Complaints review
app.put('/api/admin/complaints/:id', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const complaint = store.complaints.find((c) => c.id === req.params.id);
  if (!complaint) {
    res.status(404).json({ error: 'অভিযোগটি পাওয়া যায়নি।' });
    return;
  }

  if (ALLOWED_COMPLAINT_STATUSES.includes(req.body?.status)) {
    complaint.status = req.body.status;
  }
  if (req.body?.adminReply !== undefined) {
    complaint.adminReply = cleanText(req.body.adminReply, 500);
  }
  complaint.updatedAt = new Date().toISOString().slice(0, 10);

  saveStore(store);
  res.json({ complaint });
});

// ========================
// TENANT (দোকানদার) ROUTES
// ========================
app.get('/api/tenant/dashboard', requireAuth, requireTenant, (req: AuthedRequest, res: Response) => {
  runAutomaticMonthlyUpdate();
  const store = getStore();
  const tenantId = req.sessionUser!.tenantId!;
  const tenant = store.tenants.find((t) => t.id === tenantId && t.isActive);
  if (!tenant) {
    res.status(404).json({ error: 'দোকানদারের তথ্য পাওয়া যায়নি।' });
    return;
  }

  const shop = tenant.shopId ? store.shops.find((s) => s.id === tenant.shopId) ?? null : null;
  const invoices = store.invoices.filter((inv) => inv.tenantId === tenant.id);
  const payments = store.payments
    .filter((p) => p.tenantId === tenant.id)
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const notices = [...store.notices].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const complaints = store.complaints
    .filter((c) => c.tenantId === tenant.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  res.json({
    settings: store.settings,
    tenant: toSafeTenant(tenant),
    shop,
    invoices,
    payments,
    notices,
    complaints,
  });
});

// Tenant updates own profile info (strictly scoped to name, businessName, address)
app.put('/api/tenant/profile', requireAuth, requireTenant, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const tenantId = req.sessionUser!.tenantId!;
  const tenant = store.tenants.find((t) => t.id === tenantId && t.isActive);
  if (!tenant) {
    res.status(404).json({ error: 'দোকানদারের তথ্য পাওয়া যায়নি।' });
    return;
  }

  const name = cleanText(req.body?.name, 80);
  if (!name) {
    res.status(400).json({ error: 'আপনার নাম লিখুন।' });
    return;
  }
  tenant.name = name;
  if (req.body?.businessName !== undefined) {
    tenant.businessName = cleanText(req.body.businessName, 80);
  }
  if (req.body?.address !== undefined) {
    tenant.address = cleanText(req.body.address, 160);
  }
  tenant.profileUpdatedAt = new Date().toISOString();

  saveStore(store);
  res.json({ tenant: toSafeTenant(tenant) });
});

// Tenant submits a payment request (pending admin approval)
app.post('/api/tenant/payments', requireAuth, requireTenant, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const tenantId = req.sessionUser!.tenantId!;
  const invoiceId = cleanText(req.body?.invoiceId, 40);
  const amount = cleanAmount(req.body?.amount);
  const method = ALLOWED_METHODS.includes(req.body?.method) ? (req.body.method as PaymentMethod) : 'bkash';
  const transactionId = cleanText(req.body?.transactionId, 60);
  const note = cleanText(req.body?.note, 200);

  const invoice = store.invoices.find((inv) => inv.id === invoiceId && inv.tenantId === tenantId);
  if (!invoice) {
    res.status(404).json({ error: 'আপনার বিলটি পাওয়া যায়নি।' });
    return;
  }
  if (amount <= 0) {
    res.status(400).json({ error: 'সঠিক টাকার পরিমাণ লিখুন।' });
    return;
  }
  if ((method === 'bkash' || method === 'nagad' || method === 'rocket' || method === 'bank') && !transactionId) {
    res.status(400).json({ error: 'ট্রানজেকশন আইডি (TrxID) লিখুন।' });
    return;
  }

  const payment: Payment = {
    id: 'pay_' + crypto.randomUUID().slice(0, 8),
    receiptNo: nextReceiptNo(store),
    invoiceId: invoice.id,
    shopId: invoice.shopId,
    tenantId,
    month: invoice.month,
    amount,
    method,
    transactionId,
    note,
    status: 'pending',
    submittedBy: 'tenant',
    paidAt: new Date().toISOString().slice(0, 10),
  };

  store.payments.push(payment);
  saveStore(store);
  res.status(201).json({ payment });
});

// Tenant sends payment confirmation message (sender number & amount) even without an assigned shop/invoice
app.post('/api/tenant/payment-message', requireAuth, requireTenant, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const tenantId = req.sessionUser!.tenantId!;
  const tenant = store.tenants.find((t) => t.id === tenantId && t.isActive);
  if (!tenant) {
    res.status(404).json({ error: 'দোকানদারের তথ্য পাওয়া যায়নি।' });
    return;
  }

  const senderPhone = normalizePhone(cleanText(req.body?.senderPhone, 24));
  const amount = cleanAmount(req.body?.amount);
  const method = ALLOWED_METHODS.includes(req.body?.method) ? (req.body.method as PaymentMethod) : 'bkash';
  const transactionId = cleanText(req.body?.transactionId, 60);
  const extraNote = cleanText(req.body?.note, 150);

  if (senderPhone.length < 6) {
    res.status(400).json({ error: 'যে নাম্বার থেকে টাকা পাঠিয়েছেন তা সঠিকভাবে লিখুন।' });
    return;
  }
  if (amount <= 0) {
    res.status(400).json({ error: 'সঠিক টাকার পরিমাণ লিখুন।' });
    return;
  }

  // Link to the tenant's earliest unpaid/partial invoice if one exists; otherwise keep invoiceId empty
  const candidateInvoices = store.invoices
    .filter((inv) => inv.tenantId === tenantId)
    .sort((a, b) => a.month.localeCompare(b.month));
  const openInvoice = candidateInvoices.find((inv) => {
    const approvedPaid = store.payments
      .filter((p) => p.invoiceId === inv.id && p.status === 'approved')
      .reduce((sum, p) => sum + p.amount, 0);
    const total = calculateInvoiceTotal(inv);
    return approvedPaid < total;
  });

  const noteParts = [`পাঠানো নাম্বার: ${senderPhone}`];
  if (extraNote) {
    noteParts.push(extraNote);
  }

  const payment: Payment = {
    id: 'pay_' + crypto.randomUUID().slice(0, 8),
    receiptNo: nextReceiptNo(store),
    invoiceId: openInvoice?.id || '',
    shopId: openInvoice?.shopId || tenant.shopId || '',
    tenantId,
    month: openInvoice?.month || getBangladeshMonthKey(),
    amount,
    method,
    transactionId,
    note: noteParts.join(' · ').slice(0, 200),
    status: 'pending',
    submittedBy: 'tenant',
    paidAt: getBangladeshTodayIso(),
  };

  store.payments.push(payment);
  saveStore(store);
  res.status(201).json({ payment });
});

// Tenant submits complaint / maintenance request
app.post('/api/tenant/complaints', requireAuth, requireTenant, (req: AuthedRequest, res: Response) => {
  const store = getStore();
  const tenantId = req.sessionUser!.tenantId!;
  const tenant = store.tenants.find((t) => t.id === tenantId && t.isActive);
  if (!tenant) {
    res.status(404).json({ error: 'দোকানদারের তথ্য পাওয়া যায়নি।' });
    return;
  }

  const subject = cleanText(req.body?.subject, 120);
  const description = cleanText(req.body?.description, 600);
  if (!subject || !description) {
    res.status(400).json({ error: 'অভিযোগের বিষয় ও বিস্তারিত লিখুন।' });
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const complaint: Complaint = {
    id: 'cmp_' + crypto.randomUUID().slice(0, 8),
    shopId: tenant.shopId || '',
    tenantId: tenant.id,
    subject,
    description,
    status: 'open',
    adminReply: '',
    createdAt: today,
    updatedAt: today,
  };

  store.complaints.unshift(complaint);
  saveStore(store);
  res.status(201).json({ complaint });
});

// Start Vite middleware in dev or serve built static files in prod
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (
            filePath.endsWith('index.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  // Ensure current Bangladesh month bills exist on server startup and hourly thereafter.
  runAutomaticMonthlyUpdate();
  const monthlyTimer = setInterval(() => {
    runAutomaticMonthlyUpdate();
  }, 60 * 60 * 1000);
  monthlyTimer.unref();

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bhara Khata server listening on http://0.0.0.0:${PORT} (${isProd ? 'prod' : 'dev'})`);
  });

  process.on('SIGTERM', () => {
    clearInterval(monthlyTimer);
    server.close(() => process.exit(0));
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
