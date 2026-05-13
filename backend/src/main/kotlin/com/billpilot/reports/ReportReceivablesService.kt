package com.billpilot.reports

import com.billpilot.recurringpayments.InvoiceTemplate
import com.billpilot.recurringpayments.RecurringRuleRepository
import com.billpilot.recurringpayments.RecurringTargetType
import com.billpilot.transactions.TransactionRepository
import com.billpilot.transactions.TransactionType
import com.fasterxml.jackson.databind.ObjectMapper
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.util.UUID

@Service
@Transactional(readOnly = true)
class ReportReceivablesService(
    private val recurringRuleRepository: RecurringRuleRepository,
    private val transactionRepository: TransactionRepository,
    private val objectMapper: ObjectMapper
) {
    fun unpaidInvoices(
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        currency: String?,
        member: String?
    ): List<UnpaidInvoiceResponse> =
        invoiceSnapshots(workspaceId, from, to, currency, member)
            .filter { it.dueDate in from..to }
            .map { invoice ->
                UnpaidInvoiceResponse(
                    invoiceId = invoice.id,
                    customerName = invoice.customerName,
                    dueDate = invoice.dueDate.toString(),
                    amount = invoice.amount,
                    status = invoice.status
                )
            }
            .sortedBy { it.dueDate }

    fun accountsReceivableMetric(
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        currency: String?,
        member: String?
    ): AccountsReceivableResponse {
        val snapshots = invoiceSnapshots(workspaceId, from, to, currency, member)
        if (snapshots.isEmpty()) {
            return AccountsReceivableResponse(available = false, averageCollectionDays = BigDecimal.ZERO.setScale(2))
        }

        val incomeTransactions = transactionRepository.findReportTransactions(workspaceId)
            .filter { it.type == TransactionType.INCOME && !it.date.isBefore(from) && !it.date.isAfter(to) }

        val collectionDays = snapshots.mapNotNull { invoice ->
            val matchedIncomeDate = incomeTransactions
                .filter { txn -> txn.description.orEmpty().contains(invoice.customerName, ignoreCase = true) }
                .map { it.date }
                .filter { !it.isBefore(invoice.dueDate) }
                .minOrNull()
            if (matchedIncomeDate == null) {
                null
            } else {
                java.time.temporal.ChronoUnit.DAYS.between(invoice.dueDate, matchedIncomeDate).toBigDecimal()
            }
        }

        if (collectionDays.isEmpty()) {
            return AccountsReceivableResponse(available = false, averageCollectionDays = BigDecimal.ZERO.setScale(2))
        }

        val avg = collectionDays
            .reduce(BigDecimal::add)
            .divide(BigDecimal(collectionDays.size), 2, RoundingMode.HALF_UP)

        return AccountsReceivableResponse(
            available = true,
            averageCollectionDays = avg
        )
    }

    private fun invoiceSnapshots(
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        currency: String?,
        member: String?
    ): List<InvoiceSnapshot> {
        val normalizedCurrency = currency?.trim()?.uppercase()?.takeIf { it.isNotBlank() }
        val normalizedMember = member?.trim()?.takeIf { it.isNotBlank() }
        return recurringRuleRepository.findByWorkspaceIdOrderByNextRunAtAsc(workspaceId)
            .asSequence()
            .filter { it.targetType == RecurringTargetType.INVOICE }
            .filter { !it.isPaused }
            .filter { normalizedMember == null || it.createdBy == normalizedMember }
            .mapNotNull { rule ->
                val template = runCatching { objectMapper.readValue(rule.templateData, InvoiceTemplate::class.java) }.getOrNull()
                    ?: return@mapNotNull null
                val amount = template.amount.toBigDecimalOrNull()?.setScale(2, RoundingMode.HALF_UP)
                    ?: BigDecimal.ZERO.setScale(2)
                val dueDate = rule.nextRunAt
                val status = if (dueDate.isBefore(LocalDate.now())) "OVERDUE" else "PENDING"
                InvoiceSnapshot(
                    id = rule.id?.toString() ?: return@mapNotNull null,
                    customerName = template.customerName.ifBlank { rule.name },
                    dueDate = dueDate,
                    amount = amount,
                    currency = template.currency.uppercase(),
                    status = status
                )
            }
            .filter { snapshot -> snapshot.dueDate in from..to || snapshot.status == "OVERDUE" }
            .filter { snapshot -> normalizedCurrency == null || snapshot.currency == normalizedCurrency }
            .toList()
    }

    private data class InvoiceSnapshot(
        val id: String,
        val customerName: String,
        val dueDate: LocalDate,
        val amount: BigDecimal,
        val currency: String,
        val status: String
    )
}
