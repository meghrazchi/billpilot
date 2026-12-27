export type InvoiceStatus = 'DRAFT' | 'SENT' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'CANCELLED';

export interface Invoice {
  id: string;
  customerName: string;
  description: string | null;
  notes: string | null;
  amount: number;
  paidAmount: number;
  outstandingAmount: number;
  currency: string;
  issueDate: string;
  dueDate: string;
  settledAt: string | null;
  status: InvoiceStatus;
  recurringRuleId: string | null;
  reminderCount: number;
  lastReminderAt: string | null;
}

export interface InvoicePayment {
  id: string;
  amount: number;
  paidAt: string;
  reference: string | null;
  transactionId: string | null;
  accountName: string | null;
}

export interface InvoiceDetail {
  invoice: Invoice;
  payments: InvoicePayment[];
}

export interface InvoicePage {
  items: Invoice[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

/** Unpaid invoices in one currency. */
export interface InvoiceSummary {
  currency: string;
  openCount: number;
  openTotal: number;
  overdueCount: number;
  overdueTotal: number;
}

export interface InvoiceFilters {
  status: InvoiceStatus[];
  search: string;
  page: number;
  size: number;
}

export interface InvoiceRequest {
  customerName: string;
  description: string | null;
  notes: string | null;
  amount: number;
  currency: string;
  issueDate: string;
  dueDate: string;
  /** Left out when the status should stay as it is. */
  status?: InvoiceStatus;
  requestId?: string;
}

export interface InvoicePaymentRequest {
  amount: number;
  paidAt: string;
  reference: string | null;
  accountId: string | null;
  categoryId: string | null;
  /** Repeating a request with the same id records the payment only once. */
  requestId: string;
}
