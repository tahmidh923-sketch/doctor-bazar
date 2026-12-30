import type {
  AdminDashboardPayload,
  ApplicationAgreement,
  SafeUser,
  TenantDashboardPayload,
} from '../types/domain';

export interface OfflineAuthStatus {
  setupRequired: boolean;
  marketName: string;
  address?: string;
  applicationAgreement?: ApplicationAgreement;
  settingsUpdatedAt?: string;
  agreementUpdatedAt?: string;
  user?: SafeUser | null;
}

export interface OfflineSessionSnapshot {
  version: 1;
  savedAt: string;
  user: SafeUser;
  authStatus: OfflineAuthStatus | null;
  adminData: AdminDashboardPayload | null;
  tenantData: TenantDashboardPayload | null;
}

export const OFFLINE_SESSION_KEY = 'bk_offline_session_v1';

interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage may be blocked in strict privacy contexts
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidSafeUser(value: unknown): value is SafeUser {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    (value.role === 'admin' || value.role === 'tenant') &&
    typeof value.name === 'string' &&
    typeof value.phone === 'string'
  );
}

export function isValidOfflineSnapshot(raw: unknown): raw is OfflineSessionSnapshot {
  if (!isRecord(raw)) return false;
  if (raw.version !== 1) return false;
  if (typeof raw.savedAt !== 'string' || !raw.savedAt) return false;
  if (!isValidSafeUser(raw.user)) return false;

  if (raw.user.role === 'admin') {
    return isRecord(raw.adminData) && isRecord(raw.adminData.settings);
  }
  return isRecord(raw.tenantData) && isRecord(raw.tenantData.settings);
}

function stripLargeDataUrls(payload: OfflineSessionSnapshot): OfflineSessionSnapshot {
  const MAX_INLINE = 120_000;
  const keepSmall = (val?: string) => (val && val.startsWith('data:image/') && val.length > MAX_INLINE ? '' : val);

  const nextSettings = (s: NonNullable<OfflineSessionSnapshot['adminData']>['settings']) => ({
    ...s,
    ownerAvatar: keepSmall(s.ownerAvatar),
    bkashQr: keepSmall(s.bkashQr),
    nagadQr: keepSmall(s.nagadQr),
  });

  return {
    ...payload,
    adminData: payload.adminData
      ? {
          ...payload.adminData,
          settings: nextSettings(payload.adminData.settings),
          tenants: payload.adminData.tenants.map((t) => ({
            ...t,
            avatarUrl: keepSmall(t.avatarUrl),
          })),
        }
      : null,
    tenantData: payload.tenantData
      ? {
          ...payload.tenantData,
          settings: nextSettings(payload.tenantData.settings),
          tenant: {
            ...payload.tenantData.tenant,
            avatarUrl: keepSmall(payload.tenantData.tenant.avatarUrl),
          },
        }
      : null,
  };
}

export function saveOfflineSnapshot(
  input: {
    user: SafeUser;
    authStatus: OfflineAuthStatus | null;
    adminData: AdminDashboardPayload | null;
    tenantData: TenantDashboardPayload | null;
    savedAt?: string;
  },
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  const payload: OfflineSessionSnapshot = {
    version: 1,
    savedAt: input.savedAt ?? new Date().toISOString(),
    user: input.user,
    authStatus: input.authStatus,
    adminData: input.adminData,
    tenantData: input.tenantData,
  };
  if (!isValidOfflineSnapshot(payload)) return false;

  try {
    storage.setItem(OFFLINE_SESSION_KEY, JSON.stringify(payload));
    return true;
  } catch {
    // QuotaExceededError (usually from base64 QR/avatar images): retry without oversized images
    // so text edits, numbers, settings, bills, and history always stay saved offline.
    try {
      storage.setItem(OFFLINE_SESSION_KEY, JSON.stringify(stripLargeDataUrls(payload)));
      return true;
    } catch {
      return false;
    }
  }
}

export function loadOfflineSnapshot(
  storage: StorageLike | null = getDefaultStorage(),
): OfflineSessionSnapshot | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(OFFLINE_SESSION_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidOfflineSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function clearOfflineSnapshot(
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(OFFLINE_SESSION_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function isOfflineLikeError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (typeof err === 'object' && err !== null) {
    const status = (err as { status?: unknown }).status;
    if (status === 0 || status === 502 || status === 503 || status === 504) {
      return true;
    }
  }
  if (err instanceof TypeError) {
    return true;
  }
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return (
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('network request failed') ||
      msg.includes('load failed') ||
      msg.includes('ইন্টারনেট সংযোগ নেই')
    );
  }
  return false;
}
