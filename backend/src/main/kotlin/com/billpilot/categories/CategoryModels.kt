package com.billpilot.categories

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
import java.util.UUID
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes

enum class CategoryType {
    INCOME,
    EXPENSE
}

@Entity
@Table(
    name = "categories",
    indexes = [
        Index(name = "idx_categories_workspace", columnList = "workspace_id"),
        Index(name = "idx_categories_workspace_type_archived", columnList = "workspace_id,type,isArchived")
    ]
)
class Category(
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    var id: UUID? = null,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    var workspace: Workspace,

    @Column(nullable = false, length = 120)
    var name: String,

    @Column(length = 240)
    var description: String? = null,

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "category_type")
    var type: CategoryType,

    @Column(nullable = false, length = 64)
    var icon: String,

    @Column(nullable = false, length = 16)
    var color: String,

    @Column(nullable = false)
    var isDefault: Boolean = false,

    @Column(nullable = false)
    var isArchived: Boolean = false,

    @Column(nullable = false)
    var createdAt: Instant = Instant.now(),

    @Column(nullable = false)
    var updatedAt: Instant = createdAt
) : Audited {
    override fun auditType() = AuditedType.CATEGORY
    override fun auditFields() = auditFields("name", "description", "type", "isArchived")
    override fun auditLabel(nameOf: (Any?) -> String?) = name

    /** The starting set of a new workspace is nobody's decision. */
    override fun isAudited() = !isDefault || updatedAt != createdAt
}
