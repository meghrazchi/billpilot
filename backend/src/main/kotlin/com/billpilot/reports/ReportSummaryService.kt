package com.billpilot.reports

import com.billpilot.transactions.Transaction
import com.billpilot.transactions.TransactionType
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.time.YearMonth
import java.util.UUID

@Service
@Transactional(readOnly = true)
class ReportSummaryService(
    private val reportAnalyticsService: ReportAnalyticsService,
    private val reportTransactionScopeService: ReportTransactionScopeService
) {
    fun incomeExpense(
        jwt: Jwt,
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): List<MonthlyIncomeExpenseResponse> {
        val transactions = reportTransactionScopeService.scopedTransactions(
            jwt,
            workspaceId,
            from,
            to,
            accountId,
            categoryId,
            currency,
            member
        )
        val start = YearMonth.from(from)
        val end = YearMonth.from(to)
        return generateSequence(start) { it.plusMonths(1) }
            .takeWhile { !it.isAfter(end) }
            .map { month ->
                val monthly = transactions.filter { YearMonth.from(it.date) == month }
                val income = monthly.sumByType(TransactionType.INCOME)
                val expenses = monthly.sumByType(TransactionType.EXPENSE)
                MonthlyIncomeExpenseResponse(
                    month = month.toString(),
                    income = income,
                    expenses = expenses,
                    net = income.subtract(expenses).money()
                )
            }
            .toList()
    }

    fun spendingByCategory(
        jwt: Jwt,
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): List<SpendingByCategoryResponse> {
        val expenses = reportTransactionScopeService.scopedTransactions(
            jwt,
            workspaceId,
            from,
            to,
            accountId,
            categoryId,
            currency,
            member
        )
            .filter { it.type == TransactionType.EXPENSE && it.category != null }
        val total = expenses.sumOf { it.amount }.money()
        return expenses
            .groupBy { it.category!! }
            .map { (category, transactions) ->
                val amount = transactions.sumOf { it.amount }.money()
                SpendingByCategoryResponse(
                    categoryId = category.id.toString(),
                    categoryName = category.name,
                    amount = amount,
                    percent = if (total > BigDecimal.ZERO) {
                        amount.multiply(BigDecimal(100)).divide(total, 0, RoundingMode.HALF_UP).toInt()
                    } else {
                        0
                    }
                )
            }
            .sortedByDescending { it.amount }
    }

    fun cashFlow(
        jwt: Jwt,
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): List<CashFlowResponse> =
        reportTransactionScopeService.scopedTransactions(
            jwt,
            workspaceId,
            from,
            to,
            accountId,
            categoryId,
            currency,
            member
        )
            .groupBy { it.date }
            .toSortedMap()
            .map { (date, transactions) ->
                val inflow = transactions.sumByType(TransactionType.INCOME)
                val outflow = transactions.sumByType(TransactionType.EXPENSE)
                CashFlowResponse(
                    date = date.toString(),
                    inflow = inflow,
                    outflow = outflow,
                    net = inflow.subtract(outflow).money()
                )
            }

    fun topCustomers(
        jwt: Jwt,
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): List<TopCustomerResponse> {
        val transactions = reportTransactionScopeService.scopedTransactions(
            jwt,
            workspaceId,
            from,
            to,
            accountId,
            categoryId,
            currency,
            member
        )
        val income = transactions.filter { it.type == TransactionType.INCOME }
        return income
            .groupBy { reportAnalyticsService.merchantKey(it) }
            .map { (customerName, txns) ->
                val revenue = txns.sumOf { it.amount }.money()
                TopCustomerResponse(
                    customerId = customerName.lowercase().replace(Regex("[^a-z0-9]+"), "-"),
                    customerName = customerName,
                    revenue = revenue,
                    paidAmount = revenue
                )
            }
            .sortedByDescending { it.revenue }
            .take(20)
    }

    private fun List<Transaction>.sumByType(type: TransactionType): BigDecimal =
        filter { it.type == type }.sumOf { it.amount }.money()

    private fun BigDecimal.money(): BigDecimal = setScale(2, RoundingMode.HALF_UP)
}
