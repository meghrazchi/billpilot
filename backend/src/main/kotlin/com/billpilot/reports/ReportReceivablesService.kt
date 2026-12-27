package com.billpilot.reports

import com.billpilot.invoices.InvoiceService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.util.UUID

@Service
@Transactional(readOnly = true)
class ReportReceivablesService(
    private val invoiceService: InvoiceService
) {
    fun unpaidInvoices(
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        currency: String?,
        member: String?
    ): List<UnpaidInvoiceResponse> =
        invoiceService.listUnpaidForReporting(workspaceId, from, to, currency, member)
            .map { invoice ->
                UnpaidInvoiceResponse(
                    invoiceId = invoice.id?.toString() ?: throw IllegalStateException("Invoice ID is missing"),
                    customerName = invoice.customerName,
                    dueDate = invoice.dueDate.toString(),
                    amount = invoice.totalAmount.subtract(invoice.paidAmount).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP),
                    status = invoice.statusOn(LocalDate.now()).name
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
        val paidInvoices = invoiceService.paidInWindow(workspaceId, from, to, currency, member)
        if (paidInvoices.isEmpty()) {
            return AccountsReceivableResponse(available = false, averageCollectionDays = BigDecimal.ZERO.setScale(2))
        }

        val collectionDays = paidInvoices.mapNotNull { invoice ->
            val settledAt = invoice.settledAt ?: return@mapNotNull null
            java.time.temporal.ChronoUnit.DAYS.between(invoice.dueDate, settledAt).toBigDecimal()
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
}
