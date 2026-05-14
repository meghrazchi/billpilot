package com.billpilot.reports

import com.billpilot.transactions.Transaction
import com.billpilot.transactions.TransactionType
import org.springframework.http.HttpStatus
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.UUID

@Service
@Transactional(readOnly = true)
class ReportService(
    private val reportAnalyticsService: ReportAnalyticsService,
    private val reportTransactionScopeService: ReportTransactionScopeService,
    private val reportReceivablesService: ReportReceivablesService,
    private val reportInsightsService: ReportInsightsService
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
                    percent = if (total > BigDecimal.ZERO) amount.multiply(BigDecimal(100)).divide(total, 0, RoundingMode.HALF_UP).toInt() else 0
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

    fun unpaidInvoices(
        jwt: Jwt,
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): List<UnpaidInvoiceResponse> {
        reportTransactionScopeService.requireMembership(jwt, workspaceId)
        return reportReceivablesService.unpaidInvoices(workspaceId, from, to, currency, member)
    }

    fun insights(
        jwt: Jwt,
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): ReportInsightsResponse =
        reportInsightsService.insights(jwt, workspaceId, from, to, accountId, categoryId, currency, member)

    fun exportCsv(
        jwt: Jwt,
        workspaceId: UUID,
        report: String,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): String =
        when (report) {
            "full" -> exportFullCsv(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
            "income-expense" -> buildCsv(
                listOf("month", "income", "expenses", "net"),
                incomeExpense(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
                    .map { listOf(it.month, it.income, it.expenses, it.net) }
            )
            "spending-by-category" -> buildCsv(
                listOf("category", "amount", "percent"),
                spendingByCategory(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
                    .map { listOf(it.categoryName, it.amount, it.percent) }
            )
            "cash-flow" -> buildCsv(
                listOf("date", "inflow", "outflow", "net"),
                cashFlow(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
                    .map { listOf(it.date, it.inflow, it.outflow, it.net) }
            )
            "unpaid-invoices" -> buildCsv(
                listOf("invoice", "customer", "dueDate", "amount", "status"),
                unpaidInvoices(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
                    .map { listOf(it.invoiceId, it.customerName, it.dueDate, it.amount, it.status) }
            )
            else -> throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported report export")
        }

    private fun exportFullCsv(
        jwt: Jwt,
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): String {
        val blocks = mutableListOf<String>()

        blocks += "# income-expense"
        blocks += buildCsv(
            listOf("month", "income", "expenses", "net"),
            incomeExpense(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
                .map { listOf(it.month, it.income, it.expenses, it.net) }
        )

        blocks += ""
        blocks += "# spending-by-category"
        blocks += buildCsv(
            listOf("category", "amount", "percent"),
            spendingByCategory(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
                .map { listOf(it.categoryName, it.amount, it.percent) }
        )

        blocks += ""
        blocks += "# cash-flow"
        blocks += buildCsv(
            listOf("date", "inflow", "outflow", "net"),
            cashFlow(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
                .map { listOf(it.date, it.inflow, it.outflow, it.net) }
        )

        blocks += ""
        blocks += "# unpaid-invoices"
        blocks += buildCsv(
            listOf("invoice", "customer", "dueDate", "amount", "status"),
            unpaidInvoices(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
                .map { listOf(it.invoiceId, it.customerName, it.dueDate, it.amount, it.status) }
        )

        return blocks.joinToString("\n")
    }

    private fun List<Transaction>.sumByType(type: TransactionType): BigDecimal =
        filter { it.type == type }.sumOf { it.amount }.money()

    private fun BigDecimal.money(): BigDecimal = setScale(2, RoundingMode.HALF_UP)

    private fun buildCsv(headers: List<String>, rows: List<List<Any?>>): String =
        (listOf(headers) + rows)
            .joinToString("\n") { row ->
                row.joinToString(",") { value -> "\"${String.formatValue(value).replace("\"", "\"\"")}\"" }
            }

    private fun String.Companion.formatValue(value: Any?): String =
        when (value) {
            null -> ""
            is BigDecimal -> value.toPlainString()
            else -> value.toString()
        }

    companion object {
        val defaultFrom: LocalDate = LocalDate.now().minusMonths(5).withDayOfMonth(1)
        val defaultTo: LocalDate = LocalDate.now()
        val fileDateFormatter: DateTimeFormatter = DateTimeFormatter.BASIC_ISO_DATE
    }
}
