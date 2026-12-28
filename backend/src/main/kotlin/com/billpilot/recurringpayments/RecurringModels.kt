package com.billpilot.recurringpayments

import com.billpilot.shared.audit.AuditField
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
import java.time.Instant
import java.time.LocalDate
import java.util.UUID
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes

enum class RecurringTargetType {
    TRANSACTION,
    INVOICE
}

enum class RecurringFrequency {
    WEEKLY,
    MONTHLY,
    YEARLY
}

enum class RecurringRunStatus {
    SUCCESS,
    SKIPPED,
    FAILED
}

@Entity
@Table(
    name = "recurring_rules",
    indexes = [
        Index(name = "idx_recurring_rules_workspace", columnList = "workspace_id"),
        Index(name = "idx_recurring_rules_due", columnList = "isPaused,nextRunAt")
    ]
)
class RecurringRule(
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    var id: UUID? = null,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    var workspace: Workspace,

    @Column(nullable = false, length = 160)
    var name: String,

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "recurring_target_type")
    var targetType: RecurringTargetType,

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "recurring_frequency")
    var frequency: RecurringFrequency,

    @Column(nullable = false)
    var startDate: LocalDate,

    var endDate: LocalDate? = null,

    @Column(nullable = false)
    var nextRunAt: LocalDate,

    @Column(nullable = false)
    var isPaused: Boolean = false,

    @Column(nullable = false, columnDefinition = "text")
    var templateData: String,

    @Column(columnDefinition = "text")
    var lastError: String? = null,

    /** Set after a failure so that the scheduler waits before trying again. */
    var nextAttemptAt: Instant? = null,

    @Column(nullable = false)
    var createdBy: String,

    @Column(nullable = false)
    var createdAt: Instant = Instant.now(),

    @Column(nullable = false)
    var updatedAt: Instant = Instant.now()
) : Audited {
    override fun auditType() = AuditedType.RECURRING_RULE
    override fun auditFields() = auditFields("name", "frequency", "endDate", "isPaused") +
        AuditField("templateData", "amount") { template -> AMOUNT.find(template.toString())?.groupValues?.get(1)?.toBigDecimalOrNull() }
    override fun auditLabel(nameOf: (Any?) -> String?) = name

    private companion object {
        val AMOUNT = Regex("\"amount\"\\s*:\\s*\"?([0-9.]+)")
    }
}

@Entity
@Table(
    name = "recurring_rule_runs",
    indexes = [
        Index(name = "idx_recurring_rule_runs_rule", columnList = "recurring_rule_id,runAt")
    ]
)
class RecurringRuleRun(
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    var id: UUID? = null,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    var workspace: Workspace,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "recurring_rule_id", nullable = false)
    var recurringRule: RecurringRule,

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "recurring_run_status")
    var status: RecurringRunStatus,

    var targetId: UUID? = null,

    var scheduledFor: LocalDate? = null,

    @Column(columnDefinition = "text")
    var message: String? = null,

    @Column(nullable = false)
    var runAt: Instant = Instant.now()
)
