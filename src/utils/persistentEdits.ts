import type {
  AdminDashboardPayload,
  ApplicationAgreement,
  EmailNotificationPrefs,
  MarketSettings,
  TenantDashboardPayload,
} from '../types/domain';
import { normalizeApplicationAgreement } from './agreementConfig';
import { normalizeEmailPrefs } from './emailSettings';

export const PERSISTENT_EDITS_KEY = 'bk_persistent_edits_v1';
export const AGREEMENT_DRAFT_KEY = 'bk_agreement_draft_v1';
export const SETTINGS_DRAFT_KEY = 'bk_settings_draft_v1';

export interface PersistentSettingsOverride {
  marketName: string;
  address: string;
  ownerName: string;
  bkashNumber: string;
  nagadNumber: string;
  defaultDueDay: number;
  rentReminderStartDay: number;
  autoMonthlyBilling: boolean;
}

export interface PersistentTenantProfileOverride {
  name: string;
  businessName: string;
  address: string;
}

export interface PersistentEditsState {
  version: 1;
  updatedAt: string;
  settings?: {
    data: PersistentSettingsOverride;
    pendingSync: boolean;
    savedAt: string;
  };
  agreement?: {
    data: ApplicationAgreement;
    pendingSync: boolean;
    savedAt: string;
  };
  adminAvatar?: {
    data: string;
    pendingSync: boolean;
    savedAt: string;
  };
  adminEmailPrefs?: {
    data: EmailNotificationPrefs;
    pendingSync: boolean;
    savedAt: string;
  };
  tenantAvatar?: Record<
    string,
    {
      data: string;
      pendingSync: boolean;
      savedAt: string;
    }
  >;
  tenantProfile?: Record<
    string,
    {
      data: PersistentTenantProfileOverride;
      pendingSync: boolean;
      savedAt: string;
    }
  >;
  tenantEmailPrefs?: Record<
    string,
    {
      data: EmailNotificationPrefs;
      pendingSync: boolean;
      savedAt: string;
    }
  >;
}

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
    // Ignore storage access errors in strict contexts
  }
  return null;
}

export function createEmptyPersistentEdits(): PersistentEditsState {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
  };
}

export function loadPersistentEdits(
  storage: StorageLike | null = getDefaultStorage(),
): PersistentEditsState {
  if (!storage) return createEmptyPersistentEdits();
  try {
    const raw = storage.getItem(PERSISTENT_EDITS_KEY);
    if (!raw) return createEmptyPersistentEdits();
    const parsed = JSON.parse(raw) as Partial<PersistentEditsState>;
    if (!parsed || parsed.version !== 1 || typeof parsed !== 'object') {
      return createEmptyPersistentEdits();
    }
    return {
      version: 1,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      settings: parsed.settings,
      agreement: parsed.agreement,
      adminAvatar: parsed.adminAvatar,
      adminEmailPrefs: parsed.adminEmailPrefs,
      tenantAvatar: parsed.tenantAvatar,
      tenantProfile: parsed.tenantProfile,
      tenantEmailPrefs: parsed.tenantEmailPrefs,
    };
  } catch {
    return createEmptyPersistentEdits();
  }
}

