package com.billpilot.workspaces

import com.fasterxml.jackson.annotation.JsonCreator
import com.fasterxml.jackson.annotation.JsonProperty
import jakarta.validation.constraints.Email
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.NotNull
import java.time.Instant
import java.util.UUID

data class CreateWorkspaceRequest @JsonCreator constructor(
    @JsonProperty("name") @field:NotBlank val name: String = ""
)

data class InviteMemberRequest @JsonCreator constructor(
    @JsonProperty("email") @field:Email val email: String = "",
    @JsonProperty("role") @field:NotNull val role: WorkspaceRole = WorkspaceRole.MEMBER
)

data class UpdateMemberRoleRequest @JsonCreator constructor(
    @JsonProperty("role") @field:NotNull val role: WorkspaceRole = WorkspaceRole.MEMBER
)

data class AcceptInvitationRequest @JsonCreator constructor(
    @JsonProperty("email") @field:Email val email: String? = null
)

data class WorkspaceSummaryResponse(
    val id: UUID,
    val name: String,
    val role: WorkspaceRole,
    val createdAt: Instant
)

data class WorkspaceMemberResponse(
    val id: UUID,
    val userSubject: String,
    val email: String,
    val role: WorkspaceRole,
    val createdAt: Instant
)

data class WorkspaceInvitationResponse(
    val id: UUID,
    val email: String,
    val role: WorkspaceRole,
    val status: InvitationStatus,
    val createdAt: Instant
)

data class InvitationPreviewResponse(
    val id: UUID,
    val workspaceId: UUID,
    val workspaceName: String,
    val email: String,
    val role: WorkspaceRole,
    val status: InvitationStatus,
    val createdAt: Instant
)

data class AcceptInvitationResponse(
    val workspace: WorkspaceSummaryResponse,
    val invitation: WorkspaceInvitationResponse
)

data class WorkspaceDetailResponse(
    val id: UUID,
    val name: String,
    val role: WorkspaceRole,
    val members: List<WorkspaceMemberResponse>,
    val invitations: List<WorkspaceInvitationResponse>
)
