package com.billpilot.reports

import java.math.BigDecimal
import java.time.YearMonth

data class MonthlyIncomeExpenseResponse(
    val month: String,
    val income: BigDecimal,
    val expenses: BigDecimal,
    val net: BigDecimal
)

data class SpendingByCategoryResponse(
    val categoryId: String,
    val categoryName: String,
    val amount: BigDecimal,
    val percent: Int
)

data class CashFlowResponse(
    val date: String,
    val inflow: BigDecimal,
    val outflow: BigDecimal,
    val net: BigDecimal
)

data class TopCustomerResponse(
    val customerId: String,
    val customerName: String,
    val revenue: BigDecimal,
    val paidAmount: BigDecimal
)

data class UnpaidInvoiceResponse(
    val invoiceId: String,
    val customerName: String,
    val dueDate: String,
    val amount: BigDecimal,
    val status: String
)

data class ReportInsightsResponse(
    val overview: ReportOverviewResponse,
    val savingsRateSeries: List<SavingsRatePointResponse>,
    val budgetVarianceSourceMonth: String?,
    val budgetVariance: List<BudgetVarianceResponse>,
    val budgetVarianceMonthly: List<BudgetVarianceMonthlyResponse>,
    val topMerchants: List<TopMerchantResponse>,
    val recurringVsOneTime: RecurringVsOneTimeResponse,
    val burnRate: BurnRateResponse,
    val invoiceAging: InvoiceAgingResponse,
    val accountsReceivable: AccountsReceivableResponse,
    val expenseGrowth: ExpenseGrowthResponse,
    val incomeStability: IncomeStabilityResponse,
    val largeTransactionRange: LargeTransactionRangeResponse,
    val largeTransactions: List<LargeTransactionResponse>,
    val categorySeasonality: List<CategorySeasonalityResponse>,
    val refundChargeback: RefundChargebackResponse,
    val taxSummary: TaxSummaryResponse,
    val transferVolume: List<TransferVolumeResponse>,
    val attachmentCoverage: AttachmentCoverageResponse,
    val anomalies: AnomalySummaryResponse,
    val forecastAccuracy: ForecastAccuracyResponse,
    val workspaceActivity: WorkspaceActivityResponse
)

data class ReportOverviewResponse(
    val totalIncome: BigDecimal,
    val totalExpense: BigDecimal,
    val net: BigDecimal,
    val savingsRatePercent: BigDecimal,
    val recurringExpensePercent: BigDecimal,
    val attachmentCoveragePercent: BigDecimal
)

data class SavingsRatePointResponse(
    val month: String,
    val savingsRatePercent: BigDecimal
)

data class BudgetVarianceResponse(
    val categoryId: String,
    val categoryName: String,
    val planned: BigDecimal,
    val actual: BigDecimal,
    val variance: BigDecimal,
    val variancePercent: BigDecimal
)

data class BudgetVarianceMonthlyResponse(
    val month: String,
    val planned: BigDecimal,
    val actual: BigDecimal,
    val variance: BigDecimal
)

data class TopMerchantResponse(
    val merchant: String,
    val amount: BigDecimal,
    val percentOfExpense: BigDecimal
)

data class RecurringVsOneTimeResponse(
    val recurringExpense: BigDecimal,
    val oneTimeExpense: BigDecimal,
    val recurringPercent: BigDecimal
)

data class BurnRateResponse(
    val monthlyBurnRate: BigDecimal,
    val currentBalance: BigDecimal,
    val estimatedRunwayMonths: BigDecimal
)

data class InvoiceAgingBucketResponse(
    val bucket: String,
    val amount: BigDecimal
)

data class InvoiceAgingResponse(
    val available: Boolean,
    val overdueTotal: BigDecimal,
    val buckets: List<InvoiceAgingBucketResponse>
)

data class AccountsReceivableResponse(
    val available: Boolean,
    val averageCollectionDays: BigDecimal
)

data class ExpenseGrowthResponse(
    val monthOverMonthPercent: BigDecimal,
    val yearOverYearPercent: BigDecimal
)

data class IncomeStabilityResponse(
    val averageMonthlyIncome: BigDecimal,
    val monthlyIncomeStdDev: BigDecimal,
    val stabilityScore: BigDecimal
)

data class LargeTransactionResponse(
    val id: String,
    val date: String,
    val description: String?,
    val accountName: String,
    val amount: BigDecimal,
    val currency: String,
    val type: String
)

data class LargeTransactionRangeResponse(
    val minAmount: BigDecimal,
    val maxAmount: BigDecimal,
    val thresholdAmount: BigDecimal,
    val consideredCount: Int
)

data class CategoryMonthAmountResponse(
    val month: String,
    val amount: BigDecimal
)

data class CategorySeasonalityResponse(
    val categoryId: String,
    val categoryName: String,
    val monthly: List<CategoryMonthAmountResponse>
)

data class RefundChargebackResponse(
    val flaggedCount: Int,
    val totalExpenseCount: Int,
    val ratePercent: BigDecimal
)

data class TaxCategoryTotalResponse(
    val category: String,
    val amount: BigDecimal
)

data class TaxSummaryResponse(
    val deductibleTotal: BigDecimal,
    val categories: List<TaxCategoryTotalResponse>
)

data class TransferVolumeResponse(
    val sourceAccount: String,
    val destinationAccount: String,
    val amount: BigDecimal
)

data class AttachmentCoverageResponse(
    val attachedCount: Int,
    val transactionCount: Int,
    val coveragePercent: BigDecimal
)

data class AnomalySummaryResponse(
    val flaggedCount: Int,
    val resolvedCount: Int,
    val unresolvedCount: Int,
    val flaggedTransactionIds: List<String>
)

data class ForecastAccuracyResponse(
    val available: Boolean,
    val meanAbsolutePercentError: BigDecimal
)

data class WorkspaceActivityResponse(
    val memberships: Int,
    val pendingInvitations: Int,
    val createdTransactions: Int,
    val editedTransactions: Int
)
