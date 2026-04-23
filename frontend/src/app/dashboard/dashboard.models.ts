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

export interface DashboardSummary {
  month: string;
  currency: string;
  mixedCurrencies: boolean;
  totalBalance: number;
  previousMonthTotalBalance: number;
  totalBalanceTrend: DashboardTrend;
  monthIncome: number;
  monthExpense: number;
  previousMonthIncome: number;
  previousMonthExpense: number;
  monthIncomeTrend: DashboardTrend;
  monthExpenseTrend: DashboardTrend;
  outstandingInvoiceTotal: number;
  upcomingRecurringTotal: number;
  recentTransactions: DashboardTransaction[];
  cashFlowSeries: DashboardCashFlowPoint[];
  categoryBreakdown: DashboardCategoryBreakdown[];
  upcomingRecurringBills: DashboardRecurringBill[];
  notifications: DashboardNotification[];
}

export interface DashboardTrend {
  label: string;
  direction: 'UP' | 'DOWN' | 'FLAT';
}

export interface DashboardTransaction {
  id: string;
  accountName: string;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
  categoryIsDefault: boolean | null;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amount: number;
  currency: string;
  date: string;
  description: string | null;
}

export interface DashboardCashFlowPoint {
  month: string;
  income: number;
  expenses: number;
}

export interface DashboardCategoryBreakdown {
  categoryId: string;
  categoryName: string;
  amount: number;
  plannedAmount: number;
  alertThresholdPercent: number | null;
  percent: number;
  color: string | null;
}

export interface DashboardRecurringBill {
  id: string;
  name: string;
  amount: number;
  currency: string;
  nextRunAt: string;
  targetType: string;
}

export interface DashboardNotification {
  title: string;
  message: string;
  tone: string;
}
