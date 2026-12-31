import React, { useEffect, useRef, useState } from 'react';
import { Camera, MapPin, User } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { toBanglaDigits } from '../utils/rentLogic';
import { isOfflineLikeError } from '../utils/offlineCache';
import {
  recordAdminAvatarEdit,
  recordTenantAvatarEdit,
  recordTenantProfileEdit,
} from '../utils/persistentEdits';
import { LocationPickerModal } from './LocationPickerModal';

interface EditableInfo {
  name: string;
  businessName?: string;
  address?: string;
}

interface ProfileCardProps {
  token: string;
  role?: 'admin' | 'tenant';
  name: string;
  phone: string;
  roleLabel: string;
  marketLabel: string;
  avatarUrl?: string;
  businessName?: string;
  address?: string;
  tenantId?: string;
  subtitle?: string;
  onSaveInfo?: (info: EditableInfo) => Promise<{ updatedAt?: string } | void>;
  onUpdated: () => Promise<void>;
  onNotify: (text: string, tone?: 'ok' | 'err') => void;
}

function compressImageToDataUrl(file: File, maxSize = 240): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ছবি পড়া যায়নি।'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('সঠিক ছবির ফাইল নির্বাচন করুন।'));
      img.onload = () => {
        const size = Math.min(img.width, img.height);
        const sx = (img.width - size) / 2;
        const sy = (img.height - size) / 2;
        const target = Math.min(maxSize, size);
        const canvas = document.createElement('canvas');
        canvas.width = target;
        canvas.height = target;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('ছবি প্রসেস করা যায়নি।'));
          return;
        }
        ctx.drawImage(img, sx, sy, size, size, 0, 0, target, target);
        let dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        if (dataUrl.length > 160_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.6);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ProfileCard({
  token,
  role,
  name,
  phone,
  roleLabel,
  marketLabel,
  avatarUrl,
  businessName = '',
  address = '',
  tenantId,
  subtitle = 'নিজের পরিষ্কার ছবি দিন, যাতে সহজে চেনা যায়।',
  onSaveInfo,
  onUpdated,
  onNotify,
}: ProfileCardProps) {
  const effectiveRole: 'admin' | 'tenant' = role ?? (tenantId ? 'tenant' : 'admin');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [savingInfo, setSavingInfo] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const [editName, setEditName] = useState(name);
  const [editBusiness, setEditBusiness] = useState(businessName);
  const [editAddress, setEditAddress] = useState(address);
  const [isDirty, setIsDirty] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const lastSyncedRef = useRef(JSON.stringify({ name, businessName, address }));

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  useEffect(() => {
    if (isDirty) return;
    const nextJson = JSON.stringify({ name, businessName, address });
    if (nextJson !== lastSyncedRef.current) {
      lastSyncedRef.current = nextJson;
      setEditName(name);
      setEditBusiness(businessName);
      setEditAddress(address);
    }
  }, [name, businessName, address, isDirty]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      onNotify('শুধুমাত্র JPG, PNG অথবা WebP ছবি দিন।', 'err');
      e.target.value = '';
      return;
    }

    setUploading(true);
    let avatarData = '';
    try {
      avatarData = await compressImageToDataUrl(file);
      const res = await apiFetch<{ ok: boolean; avatarUrl?: string; updatedAt?: string }>(
        '/api/profile/avatar',
        {
          method: 'POST',
          token,
          body: { avatarData },
        },
      );
      const finalAvatar = res.avatarUrl || avatarData;
      if (effectiveRole === 'admin') {
        recordAdminAvatarEdit(finalAvatar, false, undefined, res.updatedAt);
      } else if (tenantId) {
        recordTenantAvatarEdit(tenantId, finalAvatar, false, undefined, res.updatedAt);
      }
      setImgFailed(false);
      await onUpdated();
      onNotify('প্রোফাইল ছবি সফলভাবে আপডেট ও সংরক্ষিত হয়েছে।');
    } catch (err) {
      if (avatarData && isOfflineLikeError(err)) {
        if (effectiveRole === 'admin') {
          recordAdminAvatarEdit(avatarData, true);
        } else if (tenantId) {
          recordTenantAvatarEdit(tenantId, avatarData, true);
        }
        setImgFailed(false);
        await onUpdated();
        onNotify('ছবি ফোনে সংরক্ষিত হয়েছে — নেট সংযোগ পেলে স্বয়ংক্রিয়ভাবে আপডেট হবে।');
      } else {
        onNotify(err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি।', 'err');
      }
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleSubmitInfo(e: React.FormEvent) {
    e.preventDefault();
    if (!onSaveInfo) return;
    const payload = {
      name: editName.trim(),
      businessName: editBusiness.trim(),
      address: editAddress.trim(),
    };
    setSavingInfo(true);
    try {
      const saveResult = await onSaveInfo(payload);
      if (tenantId) {
        recordTenantProfileEdit(
          tenantId,
          payload,
          false,
          undefined,
          saveResult && typeof saveResult === 'object' ? saveResult.updatedAt : undefined,
        );
      }
      lastSyncedRef.current = JSON.stringify(payload);
      setIsDirty(false);
      await onUpdated();
      onNotify('আপনার তথ্য সফলভাবে সংরক্ষিত হয়েছে।');
    } catch (err) {
      if (tenantId && isOfflineLikeError(err)) {
        recordTenantProfileEdit(tenantId, payload, true);
        lastSyncedRef.current = JSON.stringify(payload);
        setIsDirty(false);
        await onUpdated();
        onNotify('তথ্য ফোনে সংরক্ষিত হয়েছে — নেট সংযোগ পেলে স্বয়ংক্রিয়ভাবে আপডেট হবে।');
      } else {
        onNotify(err instanceof Error ? err.message : 'তথ্য সংরক্ষণ করা যায়নি।', 'err');
      }
    } finally {
      setSavingInfo(false);
    }
  }

  const hasValidAvatar = Boolean(avatarUrl && !imgFailed);

  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-[#E8DEC9] bg-[#FFFDF9] p-6 text-center">
        <div className="avatar-side-glow mx-auto flex h-32 w-32 items-center justify-center overflow-hidden rounded-full bg-[#F3EADD] ring-4 ring-[#F5EDE1]">
          {hasValidAvatar ? (
            <img
              src={avatarUrl}
              alt={name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <User className="h-14 w-14 text-[#9E8B7F]" />
          )}
        </div>

        <h2 className="profile-name-glow profile-name-foil-lg mx-auto mt-3 max-w-full px-2 text-[28px] font-extrabold leading-tight sm:text-[32px]">
          {name}
        </h2>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
        />

        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="mt-4 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-base font-semibold text-[#7D1D23] transition-colors hover:bg-[#F9ECEC] disabled:opacity-60"
        >
          <Camera className="h-4 w-4" />
          <span>{uploading ? 'আপলোড হচ্ছে...' : hasValidAvatar ? 'ছবি বদলান' : 'ছবি দিন'}</span>
        </button>

        <p className="mx-auto mt-1 max-w-xs text-sm text-[#6D5B54]">{subtitle}</p>
      </div>

      <div className="rounded-2xl border border-[#E8DEC9] bg-[#FFFDF9] p-6">
        <h3 className="font-display text-lg font-bold text-[#2B1B1C]">আমার তথ্য</h3>
        <div className="mt-4 divide-y divide-[#EFE6D8] rounded-xl bg-[#FAF4EA] px-4">
          <div className="flex items-center justify-between gap-4 py-3 text-sm">
            <span className="text-[#6D5B54]">পদবি</span>
            <span className="text-right font-semibold text-[#7D1D23]">{roleLabel}</span>
          </div>
          <div className="flex items-center justify-between gap-4 py-3 text-sm">
            <span className="text-[#6D5B54]">বাজার</span>
            <span className="text-right font-medium text-[#2B1B1C]">{marketLabel}</span>
          </div>
          <div className="flex items-center justify-between gap-4 py-3 text-sm">
            <span className="text-[#6D5B54]">মোবাইল নাম্বার</span>
            <span className="font-mono font-medium text-[#2B1B1C] tabular-nums">
              {toBanglaDigits(phone)}
            </span>
          </div>
          {!onSaveInfo ? (
            <div className="flex items-center justify-between gap-4 py-3 text-sm">
              <span className="text-[#6D5B54]">নাম</span>
              <span className="profile-name-glow text-right font-bold">{name}</span>
            </div>
          ) : null}
        </div>

        {onSaveInfo ? (
          <form onSubmit={(e) => void handleSubmitInfo(e)} className="mt-4 space-y-3.5">
            <div>
              <label htmlFor="prof-name" className="block text-sm font-medium text-[#3D2A29]">
                আপনার নাম
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={editName}
                onChange={(e) => {
                  setIsDirty(true);
                  setEditName(e.target.value);
                }}
                className="mt-1 w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2.5 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
              />
            </div>
            <div>
              <label htmlFor="prof-biz" className="block text-sm font-medium text-[#3D2A29]">
                দোকানের নাম
              </label>
              <input
                id="prof-biz"
                type="text"
                value={editBusiness}
                onChange={(e) => {
                  setIsDirty(true);
                  setEditBusiness(e.target.value);
                }}
                placeholder="যেমন: করিম ফার্মেসি"
                className="mt-1 w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2.5 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
              />
            </div>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="prof-addr" className="block text-sm font-medium text-[#3D2A29]">
                  ঠিকানা
                </label>
                <button
                  type="button"
                  onClick={() => setLocationOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DFD3C1] bg-[#FAF4EA] px-2.5 py-1 text-xs font-medium text-[#7D1D23] hover:bg-[#F3EADD]"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  <span>অবস্থান নির্ধারণ</span>
                </button>
              </div>
              <input
                id="prof-addr"
                type="text"
                value={editAddress}
                onChange={(e) => {
                  setIsDirty(true);
                  setEditAddress(e.target.value);
                }}
                placeholder="গ্রাম / এলাকা"
                className="mt-1 w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2.5 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
              />
            </div>
            <button
              type="submit"
              disabled={savingInfo}
              className="w-full rounded-xl bg-[#7D1D23] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#64151B] disabled:opacity-60"
            >
              {savingInfo ? 'সংরক্ষণ হচ্ছে...' : 'তথ্য সংরক্ষণ করুন'}
            </button>
          </form>
        ) : null}
      </div>

      <LocationPickerModal
        open={locationOpen}
        onClose={() => setLocationOpen(false)}
        onSelect={(loc) => {
          setIsDirty(true);
          setEditAddress(loc.labelBn);
          onNotify(`অবস্থান নির্ধারিত হয়েছে: ${loc.labelBn}`);
        }}
      />
    </section>
  );
}
