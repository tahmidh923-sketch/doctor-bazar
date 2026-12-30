import assert from 'node:assert/strict';
import test from 'node:test';
import type { AdminDashboardPayload, TenantDashboardPayload } from '../types/domain';
import { cloneDefaultAgreement } from './agreementConfig';
import {
  applyPersistentEditsToAdmin,
  applyPersistentEditsToTenant,
  loadPersistentEdits,
  markEditSynced,
  recordAdminAvatarEdit,
  recordAgreementEdit,
  recordEmailPrefsEdit,
  recordSettingsEdit,
  recordTenantAvatarEdit,
  recordTenantProfileEdit,
} from './persistentEdits';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

const baseSettings = {
  marketName: 'ডাক্তার বাজার',
  address: 'মৃধারহাট',
  ownerName: 'Tahmid',
  ownerPhone: '01796221450',
  currencySymbol: '৳',
  defaultDueDay: 5,
  rentReminderStartDay: 4,
  bkashNumber: '01796221450',
  nagadNumber: '01796221450',
  applicationAgreement: cloneDefaultAgreement(),
  autoMonthlyBilling: true,
};

test('pending local edits override stale server data until synced', () => {
  const storage = createMemoryStorage();
  const customAgreement = cloneDefaultAgreement();
  customAgreement.headingBn = 'আমার নতুন চুক্তিনামা';

  recordSettingsEdit(
    {
      marketName: 'নতুন ডাক্তার বাজার',
      address: 'নতুন ঠিকানা',
      ownerName: 'Safayet',
      bkashNumber: '01796221450',
      nagadNumber: '01796221450',
      defaultDueDay: 7,
      rentReminderStartDay: 3,
      autoMonthlyBilling: true,
    },
    true,
    storage,
  );
  recordAgreementEdit(customAgreement, true, storage);
  recordEmailPrefsEdit(
    'admin',
    undefined,
    { email: 'owner@gmail.com', enabled: true, mode: 'selected', selected: ['payments'] },
    true,
    storage,
  );

  const adminPayload: AdminDashboardPayload = {
    settings: baseSettings,
    shops: [],
    tenants: [],
    invoices: [],
    payments: [],
    notices: [],
    complaints: [],
  };

  const merged = applyPersistentEditsToAdmin(adminPayload, loadPersistentEdits(storage));
  assert.equal(merged.settings.marketName, 'নতুন ডাক্তার বাজার');
  assert.equal(merged.settings.defaultDueDay, 7);
  assert.equal(merged.settings.applicationAgreement?.headingBn, 'আমার নতুন চুক্তিনামা');
  assert.equal(merged.adminEmailPrefs?.email, 'owner@gmail.com');

  markEditSynced('settings', undefined, storage);
  markEditSynced('agreement', undefined, storage);
  markEditSynced('adminEmailPrefs', undefined, storage);

  // Server has NO timestamp (e.g., container restarted / reset to default): keep saved edits!
  const againstResetServer = applyPersistentEditsToAdmin(adminPayload, loadPersistentEdits(storage));
  assert.equal(againstResetServer.settings.marketName, 'নতুন ডাক্তার বাজার');
  assert.equal(againstResetServer.settings.applicationAgreement?.headingBn, 'আমার নতুন চুক্তিনামা');
  assert.equal(againstResetServer.adminEmailPrefs, undefined);

  // Server has a NEWER timestamp than the saved edit: accept the newer server text!
  const futureIso = new Date(Date.now() + 60_000).toISOString();
  const againstNewerServer = applyPersistentEditsToAdmin(
    {
      ...adminPayload,
      settings: {
        ...baseSettings,
        marketName: 'সার্ভারের নতুন নাম',
        updatedAt: futureIso,
        agreementUpdatedAt: futureIso,
      },
    },
    loadPersistentEdits(storage),
  );
  assert.equal(againstNewerServer.settings.marketName, 'সার্ভারের নতুন নাম');
  assert.equal(
    againstNewerServer.settings.applicationAgreement?.headingBn,
    baseSettings.applicationAgreement.headingBn,
  );
});

