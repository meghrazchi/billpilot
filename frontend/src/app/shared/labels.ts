import { AccountEntryType, AccountType } from '../accounts/account.models';
import { InvoiceStatus } from '../invoices/invoice.models';
import { RecurringFrequency, RecurringRunStatus } from '../recurring/recurring.models';
import { TransactionType } from '../transactions/transaction.models';
import { WorkspaceRole } from '../workspaces/workspace.models';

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

export const currencies = ['EUR', 'USD', 'GBP', 'CHF', 'CAD'];
