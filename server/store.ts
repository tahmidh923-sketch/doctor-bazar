import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  Complaint,
  EmailNotificationPrefs,
  Invoice,
  MarketSettings,
  Notice,
  Payment,
  Shop,
  Tenant,
} from '../src/types/domain';
import type { StoredTenant } from './seed';
import {
  cloneDefaultAgreement,
  normalizeApplicationAgreement,
} from '../src/utils/agreementConfig.ts';

export interface AdminRecord {
  id: string;
  name: string;
  phone: string;
  passwordHash: string;
  passwordSalt: string;
  emailPrefs?: EmailNotificationPrefs;
  createdAt: string;
}

export interface DatabaseState {
  admin: AdminRecord | null;
  settings: MarketSettings;
  shops: Shop[];
  tenants: StoredTenant[];
  invoices: Invoice[];
  payments: Payment[];
  notices: Notice[];
  complaints: Complaint[];
  receiptSeq: number;
  sessionSecret?: string;
}

const PRIMARY_DATA_DIR = path.resolve(process.cwd(), 'data');
const FALLBACK_DATA_DIR = path.resolve(os.tmpdir(), 'bhara-khata-data');
let activeDataDir = PRIMARY_DATA_DIR;

function getStorePath(dir: string): string {
  return path.resolve(dir, 'store.json');
}

function ensureSafeStorePath(dir: string, targetPath: string): void {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(dir + path.sep)) {
    throw new Error('Invalid store path boundary');
  }
}

function ensureWritableDir(): string {
  for (const dir of [activeDataDir, FALLBACK_DATA_DIR]) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.accessSync(dir, fs.constants.W_OK);
      activeDataDir = dir;
      return dir;
    } catch {
      // Try fallback directory if primary path is read-only
    }
  }
  return FALLBACK_DATA_DIR;
}

function createDefaultState(): DatabaseState {
  return {
    admin: null,
    settings: {
      marketName: 'ডাক্তার বাজার',
      address: 'মৃধারহাট, মুলাদী, বরিশাল',
      ownerName: 'Safayet Hossain Tahmid',
      ownerPhone: '',
      ownerAvatar: '/owner-avatar.jpg',
      currencySymbol: '৳',
      defaultDueDay: 5,
      rentReminderStartDay: 4,
      bkashNumber: '01796221450',
      nagadNumber: '01796221450',
      bkashQr: '',
      nagadQr: '',
      applicationAgreement: cloneDefaultAgreement(),
      autoMonthlyBilling: true,
    },
    shops: [],
    tenants: [],
    invoices: [],
    payments: [],
    notices: [],
    complaints: [],
    receiptSeq: 26106,
  };
}

let cachedState: DatabaseState | null = null;

export function getStore(): DatabaseState {
  if (cachedState) return cachedState;

  const dir = ensureWritableDir();
  const storePath = getStorePath(dir);
  ensureSafeStorePath(dir, storePath);

  if (fs.existsSync(storePath)) {
    try {
      const raw = fs.readFileSync(storePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      const base = createDefaultState();
      cachedState = {
        ...base,
        ...parsed,
        settings: {
          ...base.settings,
          ...(parsed.settings ?? {}),
          applicationAgreement: normalizeApplicationAgreement(parsed.settings?.applicationAgreement),
          autoMonthlyBilling: parsed.settings?.autoMonthlyBilling !== false,
          rentReminderStartDay:
            typeof parsed.settings?.rentReminderStartDay === 'number' &&
            parsed.settings.rentReminderStartDay >= 1 &&
            parsed.settings.rentReminderStartDay <= 28
              ? Math.round(parsed.settings.rentReminderStartDay)
              : 4,
        },
        shops: Array.isArray(parsed.shops) ? parsed.shops : [],
        tenants: Array.isArray(parsed.tenants) ? parsed.tenants : [],
        invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
        payments: Array.isArray(parsed.payments) ? parsed.payments : [],
        notices: Array.isArray(parsed.notices) ? parsed.notices : [],
        complaints: Array.isArray(parsed.complaints) ? parsed.complaints : [],
        receiptSeq: typeof parsed.receiptSeq === 'number' ? parsed.receiptSeq : base.receiptSeq,
        sessionSecret:
          typeof parsed.sessionSecret === 'string' && parsed.sessionSecret.length >= 32
            ? parsed.sessionSecret
            : undefined,
      };
      return cachedState;
    } catch (err) {
      // Never silently overwrite unreadable user data; save a timestamped backup first.
      try {
        const backupPath = path.resolve(dir, `store.corrupt.${Date.now()}.json`);
        ensureSafeStorePath(dir, backupPath);
        fs.copyFileSync(storePath, backupPath);
        console.error('store.json could not be parsed; backed up to:', backupPath, err);
      } catch (backupErr) {
        console.error('store.json could not be parsed or backed up:', backupErr, err);
      }
      cachedState = createDefaultState();
      return cachedState;
    }
  }

  cachedState = createDefaultState();
  saveStore(cachedState);
  return cachedState;
}

export function getOrCreateSessionSecret(): string {
  const store = getStore();
  if (typeof store.sessionSecret === 'string' && store.sessionSecret.length >= 32) {
    return store.sessionSecret;
  }
  const secret = crypto.randomBytes(32).toString('hex');
  store.sessionSecret = secret;
  saveStore(store);
  return secret;
}

export function saveStore(state: DatabaseState): void {
  cachedState = state;
  try {
    const dir = ensureWritableDir();
    const storePath = getStorePath(dir);
    ensureSafeStorePath(dir, storePath);
    const tmpPath = path.resolve(dir, `store.${crypto.randomUUID()}.tmp`);
    ensureSafeStorePath(dir, tmpPath);
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpPath, storePath);
  } catch (err) {
    console.warn('Could not persist store to disk; keeping state in memory:', err);
  }
}

export function toSafeTenant(tenant: StoredTenant): Tenant {
  const { passwordHash, passwordSalt, ...rest } = tenant;
  return {
    ...rest,
    hasPassword: Boolean(passwordHash && passwordSalt),
  };
}

export function nextReceiptNo(state: DatabaseState): string {
  const no = `BK-${state.receiptSeq}`;
  state.receiptSeq += 1;
  return no;
}
