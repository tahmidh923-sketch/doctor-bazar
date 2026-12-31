export type UserRole = 'admin' | 'tenant';

export type PaymentMethod = 'cash' | 'bkash' | 'nagad' | 'rocket' | 'bank';

export type PaymentStatus = 'approved' | 'pending' | 'rejected';

export type InvoiceStatus = 'paid' | 'partial' | 'due';

export type ComplaintStatus = 'open' | 'in_progress' | 'resolved';

export type ShopStatus = 'occupied' | 'vacant';

export type TenantApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface SafeUser {
  id: string;
  role: UserRole;
  name: string;
  phone: string;
  email?: string;
  authUid?: string;
  tenantId?: string;
  shopId?: string;
  marketName?: string;
}

export type EmailNotificationMode = 'all' | 'selected';

export type EmailNotificationCategory = 'rent_reminder' | 'payments' | 'notices' | 'complaints';

export interface EmailNotificationPrefs {
  email: string;
  enabled: boolean;
  mode: EmailNotificationMode;
  selected: EmailNotificationCategory[];
}

export interface HadithItem {
  quote: string;
  reference: string;
}

export interface ApplicationAgreement {
  pledgeLinesBn: string[];
  pledgeLinesEn: string[];
  stepLabelBn: string;
  stepLabelEn: string;
  headingBn: string;
  headingEn: string;
  introBn: string;
  introEn: string;
  rulesBn: string[];
  rulesEn: string[];
  hadithTitleBn: string;
  hadithTitleEn: string;
  hadithsBn: HadithItem[];
  hadithsEn: HadithItem[];
  agreeQuestionBn: string;
  agreeQuestionEn: string;
  pendingMessageBn: string;
  pendingMessageEn: string;
}

export interface MarketSettings {
  marketName: string;
  address: string;
  ownerName: string;
  ownerPhone: string;
  ownerAvatar?: string;
  currencySymbol: string;
  defaultDueDay: number;
  rentReminderStartDay?: number;
  bkashNumber: string;
  nagadNumber: string;
  bkashQr?: string;
  nagadQr?: string;
  applicationAgreement?: ApplicationAgreement;
  autoMonthlyBilling?: boolean;
  lastAutoBillingMonth?: string;
  lastAutoBillingAt?: string;
  lastAutoBillingCreated?: number;
  updatedAt?: string;
  agreementUpdatedAt?: string;
  ownerAvatarUpdatedAt?: string;
}

export interface Shop {
  id: string;
  code: string;
  name: string;
  floor: string;
  areaSqFt: number;
  monthlyRent: number;
  defaultServiceCharge: number;
  status: ShopStatus;
  tenantId: string | null;
  tenantAuthUid?: string;
  createdAt: string;
}

export interface Tenant {
  id: string;
  name: string;
  businessName: string;
  phone: string;
  nid: string;
  address: string;
  avatarUrl?: string;
  shopId: string | null;
  authUid?: string;
  googleEmail?: string;
  advancePaid: number;
  moveInDate: string;
  hasPassword: boolean;
  isActive: boolean;
  approvalStatus?: TenantApprovalStatus;
  agreedToTerms?: boolean;
  agreedAt?: string;
  reviewedAt?: string;
  emailPrefs?: EmailNotificationPrefs;
  profileUpdatedAt?: string;
  avatarUpdatedAt?: string;
  emailPrefsUpdatedAt?: string;
  createdAt: string;
}

export interface Invoice {
  id: string;
  shopId: string;
  tenantId: string;
  tenantAuthUid?: string;
  month: string; // YYYY-MM
  baseRent: number;
  electricityBill: number;
  waterBill: number;
  serviceCharge: number;
  otherCharge: number;
  previousDue: number;
  note: string;
  dueDate: string; // YYYY-MM-DD
  createdAt: string;
}

export interface Payment {
  id: string;
  receiptNo: string;
  invoiceId: string;
  shopId: string;
  tenantId: string;
  tenantAuthUid?: string;
  month: string; // YYYY-MM
  amount: number;
  method: PaymentMethod;
  transactionId: string;
  note: string;
  status: PaymentStatus;
  submittedBy: UserRole;
  paidAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  rejectReason?: string;
}

export interface Notice {
  id: string;
  title: string;
  body: string;
  priority: 'normal' | 'urgent';
  createdAt: string;
  createdBy: string;
}

export interface Complaint {
  id: string;
  shopId: string;
  tenantId: string;
  tenantAuthUid?: string;
  subject: string;
  description: string;
  status: ComplaintStatus;
  adminReply: string;
  createdAt: string;
  updatedAt: string;
}

export interface ComputedInvoice extends Invoice {
  shopCode: string;
  shopName: string;
  shopFloor: string;
  tenantName: string;
  tenantBusiness: string;
  tenantPhone: string;
  totalBill: number;
  paidAmount: number;
  pendingAmount: number;
  dueAmount: number;
  status: InvoiceStatus;
}

export interface DashboardSummary {
  month: string;
  totalShops: number;
  occupiedShops: number;
  vacantShops: number;
  totalExpected: number;
  totalCollected: number;
  totalDue: number;
  pendingPaymentsCount: number;
  pendingPaymentsAmount: number;
  openComplaintsCount: number;
  collectionRate: number;
  paidShopsCount: number;
  dueShopsCount: number;
}

export interface AdminDashboardPayload {
  settings: MarketSettings;
  shops: Shop[];
  tenants: Tenant[];
  invoices: Invoice[];
  payments: Payment[];
  notices: Notice[];
  complaints: Complaint[];
  adminEmailPrefs?: EmailNotificationPrefs;
}

export interface TenantDashboardPayload {
  settings: MarketSettings;
  tenant: Tenant;
  shop: Shop | null;
  invoices: Invoice[];
  payments: Payment[];
  notices: Notice[];
  complaints: Complaint[];
}
