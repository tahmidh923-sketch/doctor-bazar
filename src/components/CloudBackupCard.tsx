import React, { useEffect, useState } from 'react';
import { Cloud, CloudDownload, CloudUpload, LogOut, ShieldCheck } from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import type { AdminDashboardPayload } from '../types/domain';
import { apiFetch } from '../utils/api';
import { toBanglaDigits } from '../utils/rentLogic';
import {
  backupAdminDataToCloud,
  getCloudBackupMeta,
  restoreAdminDataFromCloud,
} from '../services/cloudSync';
import { Modal } from './Modal';
import { useLanguage } from '../context/LanguageContext';

interface CloudBackupCardProps {
  token: string;
  data: AdminDashboardPayload;
  onRestored: () => Promise<void>;
  onNotify: (text: string, tone?: 'ok' | 'err') => void;
}

function formatSavedTime(iso: string | null, isEn: boolean): string {
  if (!iso) return isEn ? 'Not saved yet' : 'এখনো সেভ হয়নি';
  try {
    const dt = new Date(iso);
    const formatted = dt.toLocaleString(isEn ? 'en-GB' : 'bn-BD', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    return isEn ? formatted : toBanglaDigits(formatted);
  } catch {
    return iso;
  }
}

export function CloudBackupCard({ token, data, onRestored, onNotify }: CloudBackupCardProps) {
  const { isEn } = useLanguage();
  const [fbUser, setFbUser] = useState<User | null>(auth.currentUser);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState<'connect' | 'save' | 'restore' | 'disconnect' | null>(null);
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFbUser(u);
      if (u && u.emailVerified) {
        void getCloudBackupMeta(u.uid)
          .then((meta) => {
            if (meta.savedAt) setLastSavedAt(meta.savedAt);
          })
          .catch(() => {
            // Silently ignore initial metadata lookup errors
          });
      } else {
        setLastSavedAt(null);
      }
    });
    return unsub;
  }, []);

  async function handleConnect() {
    setBusy('connect');
    try {
      const res = await signInWithPopup(auth, googleProvider);
      setFbUser(res.user);
      const meta = await getCloudBackupMeta(res.user.uid).catch(() => null);
      if (meta?.savedAt) {
        setLastSavedAt(meta.savedAt);
      }
      onNotify(
        isEn
          ? 'Google account connected for online cloud backup.'
          : 'অনলাইনে স্থায়ীভাবে সেভ করার জন্য Google অ্যাকাউন্ট যুক্ত হয়েছে।',
      );
    } catch {
      onNotify(
        isEn
          ? 'Could not connect Google account. Please try again.'
          : 'Google অ্যাকাউন্ট যুক্ত করা যায়নি। আবার চেষ্টা করুন।',
        'err',
      );
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveNow() {
    if (!fbUser) return;
    setBusy('save');
    try {
      const res = await backupAdminDataToCloud(fbUser.uid, data);
      setLastSavedAt(res.savedAt);
      onNotify(
        isEn
          ? 'All records are safely backed up online.'
          : 'আপনার সব দোকান, ভাড়া, বিল ও হিসাব অনলাইনে নিরাপদে সেভ হয়েছে।',
      );
    } catch {
      onNotify(
        isEn
          ? 'Online backup failed. Please check internet connection.'
          : 'অনলাইনে সেভ করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।',
        'err',
      );
    } finally {
      setBusy(null);
    }
  }

  async function handleRestore() {
    if (!fbUser) return;
    setConfirmRestoreOpen(false);
    setBusy('restore');
    try {
      const snapshot = await restoreAdminDataFromCloud(fbUser.uid);
      if (!snapshot) {
        onNotify(
          isEn
            ? 'No online backup found for this Google account yet.'
            : 'এই Google অ্যাকাউন্টে এখনো কোনো সেভ করা তথ্য পাওয়া যায়নি।',
          'err',
        );
        return;
      }
      await apiFetch('/api/admin/cloud-restore', {
        method: 'POST',
        token,
        body: snapshot,
      });
      setLastSavedAt(snapshot.savedAt);
      await onRestored();
      onNotify(
        isEn
          ? 'All records restored from online backup.'
          : 'অনলাইন থেকে সব দোকান, ভাড়া, বিল ও সেটিংস সফলভাবে ফিরিয়ে আনা হয়েছে।',
      );
    } catch {
      onNotify(
        isEn
          ? 'Could not restore backup. Please try again.'
          : 'অনলাইন থেকে তথ্য ফিরিয়ে আনা যায়নি। আবার চেষ্টা করুন।',
        'err',
      );
    } finally {
      setBusy(null);
    }
  }

  async function handleDisconnect() {
    setBusy('disconnect');
    try {
      await signOut(auth);
      setFbUser(null);
      setLastSavedAt(null);
      onNotify(isEn ? 'Google backup disconnected.' : 'Google অনলাইন ব্যাকআপ সংযোগ বন্ধ হয়েছে।');
    } catch {
      onNotify(isEn ? 'Could not disconnect.' : 'সংযোগ বন্ধ করা যায়নি।', 'err');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="rounded-2xl border border-[#E8DEC9] bg-[#FFFDF9] p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF6F2] text-[#146344]">
            <Cloud className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#2B1B1C]">
              {isEn ? 'Permanent Online Backup' : 'অনলাইনে স্থায়ী সেভ (ক্লাউড ব্যাকআপ)'}
            </h2>
            <p className="mt-0.5 text-sm text-[#6D5B54]">
              {isEn
                ? 'Connect your Google account so your shops, bills, payments, and settings stay safe even if you switch phones.'
                : 'Google অ্যাকাউন্ট যুক্ত রাখলে ফোন বদলালেও বা ডাটা মুছে গেলেও আপনার সব দোকান, ভাড়া ও হিসাব নিরাপদ থাকবে।'}
            </p>
          </div>
        </div>
      </div>

      {!fbUser ? (
        <div className="mt-4">
          <button
            type="button"
            disabled={busy === 'connect'}
            onClick={() => void handleConnect()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#7D1D23] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#64151B] disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>
              {busy === 'connect'
                ? isEn
                  ? 'Connecting...'
                  : 'সংযুক্ত হচ্ছে...'
                : isEn
                  ? 'Connect with Google'
                  : 'Google দিয়ে চালু করুন'}
            </span>
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAF4EA] px-3.5 py-2.5 text-xs sm:text-sm">
            <div className="min-w-0">
              <div className="truncate font-semibold text-[#2B1B1C]">
                {fbUser.email || fbUser.displayName || 'Google'}
              </div>
              <div className="mt-0.5 text-xs text-[#6D5B54]">
                {isEn ? 'Last saved:' : 'সর্বশেষ সেভ:'} {formatSavedTime(lastSavedAt, isEn)}
              </div>
            </div>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleDisconnect()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DFD3C1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#6D5B54] hover:bg-[#F3EADD] disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{isEn ? 'Disconnect' : 'বিচ্ছিন্ন'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleSaveNow()}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#146344] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0F4D35] disabled:opacity-60"
            >
              <CloudUpload className="h-4 w-4" />
              <span>
                {busy === 'save'
                  ? isEn
                    ? 'Saving...'
                    : 'সেভ হচ্ছে...'
                  : isEn
                    ? 'Save Online Now'
                    : 'এখনই অনলাইনে সেভ করুন'}
              </span>
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={() => setConfirmRestoreOpen(true)}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#DFD3C1] bg-white px-4 py-2 text-sm font-semibold text-[#2B1B1C] transition-colors hover:bg-[#FAF4EA] disabled:opacity-60"
            >
              <CloudDownload className="h-4 w-4" />
              <span>
                {busy === 'restore'
                  ? isEn
                    ? 'Restoring...'
                    : 'ফিরিয়ে আনা হচ্ছে...'
                  : isEn
                    ? 'Restore from Online'
                    : 'অনলাইন থেকে ফিরিয়ে আনুন'}
              </span>
            </button>
          </div>
          <p className="text-xs leading-relaxed text-[#6D5B54]">
            {isEn
              ? 'While connected, changes to shops, bills, payments, notices, and settings auto-save online safely.'
              : 'সংযুক্ত থাকলে নতুন দোকান, বিল, পেমেন্ট, নোটিশ ও সেটিংসের পরিবর্তন নিজে থেকেই অনলাইনে সেভ হয়ে থাকবে।'}
          </p>
        </div>
      )}

      <Modal
        open={confirmRestoreOpen}
        onClose={() => setConfirmRestoreOpen(false)}
        title={isEn ? 'Restore online backup?' : 'অনলাইন থেকে তথ্য ফিরিয়ে আনবেন?'}
        subtitle={
          isEn
            ? 'This will restore your saved shops, tenants, bills, payments, notices, and settings from Google cloud backup.'
            : 'এতে আপনার Google অ্যাকাউন্টে সেভ থাকা দোকান, দোকানদার, বিল, পেমেন্ট, নোটিশ ও সেটিংস অ্যাপে চলে আসবে।'
        }
        maxWidthClass="max-w-md"
      >
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => setConfirmRestoreOpen(false)}
            className="rounded-xl border border-[#DFD3C1] px-4 py-2 text-sm font-medium text-[#5F4B43] hover:bg-[#FAF4EA]"
          >
            {isEn ? 'Cancel' : 'বাতিল'}
          </button>
          <button
            type="button"
            onClick={() => void handleRestore()}
            className="rounded-xl bg-[#7D1D23] px-4 py-2 text-sm font-semibold text-white hover:bg-[#64151B]"
          >
            {isEn ? 'Yes, Restore' : 'হ্যাঁ, ফিরিয়ে আনুন'}
          </button>
        </div>
      </Modal>
    </section>
  );
}
