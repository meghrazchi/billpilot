package com.billpilot.transactions

import com.billpilot.accounts.Account
import com.billpilot.categories.Category
import com.billpilot.shared.audit.Audited
import com.billpilot.shared.audit.AuditedType
import com.billpilot.shared.audit.auditFields
import com.billpilot.workspaces.Workspace
import jakarta.persistence.CollectionTable
import jakarta.persistence.Column
import jakarta.persistence.ElementCollection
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
import java.math.BigDecimal
import java.time.Instant
import java.time.LocalDate
import java.util.UUID
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes

enum class TransactionType {
    INCOME,
    EXPENSE,
    TRANSFER
}

@Entity
@Table(
    name = "transactions",
    indexes = [
        Index(name = "idx_transactions_workspace_date", columnList = "workspace_id,transactionDate"),
        Index(name = "idx_transactions_workspace_account", columnList = "workspace_id,account_id"),
        Index(name = "idx_transactions_workspace_category", columnList = "workspace_id,category_id"),
        Index(name = "idx_transactions_workspace_type", columnList = "workspace_id,type")
    ]
)
class Transaction(
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    var id: UUID? = null,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    var workspace: Workspace,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "account_id", nullable = false)
    var account: Account,

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "destination_account_id")
    var destinationAccount: Account? = null,

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "transaction_type")
    var type: TransactionType,

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id")
    var category: Category? = null,

    @Column(nullable = false, precision = 19, scale = 2)
    var amount: BigDecimal,

    @Column(nullable = false, length = 3)
    var currency: String,

    @Column(name = "transaction_date", nullable = false)
    var date: LocalDate,

    @Column(length = 500)
    var description: String? = null,

    @Column(columnDefinition = "text")
    var notes: String? = null,

    @Column(length = 1000)
    var attachmentUrl: String? = null,

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "prior_attachment_urls", nullable = false, columnDefinition = "jsonb")
    var priorAttachmentUrls: MutableList<String> = mutableListOf(),

    @Column(nullable = false)
    var createdBy: String,

    @Column(nullable = false)
    var createdAt: Instant = Instant.now(),

    @Column(nullable = false)
    var updatedAt: Instant = Instant.now(),

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "transaction_tags", joinColumns = [JoinColumn(name = "transaction_id")])
    @Column(name = "tag", nullable = false, length = 64)
    var tags: MutableSet<String> = mutableSetOf()
) : Audited {
    override fun auditType() = AuditedType.TRANSACTION
    override fun auditFields() = auditFields(
        "type", "amount", "currency", "date", "account", "destinationAccount", "category", "description", "notes"
    )
    override fun auditLabel(nameOf: (Any?) -> String?) = description ?: nameOf(category) ?: type.name
}
