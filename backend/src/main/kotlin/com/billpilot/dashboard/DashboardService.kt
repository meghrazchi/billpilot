package com.billpilot.dashboard

import com.billpilot.accounts.AccountRepository
import com.billpilot.accounts.AccountEntryRepository
import com.billpilot.budgets.BudgetRepository
import com.billpilot.invoices.InvoiceService
import com.billpilot.invoices.InvoiceStatus
import com.billpilot.recurringpayments.InvoiceTemplate
import com.billpilot.recurringpayments.RecurringRule
import com.billpilot.recurringpayments.RecurringRuleRepository
import com.billpilot.recurringpayments.RecurringTargetType
import com.billpilot.shared.tenancy.WorkspaceAccessService
import com.billpilot.transactions.Transaction
import com.billpilot.transactions.TransactionRepository
import com.billpilot.transactions.TransactionRequest
import com.billpilot.transactions.TransactionType
import com.fasterxml.jackson.databind.ObjectMapper
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneOffset
import java.util.UUID

@Service
@Transactional(readOnly = true)
class DashboardService(
    private val accountRepository: AccountRepository,
    private val accountEntryRepository: AccountEntryRepository,
    private val budgetRepository: BudgetRepository,
    private val transactionRepository: TransactionRepository,
    private val recurringRuleRepository: RecurringRuleRepository,
    private val invoiceService: InvoiceService,
    private val workspaceAccessService: WorkspaceAccessService,
    private val objectMapper: ObjectMapper
) {
    fun summary(jwt: Jwt, workspaceId: UUID, month: YearMonth): DashboardSummaryResponse {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        val monthStart = month.atDay(1)
        val monthEnd = month.atEndOfMonth()
        val previousMonth = month.minusMonths(1)
        val previousMonthStart = previousMonth.atDay(1)
        val previousMonthEnd = previousMonth.atEndOfMonth()
        val chartStart = month.minusMonths(5)
        val chartFrom = chartStart.atDay(1)
        val chartTo = monthEnd
        val transactions = transactionRepository.findReportTransactions(workspaceId)
        val monthTransactions = transactions.filter { it.date in monthStart..monthEnd }
        val previousMonthTransactions = transactions.filter { it.date in previousMonthStart..previousMonthEnd }
        val monthIncome = monthTransactions.sumByType(TransactionType.INCOME)
        val monthExpense = monthTransactions.sumByType(TransactionType.EXPENSE)
        val previousMonthIncome = previousMonthTransactions.sumByType(TransactionType.INCOME)
        val previousMonthExpense = previousMonthTransactions.sumByType(TransactionType.EXPENSE)
        val activeAccounts = accountRepository.findByWorkspaceIdOrderByCreatedAtAsc(workspaceId).filter { !it.isArchived }
        val currencies = activeAccounts.map { it.currency }.distinct()
        val dashboardCurrency = currencies.singleOrNull() ?: activeAccounts.firstOrNull()?.currency ?: "USD"
        val totalBalance = balanceAsOf(workspaceId, monthEnd).ifZeroCurrentBalance(workspaceId)
        val previousMonthTotalBalance = balanceAsOf(workspaceId, previousMonthEnd)
        val chartTransactions = transactions.filter { it.date in chartFrom..chartTo }
        val upcomingBills = recurringRuleRepository.findByWorkspaceIdOrderByNextRunAtAsc(workspaceId)
            .filter { !it.isPaused && it.nextRunAt in LocalDate.now()..LocalDate.now().plusDays(14) }
            .map { it.toBill() }
        val unpaidInvoices = invoiceService.listUnpaidForReporting(
            workspaceId = workspaceId,
            from = monthStart.minusYears(10),
            to = monthEnd.plusYears(10),
            currency = null,
            member = null
        )
        val overdueInvoices = unpaidInvoices.filter { it.statusOn(LocalDate.now()) == InvoiceStatus.OVERDUE }
        val outstandingInvoiceTotal = unpaidInvoices
            .sumOf { it.totalAmount.subtract(it.paidAmount).max(BigDecimal.ZERO) }
            .money()
        val invoiceMessage = when {
            overdueInvoices.isNotEmpty() -> "${overdueInvoices.size} overdue invoice(s) require follow-up."
            unpaidInvoices.isNotEmpty() -> "${unpaidInvoices.size} open invoice(s) are currently tracked."
            else -> "No open invoices."
        }
        val invoiceTone = if (overdueInvoices.isNotEmpty()) "warning" else "neutral"

        return DashboardSummaryResponse(
            month = month.toString(),
            currency = dashboardCurrency,
            mixedCurrencies = currencies.size > 1,
            totalBalance = totalBalance,
            previousMonthTotalBalance = previousMonthTotalBalance,
            totalBalanceTrend = trend(totalBalance, previousMonthTotalBalance),
            monthIncome = monthIncome,
            monthExpense = monthExpense,
            previousMonthIncome = previousMonthIncome,
            previousMonthExpense = previousMonthExpense,
            monthIncomeTrend = trend(monthIncome, previousMonthIncome),
            monthExpenseTrend = trend(monthExpense, previousMonthExpense),
            outstandingInvoiceTotal = outstandingInvoiceTotal,
            upcomingRecurringTotal = upcomingBills.sumOf { it.amount }.money(),
            recentTransactions = transactions
                .sortedWith(compareByDescending<Transaction> { it.date }.thenByDescending { it.createdAt })
                .take(5)
                .map { it.toRecentTransaction() },
            cashFlowSeries = generateSequence(chartStart) { it.plusMonths(1) }
                .take(6)
                .map { chartMonth ->
                    val monthly = chartTransactions.filter { YearMonth.from(it.date) == chartMonth }
                    DashboardCashFlowPointResponse(
                        month = chartMonth.toString(),
                        income = monthly.sumByType(TransactionType.INCOME),
                        expenses = monthly.sumByType(TransactionType.EXPENSE)
                    )
                }
                .toList(),
            categoryBreakdown = monthTransactions.toCategoryBreakdown(workspaceId, month),
            upcomingRecurringBills = upcomingBills,
            notifications = listOf(
                DashboardNotificationResponse(
                    title = "Invoices",
                    message = invoiceMessage,
                    tone = invoiceTone
                )
            )
        )
    }

    private fun Transaction.toRecentTransaction(): DashboardTransactionResponse =
        DashboardTransactionResponse(
            id = id ?: throw IllegalStateException("Transaction ID is missing"),
            accountName = account.name,
            categoryName = category?.name,
            categoryIcon = category?.icon,
            categoryColor = category?.color,
            categoryIsDefault = category?.isDefault,
            type = type,
            amount = amount.money(),
            currency = currency,
            date = date,
            description = description
        )

    private fun List<Transaction>.toCategoryBreakdown(workspaceId: UUID, month: YearMonth): List<DashboardCategoryBreakdownResponse> {
        val expenses = filter { it.type == TransactionType.EXPENSE && it.category != null }
        val total = expenses.sumOf { it.amount }.money()
        val budgetsByCategory = budgetRepository.findByWorkspaceIdAndYearAndMonthOrderByCategoryNameAsc(
            workspaceId,
            month.year,
            month.monthValue
        ).associateBy { it.category.id ?: throw IllegalStateException("Category ID is missing") }
        return expenses
            .groupBy { it.category!! }
            .map { (category, categoryTransactions) ->
                val categoryId = category.id ?: throw IllegalStateException("Category ID is missing")
                val amount = categoryTransactions.sumOf { it.amount }.money()
                DashboardCategoryBreakdownResponse(
                    categoryId = categoryId,
                    categoryName = category.name,
                    amount = amount,
                    plannedAmount = budgetsByCategory[categoryId]?.plannedAmount?.money() ?: BigDecimal.ZERO.setScale(2),
                    alertThresholdPercent = budgetsByCategory[categoryId]?.alertThresholdPercent,
                    percent = if (total > BigDecimal.ZERO) {
                        amount.multiply(BigDecimal(100)).divide(total, 0, RoundingMode.HALF_UP).toInt()
                    } else {
                        0
                    },
                    color = category.color
                )
            }
            .sortedByDescending { it.amount }
            .take(6)
    }

    private fun RecurringRule.toBill(): DashboardRecurringBillResponse {
        val amountAndCurrency = recurringAmountAndCurrency()
        return DashboardRecurringBillResponse(
            id = id ?: throw IllegalStateException("Recurring rule ID is missing"),
            name = name,
            amount = amountAndCurrency.first.money(),
            currency = amountAndCurrency.second,
            nextRunAt = nextRunAt,
            targetType = targetType.name
        )
    }

    private fun RecurringRule.recurringAmountAndCurrency(): Pair<BigDecimal, String> =
        try {
            when (targetType) {
                RecurringTargetType.TRANSACTION -> {
                    val template = objectMapper.readValue(templateData, TransactionRequest::class.java)
                    template.amount to (template.currency ?: "USD")
                }
                RecurringTargetType.INVOICE -> {
                    val template = objectMapper.readValue(templateData, InvoiceTemplate::class.java)
                    template.amount.toBigDecimalOrNull().orZero() to template.currency
                }
            }
        } catch (_: Exception) {
            BigDecimal.ZERO to "USD"
        }

    private fun List<Transaction>.sumByType(type: TransactionType): BigDecimal =
        filter { it.type == type }.sumOf { it.amount }.money()

    private fun balanceAsOf(workspaceId: UUID, date: LocalDate): BigDecimal =
        accountEntryRepository.sumEntriesUntil(
            workspaceId,
            date.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC).minusNanos(1)
        ).money()

    private fun BigDecimal.ifZeroCurrentBalance(workspaceId: UUID): BigDecimal =
        if (this.compareTo(BigDecimal.ZERO) != 0) {
            this
        } else {
            accountRepository.findByWorkspaceIdOrderByCreatedAtAsc(workspaceId)
                .filter { !it.isArchived }
                .sumOf { it.currentBalance }
                .money()
        }

    private fun trend(current: BigDecimal, previous: BigDecimal): DashboardTrendResponse {
        if (previous.compareTo(BigDecimal.ZERO) == 0 && current.compareTo(BigDecimal.ZERO) == 0) {
            return DashboardTrendResponse(label = "No data", direction = "FLAT")
        }
        if (previous.compareTo(BigDecimal.ZERO) == 0) {
            return DashboardTrendResponse(label = "New", direction = "UP")
        }

        val change = current.subtract(previous)
            .multiply(BigDecimal(100))
            .divide(previous, 1, RoundingMode.HALF_UP)
        val rounded = change.stripTrailingZeros().toPlainString()
        return DashboardTrendResponse(
            label = "${if (change > BigDecimal.ZERO) "+" else ""}$rounded%",
            direction = if (change < BigDecimal.ZERO) "DOWN" else "UP"
        )
    }

    private fun BigDecimal?.orZero(): BigDecimal = this ?: BigDecimal.ZERO

    private fun BigDecimal.money(): BigDecimal = setScale(2, RoundingMode.HALF_UP)
}
