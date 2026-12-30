import type {
  Complaint,
  ComputedInvoice,
  DashboardSummary,
  Invoice,
  InvoiceStatus,
  Payment,
  PaymentMethod,
  PaymentStatus,
  Shop,
  Tenant,
} from '../types/domain';

const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

const BANGLA_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

export function toBanglaDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BANGLA_DIGITS[Number(d)] ?? d);
}

export function toAsciiDigits(value: string): string {
  return value.replace(/[০-৯]/g, (ch) => {
    const idx = BANGLA_DIGITS.indexOf(ch);
    return idx >= 0 ? String(idx) : ch;
  });
}

export function normalizePhone(raw: string): string {
  const ascii = toAsciiDigits(raw).replace(/[\s\-()+]/g, '');
  if (ascii.startsWith('8801') && ascii.length === 13) {
    return ascii.slice(2);
  }
  if (ascii.startsWith('880') && ascii.length === 14) {
    return ascii.slice(3);
  }
  return ascii;
}

export function isValidBangladeshiPhone(raw: string): boolean {
  const normalized = normalizePhone(raw);
  return /^01[3-9]\d{8}$/.test(normalized);
}

export function parseNumericInput(raw: string): number {
  const cleaned = toAsciiDigits(raw).replace(/[^0-9.]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
}

export function formatTaka(amount: number, showSymbol = true): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const formatted = safe.toLocaleString('en-IN');
  const bangla = toBanglaDigits(formatted);
  return showSymbol ? `৳ ${bangla}` : bangla;
}

export function formatMonthLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const name = BANGLA_MONTHS[monthIdx];
  if (!name) return monthKey;
  return `${name} ${toBanglaDigits(year)}`;
}

export function formatDateBn(isoDate: string): string {
  if (!isoDate) return '—';
  const datePart = isoDate.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (!match) return toBanglaDigits(isoDate);
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const name = BANGLA_MONTHS[monthIdx] ?? match[2];
  return `${toBanglaDigits(day)} ${name} ${toBanglaDigits(year)}`;
}

export function getCurrentMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return getCurrentMonthKey();
  const date = new Date(Number(match[1]), Number(match[2]) - 1 + delta, 1);
  return getCurrentMonthKey(date);
}

export interface LateInfo {
  isLate: boolean;
  daysLate: number;
  dueDate: string;
  referenceDate: string;
}

export function getLocalTodayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeDefaultDueDate(monthKey: string, dueDay = 5): string {
  const safeDay = Math.min(28, Math.max(1, Math.round(Number(dueDay) || 5)));
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return `${getCurrentMonthKey()}-${String(safeDay).padStart(2, '0')}`;
  return `${match[1]}-${match[2]}-${String(safeDay).padStart(2, '0')}`;
}

function parseIsoDayUtc(isoDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate || '');
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function getInvoiceLateInfo(
  dueDate: string,
  referenceDate = getLocalTodayIso(),
): LateInfo {
  const cleanDue = (dueDate || '').slice(0, 10);
  const cleanRef = (referenceDate || '').slice(0, 10);
  const dueMs = parseIsoDayUtc(cleanDue);
  const refMs = parseIsoDayUtc(cleanRef);
  if (dueMs === null || refMs === null) {
    return { isLate: false, daysLate: 0, dueDate: cleanDue, referenceDate: cleanRef };
  }
  const diffDays = Math.floor((refMs - dueMs) / 86_400_000);
  if (diffDays <= 0) {
    return { isLate: false, daysLate: 0, dueDate: cleanDue, referenceDate: cleanRef };
  }
  return { isLate: true, daysLate: diffDays, dueDate: cleanDue, referenceDate: cleanRef };
}

export function calculateInvoiceTotal(invoice: Pick<
  Invoice,
  'baseRent' | 'electricityBill' | 'waterBill' | 'serviceCharge' | 'otherCharge' | 'previousDue'
>): number {
  return (
    Math.max(0, Math.round(invoice.baseRent || 0)) +
    Math.max(0, Math.round(invoice.electricityBill || 0)) +
    Math.max(0, Math.round(invoice.waterBill || 0)) +
    Math.max(0, Math.round(invoice.serviceCharge || 0)) +
    Math.max(0, Math.round(invoice.otherCharge || 0)) +
    Math.max(0, Math.round(invoice.previousDue || 0))
  );
}

