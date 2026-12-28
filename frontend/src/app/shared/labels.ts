import { AccountEntryType, AccountType } from '../accounts/account.models';
import { InvoiceStatus } from '../invoices/invoice.models';
import { NotificationKind } from '../notifications/notification.models';
import { RecurringFrequency, RecurringRunStatus } from '../recurring/recurring.models';
import { TransactionType } from '../transactions/transaction.models';
import { AuditedType, HistoryEntry, WorkspaceRole } from '../workspaces/workspace.models';

/** English names for API values. Translate them with the `t` pipe. */
export const accountTypeLabels: Record<AccountType, string> = {
  BANK_ACCOUNT: 'Bank account',
  SAVINGS_ACCOUNT: 'Savings',
  CREDIT_CARD: 'Credit card',
  CASH_WALLET: 'Cash'
};

export const accountTypeIcons: Record<AccountType, string> = {
  BANK_ACCOUNT: 'account_balance',
  SAVINGS_ACCOUNT: 'savings',
  CREDIT_CARD: 'credit_card',
  CASH_WALLET: 'payments'
};

export const accountEntryLabels: Record<AccountEntryType, string> = {
  OPENING_BALANCE: 'Opening balance',
  TRANSFER_DEBIT: 'Transfer out',
  TRANSFER_CREDIT: 'Transfer in',
  ADJUSTMENT: 'Transaction'
};

export const transactionTypeLabels: Record<TransactionType, string> = {
  EXPENSE: 'Expense',
  INCOME: 'Income',
  TRANSFER: 'Transfer'
};

export const invoiceStatusLabels: Record<InvoiceStatus, string> = {
  DRAFT: 'Draft',
  SENT: 'Sent',
  PARTIALLY_PAID: 'Partly paid',
  PAID: 'Paid',
  OVERDUE: 'Overdue',
  CANCELLED: 'Cancelled'
};

export const frequencyLabels: Record<RecurringFrequency, string> = {
  WEEKLY: 'Weekly',
  MONTHLY: 'Monthly',
  YEARLY: 'Yearly'
};

export const runStatusLabels: Record<RecurringRunStatus, string> = {
  SUCCESS: 'Done',
  SKIPPED: 'Skipped',
  FAILED: 'Failed'
};

export const roleLabels: Record<WorkspaceRole, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MEMBER: 'Member',
  VIEWER: 'Viewer'
};

export const roleDescriptions: Record<WorkspaceRole, string> = {
  OWNER: 'Full control, including other owners',
  ADMIN: 'Manages members and all data',
  MEMBER: 'Adds and edits data',
  VIEWER: 'Can only look'
};

export const historyTypeLabels: Record<AuditedType, string> = {
  TRANSACTION: 'Transaction',
  ACCOUNT: 'Account',
  INVOICE: 'Invoice',
  PAYMENT: 'Payment',
  BUDGET: 'Budget',
  RECURRING_RULE: 'Recurring entry',
  CATEGORY: 'Category',
  MEMBER: 'Member',
  INVITATION: 'Invitation'
};

export const historyActionLabels: Record<HistoryEntry['action'], string> = {
  CREATED: 'Added',
  UPDATED: 'Changed',
  DELETED: 'Deleted'
};

/** Names of the fields in the history. */
export const historyFieldLabels: Record<string, string> = {
  account: 'Account',
  alertThresholdPercent: 'Warn at (%)',
  amount: 'Amount',
  category: 'Category',
  creditLimit: 'Credit limit',
  currency: 'Currency',
  customerName: 'Customer',
  date: 'Date',
  description: 'Description',
  destinationAccount: 'To account',
  dueDate: 'Due date',
  endDate: 'End date',
  frequency: 'Frequency',
  isArchived: 'Archived',
  isPaused: 'Paused',
  issueDate: 'Issue date',
  name: 'Name',
  notes: 'Notes',
  openingBalance: 'Opening balance',
  paidAt: 'Paid on',
  plannedAmount: 'Limit',
  reference: 'Reference',
  role: 'Role',
  status: 'Status',
  totalAmount: 'Amount',
  type: 'Type'
};

export const notificationKindLabels: Record<NotificationKind, string> = {
  BUDGET: 'Budget limits',
  INVOICE_OVERDUE: 'Overdue invoices',
  BILL_DUE: 'Upcoming bills',
  RULE_FAILED: 'Failed bookings'
};

export const notificationKindTexts: Record<NotificationKind, string> = {
  BUDGET: 'When a budget reaches its warning level or its limit',
  INVOICE_OVERDUE: 'When an invoice is not paid by its due date',
  BILL_DUE: 'Three days before a recurring expense',
  RULE_FAILED: 'When a recurring entry could not be booked'
};

export const invitationStatusLabels: Record<string, string> = {
  PENDING: 'Open',
  ACCEPTED: 'Accepted',
  REVOKED: 'Withdrawn'
};

export const currencies = ['EUR', 'USD', 'GBP', 'CHF', 'CAD'];
