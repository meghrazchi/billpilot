package com.billpilot.invoices

import com.billpilot.recurringpayments.RecurringRule
import com.billpilot.shared.audit.Audited
import com.billpilot.shared.audit.AuditedType
import com.billpilot.shared.audit.auditFields
import com.billpilot.transactions.Transaction
import com.billpilot.workspaces.Workspace
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.EnumType
import jakarta.persistence.Enumerated
import jakarta.persistence.FetchType
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.JoinColumn
import jakarta.persistence.ManyToOne
import jakarta.persistence.Table
import jakarta.persistence.Version
import java.math.BigDecimal
import java.time.Instant
import java.time.LocalDate
import java.util.UUID
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes

enum class InvoiceStatus {
    DRAFT,
    SENT,
    PARTIALLY_PAID,
    PAID,
    OVERDUE,
    CANCELLED;

    companion object {
        /** Stored statuses that still expect a payment. */
        val OPEN = setOf(SENT, PARTIALLY_PAID)
    }
}

enum class InvoiceSource {
    MANUAL,
    RECURRING_RULE
}

@Entity
@Table(
    name = "invoices",
    indexes = [
        Index(name = "idx_invoices_workspace_due", columnList = "workspace_id,dueDate"),
        Index(name = "idx_invoices_workspace_status", columnList = "workspace_id,status"),
        Index(name = "idx_invoices_workspace_currency", columnList = "workspace_id,currency"),
        Index(name = "idx_invoices_workspace_created_by", columnList = "workspace_id,createdBy")
    ]
)
class Invoice(
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    var id: UUID? = null,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    var workspace: Workspace,

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "recurring_rule_id")
    var recurringRule: RecurringRule? = null,

    @Column(nullable = false, length = 200)
    var customerName: String,

    @Column(length = 500)
    var description: String? = null,

    @Column(columnDefinition = "text")
    var notes: String? = null,

    @Column(nullable = false, precision = 19, scale = 2)
    var totalAmount: BigDecimal,

    @Column(nullable = false, precision = 19, scale = 2)
    var paidAmount: BigDecimal = BigDecimal.ZERO,

    @Column(nullable = false, length = 3)
    var currency: String,

    @Column(nullable = false)
    var issueDate: LocalDate,

    @Column(nullable = false)
    var dueDate: LocalDate,

    var settledAt: LocalDate? = null,

    /** Never [InvoiceStatus.OVERDUE], which depends on today's date. Read [statusOn] instead. */
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "invoice_status")
    var status: InvoiceStatus,

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "invoice_source")
    var source: InvoiceSource = InvoiceSource.MANUAL,

    @Column(nullable = false)
    var reminderCount: Int = 0,

    var lastReminderAt: Instant? = null,

    @Column(nullable = false)
    var createdBy: String,

    @Column(nullable = false)
    var createdAt: Instant = Instant.now(),

    @Column(nullable = false)
    var updatedAt: Instant = Instant.now(),

    /** Chosen by the client, so repeating a request does not create a second invoice. */
    var requestId: UUID? = null,

    @Version
    @Column(nullable = false)
    var version: Long = 0
) : Audited {
    override fun auditType() = AuditedType.INVOICE
    override fun auditFields() = auditFields(
        "customerName", "status", "totalAmount", "currency", "issueDate", "dueDate", "description", "notes"
    )
    override fun auditLabel(nameOf: (Any?) -> String?) = customerName

    fun statusOn(today: LocalDate): InvoiceStatus =
        if (status in InvoiceStatus.OPEN && dueDate.isBefore(today)) InvoiceStatus.OVERDUE else status
}

@Entity
@Table(
    name = "invoice_payments",
    indexes = [
        Index(name = "idx_invoice_payments_invoice", columnList = "invoice_id,paidAt"),
        Index(name = "idx_invoice_payments_workspace_created", columnList = "workspace_id,createdAt")
    ]
)
class InvoicePayment(
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    var id: UUID? = null,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    var workspace: Workspace,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "invoice_id", nullable = false)
    var invoice: Invoice,

    @Column(nullable = false, precision = 19, scale = 2)
    var amount: BigDecimal,

    @Column(nullable = false)
    var paidAt: LocalDate,

    @Column(length = 255)
    var reference: String? = null,

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "transaction_id")
    var transaction: Transaction? = null,

    /** True when this payment created the transaction, which is then removed with it. */
    @Column(nullable = false)
    var ownsTransaction: Boolean = false,

    var requestId: UUID? = null,

    @Column(nullable = false)
    var recordedBy: String,

    @Column(nullable = false)
    var createdAt: Instant = Instant.now()
) : Audited {
    override fun auditType() = AuditedType.PAYMENT
    override fun auditFields() = auditFields("amount", "paidAt", "reference")
    override fun auditLabel(nameOf: (Any?) -> String?) = nameOf(invoice).orEmpty()
}

@Entity
@Table(
    name = "invoice_reminders",
    indexes = [Index(name = "idx_invoice_reminders_invoice", columnList = "invoice_id,sentAt")]
)
class InvoiceReminder(
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    var id: UUID? = null,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    var workspace: Workspace,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "invoice_id", nullable = false)
    var invoice: Invoice,

    @Column(nullable = false, length = 32)
    var channel: String,

    @Column(length = 255)
    var recipient: String? = null,

    @Column(columnDefinition = "text")
    var message: String? = null,

    @Column(nullable = false)
    var sentBy: String,

    @Column(nullable = false)
    var sentAt: Instant = Instant.now()
)