export function resolveInvoiceStatus(totalBill: number, paidAmount: number): InvoiceStatus {
  if (totalBill <= 0 || paidAmount >= totalBill) {
    return 'paid';
  }
  if (paidAmount > 0) {
    return 'partial';
  }
  return 'due';
}

export function computeInvoices(
  invoices: Invoice[],
  payments: Payment[],
  shops: Shop[],
  tenants: Tenant[],
): ComputedInvoice[] {
  const shopMap = new Map(shops.map((s) => [s.id, s]));
  const tenantMap = new Map(tenants.map((t) => [t.id, t]));

  const approvedByInvoice = new Map<string, number>();
  const pendingByInvoice = new Map<string, number>();

  for (const p of payments) {
    if (p.status === 'approved') {
      approvedByInvoice.set(p.invoiceId, (approvedByInvoice.get(p.invoiceId) ?? 0) + p.amount);
    } else if (p.status === 'pending') {
      pendingByInvoice.set(p.invoiceId, (pendingByInvoice.get(p.invoiceId) ?? 0) + p.amount);
    }
  }

  return invoices.map((inv) => {
    const shop = shopMap.get(inv.shopId);
    const tenant = tenantMap.get(inv.tenantId);
    const totalBill = calculateInvoiceTotal(inv);
    const paidAmount = Math.round(approvedByInvoice.get(inv.id) ?? 0);
    const pendingAmount = Math.round(pendingByInvoice.get(inv.id) ?? 0);
    const dueAmount = Math.max(0, totalBill - paidAmount);
    const status = resolveInvoiceStatus(totalBill, paidAmount);

    return {
      ...inv,
      shopCode: shop?.code ?? '—',
      shopName: shop?.name ?? 'অজানা দোকান',
      shopFloor: shop?.floor ?? '—',
      tenantName: tenant?.name ?? 'অজানা দোকানদার',
      tenantBusiness: tenant?.businessName ?? '',
      tenantPhone: tenant?.phone ?? '',
      totalBill,
      paidAmount,
      pendingAmount,
      dueAmount,
      status,
    };
  });
}

export function computeDashboardSummary(
  month: string,
  shops: Shop[],
  computedInvoices: ComputedInvoice[],
  payments: Payment[],
  complaints: Complaint[],
): DashboardSummary {
  const monthInvoices = computedInvoices.filter((inv) => inv.month === month);
  const totalExpected = monthInvoices.reduce((sum, inv) => sum + inv.totalBill, 0);
  const totalCollected = monthInvoices.reduce(
    (sum, inv) => sum + Math.min(inv.paidAmount, inv.totalBill),
    0,
  );
  const totalDue = monthInvoices.reduce((sum, inv) => sum + inv.dueAmount, 0);

  const pendingPayments = payments.filter((p) => p.status === 'pending');
  const pendingPaymentsAmount = pendingPayments.reduce((sum, p) => sum + p.amount, 0);
  const openComplaintsCount = complaints.filter((c) => c.status !== 'resolved').length;

  const occupiedShops = shops.filter((s) => s.status === 'occupied').length;
  const vacantShops = shops.length - occupiedShops;
  const paidShopsCount = monthInvoices.filter((inv) => inv.status === 'paid').length;
  const dueShopsCount = monthInvoices.filter((inv) => inv.status !== 'paid').length;

  const collectionRate =
    totalExpected > 0 ? Math.min(100, Math.round((totalCollected / totalExpected) * 100)) : 0;

  return {
    month,
    totalShops: shops.length,
    occupiedShops,
    vacantShops,
    totalExpected,
    totalCollected,
    totalDue,
    pendingPaymentsCount: pendingPayments.length,
    pendingPaymentsAmount,
    openComplaintsCount,
    collectionRate,
    paidShopsCount,
    dueShopsCount,
  };
}

export function getMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'cash':
      return 'নগদ';
    case 'bkash':
      return 'বিকাশ';
    case 'nagad':
      return 'নগদ (অ্যাপ)';
    case 'rocket':
      return 'রকেট';
    case 'bank':
      return 'ব্যাংক';
  }
}

export function getPaymentStatusLabel(status: PaymentStatus): string {
  switch (status) {
    case 'approved':
      return 'অনুমোদিত';
    case 'pending':
      return 'অপেক্ষমাণ';
    case 'rejected':
      return 'বাতিল';
  }
}

export function getInvoiceStatusLabel(status: InvoiceStatus): string {
  switch (status) {
    case 'paid':
      return 'পরিশোধিত';
    case 'partial':
      return 'আংশিক';
    case 'due':
      return 'বকেয়া';
  }
}
