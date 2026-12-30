import React, { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import type { ComputedInvoice, MarketSettings, Payment } from '../types/domain';
import { useOverlayBackClose } from '../hooks/useAppHistory';
import {
  formatDateBn,
  formatMonthLabel,
  formatTaka,
  getInvoiceStatusLabel,
  getMethodLabel,
  getPaymentStatusLabel,
  toBanglaDigits,
} from '../utils/rentLogic';

interface ReceiptModalProps {
  open: boolean;
  onClose: () => void;
  settings: MarketSettings;
  invoice: ComputedInvoice | null;
  payment?: Payment | null;
}

export function ReceiptModal({ open, onClose, settings, invoice, payment }: ReceiptModalProps) {
  useOverlayBackClose(open, onClose, 'receipt');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !invoice) return null;

  const receiptDate = payment?.paidAt || new Date().toISOString().slice(0, 10);
  const receiptNo = payment?.receiptNo || `INV-${invoice.month.replace('-', '')}-${invoice.shopCode}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B1B1C]/50 p-4 backdrop-blur-[2px] print:static print:bg-transparent print:p-0"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="ভাড়া পরিশোধের রসিদ"
    >
      <div className="print-only-receipt w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-xl border border-[#DFD3C1] bg-white shadow-xl print:max-h-none print:overflow-visible print:rounded-none print:border-0 print:shadow-none">
        {/* Screen-only toolbar */}
        <div className="no-print flex items-center justify-between border-b border-[#EFE6D8] px-6 py-3.5">
          <span className="text-sm font-medium text-[#4E3A32]">প্রিন্টযোগ্য ভাড়ার রসিদ</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#7D1D23] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#64151B] whitespace-nowrap shrink-0"
            >
              <Printer className="h-4 w-4" />
              প্রিন্ট করুন
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="রসিদ বন্ধ করুন"
              className="rounded-lg p-2 text-[#6D5B54] hover:bg-[#F3EADD] hover:text-[#2B1B1C]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Printable Receipt Body */}
        <div className="p-8 text-[#2B1B1C]">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2B1B1C]/15 pb-5">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-[#7D1D23]">
                {settings.marketName}
              </h2>
              <p className="mt-0.5 text-sm text-[#5F4B43]">{settings.address || 'মার্কেট কার্যালয়'}</p>
              {settings.ownerPhone ? (
                <p className="mt-0.5 text-xs text-[#6D5B54] font-mono tabular-nums">
                  যোগাযোগ: {toBanglaDigits(settings.ownerPhone)}
                </p>
              ) : null}
            </div>
            <div className="text-right">
              <div className="text-base font-semibold text-[#2B1B1C]">ভাড়া পরিশোধের রসিদ</div>
              <div className="mt-1 text-xs text-[#6D5B54] font-mono tabular-nums">
                রসিদ নং: {receiptNo}
              </div>
              <div className="mt-0.5 text-xs text-[#6D5B54]">
                তারিখ: {formatDateBn(receiptDate)}
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div className="space-y-1">
              <div className="text-xs text-[#78645B]">দোকানদার / ভাড়াটিয়া</div>
              <div className="font-semibold text-[#2B1B1C]">{invoice.tenantName}</div>
              <div className="text-[#5F4B43]">{invoice.tenantBusiness || invoice.shopName}</div>
              <div className="font-mono text-xs text-[#6D5B54] tabular-nums">
                মোবাইল: {toBanglaDigits(invoice.tenantPhone)}
              </div>
            </div>
            <div className="space-y-1 sm:text-right">
              <div className="text-xs text-[#78645B]">দোকানের তথ্য</div>
              <div className="font-semibold text-[#2B1B1C]">
                দোকান {invoice.shopCode} · {invoice.shopFloor}
              </div>
              <div className="text-[#5F4B43]">ভাড়ার মাস: {formatMonthLabel(invoice.month)}</div>
              <div className="text-xs font-medium text-[#7D1D23]">
                অবস্থা: {payment ? getPaymentStatusLabel(payment.status) : getInvoiceStatusLabel(invoice.status)}
              </div>
            </div>
          </div>

          <table className="mt-6 w-full border-collapse text-sm">
            <thead>
              <tr className="border-y border-[#DFD3C1] text-left text-xs font-medium text-[#6D5B54]">
                <th className="py-2.5">বিবরণ</th>
                <th className="py-2.5 text-right">পরিমাণ (টাকা)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE6D8]">
              <tr>
                <td className="py-2.5">মাসিক দোকান ভাড়া</td>
                <td className="py-2.5 text-right font-mono tabular-nums">
                  {formatTaka(invoice.baseRent)}
                </td>
              </tr>
              {invoice.electricityBill > 0 ? (
                <tr>
                  <td className="py-2.5">বিদ্যুৎ বিল</td>
                  <td className="py-2.5 text-right font-mono tabular-nums">
                    {formatTaka(invoice.electricityBill)}
                  </td>
                </tr>
              ) : null}
              {invoice.waterBill > 0 ? (
                <tr>
                  <td className="py-2.5">পানি বিল</td>
                  <td className="py-2.5 text-right font-mono tabular-nums">
                    {formatTaka(invoice.waterBill)}
                  </td>
                </tr>
              ) : null}
              {invoice.serviceCharge > 0 ? (
                <tr>
                  <td className="py-2.5">সার্ভিস ও রক্ষণাবেক্ষণ চার্জ</td>
                  <td className="py-2.5 text-right font-mono tabular-nums">
                    {formatTaka(invoice.serviceCharge)}
                  </td>
                </tr>
              ) : null}
              {invoice.otherCharge > 0 ? (
                <tr>
                  <td className="py-2.5">অন্যান্য চার্জ</td>
                  <td className="py-2.5 text-right font-mono tabular-nums">
                    {formatTaka(invoice.otherCharge)}
                  </td>
                </tr>
              ) : null}
              {invoice.previousDue > 0 ? (
                <tr>
                  <td className="py-2.5">পূর্বের বকেয়া</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-[#B4232A]">
                    {formatTaka(invoice.previousDue)}
                  </td>
                </tr>
              ) : null}
            </tbody>
            <tfoot>
              <tr className="border-t border-[#2B1B1C]/20 font-semibold">
                <td className="py-2.5">সর্বমোট বিল</td>
                <td className="py-2.5 text-right font-mono tabular-nums">
                  {formatTaka(invoice.totalBill)}
                </td>
              </tr>
              {payment ? (
                <tr className="text-[#7D1D23] font-semibold">
                  <td className="py-1.5">
                    এই রসিদে জমা ({getMethodLabel(payment.method)}
                    {payment.transactionId ? ` · ${payment.transactionId}` : ''})
                  </td>
                  <td className="py-1.5 text-right font-mono tabular-nums">
                    {formatTaka(payment.amount)}
                  </td>
                </tr>
              ) : null}
              <tr className="text-[#5F4B43]">
                <td className="py-1.5">মোট পরিশোধিত (অনুমোদিত)</td>
                <td className="py-1.5 text-right font-mono tabular-nums">
                  {formatTaka(invoice.paidAmount)}
                </td>
              </tr>
              <tr className={invoice.dueAmount > 0 ? 'text-[#B4232A] font-semibold' : 'text-[#1B6B4A] font-semibold'}>
                <td className="pt-2 pb-1 border-t border-[#EFE6D8]">অবশিষ্ট বকেয়া</td>
                <td className="pt-2 pb-1 text-right font-mono tabular-nums border-t border-[#EFE6D8]">
                  {formatTaka(invoice.dueAmount)}
                </td>
              </tr>
            </tfoot>
          </table>

          {invoice.note || payment?.note ? (
            <p className="mt-4 text-xs text-[#6D5B54]">
              মন্তব্য: {payment?.note || invoice.note}
            </p>
          ) : null}

          <div className="mt-10 flex items-end justify-between gap-8 text-xs text-[#6D5B54]">
            <div className="w-40 border-t border-[#9E8B7F] pt-2 text-center">দোকানদারের স্বাক্ষর</div>
            <div className="w-48 border-t border-[#9E8B7F] pt-2 text-center">
              {settings.ownerName || 'মার্কেট কর্তৃপক্ষ'} — স্বাক্ষর
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
