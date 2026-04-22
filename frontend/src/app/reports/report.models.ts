export interface MonthlyIncomeExpense {
  month: string;
  income: number;
  expenses: number;
  net: number;
}

export interface SpendingByCategory {
  categoryId: string;
  categoryName: string;
  amount: number;
  percent: number;
}

export interface CashFlowPoint {
  date: string;
  inflow: number;
  outflow: number;
  net: number;
}

export interface TopCustomer {
  customerId: string;
  customerName: string;
  revenue: number;
  paidAmount: number;
}

export interface UnpaidInvoice {
  invoiceId: string;
  customerName: string;
  dueDate: string;
  amount: number;
  status: string;
}

export interface ReportFilters {
  from: string;
  to: string;
  accountId?: string;
}
