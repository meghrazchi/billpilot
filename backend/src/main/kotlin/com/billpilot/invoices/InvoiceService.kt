package com.billpilot.invoices

import com.billpilot.recurringpayments.InvoiceTemplate
import com.billpilot.recurringpayments.RecurringRuleRepository
import com.billpilot.transactions.TransactionRepository
import com.billpilot.workspaces.WorkspaceRepository
import com.billpilot.workspaces.WorkspaceRole
import com.billpilot.shared.tenancy.WorkspaceAccessService
import org.springframework.http.HttpStatus
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

@Service
class InvoiceService(
    private val invoiceRepository: InvoiceRepository,
    private val invoicePaymentRepository: InvoicePaymentRepository,
    private val invoiceReminderRepository: InvoiceReminderRepository,
    private val recurringRuleRepository: RecurringRuleRepository,
    private val transactionRepository: TransactionRepository,
    private val workspaceRepository: WorkspaceRepository,
    private val workspaceAccessService: WorkspaceAccessService
) {
    @Transactional(readOnly = true)
    fun list(
        jwt: Jwt,
        workspaceId: UUID,
        status: InvoiceStatus?,
        currency: String?,
        member: String?
    ): List<InvoiceResponse> {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        val normalizedCurrency = currency?.currencyCode()
        val base = when {
            status != null && normalizedCurrency != null ->
                invoiceRepository.findByWorkspaceIdAndStatusInAndCurrencyOrderByDueDateAscCreatedAtDesc(
                    workspaceId,
                    listOf(status),
                    normalizedCurrency
                )
            status != null -> invoiceRepository.findByWorkspaceIdAndStatusInOrderByDueDateAscCreatedAtDesc(workspaceId, listOf(status))
            normalizedCurrency != null -> invoiceRepository.findByWorkspaceIdAndStatusInAndCurrencyOrderByDueDateAscCreatedAtDesc(
                workspaceId,
                InvoiceStatus.entries,
                normalizedCurrency
            )
            else -> invoiceRepository.findByWorkspaceIdOrderByDueDateAscCreatedAtDesc(workspaceId)
        }
        val normalizedMember = member?.trim()?.takeIf { it.isNotBlank() }
        return base
            .filter { normalizedMember == null || it.createdBy == normalizedMember }
            .onEach(::touchOverdueIfNeeded)
            .map { it.toResponse() }
    }

    @Transactional(readOnly = true)
    fun detail(jwt: Jwt, workspaceId: UUID, invoiceId: UUID): InvoiceDetailResponse {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        val invoice = requireInvoice(workspaceId, invoiceId).also(::touchOverdueIfNeeded)
        val payments = invoicePaymentRepository.findByInvoiceIdOrderByPaidAtDescCreatedAtDesc(invoiceId).map { it.toResponse() }
        val reminders = invoiceReminderRepository.findByInvoiceIdOrderBySentAtDesc(invoiceId).map { it.toResponse() }
        return InvoiceDetailResponse(invoice = invoice.toResponse(), payments = payments, reminders = reminders)
    }

    @Transactional
    fun create(jwt: Jwt, workspaceId: UUID, request: InvoiceCreateRequest): InvoiceResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val workspace = requireWorkspace(workspaceId)
        validateDates(request.issueDate, request.dueDate)
        val now = Instant.now()
        val amount = request.amount.money()
        val invoice = invoiceRepository.save(
            Invoice(
                workspace = workspace,
                customerName = request.customerName.required("Customer name is required"),
                description = request.description.clean(),
                notes = request.notes.clean(),
                totalAmount = amount,
                paidAmount = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                currency = request.currency.currencyCode(),
                issueDate = request.issueDate,
                dueDate = request.dueDate,
                status = request.status?.takeIf { it != InvoiceStatus.PAID } ?: InvoiceStatus.SENT,
                source = InvoiceSource.MANUAL,
                createdBy = jwt.subject,
                createdAt = now,
                updatedAt = now
            )
        )
        touchOverdueIfNeeded(invoice)
        return invoice.toResponse()
    }

    @Transactional
    fun update(jwt: Jwt, workspaceId: UUID, invoiceId: UUID, request: InvoiceUpdateRequest): InvoiceResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val invoice = requireInvoice(workspaceId, invoiceId)
        validateDates(request.issueDate, request.dueDate)
        invoice.customerName = request.customerName.required("Customer name is required")
        invoice.description = request.description.clean()
        invoice.notes = request.notes.clean()
        invoice.totalAmount = request.amount.money()
        invoice.currency = request.currency.currencyCode()
        invoice.issueDate = request.issueDate
        invoice.dueDate = request.dueDate
        if (request.status != null) {
            invoice.status = request.status
        }
        invoice.updatedAt = Instant.now()
        normalizePaymentState(invoice)
        touchOverdueIfNeeded(invoice)
        return invoice.toResponse()
    }

    @Transactional
    fun cancel(jwt: Jwt, workspaceId: UUID, invoiceId: UUID): InvoiceResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val invoice = requireInvoice(workspaceId, invoiceId)
        invoice.status = InvoiceStatus.CANCELLED
        invoice.updatedAt = Instant.now()
        return invoice.toResponse()
    }

    @Transactional
    fun delete(jwt: Jwt, workspaceId: UUID, invoiceId: UUID) {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        invoiceRepository.delete(requireInvoice(workspaceId, invoiceId))
    }

    @Transactional
    fun recordPayment(jwt: Jwt, workspaceId: UUID, invoiceId: UUID, request: InvoicePaymentRequest): InvoiceDetailResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val invoice = requireInvoice(workspaceId, invoiceId)
        if (invoice.status == InvoiceStatus.CANCELLED) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Cancelled invoices cannot receive payments")
        }
        val amount = request.amount.money()
        if (invoice.paidAmount.add(amount) > invoice.totalAmount) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Payment exceeds invoice outstanding balance")
        }

        val transaction = request.transactionId?.let { id ->
            transactionRepository.findByIdAndWorkspaceId(id, workspaceId)
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Referenced transaction not found")
        }
        val payment = invoicePaymentRepository.save(
            InvoicePayment(
                workspace = invoice.workspace,
                invoice = invoice,
                amount = amount,
                paidAt = request.paidAt,
                reference = request.reference.clean(),
                transaction = transaction,
                recordedBy = jwt.subject,
                createdAt = Instant.now()
            )
        )
        invoice.paidAmount = invoice.paidAmount.add(amount).money()
        invoice.updatedAt = Instant.now()
        normalizePaymentState(invoice)
        if (invoice.status == InvoiceStatus.PAID) {
            invoice.settledAt = request.paidAt
        }
        val payments = invoicePaymentRepository.findByInvoiceIdOrderByPaidAtDescCreatedAtDesc(invoiceId).map { it.toResponse() }
        val reminders = invoiceReminderRepository.findByInvoiceIdOrderBySentAtDesc(invoiceId).map { it.toResponse() }
        return InvoiceDetailResponse(
            invoice = invoice.toResponse(),
            payments = listOf(payment.toResponse()) + payments.filterNot { it.id == payment.id },
            reminders = reminders
        )
    }

    @Transactional
    fun addReminder(jwt: Jwt, workspaceId: UUID, invoiceId: UUID, request: InvoiceReminderRequest): InvoiceDetailResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val invoice = requireInvoice(workspaceId, invoiceId)
        val now = Instant.now()
        val reminder = invoiceReminderRepository.save(
            InvoiceReminder(
                workspace = invoice.workspace,
                invoice = invoice,
                channel = request.channel.trim().uppercase().takeIf { it.isNotBlank() }
                    ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Reminder channel is required"),
                recipient = request.recipient.clean(),
                message = request.message.clean(),
                sentBy = jwt.subject,
                sentAt = now
            )
        )
        invoice.reminderCount += 1
        invoice.lastReminderAt = now
        invoice.updatedAt = now
        val payments = invoicePaymentRepository.findByInvoiceIdOrderByPaidAtDescCreatedAtDesc(invoiceId).map { it.toResponse() }
        val reminders = invoiceReminderRepository.findByInvoiceIdOrderBySentAtDesc(invoiceId).map { it.toResponse() }
        return InvoiceDetailResponse(
            invoice = invoice.toResponse(),
            payments = payments,
            reminders = listOf(reminder.toResponse()) + reminders.filterNot { it.id == reminder.id }
        )
    }

    @Transactional(readOnly = true)
    fun summary(jwt: Jwt, workspaceId: UUID, currency: String?): InvoiceSummaryStatsResponse {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        val normalizedCurrency = currency?.currencyCode()
        val openStatuses = openStatuses()
        val invoices = when (normalizedCurrency) {
            null -> invoiceRepository.findByWorkspaceIdAndStatusInOrderByDueDateAscCreatedAtDesc(workspaceId, openStatuses)
            else -> invoiceRepository.findByWorkspaceIdAndStatusInAndCurrencyOrderByDueDateAscCreatedAtDesc(
                workspaceId,
                openStatuses,
                normalizedCurrency
            )
        }
        val overdueCount = invoices.count { it.dueDate.isBefore(LocalDate.now()) }
        val outstanding = invoices.sumOf { (it.totalAmount - it.paidAmount).max(BigDecimal.ZERO).money() }.money()
        return InvoiceSummaryStatsResponse(
            openCount = invoices.size,
            overdueCount = overdueCount,
            outstandingTotal = outstanding,
            currency = normalizedCurrency
        )
    }

    @Transactional(readOnly = true)
    fun listUnpaidForReporting(
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        currency: String?,
        member: String?
    ): List<Invoice> {
        val normalizedCurrency = currency?.currencyCode()
        val normalizedMember = member?.trim()?.takeIf { it.isNotBlank() }
        val dueRange = invoiceRepository.findByWorkspaceIdAndStatusInAndDueDateBetween(
            workspaceId,
            openStatuses(),
            from,
            to
        )
        val overdue = invoiceRepository.findByWorkspaceIdAndStatusInAndDueDateBetween(
            workspaceId,
            openStatuses(),
            LocalDate.of(1970, 1, 1),
            LocalDate.now().minusDays(1)
        )
        return (dueRange + overdue)
            .distinctBy { it.id }
            .filter { normalizedCurrency == null || it.currency == normalizedCurrency }
            .filter { normalizedMember == null || it.createdBy == normalizedMember }
            .onEach(::touchOverdueIfNeeded)
            .sortedBy { it.dueDate }
    }

    @Transactional(readOnly = true)
    fun paidInWindow(workspaceId: UUID, from: LocalDate, to: LocalDate, currency: String?, member: String?): List<Invoice> {
        val normalizedCurrency = currency?.currencyCode()
        val normalizedMember = member?.trim()?.takeIf { it.isNotBlank() }
        return invoiceRepository.findByWorkspaceIdAndStatusInAndDueDateBetween(
            workspaceId,
            listOf(InvoiceStatus.PAID),
            from,
            to
        )
            .filter { it.settledAt != null }
            .filter { normalizedCurrency == null || it.currency == normalizedCurrency }
            .filter { normalizedMember == null || it.createdBy == normalizedMember }
    }

    @Transactional
    fun createFromRecurringTemplate(workspaceId: UUID, createdBy: String, request: CreateInvoiceFromTemplateRequest): InvoiceResponse {
        val workspace = requireWorkspace(workspaceId)
        validateDates(request.issueDate, request.dueDate)
        val recurringRule = request.recurringRuleId?.let { recurringRuleRepository.findByIdAndWorkspaceId(it, workspaceId) }
        val amount = request.template.amount.toBigDecimalOrNull()?.money()
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Invoice template amount is invalid")
        val now = Instant.now()
        val invoice = invoiceRepository.save(
            Invoice(
                workspace = workspace,
                recurringRule = recurringRule,
                customerName = request.template.customerName.required("Invoice customer name is required"),
                description = request.template.description.clean(),
                notes = null,
                totalAmount = amount,
                paidAmount = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                currency = request.template.currency.currencyCode(),
                issueDate = request.issueDate,
                dueDate = request.dueDate,
                status = InvoiceStatus.SENT,
                source = InvoiceSource.RECURRING_RULE,
                createdBy = createdBy,
                createdAt = now,
                updatedAt = now
            )
        )
        touchOverdueIfNeeded(invoice)
        return invoice.toResponse()
    }

    @Transactional(readOnly = true)
    fun outstandingTotal(workspaceId: UUID, currency: String? = null): BigDecimal {
        val normalizedCurrency = currency?.currencyCode()
        val openStatuses = openStatuses()
        return if (normalizedCurrency == null) {
            invoiceRepository.outstandingTotal(workspaceId, openStatuses).money()
        } else {
            invoiceRepository.findByWorkspaceIdAndStatusInAndCurrencyOrderByDueDateAscCreatedAtDesc(
                workspaceId,
                openStatuses,
                normalizedCurrency
            ).sumOf { (it.totalAmount - it.paidAmount).max(BigDecimal.ZERO) }.money()
        }
    }

    private fun requireWorkspace(workspaceId: UUID) =
        workspaceRepository.findById(workspaceId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found") }

    private fun requireInvoice(workspaceId: UUID, invoiceId: UUID): Invoice =
        invoiceRepository.findByIdAndWorkspaceId(invoiceId, workspaceId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Invoice not found")

    private fun validateDates(issueDate: LocalDate, dueDate: LocalDate) {
        if (dueDate.isBefore(issueDate)) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Due date cannot be before issue date")
        }
    }

    private fun normalizePaymentState(invoice: Invoice) {
        val total = invoice.totalAmount.money()
        val paid = invoice.paidAmount.money()
        invoice.totalAmount = total
        invoice.paidAmount = paid
        if (invoice.status == InvoiceStatus.CANCELLED) {
            invoice.settledAt = null
            return
        }
        when {
            paid <= BigDecimal.ZERO -> {
                invoice.settledAt = null
                invoice.status = if (invoice.status == InvoiceStatus.DRAFT) InvoiceStatus.DRAFT else InvoiceStatus.SENT
            }
            paid < total -> {
                invoice.settledAt = null
                invoice.status = InvoiceStatus.PARTIALLY_PAID
            }
            else -> {
                invoice.paidAmount = total
                invoice.settledAt = LocalDate.now()
                invoice.status = InvoiceStatus.PAID
            }
        }
    }

    private fun touchOverdueIfNeeded(invoice: Invoice) {
        if (invoice.status in listOf(InvoiceStatus.PAID, InvoiceStatus.CANCELLED, InvoiceStatus.DRAFT)) {
            return
        }
        if (invoice.dueDate.isBefore(LocalDate.now())) {
            invoice.status = InvoiceStatus.OVERDUE
        } else if (invoice.status == InvoiceStatus.OVERDUE) {
            invoice.status = if (invoice.paidAmount > BigDecimal.ZERO) InvoiceStatus.PARTIALLY_PAID else InvoiceStatus.SENT
        }
    }

    private fun openStatuses(): List<InvoiceStatus> =
        listOf(InvoiceStatus.SENT, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE)

    private fun String.required(message: String): String =
        trim().takeIf { it.isNotBlank() } ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, message)

    private fun String?.clean(): String? = this?.trim()?.takeIf { it.isNotBlank() }

    private fun String.currencyCode(): String {
        val value = trim().uppercase()
        if (!Regex("[A-Z]{3}").matches(value)) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Currency must be a 3-letter ISO code")
        }
        return value
    }

    private fun BigDecimal.money(): BigDecimal = setScale(2, RoundingMode.HALF_UP)

    private fun Invoice.toResponse(): InvoiceResponse {
        val outstanding = totalAmount.subtract(paidAmount).max(BigDecimal.ZERO).money()
        return InvoiceResponse(
            id = id ?: throw IllegalStateException("Invoice ID is missing"),
            tenantId = workspace.id ?: throw IllegalStateException("Workspace ID is missing"),
            customerName = customerName,
            description = description,
            notes = notes,
            amount = totalAmount.money(),
            paidAmount = paidAmount.money(),
            outstandingAmount = outstanding,
            currency = currency,
            issueDate = issueDate,
            dueDate = dueDate,
            settledAt = settledAt,
            status = status,
            source = source,
            recurringRuleId = recurringRule?.id,
            reminderCount = reminderCount,
            lastReminderAt = lastReminderAt,
            createdBy = createdBy,
            createdAt = createdAt,
            updatedAt = updatedAt
        )
    }

    private fun InvoicePayment.toResponse(): InvoicePaymentResponse =
        InvoicePaymentResponse(
            id = id ?: throw IllegalStateException("Invoice payment ID is missing"),
            invoiceId = invoice.id ?: throw IllegalStateException("Invoice ID is missing"),
            amount = amount.money(),
            paidAt = paidAt,
            reference = reference,
            transactionId = transaction?.id,
            recordedBy = recordedBy,
            createdAt = createdAt
        )

    private fun InvoiceReminder.toResponse(): InvoiceReminderResponse =
        InvoiceReminderResponse(
            id = id ?: throw IllegalStateException("Invoice reminder ID is missing"),
            invoiceId = invoice.id ?: throw IllegalStateException("Invoice ID is missing"),
            channel = channel,
            recipient = recipient,
            message = message,
            sentBy = sentBy,
            sentAt = sentAt
        )
}
