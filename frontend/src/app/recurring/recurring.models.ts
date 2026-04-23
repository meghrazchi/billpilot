import { TransactionRequest } from '../transactions/transaction.models';

export type RecurringTargetType = 'TRANSACTION' | 'INVOICE';
export type RecurringFrequency = 'WEEKLY' | 'MONTHLY' | 'YEARLY';
export type RecurringRunStatus = 'SUCCESS' | 'SKIPPED' | 'FAILED';

export interface InvoiceTemplate {
  customerName: string;
  description?: string | null;
  amount: string;
  currency: string;
}

export interface RecurringRuleRequest {
  name: string;
  targetType: RecurringTargetType;
  frequency: RecurringFrequency;
  startDate: string;
  endDate?: string | null;
  nextRunAt?: string | null;
  transactionTemplate?: TransactionRequest | null;
  invoiceTemplate?: InvoiceTemplate | null;
}

export interface RecurringRun {
  id: string;
  status: RecurringRunStatus;
  targetId: string | null;
  message: string | null;
  runAt: string;
}

export interface WorkspaceRecurringRun {
  id: string;
  ruleId: string;
  ruleName: string;
  status: RecurringRunStatus;
  message: string | null;
  runAt: string;
}

export interface RecurringRule {
  id: string;
  tenantId: string;
  name: string;
  targetType: RecurringTargetType;
  frequency: RecurringFrequency;
  startDate: string;
  endDate: string | null;
  nextRunAt: string;
  isPaused: boolean;
  templateData: string;
  lastError: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  recentRuns: RecurringRun[];
}
