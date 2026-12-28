package com.billpilot.workspaces

import jakarta.validation.Valid
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PatchMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
@RequestMapping("/api/workspaces")
class WorkspaceController(private val workspaceService: WorkspaceService) {
    @GetMapping
    fun list(@AuthenticationPrincipal jwt: Jwt): List<WorkspaceSummaryResponse> =
        workspaceService.listWorkspaces(jwt)

    @PostMapping
    fun create(
        @AuthenticationPrincipal jwt: Jwt,
        @Valid @RequestBody request: CreateWorkspaceRequest
    ): WorkspaceSummaryResponse = workspaceService.createWorkspace(jwt, request)

    @GetMapping("/{workspaceId}")
    fun detail(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable workspaceId: UUID
    ): WorkspaceDetailResponse = workspaceService.getWorkspace(jwt, workspaceId)

    @PostMapping("/{workspaceId}/invitations")
    fun invite(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable workspaceId: UUID,
        @Valid @RequestBody request: InviteMemberRequest
    ): WorkspaceInvitationResponse = workspaceService.inviteMember(jwt, workspaceId, request)

    @PostMapping("/{workspaceId}/invitations/{invitationId}/revoke")
    fun revokeInvitation(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable workspaceId: UUID,
        @PathVariable invitationId: UUID
    ): WorkspaceInvitationResponse = workspaceService.revokeInvitation(jwt, workspaceId, invitationId)

    @GetMapping("/invitations/{invitationId}")
    fun invitation(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable invitationId: UUID
    ): InvitationPreviewResponse = workspaceService.getInvitation(jwt, invitationId)

    @PostMapping("/invitations/{invitationId}/accept")
    fun acceptInvitation(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable invitationId: UUID
    ): AcceptInvitationResponse = workspaceService.acceptInvitation(jwt, invitationId)

    @PatchMapping("/{workspaceId}/members/{membershipId}/role")
    fun updateRole(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable workspaceId: UUID,
        @PathVariable membershipId: UUID,
        @Valid @RequestBody request: UpdateMemberRoleRequest
    ): WorkspaceMemberResponse = workspaceService.updateMemberRole(jwt, workspaceId, membershipId, request)

    /** Removes someone, or lets the caller leave when it is their own membership. */
    @DeleteMapping("/{workspaceId}/members/{membershipId}")
    fun removeMember(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable workspaceId: UUID,
        @PathVariable membershipId: UUID
    ) = workspaceService.removeMember(jwt, workspaceId, membershipId)

    @PostMapping("/{workspaceId}/members/{membershipId}/transfer-ownership")
    fun transferOwnership(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable workspaceId: UUID,
        @PathVariable membershipId: UUID
    ): WorkspaceMemberResponse = workspaceService.transferOwnership(jwt, workspaceId, membershipId)
}
