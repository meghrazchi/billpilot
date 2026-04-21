export interface DashboardMetric {
  label: string;
  value: number;
  delta: string;
  tone: 'positive' | 'neutral' | 'warning';
}

export interface CashFlowPoint {
  month: string;
  income: number;
  expenses: number;
}

export interface SpendingCategory {
  label: string;
  value: number;
  color: string;
}

export interface InvoiceItem {
  customer: string;
  amount: number;
  dueDate: string;
  status: 'Due soon' | 'Overdue' | 'Draft';
}

export interface RecurringBill {
  vendor: string;
  amount: number;
  dueDate: string;
}

export interface TransactionItem {
  merchant: string;
  category: string;
  date: string;
  amount: number;
  type: 'credit' | 'debit';
}
