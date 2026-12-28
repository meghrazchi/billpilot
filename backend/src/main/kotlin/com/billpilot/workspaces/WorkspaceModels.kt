package com.billpilot.workspaces

import com.billpilot.shared.audit.Audited
import com.billpilot.shared.audit.AuditedType
import com.billpilot.shared.audit.auditFields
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
import java.time.Duration
import java.time.Instant
import java.util.UUID
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes

enum class WorkspaceRole {
    OWNER,
    ADMIN,
    MEMBER,
    VIEWER
}

enum class InvitationStatus {
    PENDING,
    ACCEPTED,
    REVOKED
}

@Entity
@Table(name = "workspaces")
class Workspace(
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    var id: UUID? = null,

    @Column(nullable = false)
    var name: String,

    @Column(nullable = false)
    var createdBySubject: String,

    @Column(nullable = false)
    var createdAt: Instant = Instant.now()
)

@Entity
@Table(
    name = "workspace_memberships",
    indexes = [
        Index(name = "idx_workspace_membership_subject", columnList = "userSubject"),
        Index(name = "idx_workspace_membership_workspace_subject", columnList = "workspace_id,userSubject", unique = true)
    ]
)
class WorkspaceMembership(
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    var id: UUID? = null,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    var workspace: Workspace,

    @Column(nullable = false)
    var userSubject: String,

    @Column(nullable = false)
    var email: String,

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "workspace_role")
    var role: WorkspaceRole,

    @Column(nullable = false)
    var createdAt: Instant = Instant.now()
) : Audited {
    override fun auditType() = AuditedType.MEMBER
    override fun auditFields() = auditFields("role")
    override fun auditLabel(nameOf: (Any?) -> String?) = email
}

@Entity
@Table(
    name = "workspace_invitations",
    indexes = [
        Index(name = "idx_workspace_invitation_workspace_email", columnList = "workspace_id,email")
    ]
)
class WorkspaceInvitation(
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    var id: UUID? = null,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    var workspace: Workspace,

    @Column(nullable = false)
    var email: String,

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "workspace_role")
    var role: WorkspaceRole,

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(nullable = false, columnDefinition = "invitation_status")
    var status: InvitationStatus = InvitationStatus.PENDING,

    @Column(nullable = false)
    var invitedBySubject: String,

    @Column(nullable = false)
    var createdAt: Instant = Instant.now(),

    @Column(nullable = false)
    var expiresAt: Instant = createdAt.plus(VALIDITY)
) : Audited {
    override fun auditType() = AuditedType.INVITATION
    override fun auditFields() = auditFields("role", "status")
    override fun auditLabel(nameOf: (Any?) -> String?) = email

    fun isExpired(now: Instant = Instant.now()): Boolean = !now.isBefore(expiresAt)

    companion object {
        val VALIDITY: Duration = Duration.ofDays(7)
    }
}
