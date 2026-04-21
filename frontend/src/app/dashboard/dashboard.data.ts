import {
  CashFlowPoint,
  DashboardMetric,
  InvoiceItem,
  RecurringBill,
  SpendingCategory,
  TransactionItem
} from './dashboard.models';

export const dashboardMetrics: DashboardMetric[] = [
  { label: 'Total balance', value: 128420, delta: '+8.2% from last month', tone: 'positive' },
  { label: 'Monthly income', value: 46200, delta: '+$6.4k collected', tone: 'positive' },
  { label: 'Monthly expenses', value: 28740, delta: '62% of income', tone: 'neutral' },
  { label: 'Outstanding invoices', value: 18450, delta: '4 invoices open', tone: 'warning' }
];

export const cashFlow: CashFlowPoint[] = [
  { month: 'Nov', income: 31500, expenses: 22900 },
  { month: 'Dec', income: 34200, expenses: 25100 },
  { month: 'Jan', income: 38600, expenses: 24200 },
  { month: 'Feb', income: 42100, expenses: 27100 },
  { month: 'Mar', income: 44800, expenses: 29300 },
  { month: 'Apr', income: 46200, expenses: 28740 }
];

export const spendingBreakdown: SpendingCategory[] = [
  { label: 'Payroll', value: 12400, color: '#2563eb' },
  { label: 'Cloud infrastructure', value: 5200, color: '#7c3aed' },
  { label: 'Marketing', value: 4100, color: '#db2777' },
  { label: 'Software', value: 2480, color: '#0891b2' },
  { label: 'Office', value: 1560, color: '#65a30d' }
];

export const invoices: InvoiceItem[] = [
  { customer: 'Northstar Studio', amount: 7200, dueDate: '2026-04-24', status: 'Due soon' },
  { customer: 'Atlas Retail', amount: 4850, dueDate: '2026-04-19', status: 'Overdue' },
  { customer: 'Orbit Labs', amount: 3900, dueDate: '2026-04-27', status: 'Due soon' },
  { customer: 'Maven Supply', amount: 2500, dueDate: '2026-05-02', status: 'Draft' }
];

export const recurringBills: RecurringBill[] = [
  { vendor: 'AWS', amount: 3200, dueDate: '2026-04-23' },
  { vendor: 'Gusto Payroll', amount: 12400, dueDate: '2026-04-25' },
  { vendor: 'HubSpot', amount: 890, dueDate: '2026-04-28' },
  { vendor: 'Figma', amount: 240, dueDate: '2026-05-01' }
];

export const transactions: TransactionItem[] = [
  { merchant: 'Northstar Studio', category: 'Invoice payment', date: '2026-04-21', amount: 7200, type: 'credit' },
  { merchant: 'AWS', category: 'Cloud infrastructure', date: '2026-04-20', amount: 3180, type: 'debit' },
  { merchant: 'Linear', category: 'Software', date: '2026-04-19', amount: 420, type: 'debit' },
  { merchant: 'Atlas Retail', category: 'Invoice payment', date: '2026-04-18', amount: 4850, type: 'credit' },
  { merchant: 'Google Ads', category: 'Marketing', date: '2026-04-17', amount: 1500, type: 'debit' }
];
