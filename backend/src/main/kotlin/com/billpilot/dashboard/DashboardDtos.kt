package com.billpilot.dashboard

import com.billpilot.transactions.TransactionType
import java.math.BigDecimal
import java.time.LocalDate
import java.util.UUID

data class DashboardSummaryResponse(
    val month: String,
    val currency: String,
    val mixedCurrencies: Boolean,
    val totalBalance: BigDecimal,
    val previousMonthTotalBalance: BigDecimal,
    val totalBalanceTrend: DashboardTrendResponse,
    val monthIncome: BigDecimal,
    val monthExpense: BigDecimal,
    val previousMonthIncome: BigDecimal,
    val previousMonthExpense: BigDecimal,
    val monthIncomeTrend: DashboardTrendResponse,
    val monthExpenseTrend: DashboardTrendResponse,
    val outstandingInvoiceTotal: BigDecimal,
    val upcomingRecurringTotal: BigDecimal,
    val recentTransactions: List<DashboardTransactionResponse>,
    val cashFlowSeries: List<DashboardCashFlowPointResponse>,
    val categoryBreakdown: List<DashboardCategoryBreakdownResponse>,
    val upcomingRecurringBills: List<DashboardRecurringBillResponse>,
    val notifications: List<DashboardNotificationResponse>
)

data class DashboardTrendResponse(
    val label: String,
    val direction: String
)

data class DashboardTransactionResponse(
    val id: UUID,
    val accountName: String,
    val categoryName: String?,
    val categoryIcon: String?,
    val categoryColor: String?,
    val categoryIsDefault: Boolean?,
    val type: TransactionType,
    val amount: BigDecimal,
    val currency: String,
    val date: LocalDate,
    val description: String?
)

data class DashboardCashFlowPointResponse(
    val month: String,
    val income: BigDecimal,
    val expenses: BigDecimal
)

data class DashboardCategoryBreakdownResponse(
    val categoryId: UUID,
    val categoryName: String,
    val amount: BigDecimal,
    val plannedAmount: BigDecimal,
    val alertThresholdPercent: Int?,
    val percent: Int,
    val color: String?
)

data class DashboardRecurringBillResponse(
    val id: UUID,
    val name: String,
    val amount: BigDecimal,
    val currency: String,
    val nextRunAt: LocalDate,
    val targetType: String
)

data class DashboardNotificationResponse(
    val title: String,
    val message: String,
    val tone: String
)
