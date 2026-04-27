package com.billpilot.reports

import com.billpilot.transactions.Transaction
import com.billpilot.transactions.TransactionRepository
import com.billpilot.transactions.TransactionType
import com.billpilot.workspaces.WorkspaceMembershipRepository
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
    private val transactionRepository: TransactionRepository,
    private val membershipRepository: WorkspaceMembershipRepository
) {
    fun incomeExpense(jwt: Jwt, workspaceId: UUID, from: LocalDate, to: LocalDate, accountId: UUID?): List<MonthlyIncomeExpenseResponse> {
        val transactions = scopedTransactions(jwt, workspaceId, from, to, accountId)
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

    fun spendingByCategory(jwt: Jwt, workspaceId: UUID, from: LocalDate, to: LocalDate, accountId: UUID?): List<SpendingByCategoryResponse> {
        val expenses = scopedTransactions(jwt, workspaceId, from, to, accountId)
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

    fun cashFlow(jwt: Jwt, workspaceId: UUID, from: LocalDate, to: LocalDate, accountId: UUID?): List<CashFlowResponse> =
        scopedTransactions(jwt, workspaceId, from, to, accountId)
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

    fun topCustomers(jwt: Jwt, workspaceId: UUID): List<TopCustomerResponse> {
        requireMembership(jwt, workspaceId)
        return emptyList()
    }

    fun unpaidInvoices(jwt: Jwt, workspaceId: UUID): List<UnpaidInvoiceResponse> {
        requireMembership(jwt, workspaceId)
        return emptyList()
    }

    fun exportCsv(jwt: Jwt, workspaceId: UUID, report: String, from: LocalDate, to: LocalDate, accountId: UUID?): String =
        when (report) {
            "full" -> exportFullCsv(jwt, workspaceId, from, to, accountId)
            "income-expense" -> buildCsv(
                listOf("month", "income", "expenses", "net"),
                incomeExpense(jwt, workspaceId, from, to, accountId).map { listOf(it.month, it.income, it.expenses, it.net) }
            )
            "spending-by-category" -> buildCsv(
                listOf("category", "amount", "percent"),
                spendingByCategory(jwt, workspaceId, from, to, accountId).map { listOf(it.categoryName, it.amount, it.percent) }
            )
            "cash-flow" -> buildCsv(
                listOf("date", "inflow", "outflow", "net"),
                cashFlow(jwt, workspaceId, from, to, accountId).map { listOf(it.date, it.inflow, it.outflow, it.net) }
            )
            "unpaid-invoices" -> buildCsv(listOf("invoice", "customer", "dueDate", "amount", "status"), emptyList())
            else -> throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported report export")
        }

    private fun exportFullCsv(jwt: Jwt, workspaceId: UUID, from: LocalDate, to: LocalDate, accountId: UUID?): String {
        val blocks = mutableListOf<String>()

        blocks += "# income-expense"
        blocks += buildCsv(
            listOf("month", "income", "expenses", "net"),
            incomeExpense(jwt, workspaceId, from, to, accountId).map { listOf(it.month, it.income, it.expenses, it.net) }
        )

        blocks += ""
        blocks += "# spending-by-category"
        blocks += buildCsv(
            listOf("category", "amount", "percent"),
            spendingByCategory(jwt, workspaceId, from, to, accountId).map { listOf(it.categoryName, it.amount, it.percent) }
        )

        blocks += ""
        blocks += "# cash-flow"
        blocks += buildCsv(
            listOf("date", "inflow", "outflow", "net"),
            cashFlow(jwt, workspaceId, from, to, accountId).map { listOf(it.date, it.inflow, it.outflow, it.net) }
        )

        blocks += ""
        blocks += "# unpaid-invoices"
        blocks += buildCsv(listOf("invoice", "customer", "dueDate", "amount", "status"), emptyList())

        return blocks.joinToString("\n")
    }

    private fun scopedTransactions(jwt: Jwt, workspaceId: UUID, from: LocalDate, to: LocalDate, accountId: UUID?): List<Transaction> {
        requireMembership(jwt, workspaceId)
        return transactionRepository.findReportTransactions(workspaceId)
            .filter { !it.date.isBefore(from) && !it.date.isAfter(to) }
            .filter { accountId == null || it.account.id == accountId || it.destinationAccount?.id == accountId }
    }

    private fun requireMembership(jwt: Jwt, workspaceId: UUID) =
        membershipRepository.findByWorkspaceIdAndUserSubject(workspaceId, jwt.subject)
            ?: throw ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this workspace")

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
