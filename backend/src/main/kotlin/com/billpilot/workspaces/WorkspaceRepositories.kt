package com.billpilot.workspaces

import jakarta.persistence.LockModeType
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Lock
import org.springframework.data.jpa.repository.Query
import java.util.UUID

interface WorkspaceRepository : JpaRepository<Workspace, UUID> {
    /** Serialises membership changes, so two owners cannot remove each other at the same time. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select w from Workspace w where w.id = :id")
    fun lockById(id: UUID): Workspace?
}

interface WorkspaceMembershipRepository : JpaRepository<WorkspaceMembership, UUID> {
    fun findByUserSubjectOrderByCreatedAtAsc(userSubject: String): List<WorkspaceMembership>
    fun findByWorkspaceIdOrderByCreatedAtAsc(workspaceId: UUID): List<WorkspaceMembership>
    fun findByWorkspaceIdAndUserSubject(workspaceId: UUID, userSubject: String): WorkspaceMembership?
    fun existsByWorkspaceIdAndUserSubject(workspaceId: UUID, userSubject: String): Boolean
    fun countByWorkspaceIdAndRole(workspaceId: UUID, role: WorkspaceRole): Long
}

interface WorkspaceInvitationRepository : JpaRepository<WorkspaceInvitation, UUID> {
    fun findByWorkspaceIdOrderByCreatedAtDesc(workspaceId: UUID): List<WorkspaceInvitation>
    fun findByWorkspaceIdAndEmailIgnoreCaseAndStatus(
        workspaceId: UUID,
        email: String,
        status: InvitationStatus
    ): List<WorkspaceInvitation>

    @Query("select i.workspace.id from WorkspaceInvitation i where i.id = :id")
    fun findWorkspaceIdById(id: UUID): UUID?
}
