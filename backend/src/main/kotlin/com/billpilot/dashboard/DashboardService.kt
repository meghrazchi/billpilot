package com.billpilot.dashboard

import com.billpilot.accounts.AccountRepository
import com.billpilot.recurringpayments.InvoiceTemplate
import com.billpilot.recurringpayments.RecurringRule
import com.billpilot.recurringpayments.RecurringRuleRepository
import com.billpilot.recurringpayments.RecurringTargetType
import com.billpilot.transactions.Transaction
import com.billpilot.transactions.TransactionRepository
import com.billpilot.transactions.TransactionRequest
import com.billpilot.transactions.TransactionType
import com.billpilot.workspaces.WorkspaceMembershipRepository
import com.fasterxml.jackson.databind.ObjectMapper
import org.springframework.http.HttpStatus
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.time.YearMonth
import java.util.UUID

@Service
@Transactional(readOnly = true)
class DashboardService(
    private val accountRepository: AccountRepository,
    private val transactionRepository: TransactionRepository,
    private val recurringRuleRepository: RecurringRuleRepository,
    private val membershipRepository: WorkspaceMembershipRepository,
    private val objectMapper: ObjectMapper
) {
    fun summary(jwt: Jwt, workspaceId: UUID, month: YearMonth): DashboardSummaryResponse {
        requireMembership(jwt, workspaceId)
        val monthStart = month.atDay(1)
        val monthEnd = month.atEndOfMonth()
        val chartStart = month.minusMonths(5)
        val chartFrom = chartStart.atDay(1)
        val chartTo = monthEnd
        val transactions = transactionRepository.findReportTransactions(workspaceId)
        val monthTransactions = transactions.filter { it.date in monthStart..monthEnd }
        val chartTransactions = transactions.filter { it.date in chartFrom..chartTo }
        val upcomingBills = recurringRuleRepository.findByWorkspaceIdOrderByNextRunAtAsc(workspaceId)
            .filter { !it.isPaused && it.nextRunAt in LocalDate.now()..LocalDate.now().plusDays(14) }
            .map { it.toBill() }

        return DashboardSummaryResponse(
            month = month.toString(),
            totalBalance = accountRepository.findByWorkspaceIdOrderByCreatedAtAsc(workspaceId)
                .filter { !it.isArchived }
                .sumOf { it.currentBalance }
                .money(),
            monthIncome = monthTransactions.sumByType(TransactionType.INCOME),
            monthExpense = monthTransactions.sumByType(TransactionType.EXPENSE),
            outstandingInvoiceTotal = BigDecimal.ZERO.setScale(2),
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
            categoryBreakdown = monthTransactions.toCategoryBreakdown(),
            upcomingRecurringBills = upcomingBills,
            notifications = listOf(
                DashboardNotificationResponse(
                    title = "Invoices",
                    message = "Invoice reporting is ready to connect when the invoice module is implemented.",
                    tone = "neutral"
                )
            )
        )
    }

    private fun requireMembership(jwt: Jwt, workspaceId: UUID) =
        membershipRepository.findByWorkspaceIdAndUserSubject(workspaceId, jwt.subject)
            ?: throw ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this workspace")

    private fun Transaction.toRecentTransaction(): DashboardTransactionResponse =
        DashboardTransactionResponse(
            id = id ?: throw IllegalStateException("Transaction ID is missing"),
            accountName = account.name,
            categoryName = category?.name,
            type = type,
            amount = amount.money(),
            currency = currency,
            date = date,
            description = description
        )

    private fun List<Transaction>.toCategoryBreakdown(): List<DashboardCategoryBreakdownResponse> {
        val expenses = filter { it.type == TransactionType.EXPENSE && it.category != null }
        val total = expenses.sumOf { it.amount }.money()
        return expenses
            .groupBy { it.category!! }
            .map { (category, categoryTransactions) ->
                val amount = categoryTransactions.sumOf { it.amount }.money()
                DashboardCategoryBreakdownResponse(
                    categoryId = category.id ?: throw IllegalStateException("Category ID is missing"),
                    categoryName = category.name,
                    amount = amount,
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

    private fun BigDecimal?.orZero(): BigDecimal = this ?: BigDecimal.ZERO

    private fun BigDecimal.money(): BigDecimal = setScale(2, RoundingMode.HALF_UP)
}
