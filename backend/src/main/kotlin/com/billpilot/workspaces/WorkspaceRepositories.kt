package com.billpilot.workspaces

import org.springframework.data.jpa.repository.JpaRepository
import java.util.UUID

interface WorkspaceRepository : JpaRepository<Workspace, UUID>

interface WorkspaceMembershipRepository : JpaRepository<WorkspaceMembership, UUID> {
    fun findByUserSubjectOrderByCreatedAtAsc(userSubject: String): List<WorkspaceMembership>
    fun findByWorkspaceIdOrderByCreatedAtAsc(workspaceId: UUID): List<WorkspaceMembership>
    fun findByWorkspaceIdAndUserSubject(workspaceId: UUID, userSubject: String): WorkspaceMembership?
    fun existsByWorkspaceIdAndUserSubject(workspaceId: UUID, userSubject: String): Boolean
}

interface WorkspaceInvitationRepository : JpaRepository<WorkspaceInvitation, UUID> {
    fun findByWorkspaceIdOrderByCreatedAtDesc(workspaceId: UUID): List<WorkspaceInvitation>
}
