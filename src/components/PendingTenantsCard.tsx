import React, { useState } from 'react';
import { Check, CheckCircle2, FileText, Pencil, Store, UserCheck, X } from 'lucide-react';
import type { Shop, Tenant } from '../types/domain';
import { formatDateBn, toBanglaDigits } from '../utils/rentLogic';
import { useLanguage } from '../context/LanguageContext';

interface PendingTenantsCardProps {
  tenants: Tenant[];
  vacantShops: Shop[];
  onReview: (tenantId: string, decision: 'approve' | 'reject', shopId?: string) => Promise<void>;
  onEditTenant?: (tenant: Tenant) => void;
  onEditAgreement?: () => void;
}

export function PendingTenantsCard({
  tenants,
  vacantShops,
  onReview,
  onEditTenant,
  onEditAgreement,
}: PendingTenantsCardProps) {
  const { isEn } = useLanguage();
  const [selectedShops, setSelectedShops] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  if (tenants.length === 0) return null;

  async function handleAction(tenantId: string, decision: 'approve' | 'reject') {
    setBusyId(tenantId);
    try {
      await onReview(tenantId, decision, selectedShops[tenantId] || undefined);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section
      aria-label={isEn ? 'Pending shopkeeper requests' : 'নতুন দোকানদারের আবেদন ও চুক্তিনামা'}
      className="rounded-2xl border border-[#E6C978] bg-[#FFFBF0] p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE2B8] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5C61E] text-[#61161A]">
            <UserCheck className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#2B1B1C] sm:text-base">
              {isEn
                ? `New Shopkeeper Requests (${tenants.length})`
                : `নতুন দোকানদারের আবেদন ও চুক্তিনামা (${toBanglaDigits(tenants.length)})`}
            </h2>
            <p className="text-xs text-[#6D5B54]">
              {isEn
                ? 'All applicants agreed to the market rules. Approve to enable login.'
                : 'আবেদনকারীরা চুক্তিনামায় সম্মতি (হ্যাঁ) দিয়েছেন। অনুমোদন করলে তারা নাম্বার ও পাসওয়ার্ড দিয়ে ঢুকতে পারবেন।'}
            </p>
          </div>
        </div>
        {onEditAgreement ? (
          <button
            type="button"
            onClick={onEditAgreement}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-[#E6C978] bg-white px-3 py-1.5 text-xs font-semibold text-[#7D1D23] transition-colors hover:bg-[#FAF4EA] whitespace-nowrap"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>{isEn ? 'Edit Agreement' : 'চুক্তিনামা এডিট'}</span>
          </button>
        ) : null}
      </div>

      <div className="mt-3 divide-y divide-[#EFE2B8]">
        {tenants.map((t) => {
          const isBusy = busyId === t.id;
          return (
            <div key={t.id} className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#2B1B1C]">{t.name}</span>
                  {t.businessName ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#F3EADD] px-2 py-0.5 text-xs font-medium text-[#4E3A32]">
                      <Store className="h-3 w-3" />
                      {t.businessName}
                    </span>
                  ) : null}
                  {t.agreedToTerms ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#BBD9C7] bg-[#EDF7F1] px-2 py-0.5 text-[11px] font-semibold text-[#145338]">
                      <CheckCircle2 className="h-3 w-3" />
                      {isEn ? 'Agreed to Terms' : 'চুক্তিনামায় সম্মত (হ্যাঁ)'}
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5F4B43]">
                  <span className="font-mono tabular-nums">
                    {isEn ? t.phone : toBanglaDigits(t.phone)}
                  </span>
                  {t.address ? <span>{t.address}</span> : null}
                  {t.nid ? (
                    <span className="font-mono tabular-nums">
                      NID: {isEn ? t.nid : toBanglaDigits(t.nid)}
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1 text-[#78645B]">
                    <FileText className="h-3 w-3" />
                    {isEn ? t.agreedAt || t.createdAt : formatDateBn(t.agreedAt || t.createdAt)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {vacantShops.length > 0 ? (
                  <select
                    aria-label={isEn ? 'Assign vacant shop (optional)' : 'ফাঁকা দোকান বরাদ্দ (ঐচ্ছিক)'}
                    value={selectedShops[t.id] || ''}
                    onChange={(e) =>
                      setSelectedShops((prev) => ({ ...prev, [t.id]: e.target.value }))
                    }
                    className="min-h-[38px] rounded-lg border border-[#DFD3C1] bg-white px-2.5 text-xs text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
                  >
                    <option value="">{isEn ? 'Assign shop later' : 'দোকান পরে বরাদ্দ'}</option>
                    {vacantShops.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                ) : null}

                {onEditTenant ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onEditTenant(t)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#DFD3C1] bg-white px-3 py-1.5 text-xs font-semibold text-[#3D2A29] transition-colors hover:bg-[#F3EADD] disabled:opacity-60 whitespace-nowrap"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {isEn ? 'Edit' : 'এডিট'}
                  </button>
                ) : null}

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleAction(t.id, 'approve')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1B6B4A] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#145338] disabled:opacity-60 whitespace-nowrap"
                >
                  <Check className="h-3.5 w-3.5" />
                  {isEn ? 'Approve' : 'অনুমোদন করুন'}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleAction(t.id, 'reject')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#EAC5C5] bg-white px-3 py-1.5 text-xs font-semibold text-[#B4232A] transition-colors hover:bg-[#FCEAEA] disabled:opacity-60 whitespace-nowrap"
                >
                  <X className="h-3.5 w-3.5" />
                  {isEn ? 'Reject' : 'বাতিল'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
