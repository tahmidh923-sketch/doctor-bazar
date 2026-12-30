import React, { useEffect, useState } from 'react';
import { Modal } from './Modal';
import type { Tenant } from '../types/domain';
import { useLanguage } from '../context/LanguageContext';

export interface ApplicantFormPayload {
  name: string;
  businessName: string;
  phone: string;
  address: string;
  nid: string;
}

interface EditApplicantModalProps {
  tenant: Tenant | null;
  onClose: () => void;
  onSubmit: (tenantId: string, payload: ApplicantFormPayload) => Promise<void>;
}

export function EditApplicantModal({ tenant, onClose, onSubmit }: EditApplicantModalProps) {
  const { isEn } = useLanguage();
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [nid, setNid] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (tenant) {
      setName(tenant.name || '');
      setBusinessName(tenant.businessName || '');
      setPhone(tenant.phone || '');
      setAddress(tenant.address || '');
      setNid(tenant.nid || '');
      setError('');
    }
  }, [tenant]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!tenant) return;
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    if (!trimmedName) {
      setError(isEn ? 'Please enter the shopkeeper name.' : 'দোকানদারের নাম লিখুন।');
      return;
    }
    if (!trimmedPhone) {
      setError(isEn ? 'Please enter the mobile number.' : 'মোবাইল নাম্বার লিখুন।');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSubmit(tenant.id, {
        name: trimmedName,
        businessName: businessName.trim(),
        phone: trimmedPhone,
        address: address.trim(),
        nid: nid.trim(),
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not update application form.'
            : 'আবেদন ফর্মের তথ্য আপডেট করা যায়নি।',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(tenant)}
      onClose={onClose}
      title={isEn ? 'Edit Application Form' : 'আবেদন ফর্ম এডিট করুন'}
      subtitle={
        tenant
          ? isEn
            ? `Update submitted details for ${tenant.name}`
            : `${tenant.name}-এর জমা দেওয়া ফর্মের তথ্য সংশোধন করুন`
          : undefined
      }
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="edit-app-name" className="block text-sm font-medium text-[#3D2A29]">
            {isEn ? 'Shopkeeper Name *' : 'দোকানদারের নাম *'}
          </label>
          <input
            id="edit-app-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isEn ? 'Full name' : 'পূর্ণ নাম লিখুন'}
            className="mt-1 w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
          />
        </div>

        <div>
          <label htmlFor="edit-app-business" className="block text-sm font-medium text-[#3D2A29]">
            {isEn ? 'Shop / Business Name' : 'দোকান / ব্যবসার নাম'}
          </label>
          <input
            id="edit-app-business"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder={isEn ? 'e.g. Rahman Pharmacy' : 'যেমন: রহমান ফার্মেসি'}
            className="mt-1 w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
          />
        </div>

        <div>
          <label htmlFor="edit-app-phone" className="block text-sm font-medium text-[#3D2A29]">
            {isEn ? 'Mobile Number *' : 'মোবাইল নাম্বার *'}
          </label>
          <input
            id="edit-app-phone"
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="017XXXXXXXX"
            className="mt-1 w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
          />
        </div>

        <div>
          <label htmlFor="edit-app-address" className="block text-sm font-medium text-[#3D2A29]">
            {isEn ? 'Address' : 'ঠিকানা'}
          </label>
          <textarea
            id="edit-app-address"
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={isEn ? 'Village / Road / Area' : 'গ্রাম / রোড / এলাকা'}
            className="mt-1 w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
          />
        </div>

        <div>
          <label htmlFor="edit-app-nid" className="block text-sm font-medium text-[#3D2A29]">
            {isEn ? 'NID Number (Optional)' : 'এনআইডি নাম্বার (ঐচ্ছিক)'}
          </label>
          <input
            id="edit-app-nid"
            value={nid}
            onChange={(e) => setNid(e.target.value)}
            placeholder={isEn ? 'National ID number' : 'জাতীয় পরিচয়পত্র নাম্বার'}
            className="mt-1 w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
          />
        </div>

        {error ? (
          <div className="rounded-lg border border-[#E5BCBC] bg-[#FCEAEA] px-3 py-2 text-sm text-[#991B1B]">
            {error}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-[#DFD3C1] px-4 py-2 text-sm font-medium text-[#3D2A29] transition-colors hover:bg-[#F3EADD] disabled:opacity-60"
          >
            {isEn ? 'Cancel' : 'বাতিল'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#7D1D23] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#64151B] disabled:opacity-60"
          >
            {saving
              ? isEn
                ? 'Saving...'
                : 'সংরক্ষণ হচ্ছে...'
              : isEn
                ? 'Save Changes'
                : 'পরিবর্তন সংরক্ষণ করুন'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
