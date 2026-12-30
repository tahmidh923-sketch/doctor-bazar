import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateShopCarryForwardDue,
  getBangladeshMonthKey,
  getBangladeshTodayIso,
  planMonthlyInvoices,
} from './monthlyRollover.ts';
import type { Invoice, Payment, Shop } from '../types/domain.ts';

const shopA: Shop = {
  id: 'shop_a',
  code: 'দোকান-১',
  name: 'রহমান ফার্মেসি',
  floor: 'নিচ তলা',
  areaSqFt: 250,
  monthlyRent: 8000,
  defaultServiceCharge: 300,
  status: 'occupied',
  tenantId: 'ten_a',
  createdAt: '2026-01-01',
};

const shopVacant: Shop = {
  id: 'shop_v',
  code: 'দোকান-২',
  name: 'ফাঁকা দোকান',
  floor: 'নিচ তলা',
  areaSqFt: 200,
  monthlyRent: 5000,
  defaultServiceCharge: 200,
  status: 'vacant',
  tenantId: null,
  createdAt: '2026-01-01',
};

test('getBangladeshMonthKey and getBangladeshTodayIso convert UTC+6 accurately at midnight boundary', () => {
  // 2026-12-31 19:30 UTC == 2027-01-01 01:30 Asia/Dhaka
  const boundary = new Date('2026-12-31T19:30:00.000Z');
  assert.equal(getBangladeshMonthKey(boundary), '2027-01');
  assert.equal(getBangladeshTodayIso(boundary), '2027-01-01');
});

test('calculateShopCarryForwardDue never double-counts rolled-forward previousDue across months', () => {
  const invoices: Invoice[] = [
    {
      id: 'inv_jan',
      shopId: 'shop_a',
      tenantId: 'ten_a',
      month: '2026-01',
      baseRent: 8000,
      electricityBill: 0,
      waterBill: 0,
      serviceCharge: 300,
      otherCharge: 0,
      previousDue: 2000, // Opening balance from before app usage
      note: '',
      dueDate: '2026-01-05',
      createdAt: '2026-01-01',
    },
    {
      id: 'inv_feb',
      shopId: 'shop_a',
      tenantId: 'ten_a',
      month: '2026-02',
      baseRent: 8000,
      electricityBill: 500,
      waterBill: 0,
      serviceCharge: 300,
      otherCharge: 0,
      previousDue: 10300, // Rolled forward from Jan (2000 + 8300)
      note: '',
      dueDate: '2026-02-05',
      createdAt: '2026-02-01',
    },
  ];

  const payments: Payment[] = [
    {
      id: 'pay_1',
      receiptNo: 'BK-1',
      invoiceId: 'inv_feb',
      shopId: 'shop_a',
      tenantId: 'ten_a',
      month: '2026-02',
      amount: 5000,
      method: 'bkash',
      transactionId: 'TRX1',
      note: '',
      status: 'approved',
      submittedBy: 'tenant',
      paidAt: '2026-02-04',
    },
    {
      id: 'pay_pending',
      receiptNo: 'BK-2',
      invoiceId: 'inv_feb',
      shopId: 'shop_a',
      tenantId: 'ten_a',
      month: '2026-02',
      amount: 4000,
      method: 'nagad',
      transactionId: 'TRX2',
      note: '',
      status: 'pending', // Pending payments must not reduce carry-forward due
      submittedBy: 'tenant',
      paidAt: '2026-02-10',
    },
  ];

  // Expected: opening 2000 + Jan 8300 + Feb 8800 - approved 5000 = 14100
  assert.equal(calculateShopCarryForwardDue('shop_a', '2026-03', invoices, payments), 14100);
});

test('planMonthlyInvoices skips vacant shops and existing bills and is completely idempotent', () => {
  const existing: Invoice[] = [
    {
      id: 'inv_dec',
      shopId: 'shop_a',
      tenantId: 'ten_a',
      month: '2026-12',
      baseRent: 8000,
      electricityBill: 400,
      waterBill: 0,
      serviceCharge: 300,
      otherCharge: 0,
      previousDue: 0,
      note: 'edited note',
      dueDate: '2026-12-07',
      createdAt: '2026-12-01',
    },
  ];

  let seq = 1;
  const plan1 = planMonthlyInvoices({
    shops: [shopA, shopVacant],
    invoices: existing,
    payments: [],
    targetMonth: '2027-01',
    defaultDueDay: 5,
    todayIso: '2027-01-01',
    makeId: () => `inv_gen_${seq++}`,
  });

  assert.equal(plan1.created.length, 1);
  assert.equal(plan1.created[0].shopId, 'shop_a');
  assert.equal(plan1.created[0].previousDue, 8700);
  assert.equal(plan1.created[0].dueDate, '2027-01-05');
  assert.equal(plan1.created[0].baseRent, 8000);
  assert.equal(plan1.created[0].serviceCharge, 300);

  // Re-running for the same month must create zero duplicates and never touch existing bills.
  const plan2 = planMonthlyInvoices({
    shops: [shopA, shopVacant],
    invoices: [...existing, ...plan1.created],
    payments: [],
    targetMonth: '2027-01',
    defaultDueDay: 5,
    todayIso: '2027-01-02',
    makeId: () => `inv_gen_${seq++}`,
  });

  assert.equal(plan2.created.length, 0);
});
