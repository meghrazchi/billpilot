package com.billpilot.invoices

import com.billpilot.recurringpayments.InvoiceTemplate
import com.billpilot.recurringpayments.RecurringRuleRepository
import com.billpilot.shared.tenancy.WorkspaceAccessService
import com.billpilot.transactions.Transaction
import com.billpilot.transactions.TransactionRepository
import com.billpilot.transactions.TransactionRequest
import com.billpilot.transactions.TransactionService
import com.billpilot.transactions.TransactionType
import com.billpilot.workspaces.Workspace
import com.billpilot.workspaces.WorkspaceRepository
import com.billpilot.workspaces.WorkspaceRole
import jakarta.persistence.criteria.CriteriaBuilder
import jakarta.persistence.criteria.Predicate
import jakarta.persistence.criteria.Root
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Instant
import java.time.LocalDate
import java.util.UUID
import org.springframework.data.domain.PageRequest
import org.springframework.data.domain.Sort
import org.springframework.data.jpa.domain.Specification
import org.springframework.http.HttpStatus
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException

data class InvoiceQuery(
    val statuses: Set<InvoiceStatus>,
    val currency: String?,
    val member: String?,
    val search: String?,
    val page: Int,
    val size: Int
)

@Service
class InvoiceService(
    private val invoiceRepository: InvoiceRepository,
    private val invoicePaymentRepository: InvoicePaymentRepository,
    private val invoiceReminderRepository: InvoiceReminderRepository,
    private val recurringRuleRepository: RecurringRuleRepository,
    private val transactionRepository: TransactionRepository,
    private val transactionService: TransactionService,
    private val workspaceRepository: WorkspaceRepository,
    private val workspaceAccessService: WorkspaceAccessService
) {
    @Transactional(readOnly = true)
    fun list(jwt: Jwt, workspaceId: UUID, query: InvoiceQuery): InvoicePageResponse {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        // What is still unpaid starts with the most urgent invoice, everything else with the newest.
        val sort = if (query.statuses.isNotEmpty() && UNPAID.containsAll(query.statuses)) {
            Sort.by(Sort.Order.asc("dueDate"), Sort.Order.desc("createdAt"))
        } else {
            Sort.by(Sort.Order.desc("issueDate"), Sort.Order.desc("createdAt"))
        }
        val page = query.page.coerceAtLeast(0)
        val size = query.size.coerceIn(1, 100)
        val result = invoiceRepository.findAll(listSpec(workspaceId, query), PageRequest.of(page, size, sort))
        return InvoicePageResponse(
            items = result.content.map { it.toResponse() },
            page = page,
            size = size,
            totalItems = result.totalElements,
            totalPages = result.totalPages
        )
    }

    private fun listSpec(workspaceId: UUID, query: InvoiceQuery): Specification<Invoice> {
        val currency = query.currency?.currencyCode()
        val member = query.member.clean()
        val search = query.search.clean()?.lowercase()?.let { "%$it%" }
        return Specification { root, _, cb ->
            val predicates = mutableListOf(cb.equal(root.get<Workspace>("workspace").get<UUID>("id"), workspaceId))
            currency?.let { predicates += cb.equal(root.get<String>("currency"), it) }
            member?.let { predicates += cb.equal(root.get<String>("createdBy"), it) }
            search?.let {
                predicates += cb.or(
                    cb.like(cb.lower(root.get("customerName")), it),
                    cb.like(cb.lower(cb.coalesce(root.get("description"), "")), it)
                )
            }
            if (query.statuses.isNotEmpty()) {
                predicates += cb.or(*query.statuses.map { hasStatus(root, cb, it) }.toTypedArray())
            }
            cb.and(*predicates.toTypedArray())
        }
    }

    /** Matches [Invoice.statusOn] for today. */
    private fun hasStatus(root: Root<Invoice>, cb: CriteriaBuilder, status: InvoiceStatus): Predicate {
        val stored = root.get<InvoiceStatus>("status")
        val dueDate = root.get<LocalDate>("dueDate")
        val today = LocalDate.now()
        return when (status) {
            InvoiceStatus.OVERDUE -> cb.and(stored.`in`(InvoiceStatus.OPEN), cb.lessThan(dueDate, today))
            in InvoiceStatus.OPEN -> cb.and(cb.equal(stored, status), cb.greaterThanOrEqualTo(dueDate, today))
            else -> cb.equal(stored, status)
        }
    }

    @Transactional(readOnly = true)
    fun detail(jwt: Jwt, workspaceId: UUID, invoiceId: UUID): InvoiceDetailResponse {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        return requireInvoice(workspaceId, invoiceId).toDetailResponse()
    }

    @Transactional
    fun create(jwt: Jwt, workspaceId: UUID, request: InvoiceCreateRequest): InvoiceResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        request.requestId
            ?.let { invoiceRepository.findByWorkspaceIdAndRequestId(workspaceId, it) }
            ?.let { return it.toResponse() }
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
                status = request.status?.takeIf { it == InvoiceStatus.DRAFT } ?: InvoiceStatus.SENT,
                source = InvoiceSource.MANUAL,
                requestId = request.requestId,
                createdBy = jwt.subject,
                createdAt = now,
                updatedAt = now
            )
        )
        return invoice.toResponse()
    }

    @Transactional
    fun update(jwt: Jwt, workspaceId: UUID, invoiceId: UUID, request: InvoiceUpdateRequest): InvoiceResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val invoice = requireInvoice(workspaceId, invoiceId)
        validateDates(request.issueDate, request.dueDate)
        val amount = request.amount.money()
        if (amount < invoice.paidAmount) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "The amount cannot be less than what has already been paid")
        }
        val currency = request.currency.currencyCode()
        if (currency != invoice.currency && invoicePaymentRepository.existsByInvoiceId(invoiceId)) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "The currency cannot change after a payment")
        }
        if (request.status == InvoiceStatus.CANCELLED) requireCancellable(invoice)
        invoice.customerName = request.customerName.required("Customer name is required")
        invoice.description = request.description.clean()
        invoice.notes = request.notes.clean()
        invoice.totalAmount = amount
        invoice.currency = currency
        invoice.issueDate = request.issueDate
        invoice.dueDate = request.dueDate
        request.status?.storable()?.let { invoice.status = it }
        invoice.updatedAt = Instant.now()
        normalizePaymentState(invoice)
        return invoice.toResponse()
    }

    @Transactional
    fun cancel(jwt: Jwt, workspaceId: UUID, invoiceId: UUID): InvoiceResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val invoice = requireInvoice(workspaceId, invoiceId)
        requireCancellable(invoice)
        invoice.status = InvoiceStatus.CANCELLED
        invoice.updatedAt = Instant.now()
        return invoice.toResponse()
    }

    @Transactional
    fun delete(jwt: Jwt, workspaceId: UUID, invoiceId: UUID) {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val invoice = requireInvoice(workspaceId, invoiceId)
        if (invoicePaymentRepository.existsByInvoiceId(invoiceId)) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Remove the payments before you delete this invoice")
        }
        invoiceRepository.delete(invoice)
    }

    @Transactional
    fun recordPayment(jwt: Jwt, workspaceId: UUID, invoiceId: UUID, request: InvoicePaymentRequest): InvoiceDetailResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val invoice = requireInvoice(workspaceId, invoiceId)
        if (request.requestId != null && invoicePaymentRepository.existsByInvoiceIdAndRequestId(invoiceId, request.requestId)) {
            return invoice.toDetailResponse()
        }
        if (invoice.status == InvoiceStatus.CANCELLED) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Cancelled invoices cannot receive payments")
        }
        if (invoice.status == InvoiceStatus.DRAFT) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Mark the invoice as sent before you record a payment")
        }
        val amount = request.amount.money()
        if (invoice.paidAmount.add(amount) > invoice.totalAmount) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "The payment is higher than the amount still open")
        }

        invoicePaymentRepository.save(
            InvoicePayment(
                workspace = invoice.workspace,
                invoice = invoice,
                amount = amount,
                paidAt = request.paidAt,
                reference = request.reference.clean(),
                transaction = transactionFor(jwt, workspaceId, invoice, amount, request),
                ownsTransaction = request.accountId != null,
                requestId = request.requestId,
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
        return invoice.toDetailResponse()
    }

    /** Undoes a payment, including the income it booked on an account. */
    @Transactional
    fun removePayment(jwt: Jwt, workspaceId: UUID, invoiceId: UUID, paymentId: UUID): InvoiceDetailResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val invoice = requireInvoice(workspaceId, invoiceId)
        val payment = invoicePaymentRepository.findByIdAndInvoiceId(paymentId, invoiceId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found")
        val ownTransactionId = payment.transaction?.id?.takeIf { payment.ownsTransaction }
        // The payment has to be gone first, because it protects its transaction from being deleted.
        invoicePaymentRepository.delete(payment)
        invoicePaymentRepository.flush()
        ownTransactionId?.let { transactionService.delete(jwt, workspaceId, it) }

        invoice.paidAmount = invoice.paidAmount.subtract(payment.amount).max(BigDecimal.ZERO).money()
        invoice.updatedAt = Instant.now()
        normalizePaymentState(invoice)
        return invoice.toDetailResponse()
    }

    private fun transactionFor(
        jwt: Jwt,
        workspaceId: UUID,
        invoice: Invoice,
        amount: BigDecimal,
        request: InvoicePaymentRequest
    ): Transaction? {
        if (request.accountId != null && request.transactionId != null) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose either an account or an existing transaction")
        }
        val transactionId = when {
            request.accountId != null -> transactionService.create(
                jwt,
                workspaceId,
                TransactionRequest(
                    accountId = request.accountId,
                    type = TransactionType.INCOME,
                    categoryId = request.categoryId,
                    amount = amount,
                    currency = invoice.currency,
                    date = request.paidAt,
                    description = invoice.customerName,
                    notes = request.reference
                )
            ).id
            else -> request.transactionId ?: return null
        }
        val transaction = transactionRepository.findByIdAndWorkspaceId(transactionId, workspaceId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Transaction not found")
        if (transaction.type != TransactionType.INCOME || transaction.currency != invoice.currency) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "The transaction must be income in the invoice currency")
        }
        return transaction
    }

    @Transactional
    fun addReminder(jwt: Jwt, workspaceId: UUID, invoiceId: UUID, request: InvoiceReminderRequest): InvoiceDetailResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val invoice = requireInvoice(workspaceId, invoiceId)
        val now = Instant.now()
        invoiceReminderRepository.save(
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
        return invoice.toDetailResponse()
    }

    @Transactional(readOnly = true)
    fun summary(jwt: Jwt, workspaceId: UUID): List<InvoiceSummaryResponse> {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        val today = LocalDate.now()
        return invoiceRepository
            .findByWorkspaceIdAndStatusInOrderByDueDateAscCreatedAtDesc(workspaceId, InvoiceStatus.OPEN)
            .groupBy { it.currency }
            .toSortedMap()
            .map { (currency, open) ->
                val overdue = open.filter { it.statusOn(today) == InvoiceStatus.OVERDUE }
                InvoiceSummaryResponse(
                    currency = currency,
                    openCount = open.size,
                    openTotal = open.sumOf { it.outstanding() },
                    overdueCount = overdue.size,
                    overdueTotal = overdue.sumOf { it.outstanding() }.money()
                )
            }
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
            InvoiceStatus.OPEN,
            from,
            to
        )
        val overdue = invoiceRepository.findByWorkspaceIdAndStatusInAndDueDateBetween(
            workspaceId,
            InvoiceStatus.OPEN,
            LocalDate.of(1970, 1, 1),
            LocalDate.now().minusDays(1)
        )
        return (dueRange + overdue)
            .distinctBy { it.id }
            .filter { normalizedCurrency == null || it.currency == normalizedCurrency }
            .filter { normalizedMember == null || it.createdBy == normalizedMember }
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
        return invoice.toResponse()
    }

    @Transactional(readOnly = true)
    fun outstandingTotal(workspaceId: UUID, currency: String? = null): BigDecimal {
        val normalizedCurrency = currency?.currencyCode()
        return if (normalizedCurrency == null) {
            invoiceRepository.outstandingTotal(workspaceId, InvoiceStatus.OPEN).money()
        } else {
            invoiceRepository.findByWorkspaceIdAndStatusInAndCurrencyOrderByDueDateAscCreatedAtDesc(
                workspaceId,
                InvoiceStatus.OPEN,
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

    private fun requireCancellable(invoice: Invoice) {
        if (invoice.status == InvoiceStatus.PAID) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "A paid invoice cannot be cancelled")
        }
    }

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
                invoice.settledAt = invoice.settledAt ?: LocalDate.now()
                invoice.status = InvoiceStatus.PAID
            }
        }
    }

    /** Overdue is derived from the due date, so a client can send it back but never set it. */
    private fun InvoiceStatus.storable(): InvoiceStatus? = takeIf { it != InvoiceStatus.OVERDUE }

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

    private fun Invoice.outstanding(): BigDecimal = totalAmount.subtract(paidAmount).max(BigDecimal.ZERO).money()

    private fun Invoice.toDetailResponse(): InvoiceDetailResponse {
        val invoiceId = id ?: throw IllegalStateException("Invoice ID is missing")
        return InvoiceDetailResponse(
            invoice = toResponse(),
            payments = invoicePaymentRepository.findByInvoiceIdOrderByPaidAtDescCreatedAtDesc(invoiceId).map { it.toResponse() },
            reminders = invoiceReminderRepository.findByInvoiceIdOrderBySentAtDesc(invoiceId).map { it.toResponse() }
        )
    }

    private fun Invoice.toResponse(): InvoiceResponse {
        return InvoiceResponse(
            id = id ?: throw IllegalStateException("Invoice ID is missing"),
            tenantId = workspace.id ?: throw IllegalStateException("Workspace ID is missing"),
            customerName = customerName,
            description = description,
            notes = notes,
            amount = totalAmount.money(),
            paidAmount = paidAmount.money(),
            outstandingAmount = outstanding(),
            currency = currency,
            issueDate = issueDate,
            dueDate = dueDate,
            settledAt = settledAt,
            status = statusOn(LocalDate.now()),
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
            accountName = transaction?.account?.name,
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

    private companion object {
        val UNPAID = InvoiceStatus.OPEN + InvoiceStatus.OVERDUE
    }
}