export function savePersistentEdits(
  state: PersistentEditsState,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(
      PERSISTENT_EDITS_KEY,
      JSON.stringify({
        ...state,
        version: 1,
        updatedAt: new Date().toISOString(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function recordSettingsEdit(
  data: PersistentSettingsOverride,
  pendingSync: boolean,
  storage: StorageLike | null = getDefaultStorage(),
  savedAtOverride?: string,
): PersistentEditsState {
  const current = loadPersistentEdits(storage);
  const savedAt = savedAtOverride || new Date().toISOString();
  const next: PersistentEditsState = {
    ...current,
    updatedAt: savedAt,
    settings: { data: { ...data }, pendingSync, savedAt },
  };
  savePersistentEdits(next, storage);
  return next;
}

export function recordAgreementEdit(
  data: ApplicationAgreement,
  pendingSync: boolean,
  storage: StorageLike | null = getDefaultStorage(),
  savedAtOverride?: string,
): PersistentEditsState {
  const current = loadPersistentEdits(storage);
  const savedAt = savedAtOverride || new Date().toISOString();
  const next: PersistentEditsState = {
    ...current,
    updatedAt: savedAt,
    agreement: {
      data: normalizeApplicationAgreement(data),
      pendingSync,
      savedAt,
    },
  };
  savePersistentEdits(next, storage);
  return next;
}

export function recordEmailPrefsEdit(
  role: 'admin' | 'tenant',
  tenantId: string | undefined,
  data: EmailNotificationPrefs,
  pendingSync: boolean,
  storage: StorageLike | null = getDefaultStorage(),
): PersistentEditsState {
  const current = loadPersistentEdits(storage);
  const normalized = normalizeEmailPrefs(data);
  const savedAt = new Date().toISOString();
  const next: PersistentEditsState = {
    ...current,
    updatedAt: savedAt,
  };

  if (role === 'admin') {
    next.adminEmailPrefs = { data: normalized, pendingSync, savedAt };
  } else if (tenantId) {
    next.tenantEmailPrefs = {
      ...(current.tenantEmailPrefs ?? {}),
      [tenantId]: { data: normalized, pendingSync, savedAt },
    };
  }
  savePersistentEdits(next, storage);
  return next;
}

export function recordAdminAvatarEdit(
  avatarUrl: string,
  pendingSync: boolean,
  storage: StorageLike | null = getDefaultStorage(),
  savedAtOverride?: string,
): PersistentEditsState {
  const current = loadPersistentEdits(storage);
  const savedAt = savedAtOverride || new Date().toISOString();
  const next: PersistentEditsState = {
    ...current,
    updatedAt: savedAt,
    adminAvatar: { data: avatarUrl, pendingSync, savedAt },
  };
  savePersistentEdits(next, storage);
  return next;
}

export function recordTenantAvatarEdit(
  tenantId: string,
  avatarUrl: string,
  pendingSync: boolean,
  storage: StorageLike | null = getDefaultStorage(),
  savedAtOverride?: string,
): PersistentEditsState {
  const current = loadPersistentEdits(storage);
  const savedAt = savedAtOverride || new Date().toISOString();
  const next: PersistentEditsState = {
    ...current,
    updatedAt: savedAt,
    tenantAvatar: {
      ...(current.tenantAvatar ?? {}),
      [tenantId]: { data: avatarUrl, pendingSync, savedAt },
    },
  };
  savePersistentEdits(next, storage);
  return next;
}

export function recordTenantProfileEdit(
  tenantId: string,
  data: PersistentTenantProfileOverride,
  pendingSync: boolean,
  storage: StorageLike | null = getDefaultStorage(),
  savedAtOverride?: string,
): PersistentEditsState {
  const current = loadPersistentEdits(storage);
  const savedAt = savedAtOverride || new Date().toISOString();
  const next: PersistentEditsState = {
    ...current,
    updatedAt: savedAt,
    tenantProfile: {
      ...(current.tenantProfile ?? {}),
      [tenantId]: { data: { ...data }, pendingSync, savedAt },
    },
  };
  savePersistentEdits(next, storage);
  return next;
}

export function markEditSynced(
  key:
    | 'settings'
    | 'agreement'
    | 'adminAvatar'
    | 'adminEmailPrefs'
    | 'tenantAvatar'
    | 'tenantEmailPrefs'
    | 'tenantProfile',
  tenantId?: string,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  const current = loadPersistentEdits(storage);
  let changed = false;

  if (key === 'settings' && current.settings?.pendingSync) {
    current.settings = { ...current.settings, pendingSync: false };
    changed = true;
  } else if (key === 'agreement' && current.agreement?.pendingSync) {
    current.agreement = { ...current.agreement, pendingSync: false };
    changed = true;
  } else if (key === 'adminAvatar' && current.adminAvatar?.pendingSync) {
    current.adminAvatar = { ...current.adminAvatar, pendingSync: false };
    changed = true;
  } else if (key === 'adminEmailPrefs' && current.adminEmailPrefs?.pendingSync) {
    current.adminEmailPrefs = { ...current.adminEmailPrefs, pendingSync: false };
    changed = true;
  } else if (key === 'tenantAvatar' && tenantId && current.tenantAvatar?.[tenantId]?.pendingSync) {
    current.tenantAvatar = {
      ...current.tenantAvatar,
      [tenantId]: { ...current.tenantAvatar[tenantId], pendingSync: false },
    };
    changed = true;
  } else if (key === 'tenantEmailPrefs' && tenantId && current.tenantEmailPrefs?.[tenantId]?.pendingSync) {
    current.tenantEmailPrefs = {
      ...current.tenantEmailPrefs,
      [tenantId]: { ...current.tenantEmailPrefs[tenantId], pendingSync: false },
    };
    changed = true;
  } else if (key === 'tenantProfile' && tenantId && current.tenantProfile?.[tenantId]?.pendingSync) {
    current.tenantProfile = {
      ...current.tenantProfile,
      [tenantId]: { ...current.tenantProfile[tenantId], pendingSync: false },
    };
    changed = true;
  }

  if (changed) {
    savePersistentEdits(current, storage);
  }
}

export function isLocalEditNewer(localSavedAt?: string, serverUpdatedAt?: string): boolean {
  if (!localSavedAt) return false;
  const localMs = Date.parse(localSavedAt);
  if (!Number.isFinite(localMs)) return false;
  if (!serverUpdatedAt) return true;
  const serverMs = Date.parse(serverUpdatedAt);
  if (!Number.isFinite(serverMs)) return true;
  return localMs > serverMs;
}

export function applyPersistentEditsToSettings(
  settings: MarketSettings,
  edits: PersistentEditsState,
  options?: { forceAll?: boolean },
): MarketSettings {
  let next: MarketSettings = settings;
  const useSettings =
    edits.settings &&
    (options?.forceAll ||
      edits.settings.pendingSync ||
      isLocalEditNewer(edits.settings.savedAt, settings.updatedAt));
  const useAgreement =
    edits.agreement &&
    (options?.forceAll ||
      edits.agreement.pendingSync ||
      isLocalEditNewer(edits.agreement.savedAt, settings.agreementUpdatedAt));

  const useAdminAvatar =
    edits.adminAvatar &&
    (options?.forceAll ||
      edits.adminAvatar.pendingSync ||
      isLocalEditNewer(edits.adminAvatar.savedAt, settings.ownerAvatarUpdatedAt));

  if (useSettings && edits.settings) {
    next = {
      ...next,
      ...edits.settings.data,
      updatedAt: edits.settings.savedAt,
    };
  }
  if (useAgreement && edits.agreement) {
    next = {
      ...next,
      applicationAgreement: normalizeApplicationAgreement(edits.agreement.data),
      agreementUpdatedAt: edits.agreement.savedAt,
    };
  }
  if (useAdminAvatar && edits.adminAvatar) {
    next = {
      ...next,
      ownerAvatar: edits.adminAvatar.data,
      ownerAvatarUpdatedAt: edits.adminAvatar.savedAt,
    };
  }
  return next;
}

export function applyPersistentEditsToAdmin(
  payload: AdminDashboardPayload,
  edits: PersistentEditsState,
  options?: { forceAll?: boolean },
): AdminDashboardPayload {
  const nextSettings = applyPersistentEditsToSettings(payload.settings, edits, options);
  const useEmailPrefs =
    edits.adminEmailPrefs && (options?.forceAll || edits.adminEmailPrefs.pendingSync);

  const nextTenants =
    edits.tenantProfile || edits.tenantAvatar
      ? payload.tenants.map((t) => {
          const pEdit = edits.tenantProfile?.[t.id];
          const aEdit = edits.tenantAvatar?.[t.id];
          const useP =
            pEdit &&
            (options?.forceAll ||
              pEdit.pendingSync ||
              isLocalEditNewer(pEdit.savedAt, t.profileUpdatedAt));
          const useA =
            aEdit &&
            (options?.forceAll ||
              aEdit.pendingSync ||
              isLocalEditNewer(aEdit.savedAt, t.avatarUpdatedAt));
          if (!useP && !useA) return t;
          return {
            ...t,
            ...(useP ? pEdit!.data : {}),
            ...(useP ? { profileUpdatedAt: pEdit!.savedAt } : {}),
            ...(useA ? { avatarUrl: aEdit!.data, avatarUpdatedAt: aEdit!.savedAt } : {}),
          };
        })
      : payload.tenants;

  return {
    ...payload,
    settings: nextSettings,
    tenants: nextTenants,
    adminEmailPrefs: useEmailPrefs
      ? normalizeEmailPrefs(edits.adminEmailPrefs!.data)
      : payload.adminEmailPrefs,
  };
}

export function applyPersistentEditsToTenant(
  payload: TenantDashboardPayload,
  edits: PersistentEditsState,
  options?: { forceAll?: boolean },
): TenantDashboardPayload {
  const tenantId = payload.tenant.id;
  const nextSettings = applyPersistentEditsToSettings(payload.settings, edits, options);
  const profileEdit = edits.tenantProfile?.[tenantId];
  const avatarEdit = edits.tenantAvatar?.[tenantId];
  const emailEdit = edits.tenantEmailPrefs?.[tenantId];

  const useProfile =
    profileEdit &&
    (options?.forceAll ||
      profileEdit.pendingSync ||
      isLocalEditNewer(profileEdit.savedAt, payload.tenant.profileUpdatedAt));
  const useAvatar =
    avatarEdit &&
    (options?.forceAll ||
      avatarEdit.pendingSync ||
      isLocalEditNewer(avatarEdit.savedAt, payload.tenant.avatarUpdatedAt));
  const useEmail =
    emailEdit &&
    (options?.forceAll ||
      emailEdit.pendingSync ||
      isLocalEditNewer(emailEdit.savedAt, payload.tenant.emailPrefsUpdatedAt));

  return {
    ...payload,
    settings: nextSettings,
    tenant: {
      ...payload.tenant,
      ...(useProfile ? profileEdit!.data : {}),
      ...(useProfile ? { profileUpdatedAt: profileEdit!.savedAt } : {}),
      ...(useAvatar ? { avatarUrl: avatarEdit!.data, avatarUpdatedAt: avatarEdit!.savedAt } : {}),
      emailPrefs: useEmail ? normalizeEmailPrefs(emailEdit!.data) : payload.tenant.emailPrefs,
      ...(useEmail ? { emailPrefsUpdatedAt: emailEdit!.savedAt } : {}),
    },
  };
}

export function saveLocalDraft<T>(
  key: string,
  value: T,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors on drafts
  }
}

export function loadLocalDraft<T>(
  key: string,
  storage: StorageLike | null = getDefaultStorage(),
): T | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function clearLocalDraft(
  key: string,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}
