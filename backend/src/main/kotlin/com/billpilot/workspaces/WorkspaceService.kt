package com.billpilot.workspaces

import com.billpilot.categories.CategoryDefaultsService
import com.billpilot.shared.email.EmailService
import com.billpilot.shared.security.emailClaim
import com.billpilot.shared.security.verifiedEmail
import com.billpilot.shared.tenancy.WorkspaceAccessService
import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpStatus
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

@Service
class WorkspaceService(
    private val workspaceRepository: WorkspaceRepository,
    private val membershipRepository: WorkspaceMembershipRepository,
    private val invitationRepository: WorkspaceInvitationRepository,
    private val categoryDefaultsService: CategoryDefaultsService,
    private val emailService: EmailService,
    private val workspaceAccessService: WorkspaceAccessService,
    @Value("\${app.frontend-base-url}") private val frontendBaseUrl: String
) {
    @Transactional(readOnly = true)
    fun listWorkspaces(jwt: Jwt): List<WorkspaceSummaryResponse> =
        membershipRepository.findByUserSubjectOrderByCreatedAtAsc(jwt.subject)
            .map { it.toSummary() }

    @Transactional
    fun createWorkspace(jwt: Jwt, request: CreateWorkspaceRequest): WorkspaceSummaryResponse {
        val name = request.name.trim()
        if (name.isBlank()) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Workspace name is required")
        }

        val workspace = workspaceRepository.save(
            Workspace(
                name = name,
                createdBySubject = jwt.subject
            )
        )
        categoryDefaultsService.seedDefaults(workspace)
        val membership = membershipRepository.save(
            WorkspaceMembership(
                workspace = workspace,
                userSubject = jwt.subject,
                email = jwt.email(),
                role = WorkspaceRole.OWNER
            )
        )

        return membership.toSummary()
    }

    @Transactional(readOnly = true)
    fun getWorkspace(jwt: Jwt, workspaceId: UUID): WorkspaceDetailResponse {
        val membership = requireMembership(jwt.subject, workspaceId)
        val members = membershipRepository.findByWorkspaceIdOrderByCreatedAtAsc(workspaceId)
            .map { it.toResponse() }
        val invitations = invitationRepository.findByWorkspaceIdOrderByCreatedAtDesc(workspaceId)
            .filter { it.status == InvitationStatus.PENDING }
            .map { it.toResponse() }

        return WorkspaceDetailResponse(
            id = workspaceId,
            name = membership.workspace.name,
            role = membership.role,
            members = members,
            invitations = invitations
        )
    }

    @Transactional
    fun inviteMember(jwt: Jwt, workspaceId: UUID, request: InviteMemberRequest): WorkspaceInvitationResponse {
        val inviter = requireAtLeast(jwt.subject, workspaceId, WorkspaceRole.ADMIN)
        if (request.role == WorkspaceRole.OWNER) {
            requireOwner(inviter)
        }
        val workspace = workspaceRepository.findById(workspaceId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found") }

        val invitation = invitationRepository.save(
            WorkspaceInvitation(
                workspace = workspace,
                email = request.email.trim().lowercase(),
                role = request.role,
                invitedBySubject = jwt.subject
            )
        )
        emailService.sendWorkspaceInvitation(
            to = invitation.email,
            workspaceName = workspace.name,
            invitedByEmail = jwt.email(),
            role = invitation.role.name,
            invitationUrl = "${frontendBaseUrl.trimEnd('/')}/invitations/${invitation.id}"
        )

        return invitation.toResponse()
    }

    @Transactional
    fun revokeInvitation(jwt: Jwt, workspaceId: UUID, invitationId: UUID): WorkspaceInvitationResponse {
        workspaceRepository.lockById(workspaceId)
        requireAtLeast(jwt.subject, workspaceId, WorkspaceRole.ADMIN)
        val invitation = invitationRepository.findById(invitationId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found") }
        if (invitation.workspace.id != workspaceId) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found")
        }
        if (invitation.status != InvitationStatus.PENDING) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Only pending invitations can be revoked")
        }

        invitation.status = InvitationStatus.REVOKED
        return invitation.toResponse()
    }

    @Transactional(readOnly = true)
    fun getInvitation(jwt: Jwt, invitationId: UUID): InvitationPreviewResponse {
        val invitation = invitationRepository.findById(invitationId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found") }

        // Anyone holding the link can open the preview, so the address is only shown to its owner.
        val isInvitee = jwt.verifiedEmail() == invitation.email.lowercase()
        return invitation.toPreview(email = if (isInvitee) invitation.email else invitation.email.masked())
    }

    @Transactional
    fun acceptInvitation(jwt: Jwt, invitationId: UUID): AcceptInvitationResponse {
        // Locked before the invitation is read, so it cannot be withdrawn or used in the meantime.
        invitationRepository.findWorkspaceIdById(invitationId)?.let { workspaceRepository.lockById(it) }
        val invitation = invitationRepository.findById(invitationId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found") }
        val email = jwt.verifiedEmail()
            ?: throw ResponseStatusException(HttpStatus.FORBIDDEN, "Verify your email address, then sign in again to accept this invitation")
        if (email != invitation.email.lowercase()) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "This invitation was sent to a different email address")
        }

        val workspaceId = invitation.workspace.id ?: throw IllegalStateException("Workspace ID is missing")
        val existing = membershipRepository.findByWorkspaceIdAndUserSubject(workspaceId, jwt.subject)
        val membership = when {
            invitation.status == InvitationStatus.REVOKED ->
                throw ResponseStatusException(HttpStatus.CONFLICT, "This invitation has been revoked")
            existing != null -> existing
            invitation.status == InvitationStatus.ACCEPTED ->
                throw ResponseStatusException(HttpStatus.CONFLICT, "This invitation has already been used")
            invitation.isExpired() ->
                throw ResponseStatusException(HttpStatus.GONE, "This invitation has expired. Ask for a new one.")
            else -> membershipRepository.save(
                WorkspaceMembership(
                    workspace = invitation.workspace,
                    userSubject = jwt.subject,
                    email = email,
                    role = invitation.role
                )
            )
        }
        invitation.status = InvitationStatus.ACCEPTED

        return AcceptInvitationResponse(
            workspace = membership.toSummary(),
            invitation = invitation.toResponse()
        )
    }

    @Transactional
    fun updateMemberRole(jwt: Jwt, workspaceId: UUID, membershipId: UUID, request: UpdateMemberRoleRequest): WorkspaceMemberResponse {
        workspaceRepository.lockById(workspaceId)
        val actor = requireAtLeast(jwt.subject, workspaceId, WorkspaceRole.ADMIN)
        val membership = requireMember(workspaceId, membershipId)

        if (membership.role == WorkspaceRole.OWNER || request.role == WorkspaceRole.OWNER) {
            requireOwner(actor)
        }
        if (request.role != WorkspaceRole.OWNER) requireAnotherOwner(membership)

        membership.role = request.role
        return membership.toResponse()
    }

    @Transactional
    fun removeMember(jwt: Jwt, workspaceId: UUID, membershipId: UUID) {
        workspaceRepository.lockById(workspaceId)
        val actor = requireMembership(jwt.subject, workspaceId)
        val leaves = actor.id == membershipId
        if (!leaves) requireAtLeast(jwt.subject, workspaceId, WorkspaceRole.ADMIN)
        val membership = if (leaves) actor else requireMember(workspaceId, membershipId)
        if (!leaves && membership.role == WorkspaceRole.OWNER) requireOwner(actor)
        requireAnotherOwner(membership)

        // Otherwise an invitation that is still open would let the person straight back in.
        invitationRepository
            .findByWorkspaceIdAndEmailIgnoreCaseAndStatus(workspaceId, membership.email, InvitationStatus.PENDING)
            .forEach { it.status = InvitationStatus.REVOKED }
        membershipRepository.delete(membership)
    }

    /** Makes another member the owner and the caller an admin, in one step. */
    @Transactional
    fun transferOwnership(jwt: Jwt, workspaceId: UUID, membershipId: UUID): WorkspaceMemberResponse {
        workspaceRepository.lockById(workspaceId)
        val actor = requireMembership(jwt.subject, workspaceId)
        requireOwner(actor)
        if (actor.id == membershipId) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose another member as the new owner")
        }
        val membership = requireMember(workspaceId, membershipId)
        membership.role = WorkspaceRole.OWNER
        actor.role = WorkspaceRole.ADMIN
        return membership.toResponse()
    }

    private fun requireMember(workspaceId: UUID, membershipId: UUID): WorkspaceMembership =
        membershipRepository.findById(membershipId)
            .filter { it.workspace.id == workspaceId }
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Member not found") }

    /** Call this before the given member stops being an owner. */
    private fun requireAnotherOwner(membership: WorkspaceMembership) {
        val workspaceId = membership.workspace.id ?: throw IllegalStateException("Workspace ID is missing")
        if (membership.role == WorkspaceRole.OWNER &&
            membershipRepository.countByWorkspaceIdAndRole(workspaceId, WorkspaceRole.OWNER) <= 1
        ) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "A workspace must have at least one owner")
        }
    }

    private fun requireOwner(actor: WorkspaceMembership) {
        if (actor.role != WorkspaceRole.OWNER) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Only an owner can grant or remove the owner role")
        }
    }

    private fun requireMembership(subject: String, workspaceId: UUID): WorkspaceMembership =
        workspaceAccessService.requireMembership(workspaceId, subject)

    private fun requireAtLeast(subject: String, workspaceId: UUID, role: WorkspaceRole): WorkspaceMembership {
        return workspaceAccessService.requireAtLeast(workspaceId, subject, role)
    }

    private fun Jwt.email(): String =
        emailClaim() ?: "$subject@unknown.local"

    private fun String.masked(): String = "${take(1)}***@${substringAfter('@')}"

    private fun WorkspaceMembership.toSummary(): WorkspaceSummaryResponse =
        WorkspaceSummaryResponse(
            id = workspace.id ?: throw IllegalStateException("Workspace ID is missing"),
            name = workspace.name,
            role = role,
            createdAt = workspace.createdAt
        )

    private fun WorkspaceMembership.toResponse(): WorkspaceMemberResponse =
        WorkspaceMemberResponse(
            id = id ?: throw IllegalStateException("Membership ID is missing"),
            userSubject = userSubject,
            email = email,
            role = role,
            createdAt = createdAt
        )

    private fun WorkspaceInvitation.toResponse(): WorkspaceInvitationResponse =
        WorkspaceInvitationResponse(
            id = id ?: throw IllegalStateException("Invitation ID is missing"),
            email = email,
            role = role,
            status = status,
            createdAt = createdAt,
            expiresAt = expiresAt,
            expired = isExpired()
        )

    private fun WorkspaceInvitation.toPreview(email: String): InvitationPreviewResponse =
        InvitationPreviewResponse(
            id = id ?: throw IllegalStateException("Invitation ID is missing"),
            workspaceId = workspace.id ?: throw IllegalStateException("Workspace ID is missing"),
            workspaceName = workspace.name,
            email = email,
            role = role,
            status = status,
            createdAt = createdAt,
            expiresAt = expiresAt,
            expired = isExpired()
        )
}
