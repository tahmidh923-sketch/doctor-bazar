import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthScreen } from './components/AuthScreen';
import { IntroSplash } from './components/IntroSplash';
import { TenantDashboard } from './components/TenantDashboard';
import type {
  AdminDashboardPayload,
  ApplicationAgreement,
  MarketSettings,
  SafeUser,
  TenantDashboardPayload,
} from './types/domain';
import { signOut } from 'firebase/auth';
import { auth } from './firebase';
import { resolveFirebaseAuthStatus } from './services/firebaseBackend';
import { apiFetch, setApiBackendMode } from './utils/api';
import {
  clearOfflineSnapshot,
  isOfflineLikeError,
  loadOfflineSnapshot,
  saveOfflineSnapshot,
  type OfflineAuthStatus,
} from './utils/offlineCache';
import {
  applyPersistentEditsToAdmin,
  applyPersistentEditsToSettings,
  applyPersistentEditsToTenant,
  isLocalEditNewer,
  loadPersistentEdits,
  markEditSynced,
  recordAdminAvatarEdit,
  recordAgreementEdit,
  recordSettingsEdit,
  recordTenantAvatarEdit,
  recordTenantProfileEdit,
} from './utils/persistentEdits';

async function flushPendingEdits(activeToken: string | null, activeUser: SafeUser): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const edits = loadPersistentEdits();

  if (activeUser.role === 'admin') {
    if (edits.settings?.pendingSync) {
      try {
        const res = await apiFetch<{ settings?: MarketSettings }>('/api/admin/settings', {
          method: 'PUT',
          token: activeToken,
          body: edits.settings.data,
        });
        recordSettingsEdit(edits.settings.data, false, undefined, res.settings?.updatedAt);
      } catch {
        // Keep pendingSync = true so local override stays visible until server accepts it
      }
    }
    if (edits.agreement?.pendingSync) {
      try {
        const res = await apiFetch<{
          applicationAgreement: ApplicationAgreement;
          settings?: MarketSettings;
        }>('/api/admin/agreement', {
          method: 'PUT',
          token: activeToken,
          body: { agreement: edits.agreement.data },
        });
        recordAgreementEdit(
          res.applicationAgreement ?? edits.agreement.data,
          false,
          undefined,
          res.settings?.agreementUpdatedAt,
        );
      } catch {
        // Keep pendingSync = true
      }
    }
    if (edits.adminAvatar?.pendingSync) {
      try {
        const res = await apiFetch<{ avatarUrl?: string; updatedAt?: string }>('/api/profile/avatar', {
          method: 'POST',
          token: activeToken,
          body: { avatarData: edits.adminAvatar.data },
        });
        recordAdminAvatarEdit(
          res.avatarUrl || edits.adminAvatar.data,
          false,
          undefined,
          res.updatedAt,
        );
      } catch {
        // Keep pendingSync = true
      }
    }
    if (edits.adminEmailPrefs?.pendingSync) {
      try {
        await apiFetch('/api/profile/email-prefs', {
          method: 'PUT',
          token: activeToken,
          body: edits.adminEmailPrefs.data,
        });
        markEditSynced('adminEmailPrefs');
      } catch {
        // Keep pendingSync = true
      }
    }
  } else if (activeUser.tenantId) {
    const tId = activeUser.tenantId;
    const avatarEdit = edits.tenantAvatar?.[tId];
    if (avatarEdit?.pendingSync) {
      try {
        const res = await apiFetch<{ avatarUrl?: string; updatedAt?: string }>('/api/profile/avatar', {
          method: 'POST',
          token: activeToken,
          body: { avatarData: avatarEdit.data },
        });
        recordTenantAvatarEdit(tId, res.avatarUrl || avatarEdit.data, false, undefined, res.updatedAt);
      } catch {
        // Keep pendingSync = true
      }
    }
    const profileEdit = edits.tenantProfile?.[tId];
    if (profileEdit?.pendingSync) {
      try {
        const res = await apiFetch<{ tenant?: { profileUpdatedAt?: string } }>('/api/tenant/profile', {
          method: 'PUT',
          token: activeToken,
          body: profileEdit.data,
        });
        recordTenantProfileEdit(tId, profileEdit.data, false, undefined, res.tenant?.profileUpdatedAt);
      } catch {
        // Keep pendingSync = true
      }
    }
    const emailEdit = edits.tenantEmailPrefs?.[tId];
    if (emailEdit?.pendingSync) {
      try {
        await apiFetch('/api/profile/email-prefs', {
          method: 'PUT',
          token: activeToken,
          body: emailEdit.data,
        });
        markEditSynced('tenantEmailPrefs', tId);
      } catch {
        // Keep pendingSync = true
      }
    }
  }
}

