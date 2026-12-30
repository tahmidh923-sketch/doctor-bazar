import React, { useMemo, useState } from 'react';
import { MessageSquareText, Send } from 'lucide-react';
import type { PaymentMethod } from '../types/domain';
import { apiFetch } from '../utils/api';
import { useLanguage } from '../context/LanguageContext';
import { getMethodLabel, normalizePhone } from '../utils/rentLogic';
import { buildPaymentSmsHref, buildPaymentSmsMessage } from '../utils/paymentAppLinks';

interface PaymentSmsCardProps {
  token: string;
  tenantName: string;
  tenantPhone: string;
  adminPhone: string;
  onSubmitted: () => Promise<void>;
  onNotify: (text: string, tone?: 'ok' | 'err') => void;
}

export function PaymentSmsCard({
  token,
  tenantName,
  tenantPhone,
  adminPhone,
  onSubmitted,
  onNotify,
}: PaymentSmsCardProps) {
  const { isEn } = useLanguage();
  const [senderPhone, setSenderPhone] = useState(tenantPhone || '');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('bkash');
  const [transactionId, setTransactionId] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const methodLabel = useMemo(() => {
    if (isEn) {
      const map: Record<PaymentMethod, string> = {
        bkash: 'bKash',
        nagad: 'Nagad',
        rocket: 'Rocket',
        bank: 'Bank',
        cash: 'Cash',
      };
      return map[method];
    }
    return getMethodLabel(method);
  }, [isEn, method]);

  const smsText = useMemo(
    () =>
      buildPaymentSmsMessage({
        tenantName,
        senderPhone,
        amount,
        methodLabel,
        transactionId,
        note,
        isEn,
      }),
    [amount, isEn, methodLabel, note, senderPhone, tenantName, transactionId],
  );

  const smsHref = useMemo(
    () => buildPaymentSmsHref(adminPhone, smsText),
    [adminPhone, smsText],
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanedSender = normalizePhone(senderPhone);
    const parsedAmount = Number(amount);

    if (cleanedSender.length < 6) {
      onNotify(
        isEn
          ? 'Please enter the sender phone number accurately.'
          : 'যে নাম্বার থেকে টাকা পাঠিয়েছেন তা সঠিকভাবে লিখুন।',
        'err',
      );
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      onNotify(isEn ? 'Please enter a valid amount.' : 'সঠিক টাকার পরিমাণ লিখুন।', 'err');
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch('/api/tenant/payment-message', {
        method: 'POST',
        token,
        body: {
          senderPhone: cleanedSender,
          amount: parsedAmount,
          method,
          transactionId: transactionId.trim(),
          note: note.trim(),
        },
      });
      setAmount('');
      setTransactionId('');
      setNote('');
      await onSubmitted();
      onNotify(
        isEn
          ? 'Payment message sent to admin.'
          : 'পেমেন্টের তথ্য অ্যাডমিনের কাছে পাঠানো হয়েছে।',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'পাঠানো যায়নি।', 'err');
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    'mt-1 w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 text-sm text-[#2B1B1C] placeholder:text-[#9A887E] focus:border-[#7D1D23] focus:outline-none focus:ring-2 focus:ring-[#7D1D23]/15';

  return (
    <section className="rounded-xl border border-[#E8DEC9] bg-white p-5">
      <div className="flex items-start gap-2.5 border-b border-[#EFE6D8] pb-3.5">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FAF4EA] text-[#7D1D23]">
          <MessageSquareText className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-[#2B1B1C]">
            {isEn
              ? 'Notify Admin After Payment (SMS / Message)'
              : 'টাকা পাঠানোর তথ্য / অ্যাডমিনকে SMS পাঠান'}
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-[#6D5B54]">
            {isEn
              ? 'Enter the number you sent from and the amount paid to notify the admin inside the app or via phone SMS.'
              : 'কোন নাম্বার থেকে কত টাকা পাঠিয়েছেন তা লিখে সরাসরি অ্যাপে অথবা ফোনের SMS দিয়ে অ্যাডমিনকে জানান।'}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="sms-sender-phone" className="block text-xs font-medium text-[#3D2A29]">
              {isEn ? 'Sender Number' : 'যে নাম্বার থেকে টাকা পাঠিয়েছেন'}
            </label>
            <input
              id="sms-sender-phone"
              type="tel"
              inputMode="tel"
              required
              value={senderPhone}
              onChange={(e) => setSenderPhone(e.target.value)}
              placeholder={isEn ? 'e.g. 017XXXXXXXX' : 'যেমন: 017XXXXXXXX'}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="sms-amount" className="block text-xs font-medium text-[#3D2A29]">
              {isEn ? 'Amount Paid (Tk)' : 'কত টাকা দিয়েছেন (৳)'}
            </label>
            <input
              id="sms-amount"
              type="number"
              inputMode="numeric"
              min={1}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={isEn ? 'e.g. 5000' : 'যেমন: 5000'}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="sms-method" className="block text-xs font-medium text-[#3D2A29]">
              {isEn ? 'Payment Method' : 'মাধ্যম'}
            </label>
            <select
              id="sms-method"
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              className={inputClass}
            >
              <option value="bkash">{isEn ? 'bKash' : 'বিকাশ'}</option>
              <option value="nagad">{isEn ? 'Nagad' : 'নগদ'}</option>
              <option value="rocket">{isEn ? 'Rocket' : 'রকেট'}</option>
              <option value="bank">{isEn ? 'Bank Transfer' : 'ব্যাংক'}</option>
              <option value="cash">{isEn ? 'Cash in Hand' : 'নগদ হাতে দিয়েছি'}</option>
            </select>
          </div>

          <div>
            <label htmlFor="sms-trx-id" className="block text-xs font-medium text-[#3D2A29]">
              {isEn ? 'TrxID (Optional)' : 'ট্রানজেকশন আইডি / TrxID (ঐচ্ছিক)'}
            </label>
            <input
              id="sms-trx-id"
              type="text"
              value={transactionId}
              onChange={(e) => setTransactionId(e.target.value)}
              placeholder={isEn ? 'Optional' : 'থাকলে লিখুন'}
              className={`${inputClass} font-mono`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="sms-note" className="block text-xs font-medium text-[#3D2A29]">
            {isEn ? 'Note (Optional)' : 'মন্তব্য (ঐচ্ছিক)'}
          </label>
          <input
            id="sms-note"
            type="text"
            maxLength={150}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              isEn ? 'e.g. Shop rent advance or month name' : 'যেমন: দোকানের ভাড়া / অগ্রিম / মাসের নাম'
            }
            className={inputClass}
          />
        </div>

        <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#7D1D23] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#64151B] disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            <span>
              {submitting
                ? isEn
                  ? 'Sending...'
                  : 'পাঠানো হচ্ছে...'
                : isEn
                  ? 'Send to Admin'
                  : 'অ্যাডমিনকে পাঠান'}
            </span>
          </button>

          <a
            href={smsHref}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-[#DFD3C1] bg-[#FAF4EA] px-4 py-2.5 text-sm font-semibold text-[#3D2A29] transition-colors hover:bg-[#EFE6D8]"
          >
            <MessageSquareText className="h-4 w-4" />
            <span>{isEn ? 'Send via Phone SMS' : 'SMS অ্যাপে পাঠান'}</span>
          </a>
        </div>
      </form>
    </section>
  );
}
