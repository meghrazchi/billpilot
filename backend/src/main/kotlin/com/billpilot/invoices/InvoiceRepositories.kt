package com.billpilot.invoices

import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.JpaSpecificationExecutor
import org.springframework.data.jpa.repository.Query
import java.math.BigDecimal
import java.time.LocalDate
import java.util.UUID

interface InvoiceRepository : JpaRepository<Invoice, UUID>, JpaSpecificationExecutor<Invoice> {
    fun findByIdAndWorkspaceId(id: UUID, workspaceId: UUID): Invoice?
    fun findByWorkspaceIdAndStatusInOrderByDueDateAscCreatedAtDesc(workspaceId: UUID, status: Collection<InvoiceStatus>): List<Invoice>
    fun findByWorkspaceIdAndStatusInAndCurrencyOrderByDueDateAscCreatedAtDesc(
        workspaceId: UUID,
        status: Collection<InvoiceStatus>,
        currency: String
    ): List<Invoice>

    @Query(
        """
        select coalesce(sum(i.totalAmount - i.paidAmount), 0)
        from Invoice i
        where i.workspace.id = :workspaceId
        and i.status in :openStatuses
        """
    )
    fun outstandingTotal(workspaceId: UUID, openStatuses: Collection<InvoiceStatus>): BigDecimal

    @Query(
        """
        select i
        from Invoice i
        where i.workspace.id = :workspaceId
          and i.status in :statuses
          and i.dueDate between :from and :to
        order by i.dueDate asc, i.createdAt desc
        """
    )
    fun findByWorkspaceIdAndStatusInAndDueDateBetween(
        workspaceId: UUID,
        statuses: Collection<InvoiceStatus>,
        from: LocalDate,
        to: LocalDate
    ): List<Invoice>
}

interface InvoicePaymentRepository : JpaRepository<InvoicePayment, UUID> {
    fun findByInvoiceIdOrderByPaidAtDescCreatedAtDesc(invoiceId: UUID): List<InvoicePayment>
}

interface InvoiceReminderRepository : JpaRepository<InvoiceReminder, UUID> {
    fun findByInvoiceIdOrderBySentAtDesc(invoiceId: UUID): List<InvoiceReminder>
}