export default function App() {
  const [authStatus, setAuthStatus] = useState<OfflineAuthStatus | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<SafeUser | null>(null);
  const [adminData, setAdminData] = useState<AdminDashboardPayload | null>(null);
  const [tenantData, setTenantData] = useState<TenantDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const persistSnapshot = useCallback(
    (params: {
      nextUser: SafeUser;
      nextAuthStatus: OfflineAuthStatus | null;
      nextAdminData: AdminDashboardPayload | null;
      nextTenantData: TenantDashboardPayload | null;
    }) => {
      const nowIso = new Date().toISOString();
      saveOfflineSnapshot({
        user: params.nextUser,
        authStatus: params.nextAuthStatus,
        adminData: params.nextAdminData,
        tenantData: params.nextTenantData,
        savedAt: nowIso,
      });
    },
    [],
  );

  const restoreOfflineSnapshot = useCallback((): boolean => {
    const snap = loadOfflineSnapshot();
    if (!snap) return false;
    const edits = loadPersistentEdits();
    const mergedAdmin = snap.adminData ? applyPersistentEditsToAdmin(snap.adminData, edits) : null;
    const mergedTenant = snap.tenantData ? applyPersistentEditsToTenant(snap.tenantData, edits) : null;
    const mergedSettings = mergedAdmin?.settings ?? mergedTenant?.settings;
    const mergedAuthStatus: OfflineAuthStatus | null = mergedSettings
      ? {
          setupRequired: false,
          marketName: mergedSettings.marketName,
          address: mergedSettings.address,
          applicationAgreement: mergedSettings.applicationAgreement,
          settingsUpdatedAt: mergedSettings.updatedAt,
          agreementUpdatedAt: mergedSettings.agreementUpdatedAt,
          user: snap.user,
        }
      : snap.authStatus;

    setAuthStatus(mergedAuthStatus);
    setUser(snap.user);
    setAdminData(mergedAdmin);
    setTenantData(mergedTenant);
    setError('');
    return true;
  }, []);

  const loadDashboard = useCallback(
    async (
      activeToken: string | null,
      activeUser: SafeUser,
      activeAuthStatus: OfflineAuthStatus | null = null,
    ) => {
      setError('');
      await flushPendingEdits(activeToken, activeUser);
      const latestEdits = loadPersistentEdits();

      if (activeUser.role === 'admin') {
        const rawData = await apiFetch<AdminDashboardPayload>('/api/admin/dashboard', {
          token: activeToken,
        });

        // Auto-reheal server if container restarted and lost previously saved settings/agreement edits.
        if (
          latestEdits.settings &&
          !latestEdits.settings.pendingSync &&
          isLocalEditNewer(latestEdits.settings.savedAt, rawData.settings.updatedAt)
        ) {
          try {
            const res = await apiFetch<{ settings?: MarketSettings }>('/api/admin/settings', {
              method: 'PUT',
              token: activeToken,
              body: latestEdits.settings.data,
            });
            recordSettingsEdit(latestEdits.settings.data, false, undefined, res.settings?.updatedAt);
          } catch {
            // Keep local override active
          }
        }
        if (
          latestEdits.agreement &&
          !latestEdits.agreement.pendingSync &&
          isLocalEditNewer(latestEdits.agreement.savedAt, rawData.settings.agreementUpdatedAt)
        ) {
          try {
            const res = await apiFetch<{
              applicationAgreement: ApplicationAgreement;
              settings?: MarketSettings;
            }>('/api/admin/agreement', {
              method: 'PUT',
              token: activeToken,
              body: { agreement: latestEdits.agreement.data },
            });
            recordAgreementEdit(
              res.applicationAgreement ?? latestEdits.agreement.data,
              false,
              undefined,
              res.settings?.agreementUpdatedAt,
            );
          } catch {
            // Keep local override active
          }
        }

        if (
          latestEdits.adminAvatar &&
          !latestEdits.adminAvatar.pendingSync &&
          isLocalEditNewer(latestEdits.adminAvatar.savedAt, rawData.settings.ownerAvatarUpdatedAt)
        ) {
          try {
            const res = await apiFetch<{ avatarUrl?: string; updatedAt?: string }>(
              '/api/profile/avatar',
              {
                method: 'POST',
                token: activeToken,
                body: { avatarData: latestEdits.adminAvatar.data },
              },
            );
            recordAdminAvatarEdit(
              res.avatarUrl || latestEdits.adminAvatar.data,
              false,
              undefined,
              res.updatedAt,
            );
          } catch {
            // Keep local override active
          }
        }

        const refreshedEdits = loadPersistentEdits();
        const data = applyPersistentEditsToAdmin(rawData, refreshedEdits);
        const nextAuthStatus: OfflineAuthStatus = {
          setupRequired: false,
          marketName: data.settings.marketName,
          address: data.settings.address,
          applicationAgreement: data.settings.applicationAgreement,
          settingsUpdatedAt: data.settings.updatedAt,
          agreementUpdatedAt: data.settings.agreementUpdatedAt,
          user: activeUser,
        };
        setAdminData(data);
        setTenantData(null);
        setAuthStatus(nextAuthStatus);
        persistSnapshot({
          nextUser: activeUser,
          nextAuthStatus,
          nextAdminData: data,
          nextTenantData: null,
        });
      } else {
        const rawData = await apiFetch<TenantDashboardPayload>('/api/tenant/dashboard', {
          token: activeToken,
        });
        const tId = rawData.tenant.id;
        const avatarEdit = latestEdits.tenantAvatar?.[tId];
        if (
          avatarEdit &&
          !avatarEdit.pendingSync &&
          isLocalEditNewer(avatarEdit.savedAt, rawData.tenant.avatarUpdatedAt)
        ) {
          try {
            const res = await apiFetch<{ avatarUrl?: string; updatedAt?: string }>(
              '/api/profile/avatar',
              {
                method: 'POST',
                token: activeToken,
                body: { avatarData: avatarEdit.data },
              },
            );
            recordTenantAvatarEdit(tId, res.avatarUrl || avatarEdit.data, false, undefined, res.updatedAt);
          } catch {
            // Keep local override active
          }
        }
        const profileEdit = latestEdits.tenantProfile?.[tId];
        if (
          profileEdit &&
          !profileEdit.pendingSync &&
          isLocalEditNewer(profileEdit.savedAt, rawData.tenant.profileUpdatedAt)
        ) {
          try {
            const res = await apiFetch<{ tenant?: { profileUpdatedAt?: string } }>(
              '/api/tenant/profile',
              {
                method: 'PUT',
                token: activeToken,
                body: profileEdit.data,
              },
            );
            recordTenantProfileEdit(
              tId,
              profileEdit.data,
              false,
              undefined,
              res.tenant?.profileUpdatedAt,
            );
          } catch {
            // Keep local override active
          }
        }

        const refreshedEdits = loadPersistentEdits();
        const data = applyPersistentEditsToTenant(rawData, refreshedEdits);
        const nextAuthStatus: OfflineAuthStatus = {
          setupRequired: activeAuthStatus?.setupRequired ?? false,
          marketName: data.settings.marketName,
          address: data.settings.address,
          applicationAgreement: data.settings.applicationAgreement,
          settingsUpdatedAt: data.settings.updatedAt,
          agreementUpdatedAt: data.settings.agreementUpdatedAt,
          user: activeUser,
        };
        setTenantData(data);
        setAdminData(null);
        setAuthStatus(nextAuthStatus);
        persistSnapshot({
          nextUser: activeUser,
          nextAuthStatus,
          nextAdminData: null,
          nextTenantData: data,
        });
      }
    },
    [persistSnapshot],
  );

  const loadAuthStatus = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!options?.silent) {
        setError('');
      }

      // Open immediately from saved offline snapshot when there is no internet connection.
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const restored = restoreOfflineSnapshot();
        if (!restored && !options?.silent) {
          setError('ইন্টারনেট সংযোগ নেই। প্রথমবার লগইন করতে ইন্টারনেট সংযোগ দিন।');
        }
        setLoading(false);
        return;
      }

      try {
        if (typeof auth.authStateReady === 'function') {
          await auth.authStateReady().catch(() => {});
        }

        const fbUser = auth.currentUser;
        let status: OfflineAuthStatus;
        let resolvedToken: string | null = null;

        if (fbUser && fbUser.emailVerified) {
          setApiBackendMode('firebase');
          status = await resolveFirebaseAuthStatus();
          resolvedToken = status.user ? 'firebase' : null;
        } else {
          status = await apiFetch<OfflineAuthStatus>('/api/auth/status');
        }

        const edits = loadPersistentEdits();
        const mergedSettings = applyPersistentEditsToSettings(
          {
            marketName: status.marketName,
            address: status.address || 'মৃধারহাট, মুলাদী, বরিশাল',
            ownerName: '',
            ownerPhone: '',
            currencySymbol: '৳',
            defaultDueDay: 5,
            bkashNumber: '',
            nagadNumber: '',
            applicationAgreement: status.applicationAgreement,
            updatedAt: status.settingsUpdatedAt,
            agreementUpdatedAt: status.agreementUpdatedAt,
          },
          edits,
        );
        const mergedStatus: OfflineAuthStatus = {
          ...status,
          marketName: mergedSettings.marketName,
          address: mergedSettings.address,
          applicationAgreement: mergedSettings.applicationAgreement,
          settingsUpdatedAt: mergedSettings.updatedAt,
          agreementUpdatedAt: mergedSettings.agreementUpdatedAt,
        };
        setAuthStatus(mergedStatus);

        if (status.user) {
          setUser(status.user);
          setToken(resolvedToken);
          await loadDashboard(resolvedToken, status.user, mergedStatus);
        } else {
          // Only drop cached session snapshot when the server explicitly reports no active session.
          // Persistent edits (bk_persistent_edits_v1) stay intact so saved text never reverts!
          setUser(null);
          setToken(null);
          setAdminData(null);
          setTenantData(null);
          clearOfflineSnapshot();
        }
      } catch (err) {
        if (isOfflineLikeError(err)) {
          const restored = restoreOfflineSnapshot();
          if (restored) {
            return;
          }
        }
        if (!options?.silent) {
          setError(err instanceof Error ? err.message : 'সার্ভারের সাথে সংযোগ করা যাচ্ছে না।');
        }
      } finally {
        setLoading(false);
      }
    },
    [loadDashboard, restoreOfflineSnapshot],
  );

  useEffect(() => {
    void loadAuthStatus();
  }, [loadAuthStatus]);

  // Automatically sync pending local edits & fresh server data when internet returns.
  useEffect(() => {
    const handleOnline = () => {
      if (user) {
        void loadDashboard(token, user, authStatus).catch(() => {
          // Keep cached offline view intact if reconnect sync momentarily fails
        });
      } else {
        void loadAuthStatus({ silent: true });
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [user, token, authStatus, loadDashboard, loadAuthStatus]);

  const handleAuthenticated = useCallback(
    async (newToken: string, newUser: SafeUser) => {
      if (newToken === 'firebase') {
        setApiBackendMode('firebase');
      }
      const nextStatus: OfflineAuthStatus = {
        setupRequired: false,
        marketName: newUser.marketName || authStatus?.marketName || 'ডাক্তার বাজার',
        address: authStatus?.address || 'মৃধারহাট, মুলাদী, বরিশাল',
        applicationAgreement: authStatus?.applicationAgreement,
        user: newUser,
      };
      setToken(newToken);
      setUser(newUser);
      setAuthStatus(nextStatus);
      try {
        await loadDashboard(newToken, newUser, nextStatus);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'ড্যাশবোর্ড লোড করা যায়নি।');
      }
    },
    [authStatus, loadDashboard],
  );

  const handleRefresh = useCallback(async () => {
    if (!user) return;
    const latestEdits = loadPersistentEdits();

    // Immediately reflect any newly saved local/offline edits in UI, authStatus, and offline snapshot!
    if (user.role === 'admin' && adminData) {
      const nextAdmin = applyPersistentEditsToAdmin(adminData, latestEdits);
      const nextAuthStatus: OfflineAuthStatus = {
        setupRequired: false,
        marketName: nextAdmin.settings.marketName,
        address: nextAdmin.settings.address,
        applicationAgreement: nextAdmin.settings.applicationAgreement,
        settingsUpdatedAt: nextAdmin.settings.updatedAt,
        agreementUpdatedAt: nextAdmin.settings.agreementUpdatedAt,
        user,
      };
      setAdminData(nextAdmin);
      setAuthStatus(nextAuthStatus);
      persistSnapshot({
        nextUser: user,
        nextAuthStatus,
        nextAdminData: nextAdmin,
        nextTenantData: null,
      });
    } else if (user.role === 'tenant' && tenantData) {
      const nextTenant = applyPersistentEditsToTenant(tenantData, latestEdits);
      const nextAuthStatus: OfflineAuthStatus = {
        setupRequired: false,
        marketName: nextTenant.settings.marketName,
        address: nextTenant.settings.address,
        applicationAgreement: nextTenant.settings.applicationAgreement,
        settingsUpdatedAt: nextTenant.settings.updatedAt,
        agreementUpdatedAt: nextTenant.settings.agreementUpdatedAt,
        user,
      };
      setTenantData(nextTenant);
      setAuthStatus(nextAuthStatus);
      persistSnapshot({
        nextUser: user,
        nextAuthStatus,
        nextAdminData: null,
        nextTenantData: nextTenant,
      });
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }

    try {
      await loadDashboard(token, user, authStatus);
    } catch {
      // Keep local edits & offline snapshot intact if momentary network drop occurs
    }
  }, [token, user, authStatus, adminData, tenantData, loadDashboard, persistSnapshot]);

  const handleLogout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST', token });
    } catch {
      // Ignore network errors on sign-out
    }
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
    } catch {
      // Ignore sign-out errors
    }
    clearOfflineSnapshot();
    setToken(null);
    setUser(null);
    setAdminData(null);
    setTenantData(null);
    if (typeof navigator !== 'undefined' && navigator.onLine !== false) {
      await loadAuthStatus();
    }
  }, [token, loadAuthStatus]);

  const splash = (
    <IntroSplash ready={!loading} marketName={authStatus?.marketName || 'ডাক্তার বাজার'} />
  );

  if (loading) {
    return (
      <>
        {splash}
        <div
          role="status"
          aria-label="অপেক্ষা করুন"
          className="flex min-h-screen flex-col items-center justify-center gap-5 bg-gradient-to-b from-[#006555] via-[#005748] to-[#004739]"
        />
      </>
    );
  }

  if (!user) {
    return (
      <>
        {splash}
        <AuthScreen
          setupRequired={Boolean(authStatus?.setupRequired)}
          marketName={authStatus?.marketName || 'ডাক্তার বাজার'}
          address={authStatus?.address || 'মৃধারহাট, মুলাদী, বরিশাল'}
          applicationAgreement={authStatus?.applicationAgreement}
          onAuthenticated={handleAuthenticated}
        />
      </>
    );
  }

  if (error && !adminData && !tenantData) {
    return (
      <>
        {splash}
        <div className="ledger-paper flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
          <p className="text-sm text-[#B4232A]">{error}</p>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            className="rounded-xl bg-[#7D1D23] px-4 py-2 text-sm font-medium text-white hover:bg-[#64151B]"
          >
            আবার চেষ্টা করুন
          </button>
        </div>
      </>
    );
  }

  if (user.role === 'admin' && adminData) {
    return (
      <>
        {splash}
        <AdminDashboard
          token={token ?? ''}
          user={user}
          data={adminData}
          onRefresh={handleRefresh}
          onLogout={() => void handleLogout()}
        />
      </>
    );
  }

  if (user.role === 'tenant' && tenantData) {
    return (
      <>
        {splash}
        <TenantDashboard
          token={token ?? ''}
          user={user}
          data={tenantData}
          onRefresh={handleRefresh}
          onLogout={() => void handleLogout()}
        />
      </>
    );
  }

  return (
    <>
      {splash}
      <div
        role="status"
        aria-label="অপেক্ষা করুন"
        className="flex min-h-screen flex-col items-center justify-center gap-5 bg-gradient-to-b from-[#006555] via-[#005748] to-[#004739]"
      />
    </>
  );
}