test('tenant profile and email edits persist per tenant ID until synced', () => {
  const storage = createMemoryStorage();
  recordTenantProfileEdit(
    'ten_1',
    { name: 'রহিম উদ্দিন', businessName: 'রহিম স্টোর', address: 'মৃধারহাট উত্তর' },
    true,
    storage,
  );
  recordEmailPrefsEdit(
    'tenant',
    'ten_1',
    { email: 'rahim@gmail.com', enabled: true, mode: 'all', selected: ['rent_reminder'] },
    true,
    storage,
  );

  const tenantPayload: TenantDashboardPayload = {
    settings: baseSettings,
    tenant: {
      id: 'ten_1',
      name: 'Old Name',
      businessName: 'Old Biz',
      phone: '01711223344',
      nid: '',
      address: 'Old Addr',
      shopId: null,
      advancePaid: 0,
      moveInDate: '2026-12-01',
      hasPassword: true,
      isActive: true,
      createdAt: '2026-12-01',
    },
    shop: null,
    invoices: [],
    payments: [],
    notices: [],
    complaints: [],
  };

  const merged = applyPersistentEditsToTenant(tenantPayload, loadPersistentEdits(storage));
  assert.equal(merged.tenant.name, 'রহিম উদ্দিন');
  assert.equal(merged.tenant.businessName, 'রহিম স্টোর');
  assert.equal(merged.tenant.emailPrefs?.email, 'rahim@gmail.com');
  assert.equal(merged.tenant.emailPrefs?.enabled, true);

  markEditSynced('tenantProfile', 'ten_1', storage);
  // After sync, if the server resets / has no timestamp, saved profile still wins!
  const afterProfileSync = applyPersistentEditsToTenant(tenantPayload, loadPersistentEdits(storage));
  assert.equal(afterProfileSync.tenant.name, 'রহিম উদ্দিন');
  assert.equal(afterProfileSync.tenant.businessName, 'রহিম স্টোর');
  assert.equal(afterProfileSync.tenant.emailPrefs?.email, 'rahim@gmail.com');

  // If the server explicitly has a newer timestamp, the newer server value wins.
  const futureIso = new Date(Date.now() + 60_000).toISOString();
  const againstNewerServer = applyPersistentEditsToTenant(
    {
      ...tenantPayload,
      tenant: {
        ...tenantPayload.tenant,
        name: 'সার্ভারের নতুন নাম',
        profileUpdatedAt: futureIso,
      },
    },
    loadPersistentEdits(storage),
  );
  assert.equal(againstNewerServer.tenant.name, 'সার্ভারের নতুন নাম');
});

test('admin and tenant avatars persist across server resets until explicitly replaced', () => {
  const storage = createMemoryStorage();
  const adminPhoto = 'data:image/jpeg;base64,ADMIN_CUSTOM_AVATAR';
  const tenantPhoto = 'data:image/jpeg;base64,TENANT_CUSTOM_AVATAR';
  const savedTime = '2026-12-24T10:00:00.000Z';

  recordAdminAvatarEdit(adminPhoto, false, storage, savedTime);
  recordTenantAvatarEdit('ten_1', tenantPhoto, false, storage, savedTime);

  const adminPayload: AdminDashboardPayload = {
    settings: { ...baseSettings, ownerAvatar: '/owner-avatar.jpg' },
    shops: [],
    tenants: [
      {
        id: 'ten_1',
        name: 'রহিম',
        businessName: 'রহিম স্টোর',
        phone: '01711223344',
        nid: '',
        address: 'মৃধারহাট',
        avatarUrl: '',
        shopId: null,
        advancePaid: 0,
        moveInDate: '2026-12-01',
        hasPassword: true,
        isActive: true,
        createdAt: '2026-12-01',
      },
    ],
    invoices: [],
    payments: [],
    notices: [],
    complaints: [],
  };

  const mergedAdmin = applyPersistentEditsToAdmin(adminPayload, loadPersistentEdits(storage));
  assert.equal(mergedAdmin.settings.ownerAvatar, adminPhoto);
  assert.equal(mergedAdmin.tenants[0].avatarUrl, tenantPhoto);

  // Server explicitly has a newer avatar upload timestamp -> server wins cleanly.
  const newerAdmin = applyPersistentEditsToAdmin(
    {
      ...adminPayload,
      settings: {
        ...baseSettings,
        ownerAvatar: 'data:image/jpeg;base64,NEWER_SERVER_AVATAR',
        ownerAvatarUpdatedAt: '2026-12-25T10:00:00.000Z',
      },
      tenants: [
        {
          ...adminPayload.tenants[0],
          avatarUrl: 'data:image/jpeg;base64,NEWER_TENANT_AVATAR',
          avatarUpdatedAt: '2026-12-25T10:00:00.000Z',
        },
      ],
    },
    loadPersistentEdits(storage),
  );
  assert.equal(newerAdmin.settings.ownerAvatar, 'data:image/jpeg;base64,NEWER_SERVER_AVATAR');
  assert.equal(newerAdmin.tenants[0].avatarUrl, 'data:image/jpeg;base64,NEWER_TENANT_AVATAR');

  // Tenant dashboard view also preserves local avatar when server resets to empty.
  const mergedTenant = applyPersistentEditsToTenant(
    {
      settings: { ...baseSettings, ownerAvatar: '/owner-avatar.jpg' },
      tenant: adminPayload.tenants[0],
      shop: null,
      invoices: [],
      payments: [],
      notices: [],
      complaints: [],
    },
    loadPersistentEdits(storage),
  );
  assert.equal(mergedTenant.tenant.avatarUrl, tenantPhoto);
});
