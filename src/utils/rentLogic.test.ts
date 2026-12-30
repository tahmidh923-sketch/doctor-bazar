import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateInvoiceTotal,
  computeDashboardSummary,
  computeDefaultDueDate,
  computeInvoices,
  formatMonthLabel,
  formatTaka,
  getInvoiceLateInfo,
  isValidBangladeshiPhone,
  normalizePhone,
  parseNumericInput,
  resolveInvoiceStatus,
  shiftMonthKey,
  toAsciiDigits,
  toBanglaDigits,
} from './rentLogic';
import type { Complaint, Invoice, Payment, Shop, Tenant } from '../types/domain';

test('Bangla and ASCII digit conversions work accurately', () => {
  assert.equal(toBanglaDigits('01712345678'), '০১৭১২৩৪৫৬৭৮');
  assert.equal(toAsciiDigits('০১৭১২৩৪৫৬৭৮'), '01712345678');
  assert.equal(parseNumericInput('১২,৫০০'), 12500);
  assert.equal(parseNumericInput(''), 0);
});

test('Bangladesh phone normalization accepts Bangla digits and +88 prefix', () => {
  assert.equal(normalizePhone('+8801711223344'), '01711223344');
  assert.equal(normalizePhone('০১৭১১-২২৩৩৪৪'), '01711223344');
  assert.equal(isValidBangladeshiPhone('০১৭১১ ২২৩৩৪৪'), true);
  assert.equal(isValidBangladeshiPhone('01211223344'), false);
  assert.equal(isValidBangladeshiPhone('017112233'), false);
});

test('Taka formatting and month labels render in Bengali', () => {
  assert.equal(formatTaka(12500), '৳ ১২,৫০০');
  assert.equal(formatTaka(0), '৳ ০');
  assert.equal(formatMonthLabel('2026-12'), 'ডিসেম্বর ২০২৬');
  assert.equal(shiftMonthKey('2026-12', 1), '2027-01');
  assert.equal(shiftMonthKey('2026-01', -1), '2025-12');
});

test('Invoice total and status calculation handles paid, partial, and due', () => {
  const total = calculateInvoiceTotal({
    baseRent: 15000,
    electricityBill: 1200,
    waterBill: 300,
    serviceCharge: 500,
    otherCharge: 0,
    previousDue: 2000,
  });
  assert.equal(total, 19000);
  assert.equal(resolveInvoiceStatus(19000, 19000), 'paid');
  assert.equal(resolveInvoiceStatus(19000, 20000), 'paid');
  assert.equal(resolveInvoiceStatus(19000, 10000), 'partial');
  assert.equal(resolveInvoiceStatus(19000, 0), 'due');
});

