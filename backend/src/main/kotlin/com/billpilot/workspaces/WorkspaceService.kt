package com.billpilot.workspaces

import com.billpilot.shared.email.EmailService
import com.billpilot.shared.security.emailClaim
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
    private val emailService: EmailService,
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
        requireAtLeast(jwt.subject, workspaceId, WorkspaceRole.ADMIN)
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

        return invitation.toPreview()
    }

    @Transactional
    fun acceptInvitation(jwt: Jwt, invitationId: UUID, request: AcceptInvitationRequest): AcceptInvitationResponse {
        val invitation = invitationRepository.findById(invitationId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found") }
        val email = requireInviteeEmail(jwt, invitation, request.email)

        if (invitation.status == InvitationStatus.REVOKED) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "This invitation has been revoked")
        }

        val workspaceId = invitation.workspace.id ?: throw IllegalStateException("Workspace ID is missing")
        val membership = membershipRepository.findByWorkspaceIdAndUserSubject(workspaceId, jwt.subject)
            ?: membershipRepository.save(
                WorkspaceMembership(
                    workspace = invitation.workspace,
                    userSubject = jwt.subject,
                    email = email,
                    role = invitation.role
                )
            )

        if (invitation.status == InvitationStatus.PENDING) {
            invitation.status = InvitationStatus.ACCEPTED
        }

        return AcceptInvitationResponse(
            workspace = membership.toSummary(),
            invitation = invitation.toResponse()
        )
    }

    @Transactional
    fun updateMemberRole(jwt: Jwt, workspaceId: UUID, membershipId: UUID, request: UpdateMemberRoleRequest): WorkspaceMemberResponse {
        requireAtLeast(jwt.subject, workspaceId, WorkspaceRole.ADMIN)
        val membership = membershipRepository.findById(membershipId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Member not found") }

        if (membership.workspace.id != workspaceId) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Member not found")
        }

        if (membership.userSubject == jwt.subject && request.role != WorkspaceRole.OWNER) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Owners cannot demote themselves")
        }

        membership.role = request.role
        return membership.toResponse()
    }

    private fun requireMembership(subject: String, workspaceId: UUID): WorkspaceMembership =
        membershipRepository.findByWorkspaceIdAndUserSubject(workspaceId, subject)
            ?: throw ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this workspace")

    private fun requireAtLeast(subject: String, workspaceId: UUID, role: WorkspaceRole): WorkspaceMembership {
        val membership = requireMembership(subject, workspaceId)
        if (membership.role.rank < role.rank) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Your workspace role does not allow this action")
        }
        return membership
    }

    private fun Jwt.email(): String =
        emailClaim() ?: "$subject@unknown.local"

    private fun requiredEmail(jwt: Jwt, fallbackEmail: String?): String =
        jwt.emailClaim() ?: fallbackEmail?.trim()?.lowercase()?.takeIf { it.isNotBlank() }
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Your Auth0 profile does not include an email address")

    private fun requireInviteeEmail(jwt: Jwt, invitation: WorkspaceInvitation, fallbackEmail: String? = null): String {
        val email = requiredEmail(jwt, fallbackEmail)
        if (email != invitation.email.lowercase()) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "This invitation was sent to a different email address")
        }
        return email
    }

    private val WorkspaceRole.rank: Int
        get() = when (this) {
            WorkspaceRole.OWNER -> 4
            WorkspaceRole.ADMIN -> 3
            WorkspaceRole.MEMBER -> 2
            WorkspaceRole.VIEWER -> 1
        }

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
            createdAt = createdAt
        )

    private fun WorkspaceInvitation.toPreview(): InvitationPreviewResponse =
        InvitationPreviewResponse(
            id = id ?: throw IllegalStateException("Invitation ID is missing"),
            workspaceId = workspace.id ?: throw IllegalStateException("Workspace ID is missing"),
            workspaceName = workspace.name,
            email = email,
            role = role,
            status = status,
            createdAt = createdAt
        )
}
