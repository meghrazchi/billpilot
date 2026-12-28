package com.billpilot.accounts

import com.billpilot.shared.audit.Audited
import com.billpilot.shared.audit.AuditedType
import com.billpilot.shared.audit.auditFields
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
import java.util.UUID
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes

enum class AccountType {
    BANK_ACCOUNT,
    CASH_WALLET,
    CREDIT_CARD,
    SAVINGS_ACCOUNT
}

enum class AccountEntryType {
    OPENING_BALANCE,
    TRANSFER_DEBIT,
    TRANSFER_CREDIT,
    ADJUSTMENT
}

@Entity
@Table(
    name = "accounts",
    indexes = [
        Index(name = "idx_accounts_workspace", columnList = "workspace_id"),
        Index(name = "idx_accounts_workspace_archived", columnList = "workspace_id,isArchived")
    ]
)
class Account(
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    var id: UUID? = null,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    var workspace: Workspace,

    @Column(nullable = false)
    var name: String,

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "account_type")
    var type: AccountType,

    @Column(nullable = false, length = 3)
    var currency: String,

    @Column(nullable = false, precision = 19, scale = 2)
    var openingBalance: BigDecimal,

    @Column(nullable = false, precision = 19, scale = 2)
    var currentBalance: BigDecimal,

    @Column(precision = 19, scale = 2)
    var creditLimit: BigDecimal? = null,

    @Column(nullable = false)
    var isArchived: Boolean = false,

    @Column(nullable = false)
    var createdAt: Instant = Instant.now(),

    @Column(nullable = false)
    var updatedAt: Instant = Instant.now(),

    @Version
    @Column(nullable = false)
    var version: Long = 0
) : Audited {
    override fun auditType() = AuditedType.ACCOUNT
    override fun auditFields() = auditFields("name", "type", "currency", "openingBalance", "creditLimit", "isArchived")
    override fun auditLabel(nameOf: (Any?) -> String?) = name
}

@Entity
@Table(
    name = "account_entries",
    indexes = [
        Index(name = "idx_account_entries_account_created", columnList = "account_id,createdAt"),
        Index(name = "idx_account_entries_transfer_group", columnList = "transferGroupId")
    ]
)
class AccountEntry(
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    var id: UUID? = null,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    var workspace: Workspace,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "account_id", nullable = false)
    var account: Account,

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "account_entry_type")
    var type: AccountEntryType,

    @Column(nullable = false, precision = 19, scale = 2)
    var amount: BigDecimal,

    @Column(nullable = false, precision = 19, scale = 2)
    var balanceAfter: BigDecimal,

    @Column(length = 500)
    var description: String? = null,

    var transferGroupId: UUID? = null,

    var transactionId: UUID? = null,

    @Column(nullable = false)
    var createdAt: Instant = Instant.now()
)
