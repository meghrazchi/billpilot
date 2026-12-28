package com.billpilot.budgets

import com.billpilot.categories.Category
import com.billpilot.shared.audit.Audited
import com.billpilot.shared.audit.AuditedType
import com.billpilot.shared.audit.auditFields
import com.billpilot.workspaces.Workspace
import jakarta.persistence.Column
import jakarta.persistence.Entity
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
import java.util.UUID

@Entity
@Table(
    name = "budgets",
    indexes = [
        Index(name = "idx_budgets_workspace_month", columnList = "workspace_id,year,month")
    ]
)
class Budget(
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    var id: UUID? = null,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    var workspace: Workspace,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    var category: Category,

    @Column(nullable = false)
    var month: Int,

    @Column(nullable = false)
    var year: Int,

    @Column(nullable = false, precision = 19, scale = 2)
    var plannedAmount: BigDecimal,

    @Column(nullable = false)
    var alertThresholdPercent: Int,

    @Column(nullable = false)
    var createdAt: Instant = Instant.now(),

    @Column(nullable = false)
    var updatedAt: Instant = Instant.now()
) : Audited {
    override fun auditType() = AuditedType.BUDGET
    override fun auditFields() = auditFields("plannedAmount", "alertThresholdPercent")
    override fun auditLabel(nameOf: (Any?) -> String?) = "${nameOf(category)} ${month.toString().padStart(2, '0')}/$year"
}
