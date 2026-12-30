import crypto from 'node:crypto';
import type { Complaint, Invoice, Notice, Payment, Shop, Tenant } from '../src/types/domain';
import { getCurrentMonthKey, shiftMonthKey } from '../src/utils/rentLogic.ts';

export interface StoredTenant extends Tenant {
  passwordHash: string;
  passwordSalt: string;
}

export interface SampleSeedData {
  shops: Shop[];
  tenants: StoredTenant[];
  invoices: Invoice[];
  payments: Payment[];
  notices: Notice[];
  complaints: Complaint[];
}

export function buildSampleMarketData(): SampleSeedData {
  const currentMonth = getCurrentMonthKey();
  const prevMonth = shiftMonthKey(currentMonth, -1);
  const today = new Date().toISOString().slice(0, 10);

  const s1Id = 'shop_' + crypto.randomUUID().slice(0, 8);
  const s2Id = 'shop_' + crypto.randomUUID().slice(0, 8);
  const s3Id = 'shop_' + crypto.randomUUID().slice(0, 8);

  const t1Id = 'ten_' + crypto.randomUUID().slice(0, 8);
  const t2Id = 'ten_' + crypto.randomUUID().slice(0, 8);
  const t3Id = 'ten_' + crypto.randomUUID().slice(0, 8);

  const shops: Shop[] = [
    {
      id: s1Id,
      code: 'দোকান-১',
      name: 'রহমান ফার্মেসি',
      floor: 'নিচ তলা',
      areaSqFt: 280,
      monthlyRent: 8000,
      defaultServiceCharge: 300,
      status: 'occupied',
      tenantId: t1Id,
      createdAt: today,
    },
    {
      id: s2Id,
      code: 'দোকান-২',
      name: 'মদিনা ক্লথ স্টোর',
      floor: 'নিচ তলা',
      areaSqFt: 240,
      monthlyRent: 6500,
      defaultServiceCharge: 250,
      status: 'occupied',
      tenantId: t2Id,
      createdAt: today,
    },
    {
      id: s3Id,
      code: 'দোকান-৩',
      name: 'ভাই ভাই ইলেকট্রনিক্স',
      floor: 'নিচ তলা',
      areaSqFt: 220,
      monthlyRent: 5500,
      defaultServiceCharge: 250,
      status: 'occupied',
      tenantId: t3Id,
      createdAt: today,
    },
  ];

  // Sample tenants start without a login password until the admin assigns one
  const tenants: StoredTenant[] = [
    {
      id: t1Id,
      name: 'আব্দুর রহমান',
      businessName: 'রহমান ফার্মেসি',
      phone: '01711001001',
      nid: '',
      address: 'মুলাদী, বরিশাল',
      shopId: s1Id,
      advancePaid: 25000,
      moveInDate: '2024-03-01',
      hasPassword: false,
      passwordHash: '',
      passwordSalt: '',
      isActive: true,
      createdAt: today,
    },
    {
      id: t2Id,
      name: 'মোঃ সাইফুল ইসলাম',
      businessName: 'মদিনা ক্লথ স্টোর',
      phone: '01812002002',
      nid: '',
      address: 'মুলাদী, বরিশাল',
      shopId: s2Id,
      advancePaid: 20000,
      moveInDate: '2023-11-15',
      hasPassword: false,
      passwordHash: '',
      passwordSalt: '',
      isActive: true,
      createdAt: today,
    },
    {
      id: t3Id,
      name: 'জাহিদুল হক',
      businessName: 'ভাই ভাই ইলেকট্রনিক্স',
      phone: '01913003003',
      nid: '',
      address: 'মুলাদী, বরিশাল',
      shopId: s3Id,
      advancePaid: 15000,
      moveInDate: '2025-01-01',
      hasPassword: false,
      passwordHash: '',
      passwordSalt: '',
      isActive: true,
      createdAt: today,
    },
  ];

  const invPrev1 = 'inv_' + crypto.randomUUID().slice(0, 8);
  const inv1 = 'inv_' + crypto.randomUUID().slice(0, 8);
  const inv2 = 'inv_' + crypto.randomUUID().slice(0, 8);
  const inv3 = 'inv_' + crypto.randomUUID().slice(0, 8);

  const invoices: Invoice[] = [
    {
      id: invPrev1,
      shopId: s1Id,
      tenantId: t1Id,
      month: prevMonth,
      baseRent: 8000,
      electricityBill: 650,
      waterBill: 0,
      serviceCharge: 300,
      otherCharge: 0,
      previousDue: 0,
      note: 'গত মাসের নিয়মিত বিল',
      dueDate: `${prevMonth}-05`,
      createdAt: `${prevMonth}-01`,
    },
    {
      id: inv1,
      shopId: s1Id,
      tenantId: t1Id,
      month: currentMonth,
      baseRent: 8000,
      electricityBill: 720,
      waterBill: 0,
      serviceCharge: 300,
      otherCharge: 0,
      previousDue: 0,
      note: 'মাসিক ভাড়া ও বিদ্যুৎ বিল',
      dueDate: `${currentMonth}-05`,
      createdAt: `${currentMonth}-01`,
    },
    {
      id: inv2,
      shopId: s2Id,
      tenantId: t2Id,
      month: currentMonth,
      baseRent: 6500,
      electricityBill: 540,
      waterBill: 0,
      serviceCharge: 250,
      otherCharge: 0,
      previousDue: 0,
      note: 'চলতি মাসের ভাড়া ও বিদ্যুৎ বিল',
      dueDate: `${currentMonth}-05`,
      createdAt: `${currentMonth}-01`,
    },
    {
      id: inv3,
      shopId: s3Id,
      tenantId: t3Id,
      month: currentMonth,
      baseRent: 5500,
      electricityBill: 480,
      waterBill: 0,
      serviceCharge: 250,
      otherCharge: 0,
      previousDue: 0,
      note: 'চলতি মাসের ভাড়া',
      dueDate: `${currentMonth}-05`,
      createdAt: `${currentMonth}-01`,
    },
  ];

  const payments: Payment[] = [
    {
      id: 'pay_' + crypto.randomUUID().slice(0, 8),
      receiptNo: 'BK-26101',
      invoiceId: invPrev1,
      shopId: s1Id,
      tenantId: t1Id,
      month: prevMonth,
      amount: 8950,
      method: 'cash',
      transactionId: '',
      note: 'গত মাসের ভাড়া নগদ জমা',
      status: 'approved',
      submittedBy: 'admin',
      paidAt: `${prevMonth}-07`,
      reviewedAt: `${prevMonth}-07`,
      reviewedBy: 'অ্যাডমিন',
    },
    {
      id: 'pay_' + crypto.randomUUID().slice(0, 8),
      receiptNo: 'BK-26102',
      invoiceId: inv1,
      shopId: s1Id,
      tenantId: t1Id,
      month: currentMonth,
      amount: 9020,
      method: 'bkash',
      transactionId: 'BKS84A29L1Q',
      note: 'সম্পূর্ণ ভাড়া পরিশোধিত',
      status: 'approved',
      submittedBy: 'admin',
      paidAt: `${currentMonth}-04`,
      reviewedAt: `${currentMonth}-04`,
      reviewedBy: 'অ্যাডমিন',
    },
    {
      id: 'pay_' + crypto.randomUUID().slice(0, 8),
      receiptNo: 'BK-26103',
      invoiceId: inv2,
      shopId: s2Id,
      tenantId: t2Id,
      month: currentMonth,
      amount: 4000,
      method: 'cash',
      transactionId: '',
      note: 'আংশিক নগদ জমা, বাকি আগামী সপ্তাহে',
      status: 'approved',
      submittedBy: 'admin',
      paidAt: `${currentMonth}-05`,
      reviewedAt: `${currentMonth}-05`,
      reviewedBy: 'অ্যাডমিন',
    },
    {
      id: 'pay_' + crypto.randomUUID().slice(0, 8),
      receiptNo: 'BK-26104',
      invoiceId: inv3,
      shopId: s3Id,
      tenantId: t3Id,
      month: currentMonth,
      amount: 6230,
      method: 'nagad',
      transactionId: 'NGD55210K9P',
      note: 'নগদ অ্যাপে পাঠানো হয়েছে, যাচাই করুন',
      status: 'pending',
      submittedBy: 'tenant',
      paidAt: today,
    },
  ];

  const notices: Notice[] = [
    {
      id: 'ntc_' + crypto.randomUUID().slice(0, 8),
      title: 'দোকান পরিচালনা, শাটার মেরামত ও বিদ্যুৎ বিল সংক্রান্ত জরুরি নীতিমালা',
      body: 'ডাক্তার বাজারের সকল সম্মানিত দোকানদার ভাইদের সদয় অবগতির জন্য নিচের নিয়মাবলি মেনে চলার অনুরোধ করা হলো:\n\n১. শাটার ও দোকানের মেরামত: দোকানের শাটার, তালা, লাইট, ফ্যান বা ভেতরের কোনো অংশ নষ্ট হলে তার মেরামত ও খরচ সংশ্লিষ্ট দোকানদার নিজ দায়িত্বে বহন করবেন।\n২. বিদ্যুৎ বিল (কারেন্ট বিল): প্রতি মাসের ব্যবহৃত বিদ্যুৎ বিল সংশ্লিষ্ট দোকানদার নিজ দায়িত্বে নির্ধারিত সময়ের মধ্যে পরিশোধ করবেন।\n৩. ভাড়া পরিশোধের সময়: প্রতি মাসের ৫ তারিখের মধ্যে দোকান ভাড়া পরিশোধ করে রসিদ সংগ্রহ করার অনুরোধ করা হলো।\n৪. পরিচ্ছন্নতা ও নিরাপত্তা: দোকানের সামনে ও ভেতরে সর্বদা পরিষ্কার-পরিচ্ছন্ন রাখবেন, ময়লা নির্দিষ্ট স্থানে ফেলবেন এবং দোকান বন্ধের সময় শাটার, তালা ও বিদ্যুৎ সুইচ ভালোভাবে বন্ধ করে যাবেন।\n৫. বড় ধরনের ক্ষতি: ছাদ, দেয়াল বা মূল কাঠামোতে বড় কোনো সমস্যা দেখা দিলে দেরি না করে দ্রুত বাজার কর্তৃপক্ষকে অবহিত করবেন।\n৬. শৃঙ্খলা ও সৌহার্দ্য: বাজারে সকলের সাথে ভদ্র ও সৌহার্দ্যপূর্ণ আচরণ বজায় রাখবেন এবং চলাচলের রাস্তায় মালামাল রেখে পথ আটকাবেন না।\n\nসকলের সহযোগিতায় আমাদের ডাক্তার বাজার থাকুক নিরাপদ, পরিচ্ছন্ন ও সুন্দর। — বাজার কর্তৃপক্ষ, মৃধারহাট, মুলাদী, বরিশাল।',
      priority: 'urgent',
      createdAt: today,
      createdBy: 'বাজার কর্তৃপক্ষ',
    },
    {
      id: 'ntc_' + crypto.randomUUID().slice(0, 8),
      title: 'প্রতি মাসের ৫ তারিখের মধ্যে ভাড়া পরিশোধের অনুরোধ',
      body: 'ডাক্তার বাজারের সকল সম্মানিত দোকানদার ভাইদের জানানো যাচ্ছে যে, প্রতি মাসের ৫ তারিখের মধ্যে দোকান ভাড়া ও বিদ্যুৎ বিল পরিশোধ করে রসিদ সংগ্রহ করার অনুরোধ করা হলো। সময়মতো ভাড়া দিলে হিসাব পরিষ্কার থাকে ও সবার জন্য সুবিধা হয়।',
      priority: 'urgent',
      createdAt: today,
      createdBy: 'বাজার কর্তৃপক্ষ',
    },
  ];

  const complaints: Complaint[] = [
    {
      id: 'cmp_' + crypto.randomUUID().slice(0, 8),
      shopId: s3Id,
      tenantId: t3Id,
      subject: 'সামনের লাইটের সুইচ সমস্যা',
      description: 'সন্ধ্যার সময় সুইচ চাপলে লাইট জ্বলছে না। একটু দেখিয়ে দেবেন।',
      status: 'open',
      adminReply: '',
      createdAt: today,
      updatedAt: today,
    },
  ];

  return { shops, tenants, invoices, payments, notices, complaints };
}
