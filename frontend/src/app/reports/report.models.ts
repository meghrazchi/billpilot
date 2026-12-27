import { InvoiceStatus } from '../invoices/invoice.models';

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
  status: InvoiceStatus;
}

export interface ReportFilters {
  from: string;
  to: string;
  accountId?: string;
  categoryId?: string;
  currency?: string;
  member?: string;
}

export interface ReportInsights {
  overview: ReportOverview;
  savingsRateSeries: SavingsRatePoint[];
  budgetVarianceSourceMonth?: string;
  budgetVariance: BudgetVariance[];
  budgetVarianceMonthly: BudgetVarianceMonthly[];
  topMerchants: TopMerchant[];
  recurringVsOneTime: RecurringVsOneTime;
  burnRate: BurnRate;
  invoiceAging: InvoiceAging;
  accountsReceivable: AccountsReceivable;
  expenseGrowth: ExpenseGrowth;
  incomeStability: IncomeStability;
  largeTransactionRange: LargeTransactionRange;
  largeTransactions: LargeTransaction[];
  categorySeasonality: CategorySeasonality[];
  refundChargeback: RefundChargeback;
  taxSummary: TaxSummary;
  transferVolume: TransferVolume[];
  attachmentCoverage: AttachmentCoverage;
  anomalies: AnomalySummary;
  forecastAccuracy: ForecastAccuracy;
  workspaceActivity: WorkspaceActivity;
}

export interface ReportOverview {
  totalIncome: number;
  totalExpense: number;
  net: number;
  savingsRatePercent: number;
  recurringExpensePercent: number;
  attachmentCoveragePercent: number;
}

export interface SavingsRatePoint {
  month: string;
  savingsRatePercent: number;
}

export interface BudgetVariance {
  categoryId: string;
  categoryName: string;
  planned: number;
  actual: number;
  variance: number;
  variancePercent: number;
}

export interface BudgetVarianceMonthly {
  month: string;
  planned: number;
  actual: number;
  variance: number;
}

export interface TopMerchant {
  merchant: string;
  amount: number;
  percentOfExpense: number;
}

export interface RecurringVsOneTime {
  recurringExpense: number;
  oneTimeExpense: number;
  recurringPercent: number;
}

export interface BurnRate {
  monthlyBurnRate: number;
  currentBalance: number;
  estimatedRunwayMonths: number;
}

export interface InvoiceAgingBucket {
  bucket: string;
  amount: number;
}

export interface InvoiceAging {
  available: boolean;
  overdueTotal: number;
  buckets: InvoiceAgingBucket[];
}

export interface AccountsReceivable {
  available: boolean;
  averageCollectionDays: number;
}

export interface ExpenseGrowth {
  monthOverMonthPercent: number;
  yearOverYearPercent: number;
}

export interface IncomeStability {
  averageMonthlyIncome: number;
  monthlyIncomeStdDev: number;
  stabilityScore: number;
}

export interface LargeTransaction {
  id: string;
  date: string;
  description?: string;
  accountName: string;
  amount: number;
  currency: string;
  type: string;
}

export interface LargeTransactionRange {
  minAmount: number;
  maxAmount: number;
  thresholdAmount: number;
  consideredCount: number;
}

export interface CategoryMonthAmount {
  month: string;
  amount: number;
}

export interface CategorySeasonality {
  categoryId: string;
  categoryName: string;
  monthly: CategoryMonthAmount[];
}

export interface RefundChargeback {
  flaggedCount: number;
  totalExpenseCount: number;
  ratePercent: number;
}

export interface TaxCategoryTotal {
  category: string;
  amount: number;
}

export interface TaxSummary {
  deductibleTotal: number;
  categories: TaxCategoryTotal[];
}

export interface TransferVolume {
  sourceAccount: string;
  destinationAccount: string;
  amount: number;
}

export interface AttachmentCoverage {
  attachedCount: number;
  transactionCount: number;
  coveragePercent: number;
}

export interface AnomalySummary {
  flaggedCount: number;
  resolvedCount: number;
  unresolvedCount: number;
  flaggedTransactionIds: string[];
}

export interface ForecastAccuracy {
  available: boolean;
  meanAbsolutePercentError: number;
}

export interface WorkspaceActivity {
  memberships: number;
  pendingInvitations: number;
  createdTransactions: number;
  editedTransactions: number;
}
