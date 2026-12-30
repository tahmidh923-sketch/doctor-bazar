import type { Invoice, Payment, Shop } from '../types/domain';
import { getCurrentMonthKey, getLocalTodayIso } from './rentLogic.ts';

function getDhakaDateParts(now = new Date()): { year: string; month: string; day: string } | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const map: Record<string, string> = {};
    for (const part of parts) {
      map[part.type] = part.value;
    }
    if (map.year && map.month && map.day) {
      return { year: map.year, month: map.month, day: map.day };
    }
  } catch {
    // Fallback to local clock if Intl timezone data is unavailable
  }
  return null;
}

export function getBangladeshMonthKey(now = new Date()): string {
  const parts = getDhakaDateParts(now);
  if (parts) {
    return `${parts.year}-${parts.month}`;
  }
  return getCurrentMonthKey(now);
}

export function getBangladeshTodayIso(now = new Date()): string {
  const parts = getDhakaDateParts(now);
  if (parts) {
    return `${parts.year}-${parts.month}-${parts.day}`;
  }
  return getLocalTodayIso(now);
}

function getOwnMonthlyCharges(inv: Invoice): number {
  return (
    Math.max(0, Math.round(inv.baseRent || 0)) +
    Math.max(0, Math.round(inv.electricityBill || 0)) +
    Math.max(0, Math.round(inv.waterBill || 0)) +
    Math.max(0, Math.round(inv.serviceCharge || 0)) +
    Math.max(0, Math.round(inv.otherCharge || 0))
  );
}

/**
 * Computes a shop's true unpaid carry-forward balance prior to targetMonth
 * without double-counting previousDue rolled forward across consecutive months.
 */
export function calculateShopCarryForwardDue(
  shopId: string,
  targetMonth: string,
  invoices: Invoice[],
  payments: Payment[],
): number {
  const priorInvoices = invoices
    .filter((inv) => inv.shopId === shopId && inv.month < targetMonth)
    .sort((a, b) => a.month.localeCompare(b.month) || a.createdAt.localeCompare(b.createdAt));

  if (priorInvoices.length === 0) return 0;

  const priorInvoiceIds = new Set(priorInvoices.map((inv) => inv.id));

  // Include opening previousDue only once (from the earliest invoice for this shop).
  const openingBalance = Math.max(0, Math.round(priorInvoices[0].previousDue || 0));
  const totalCharges =
    openingBalance + priorInvoices.reduce((sum, inv) => sum + getOwnMonthlyCharges(inv), 0);

  const totalApprovedPaid = payments
    .filter((p) => p.status === 'approved' && priorInvoiceIds.has(p.invoiceId))
    .reduce((sum, p) => sum + Math.max(0, Math.round(p.amount || 0)), 0);

  return Math.max(0, totalCharges - totalApprovedPaid);
}

export interface MonthlyRolloverPlan {
  targetMonth: string;
  created: Invoice[];
}

export function planMonthlyInvoices(params: {
  shops: Shop[];
  invoices: Invoice[];
  payments: Payment[];
  targetMonth: string;
  defaultDueDay?: number;
  todayIso?: string;
  makeId: () => string;
}): MonthlyRolloverPlan {
  const safeDueDay = Math.min(28, Math.max(1, Math.round(Number(params.defaultDueDay) || 5)));
  const dueDayStr = String(safeDueDay).padStart(2, '0');
  const today = params.todayIso || getBangladeshTodayIso();

  const existingByShopMonth = new Set(
    params.invoices
      .filter((inv) => inv.month === params.targetMonth)
      .map((inv) => inv.shopId),
  );

  const created: Invoice[] = [];
  for (const shop of params.shops) {
    if (shop.status !== 'occupied' || !shop.tenantId) continue;
    // Never overwrite or duplicate an existing invoice for this month.
    if (existingByShopMonth.has(shop.id)) continue;

    const priorDue = calculateShopCarryForwardDue(
      shop.id,
      params.targetMonth,
      params.invoices,
      params.payments,
    );

    created.push({
      id: params.makeId(),
      shopId: shop.id,
      tenantId: shop.tenantId,
      month: params.targetMonth,
      baseRent: Math.max(0, Math.round(shop.monthlyRent || 0)),
      electricityBill: 0,
      waterBill: 0,
      serviceCharge: Math.max(0, Math.round(shop.defaultServiceCharge || 0)),
      otherCharge: 0,
      previousDue: priorDue,
      note: '',
      dueDate: `${params.targetMonth}-${dueDayStr}`,
      createdAt: today,
    });
  }

  return {
    targetMonth: params.targetMonth,
    created,
  };
}
