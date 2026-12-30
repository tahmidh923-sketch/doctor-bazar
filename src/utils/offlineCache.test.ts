import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OFFLINE_SESSION_KEY,
  clearOfflineSnapshot,
  isOfflineLikeError,
  isValidOfflineSnapshot,
  loadOfflineSnapshot,
  saveOfflineSnapshot,
} from './offlineCache.ts';
import type { AdminDashboardPayload, SafeUser, TenantDashboardPayload } from '../types/domain.ts';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

const sampleAdmin: SafeUser = {
  id: 'adm_1',
  role: 'admin',
  name: 'মালিক',
  phone: '01700000000',
  marketName: 'ডাক্তার বাজার',
};

const sampleTenant: SafeUser = {
  id: 'ten_1',
  role: 'tenant',
  name: 'রহমান',
  phone: '01800000000',
  tenantId: 'ten_1',
  marketName: 'ডাক্তার বাজার',
};

const sampleSettings = {
  marketName: 'ডাক্তার বাজার',
  address: 'মৃধারহাট, মুলাদী, বরিশাল',
  ownerName: 'মালিক',
  ownerPhone: '01700000000',
  currencySymbol: '৳',
  defaultDueDay: 5,
  bkashNumber: '01700000000',
  nagadNumber: '01800000000',
};

test('saveOfflineSnapshot and loadOfflineSnapshot persist admin session safely', () => {
  const storage = createMemoryStorage();
  const adminData = {
    settings: sampleSettings,
    shops: [],
    tenants: [],
    invoices: [],
    payments: [],
    notices: [],
    complaints: [],
  } as AdminDashboardPayload;

  const saved = saveOfflineSnapshot(
    {
      user: sampleAdmin,
      authStatus: { setupRequired: false, marketName: 'ডাক্তার বাজার', user: sampleAdmin },
      adminData,
      tenantData: null,
      savedAt: '2026-12-22T10:00:00.000Z',
    },
    storage,
  );

  assert.equal(saved, true);
  const loaded = loadOfflineSnapshot(storage);
  assert.ok(loaded);
  assert.equal(loaded.user.id, 'adm_1');
  assert.equal(loaded.adminData?.settings.marketName, 'ডাক্তার বাজার');
  assert.equal(loaded.savedAt, '2026-12-22T10:00:00.000Z');
});

test('saveOfflineSnapshot rejects incomplete tenant payloads and clearOfflineSnapshot removes cache', () => {
  const storage = createMemoryStorage();
  assert.equal(
    saveOfflineSnapshot(
      {
        user: sampleTenant,
        authStatus: null,
        adminData: null,
        tenantData: null,
      },
      storage,
    ),
    false,
  );

  const tenantData = {
    settings: sampleSettings,
    shop: null,
    tenant: {
      id: 'ten_1',
      name: 'রহমান',
      businessName: 'ফার্মেসি',
      phone: '01800000000',
      nid: '',
      address: '',
      shopId: null,
      advancePaid: 0,
      moveInDate: '2026-01-01',
      hasPassword: true,
      isActive: true,
      createdAt: '2026-01-01',
    },
    invoices: [],
    payments: [],
    notices: [],
    complaints: [],
  } as TenantDashboardPayload;

  assert.equal(
    saveOfflineSnapshot(
      {
        user: sampleTenant,
        authStatus: null,
        adminData: null,
        tenantData,
      },
      storage,
    ),
    true,
  );
  assert.ok(loadOfflineSnapshot(storage));

  clearOfflineSnapshot(storage);
  assert.equal(storage.getItem(OFFLINE_SESSION_KEY), null);
  assert.equal(loadOfflineSnapshot(storage), null);
});

test('isValidOfflineSnapshot rejects corrupted entries and isOfflineLikeError detects offline failures', () => {
  assert.equal(isValidOfflineSnapshot(null), false);
  assert.equal(isValidOfflineSnapshot({ version: 2 }), false);
  assert.equal(isValidOfflineSnapshot({ version: 1, savedAt: 'now', user: { role: 'admin' } }), false);

  assert.equal(isOfflineLikeError(new TypeError('Failed to fetch')), true);
  assert.equal(isOfflineLikeError({ status: 0, message: 'offline' }), true);
  assert.equal(isOfflineLikeError({ status: 503, message: 'down' }), true);
  assert.equal(isOfflineLikeError({ status: 401, message: 'unauthorized' }), false);
});
