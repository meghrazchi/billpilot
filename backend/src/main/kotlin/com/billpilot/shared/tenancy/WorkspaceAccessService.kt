package com.billpilot.shared.tenancy

import com.billpilot.workspaces.WorkspaceMembership
import com.billpilot.workspaces.WorkspaceMembershipRepository
import com.billpilot.workspaces.WorkspaceRole
import org.springframework.http.HttpStatus
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

@Service
class WorkspaceAccessService(
    private val membershipRepository: WorkspaceMembershipRepository
) {
    fun requireMembership(jwt: Jwt, workspaceId: UUID): WorkspaceMembership =
        requireMembership(workspaceId, jwt.subject)

    fun requireMembership(workspaceId: UUID, userSubject: String): WorkspaceMembership =
        membershipRepository.findByWorkspaceIdAndUserSubject(workspaceId, userSubject)
            ?: throw ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this workspace")

    fun requireAtLeast(jwt: Jwt, workspaceId: UUID, role: WorkspaceRole): WorkspaceMembership =
        requireAtLeast(workspaceId, jwt.subject, role)

    fun requireAtLeast(workspaceId: UUID, userSubject: String, role: WorkspaceRole): WorkspaceMembership {
        val membership = requireMembership(workspaceId, userSubject)
        if (membership.role.rank < role.rank) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Your workspace role does not allow this action")
        }
        return membership
    }

    private val WorkspaceRole.rank: Int
        get() = when (this) {
            WorkspaceRole.OWNER -> 4
            WorkspaceRole.ADMIN -> 3
            WorkspaceRole.MEMBER -> 2
            WorkspaceRole.VIEWER -> 1
        }
}
