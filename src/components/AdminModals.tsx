import React, { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { LateRentBanner } from './LateRentBanner';
import type {
  ComputedInvoice,
  PaymentMethod,
  Shop,
  Tenant,
} from '../types/domain';
import {
  computeDefaultDueDate,
  formatDateBn,
  formatMonthLabel,
  formatTaka,
  getInvoiceLateInfo,
  toBanglaDigits,
} from '../utils/rentLogic';

interface AddShopModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    code: string;
    name: string;
    floor: string;
    areaSqFt: number;
    monthlyRent: number;
    defaultServiceCharge: number;
    tenant?: {
      name: string;
      businessName: string;
      phone: string;
      password: string;
      advancePaid: number;
    };
  }) => Promise<void>;
}

export function AddShopModal({ open, onClose, onSubmit }: AddShopModalProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [monthlyRent, setMonthlyRent] = useState('15000');
  const [withTenant, setWithTenant] = useState(true);
  const [tenantName, setTenantName] = useState('');
  const [tenantPhone, setTenantPhone] = useState('');
  const [tenantPassword, setTenantPassword] = useState('');
  const [advancePaid, setAdvancePaid] = useState('0');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setCode('');
      setName('');
      setMonthlyRent('15000');
      setWithTenant(true);
      setTenantName('');
      setTenantPhone('');
      setTenantPassword('');
      setAdvancePaid('0');
      setError('');
    }
  }, [open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await onSubmit({
        code,
        name,
        floor: 'নিচ তলা',
        areaSqFt: 0,
        monthlyRent: Number(monthlyRent) || 0,
        defaultServiceCharge: 0,
        tenant:
          withTenant && tenantName.trim()
            ? {
                name: tenantName.trim(),
                businessName: name.trim(),
                phone: tenantPhone.trim(),
                password: tenantPassword,
                advancePaid: Number(advancePaid) || 0,
              }
            : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'দোকান যোগ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="নতুন দোকান যোগ করুন" subtitle="দোকানের সাথে দোকানদারের লগইন অ্যাকাউন্টও তৈরি করতে পারবেন।" maxWidthClass="max-w-xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="shop-code" className="block text-sm font-medium text-[#3D2A29]">
            দোকান নং
          </label>
          <input
            id="shop-code"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="যেমন: C-301"
            className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
          />
        </div>

        <div>
          <label htmlFor="shop-name" className="block text-sm font-medium text-[#3D2A29]">
            দোকানের নাম
          </label>
          <input
            id="shop-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="যেমন: আল-আমিন বস্ত্রালয়"
            className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
          />
        </div>

        <div>
          <label htmlFor="shop-rent" className="block text-sm font-medium text-[#3D2A29]">
            মাসিক ভাড়া (৳)
          </label>
          <input
            id="shop-rent"
            type="number"
            min={0}
            required
            value={monthlyRent}
            onChange={(e) => setMonthlyRent(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
          />
        </div>

        <div className="border-t border-[#EFE6D8] pt-4">
          <label className="flex items-center gap-2 text-sm font-medium text-[#2B1B1C]">
            <input
              type="checkbox"
              checked={withTenant}
              onChange={(e) => setWithTenant(e.target.checked)}
              className="h-4 w-4 accent-[#7D1D23]"
            />
            এখনই দোকানদার (ভাড়াটিয়া) যুক্ত করুন
          </label>

          {withTenant ? (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="tenant-name" className="block text-sm font-medium text-[#3D2A29]">
                  দোকানদারের নাম
                </label>
                <input
                  id="tenant-name"
                  required={withTenant}
                  value={tenantName}
                  onChange={(e) => setTenantName(e.target.value)}
                  placeholder="যেমন: মোঃ করিম"
                  className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
                />
              </div>
              <div>
                <label htmlFor="tenant-phone" className="block text-sm font-medium text-[#3D2A29]">
                  লগইন মোবাইল নাম্বার
                </label>
                <input
                  id="tenant-phone"
                  type="tel"
                  required={withTenant}
                  value={tenantPhone}
                  onChange={(e) => setTenantPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
                />
              </div>
              <div>
                <label htmlFor="tenant-password" className="block text-sm font-medium text-[#3D2A29]">
                  লগইন পাসওয়ার্ড (কমপক্ষে ৪ অক্ষর)
                </label>
                <input
                  id="tenant-password"
                  type="text"
                  required={withTenant}
                  minLength={4}
                  value={tenantPassword}
                  onChange={(e) => setTenantPassword(e.target.value)}
                  placeholder="দোকানদারকে দেওয়ার পাসওয়ার্ড"
                  className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
                />
              </div>
              <div>
                <label htmlFor="tenant-advance" className="block text-sm font-medium text-[#3D2A29]">
                  অ্যাডভান্স / জামানত (৳)
                </label>
                <input
                  id="tenant-advance"
                  type="number"
                  min={0}
                  value={advancePaid}
                  onChange={(e) => setAdvancePaid(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
                />
              </div>
            </div>
          ) : null}
        </div>

        {error ? (
          <p role="alert" className="rounded-lg bg-[#FCEAEA] px-3.5 py-2 text-sm text-[#B4232A]">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#DFD3C1] px-4 py-2 text-sm font-medium text-[#4E3A32] hover:bg-[#F3EADD]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#7D1D23] px-5 py-2 text-sm font-semibold text-white hover:bg-[#64151B] disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে...' : 'দোকান সংরক্ষণ করুন'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface ResetPasswordModalProps {
  tenant: Tenant | null;
  onClose: () => void;
  onSubmit: (tenantId: string, password: string) => Promise<void>;
}

export function ResetPasswordModal({ tenant, onClose, onSubmit }: ResetPasswordModalProps) {
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setPassword('');
    setError('');
  }, [tenant]);

  if (!tenant) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!tenant) return;
    setError('');
    setSaving(true);
    try {
      await onSubmit(tenant.id, password);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'পাসওয়ার্ড পরিবর্তন করা যায়নি।');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(tenant)}
      onClose={onClose}
      title="দোকানদারের পাসওয়ার্ড সেট করুন"
      subtitle={`${tenant.name} · ${toBanglaDigits(tenant.phone)}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-[#5F4B43]">
          এই মোবাইল নাম্বার এবং নতুন পাসওয়ার্ড ব্যবহার করে দোকানদার পোর্টালে লগইন করতে পারবেন।
        </p>
        <div>
          <label htmlFor="reset-pass" className="block text-sm font-medium text-[#3D2A29]">
            নতুন পাসওয়ার্ড (কমপক্ষে ৪ অক্ষর)
          </label>
          <input
            id="reset-pass"
            type="text"
            required
            minLength={4}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="যেমন: 123456 বা নিরাপদ পাসওয়ার্ড"
            className="mt-1.5 w-full rounded-lg border border-[#DFD3C1] px-3.5 py-2.5 text-sm outline-none focus:border-[#7D1D23]"
          />
        </div>
        {error ? (
          <p role="alert" className="rounded-lg bg-[#FCEAEA] px-3.5 py-2 text-sm text-[#B4232A]">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#DFD3C1] px-4 py-2 text-sm font-medium text-[#4E3A32] hover:bg-[#F3EADD]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#7D1D23] px-5 py-2 text-sm font-semibold text-white hover:bg-[#64151B] disabled:opacity-60"
          >
            {saving ? 'সেট হচ্ছে...' : 'পাসওয়ার্ড সংরক্ষণ'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface RecordPaymentModalProps {
  invoice: ComputedInvoice | null;
  onClose: () => void;
  onSubmit: (payload: {
    invoiceId: string;
    amount: number;
    method: PaymentMethod;
    transactionId: string;
    note: string;
  }) => Promise<void>;
}

export function RecordPaymentModal({ invoice, onClose, onSubmit }: RecordPaymentModalProps) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [transactionId, setTransactionId] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (invoice) {
      setAmount(String(invoice.dueAmount > 0 ? invoice.dueAmount : invoice.totalBill));
      setMethod('cash');
      setTransactionId('');
      setNote('');
      setError('');
    }
  }, [invoice]);

  if (!invoice) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!invoice) return;
    setError('');
    setSaving(true);
    try {
      await onSubmit({
        invoiceId: invoice.id,
        amount: Number(amount) || 0,
        method,
        transactionId: transactionId.trim(),
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'পেমেন্ট রেকর্ড করা যায়নি।');
    } finally {
      setSaving(false);
    }
  }

  const effectiveDueDate = invoice.dueDate || computeDefaultDueDate(invoice.month, 5);
  const lateInfo = getInvoiceLateInfo(effectiveDueDate);

  return (
    <Modal
      open={Boolean(invoice)}
      onClose={onClose}
      title="ভাড়া গ্রহণ রেকর্ড করুন"
      subtitle={`দোকান ${invoice.shopCode} · ${invoice.tenantName} · ${formatMonthLabel(invoice.month)}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {lateInfo.isLate ? (
          <LateRentBanner
            compact
            title="দেরিতে ভাড়া!"
            message="নির্ধারিত তারিখের পরে ভাড়া নেওয়া হচ্ছে। জমার সময় দেরির দিন সংখ্যা রসিদ ও খাতায় রেকর্ড থাকবে।"
            detailLine={`শেষ তারিখ: ${formatDateBn(lateInfo.dueDate)} · আজ: ${formatDateBn(lateInfo.referenceDate)} (${toBanglaDigits(lateInfo.daysLate)} দিন দেরি)`}
          />
        ) : null}

        <div className="flex items-center justify-between rounded-lg bg-[#FBF6EE] px-4 py-3 text-sm">
          <span className="text-[#5F4B43]">মোট বকেয়া পরিমাণ</span>
          <span className="font-mono text-base font-semibold text-[#B4232A] tabular-nums">
            {formatTaka(invoice.dueAmount)}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pay-amount" className="block text-sm font-medium text-[#3D2A29]">
              জমার পরিমাণ (৳)
            </label>
            <input
              id="pay-amount"
              type="number"
              min={1}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
            />
          </div>
          <div>
            <label htmlFor="pay-method" className="block text-sm font-medium text-[#3D2A29]">
              পরিশোধের মাধ্যম
            </label>
            <select
              id="pay-method"
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              className="mt-1 w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
            >
              <option value="cash">নগদ</option>
              <option value="bkash">বিকাশ</option>
              <option value="nagad">নগদ (অ্যাপ)</option>
              <option value="rocket">রকেট</option>
              <option value="bank">ব্যাংক</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="pay-trx" className="block text-sm font-medium text-[#3D2A29]">
            ট্রানজেকশন আইডি (ঐচ্ছিক)
          </label>
          <input
            id="pay-trx"
            value={transactionId}
            onChange={(e) => setTransactionId(e.target.value)}
            placeholder="বিকাশ/নগদ/ব্যাংক TrxID"
            className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm outline-none focus:border-[#7D1D23]"
          />
        </div>

        <div>
          <label htmlFor="pay-note" className="block text-sm font-medium text-[#3D2A29]">
            মন্তব্য (ঐচ্ছিক)
          </label>
          <input
            id="pay-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="যেমন: অফিসে নগদ বুঝে পাওয়া গেছে"
            className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
          />
        </div>

        {error ? (
          <p role="alert" className="rounded-lg bg-[#FCEAEA] px-3.5 py-2 text-sm text-[#B4232A]">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#DFD3C1] px-4 py-2 text-sm font-medium text-[#4E3A32] hover:bg-[#F3EADD]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#7D1D23] px-5 py-2 text-sm font-semibold text-white hover:bg-[#64151B] disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে...' : 'জমা নিশ্চিত করুন'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface EditInvoiceModalProps {
  invoice: ComputedInvoice | null;
  onClose: () => void;
  onSubmit: (
    invoiceId: string,
    payload: {
      baseRent: number;
      electricityBill: number;
      waterBill: number;
      serviceCharge: number;
      otherCharge: number;
      previousDue: number;
      note: string;
    },
  ) => Promise<void>;
}

export function EditInvoiceModal({ invoice, onClose, onSubmit }: EditInvoiceModalProps) {
  const [baseRent, setBaseRent] = useState('0');
  const [electricityBill, setElectricityBill] = useState('0');
  const [waterBill, setWaterBill] = useState('0');
  const [serviceCharge, setServiceCharge] = useState('0');
  const [otherCharge, setOtherCharge] = useState('0');
  const [previousDue, setPreviousDue] = useState('0');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (invoice) {
      setBaseRent(String(invoice.baseRent));
      setElectricityBill(String(invoice.electricityBill));
      setWaterBill(String(invoice.waterBill));
      setServiceCharge(String(invoice.serviceCharge));
      setOtherCharge(String(invoice.otherCharge));
      setPreviousDue(String(invoice.previousDue));
      setNote(invoice.note);
      setError('');
    }
  }, [invoice]);

  if (!invoice) return null;

  const totalPreview =
    (Number(baseRent) || 0) +
    (Number(electricityBill) || 0) +
    (Number(waterBill) || 0) +
    (Number(serviceCharge) || 0) +
    (Number(otherCharge) || 0) +
    (Number(previousDue) || 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!invoice) return;
    setError('');
    setSaving(true);
    try {
      await onSubmit(invoice.id, {
        baseRent: Number(baseRent) || 0,
        electricityBill: Number(electricityBill) || 0,
        waterBill: Number(waterBill) || 0,
        serviceCharge: Number(serviceCharge) || 0,
        otherCharge: Number(otherCharge) || 0,
        previousDue: Number(previousDue) || 0,
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'বিল আপডেট করা যায়নি।');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(invoice)}
      onClose={onClose}
      title="মাসিক বিল সম্পাদনা করুন"
      subtitle={`দোকান ${invoice.shopCode} · ${invoice.tenantName} · ${formatMonthLabel(invoice.month)}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="inv-base" className="block text-sm font-medium text-[#3D2A29]">
              মাসিক ভাড়া (৳)
            </label>
            <input
              id="inv-base"
              type="number"
              min={0}
              value={baseRent}
              onChange={(e) => setBaseRent(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
            />
          </div>
          <div>
            <label htmlFor="inv-elec" className="block text-sm font-medium text-[#3D2A29]">
              বিদ্যুৎ বিল (৳)
            </label>
            <input
              id="inv-elec"
              type="number"
              min={0}
              value={electricityBill}
              onChange={(e) => setElectricityBill(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
            />
          </div>
          <div>
            <label htmlFor="inv-water" className="block text-sm font-medium text-[#3D2A29]">
              পানি বিল (৳)
            </label>
            <input
              id="inv-water"
              type="number"
              min={0}
              value={waterBill}
              onChange={(e) => setWaterBill(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
            />
          </div>
          <div>
            <label htmlFor="inv-service" className="block text-sm font-medium text-[#3D2A29]">
              সার্ভিস চার্জ (৳)
            </label>
            <input
              id="inv-service"
              type="number"
              min={0}
              value={serviceCharge}
              onChange={(e) => setServiceCharge(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
            />
          </div>
          <div>
            <label htmlFor="inv-other" className="block text-sm font-medium text-[#3D2A29]">
              অন্যান্য চার্জ (৳)
            </label>
            <input
              id="inv-other"
              type="number"
              min={0}
              value={otherCharge}
              onChange={(e) => setOtherCharge(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
            />
          </div>
          <div>
            <label htmlFor="inv-prev" className="block text-sm font-medium text-[#3D2A29]">
              পূর্বের বকেয়া (৳)
            </label>
            <input
              id="inv-prev"
              type="number"
              min={0}
              value={previousDue}
              onChange={(e) => setPreviousDue(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="inv-note" className="block text-sm font-medium text-[#3D2A29]">
            মন্তব্য
          </label>
          <input
            id="inv-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="যেমন: মিটার রিডিং ৪৫২০"
            className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
          />
        </div>

        <div className="flex items-center justify-between rounded-lg bg-[#FBF6EE] px-4 py-3 text-sm">
          <span className="text-[#5F4B43]">নতুন মোট বিল</span>
          <span className="font-mono text-base font-semibold text-[#2B1B1C] tabular-nums">
            {formatTaka(totalPreview)}
          </span>
        </div>

        {error ? (
          <p role="alert" className="rounded-lg bg-[#FCEAEA] px-3.5 py-2 text-sm text-[#B4232A]">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#DFD3C1] px-4 py-2 text-sm font-medium text-[#4E3A32] hover:bg-[#F3EADD]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#7D1D23] px-5 py-2 text-sm font-semibold text-white hover:bg-[#64151B] disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে...' : 'বিল আপডেট করুন'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface AssignTenantModalProps {
  shop: Shop | null;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    businessName: string;
    phone: string;
    password: string;
    advancePaid: number;
    shopId: string;
  }) => Promise<void>;
}

export function AssignTenantModal({ shop, onClose, onSubmit }: AssignTenantModalProps) {
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [advancePaid, setAdvancePaid] = useState('0');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (shop) {
      setName('');
      setBusinessName('');
      setPhone('');
      setPassword('');
      setAdvancePaid('0');
      setError('');
    }
  }, [shop]);

  if (!shop) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!shop) return;
    setError('');
    setSaving(true);
    try {
      await onSubmit({
        name: name.trim(),
        businessName: businessName.trim() || shop.name,
        phone: phone.trim(),
        password,
        advancePaid: Number(advancePaid) || 0,
        shopId: shop.id,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'দোকানদার যুক্ত করা যায়নি।');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(shop)}
      onClose={onClose}
      title="নতুন দোকানদার বরাদ্দ করুন"
      subtitle={`দোকান ${shop.code} · ${shop.name}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="assign-name" className="block text-sm font-medium text-[#3D2A29]">
              দোকানদারের নাম
            </label>
            <input
              id="assign-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
            />
          </div>
          <div>
            <label htmlFor="assign-biz" className="block text-sm font-medium text-[#3D2A29]">
              ব্যবসার নাম
            </label>
            <input
              id="assign-biz"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
            />
          </div>
          <div>
            <label htmlFor="assign-phone" className="block text-sm font-medium text-[#3D2A29]">
              মোবাইল নাম্বার
            </label>
            <input
              id="assign-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="017XXXXXXXX"
              className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
            />
          </div>
          <div>
            <label htmlFor="assign-pass" className="block text-sm font-medium text-[#3D2A29]">
              লগইন পাসওয়ার্ড
            </label>
            <input
              id="assign-pass"
              type="text"
              required
              minLength={4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
            />
          </div>
        </div>
        <div>
          <label htmlFor="assign-adv" className="block text-sm font-medium text-[#3D2A29]">
            জামানত / অ্যাডভান্স (৳)
          </label>
          <input
            id="assign-adv"
            type="number"
            min={0}
            value={advancePaid}
            onChange={(e) => setAdvancePaid(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
          />
        </div>
        {error ? (
          <p role="alert" className="rounded-lg bg-[#FCEAEA] px-3.5 py-2 text-sm text-[#B4232A]">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#DFD3C1] px-4 py-2 text-sm font-medium text-[#4E3A32] hover:bg-[#F3EADD]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#7D1D23] px-5 py-2 text-sm font-semibold text-white hover:bg-[#64151B] disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে...' : 'বরাদ্দ করুন'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface EditShopModalProps {
  shop: Shop | null;
  tenant: Tenant | null;
  onClose: () => void;
  onSave: (
    shopId: string,
    payload: {
      code: string;
      name: string;
      floor: string;
      areaSqFt: number;
      monthlyRent: number;
      defaultServiceCharge: number;
      tenant?: {
        name: string;
        businessName: string;
        phone: string;
        address: string;
        advancePaid: number;
        password?: string;
      };
    },
  ) => Promise<void>;
  onDelete: (shopId: string) => Promise<void>;
}

export function EditShopModal({ shop, tenant, onClose, onSave, onDelete }: EditShopModalProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [monthlyRent, setMonthlyRent] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [tenantBiz, setTenantBiz] = useState('');
  const [tenantPhone, setTenantPhone] = useState('');
  const [tenantAddress, setTenantAddress] = useState('');
  const [advancePaid, setAdvancePaid] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (shop) {
      setCode(shop.code);
      setName(shop.name);
      setMonthlyRent(String(shop.monthlyRent));
      setTenantName(tenant?.name ?? '');
      setTenantBiz(tenant?.businessName ?? '');
      setTenantPhone(tenant?.phone ?? '');
      setTenantAddress(tenant?.address ?? '');
      setAdvancePaid(String(tenant?.advancePaid ?? 0));
      setNewPassword('');
      setConfirmDelete(false);
      setError('');
    }
  }, [shop, tenant]);

  if (!shop) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!shop) return;
    setError('');
    setSaving(true);
    try {
      const includeTenant = Boolean(tenant) || Boolean(tenantName.trim()) || Boolean(tenantPhone.trim());
      await onSave(shop.id, {
        code: code.trim(),
        name: name.trim(),
        floor: shop.floor || 'নিচ তলা',
        areaSqFt: shop.areaSqFt || 0,
        monthlyRent: Number(monthlyRent) || 0,
        defaultServiceCharge: shop.defaultServiceCharge || 0,
        tenant: includeTenant
          ? {
              name: tenantName.trim(),
              businessName: tenantBiz.trim() || name.trim(),
              phone: tenantPhone.trim(),
              address: tenantAddress.trim(),
              advancePaid: Number(advancePaid) || 0,
              password: newPassword.trim() || undefined,
            }
          : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'তথ্য সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!shop) return;
    setError('');
    setSaving(true);
    try {
      await onDelete(shop.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'দোকান মুছে ফেলা যায়নি।');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(shop)}
      onClose={onClose}
      title="দোকান ও দোকানদারের তথ্য এডিট"
      subtitle={`${shop.code} · ${shop.name}`}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-3">
          <div className="text-xs font-semibold text-[#7D1D23]">দোকানের তথ্য</div>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-shop-code" className="block text-sm font-medium text-[#3D2A29]">
                দোকান নাম্বার
              </label>
              <input
                id="edit-shop-code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
              />
            </div>
            <div>
              <label htmlFor="edit-shop-name" className="block text-sm font-medium text-[#3D2A29]">
                দোকানের নাম
              </label>
              <input
                id="edit-shop-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="edit-shop-rent" className="block text-sm font-medium text-[#3D2A29]">
                মাসিক ভাড়া (৳)
              </label>
              <input
                id="edit-shop-rent"
                type="number"
                min={0}
                required
                value={monthlyRent}
                onChange={(e) => setMonthlyRent(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3 border-t border-[#EFE6D8] pt-4">
          <div className="text-xs font-semibold text-[#7D1D23]">দোকানদারের তথ্য</div>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-ten-name" className="block text-sm font-medium text-[#3D2A29]">
                দোকানদারের নাম
              </label>
              <input
                id="edit-ten-name"
                value={tenantName}
                onChange={(e) => setTenantName(e.target.value)}
                placeholder="দোকানদারের আসল নাম লিখুন"
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
              />
            </div>
            <div>
              <label htmlFor="edit-ten-phone" className="block text-sm font-medium text-[#3D2A29]">
                মোবাইল নাম্বার (লগইন)
              </label>
              <input
                id="edit-ten-phone"
                type="tel"
                value={tenantPhone}
                onChange={(e) => setTenantPhone(e.target.value)}
                placeholder="017XXXXXXXX"
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
              />
            </div>
            <div>
              <label htmlFor="edit-ten-biz" className="block text-sm font-medium text-[#3D2A29]">
                ব্যবসার নাম
              </label>
              <input
                id="edit-ten-biz"
                value={tenantBiz}
                onChange={(e) => setTenantBiz(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
              />
            </div>
            <div>
              <label htmlFor="edit-ten-adv" className="block text-sm font-medium text-[#3D2A29]">
                জামানত / অ্যাডভান্স (৳)
              </label>
              <input
                id="edit-ten-adv"
                type="number"
                min={0}
                value={advancePaid}
                onChange={(e) => setAdvancePaid(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-[#7D1D23]"
              />
            </div>
            <div>
              <label htmlFor="edit-ten-addr" className="block text-sm font-medium text-[#3D2A29]">
                ঠিকানা (ঐচ্ছিক)
              </label>
              <input
                id="edit-ten-addr"
                value={tenantAddress}
                onChange={(e) => setTenantAddress(e.target.value)}
                placeholder="যেমন: মুলাদী, বরিশাল"
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
              />
            </div>
            <div>
              <label htmlFor="edit-ten-pass" className="block text-sm font-medium text-[#3D2A29]">
                নতুন পাসওয়ার্ড (না বদলালে খালি রাখুন)
              </label>
              <input
                id="edit-ten-pass"
                type="text"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="কমপক্ষে ৪ অক্ষর"
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] px-3 py-2 text-sm outline-none focus:border-[#7D1D23]"
              />
            </div>
          </div>
        </div>

        {error ? (
          <p role="alert" className="rounded-lg bg-[#FCEAEA] px-3.5 py-2 text-sm text-[#B4232A]">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE6D8] pt-4">
          {confirmDelete ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[#B4232A]">নিশ্চিত মুছে ফেলবেন?</span>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDelete()}
                className="rounded-lg bg-[#B4232A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#931B21] disabled:opacity-60"
              >
                হ্যাঁ, মুছুন
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-[#DFD3C1] px-3 py-1.5 text-xs font-medium text-[#4E3A32]"
              >
                না
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="rounded-lg border border-[#E5BCBC] px-3.5 py-2 text-xs font-semibold text-[#B4232A] hover:bg-[#FCEAEA]"
            >
              দোকান মুছে ফেলুন
            </button>
          )}

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#DFD3C1] px-4 py-2 text-sm font-medium text-[#4E3A32] hover:bg-[#F3EADD]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#7D1D23] px-5 py-2 text-sm font-semibold text-white hover:bg-[#64151B] disabled:opacity-60"
            >
              {saving ? 'সংরক্ষণ হচ্ছে...' : 'পরিবর্তন সংরক্ষণ করুন'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