test('Dashboard summary aggregates approved vs pending payments correctly', () => {
  const shops: Shop[] = [
    {
      id: 's1',
      code: 'A-101',
      name: 'রহমান ক্লথ স্টোর',
      floor: 'নিচ তলা',
      areaSqFt: 250,
      monthlyRent: 15000,
      defaultServiceCharge: 500,
      status: 'occupied',
      tenantId: 't1',
      createdAt: '2026-01-01',
    },
    {
      id: 's2',
      code: 'A-102',
      name: 'ফাঁকা দোকান',
      floor: 'নিচ তলা',
      areaSqFt: 200,
      monthlyRent: 12000,
      defaultServiceCharge: 500,
      status: 'vacant',
      tenantId: null,
      createdAt: '2026-01-01',
    },
  ];

  const tenants: Tenant[] = [
    {
      id: 't1',
      name: 'আব্দুর রহমান',
      businessName: 'রহমান ক্লথ স্টোর',
      phone: '01711000001',
      nid: '1234567890',
      address: 'মিরপুর',
      shopId: 's1',
      advancePaid: 50000,
      moveInDate: '2025-01-01',
      hasPassword: true,
      isActive: true,
      createdAt: '2025-01-01',
    },
  ];

  const invoices: Invoice[] = [
    {
      id: 'inv1',
      shopId: 's1',
      tenantId: 't1',
      month: '2026-12',
      baseRent: 15000,
      electricityBill: 1000,
      waterBill: 0,
      serviceCharge: 500,
      otherCharge: 0,
      previousDue: 0,
      note: '',
      dueDate: '2026-12-10',
      createdAt: '2026-12-01',
    },
  ];

  const payments: Payment[] = [
    {
      id: 'p1',
      receiptNo: 'BK-1001',
      invoiceId: 'inv1',
      shopId: 's1',
      tenantId: 't1',
      month: '2026-12',
      amount: 10000,
      method: 'bkash',
      transactionId: 'TRX1',
      note: '',
      status: 'approved',
      submittedBy: 'admin',
      paidAt: '2026-12-05',
    },
    {
      id: 'p2',
      receiptNo: 'BK-1002',
      invoiceId: 'inv1',
      shopId: 's1',
      tenantId: 't1',
      month: '2026-12',
      amount: 6500,
      method: 'nagad',
      transactionId: 'TRX2',
      note: '',
      status: 'pending',
      submittedBy: 'tenant',
      paidAt: '2026-12-06',
    },
  ];

  const complaints: Complaint[] = [
    {
      id: 'c1',
      shopId: 's1',
      tenantId: 't1',
      subject: 'পানির লাইন সমস্যা',
      description: 'লিক করছে',
      status: 'open',
      adminReply: '',
      createdAt: '2026-12-04',
      updatedAt: '2026-12-04',
    },
  ];

  const computed = computeInvoices(invoices, payments, shops, tenants);
  assert.equal(computed[0].totalBill, 16500);
  assert.equal(computed[0].paidAmount, 10000);
  assert.equal(computed[0].pendingAmount, 6500);
  assert.equal(computed[0].dueAmount, 6500);
  assert.equal(computed[0].status, 'partial');

  const summary = computeDashboardSummary('2026-12', shops, computed, payments, complaints);
  assert.equal(summary.totalExpected, 16500);
  assert.equal(summary.totalCollected, 10000);
  assert.equal(summary.totalDue, 6500);
  assert.equal(summary.pendingPaymentsCount, 1);
  assert.equal(summary.openComplaintsCount, 1);
  assert.equal(summary.collectionRate, 61);
});

test('5th-of-month default due date and late rent calculation work accurately', () => {
  assert.equal(computeDefaultDueDate('2026-12'), '2026-12-05');
  assert.equal(computeDefaultDueDate('2026-12', 10), '2026-12-10');
  assert.equal(computeDefaultDueDate('2026-12', 0), '2026-12-05');
  assert.equal(computeDefaultDueDate('2026-12', 31), '2026-12-28');

  // On time (before or on the 5th)
  assert.deepEqual(getInvoiceLateInfo('2026-12-05', '2026-12-04'), {
    isLate: false,
    daysLate: 0,
    dueDate: '2026-12-05',
    referenceDate: '2026-12-04',
  });
  assert.deepEqual(getInvoiceLateInfo('2026-12-05', '2026-12-05'), {
    isLate: false,
    daysLate: 0,
    dueDate: '2026-12-05',
    referenceDate: '2026-12-05',
  });

  // 1 day late (6th of month)
  assert.deepEqual(getInvoiceLateInfo('2026-12-05', '2026-12-06'), {
    isLate: true,
    daysLate: 1,
    dueDate: '2026-12-05',
    referenceDate: '2026-12-06',
  });

  // Multi-day late (21st of month = 16 days late)
  assert.deepEqual(getInvoiceLateInfo('2026-12-05', '2026-12-21'), {
    isLate: true,
    daysLate: 16,
    dueDate: '2026-12-05',
    referenceDate: '2026-12-21',
  });

  // Cross-month and cross-year boundary (2026-12-05 -> 2027-01-02 = 28 days late)
  assert.deepEqual(getInvoiceLateInfo('2026-12-05', '2027-01-02'), {
    isLate: true,
    daysLate: 28,
    dueDate: '2026-12-05',
    referenceDate: '2027-01-02',
  });

  // Invalid date safely returns not late
  assert.equal(getInvoiceLateInfo('', '2026-12-21').isLate, false);
});

