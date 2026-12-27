package com.billpilot.workspaces

import com.billpilot.support.IntegrationTest
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.HttpMethod
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.time.Instant
import java.util.UUID

class WorkspaceAccessTest : IntegrationTest() {
    @Autowired lateinit var invitationRepository: WorkspaceInvitationRepository

    private lateinit var owner: User
    private lateinit var admin: User
    private lateinit var workspace: UUID
    private lateinit var ownerMembership: UUID
    private lateinit var adminMembership: UUID

    @BeforeEach
    fun setUp() {
        owner = newUser("owner")
        admin = newUser("admin")
        workspace = createWorkspace(owner)
        ownerMembership = membershipRepository.findByWorkspaceIdAndUserSubject(workspace, owner.subject)!!.id!!
        adminMembership = addMember(workspace, admin, WorkspaceRole.ADMIN)
    }

    private fun setRole(actor: User, membership: UUID, role: WorkspaceRole) =
        call(HttpMethod.PATCH, "/api/workspaces/$workspace/members/$membership/role", actor, body = mapOf("role" to role))

    private fun invite(actor: User, email: String, role: WorkspaceRole = WorkspaceRole.MEMBER) =
        call(HttpMethod.POST, "/api/workspaces/$workspace/invitations", actor, body = mapOf("email" to email, "role" to role))

    private fun accept(user: User, invitation: UUID, body: Any? = null) =
        call(HttpMethod.POST, "/api/workspaces/invitations/$invitation/accept", user, body = body)

    @Test
    fun `an admin cannot take over the owner role`() {
        setRole(admin, adminMembership, WorkspaceRole.OWNER).andExpect(status().isForbidden)
        setRole(admin, ownerMembership, WorkspaceRole.VIEWER).andExpect(status().isForbidden)
        invite(admin, "new-owner@example.com", WorkspaceRole.OWNER).andExpect(status().isForbidden)
        invite(owner, "new-owner@example.com", WorkspaceRole.OWNER).andExpect(status().isOk)
    }

    @Test
    fun `a workspace always keeps an owner`() {
        setRole(owner, ownerMembership, WorkspaceRole.ADMIN).andExpect(status().isConflict)
        setRole(owner, adminMembership, WorkspaceRole.OWNER).andExpect(status().isOk)
        setRole(owner, ownerMembership, WorkspaceRole.ADMIN).andExpect(status().isOk)
    }

    @Test
    fun `only the verified owner of the invited address can accept`() {
        val invitee = newUser("invitee")
        val invitation = invite(owner, invitee.email).json().uuid()
        val stranger = newUser("stranger")

        accept(stranger, invitation, mapOf("email" to invitee.email)).andExpect(status().isForbidden)
        accept(invitee.copy(emailVerified = null), invitation).andExpect(status().isForbidden)
        accept(invitee.copy(emailVerified = false), invitation).andExpect(status().isForbidden)
        assertThat(membershipRepository.findByWorkspaceIdAndUserSubject(workspace, stranger.subject)).isNull()

        accept(invitee, invitation).andExpect(status().isOk)
        val reuse = User("auth0|second-account", invitee.email)
        accept(reuse, invitation).andExpect(status().isConflict)
    }

    @Test
    fun `the preview hides the invited address from other people`() {
        val invitee = newUser("invitee")
        val invitation = invite(owner, invitee.email).json().uuid()
        val path = "/api/workspaces/invitations/$invitation"

        call(HttpMethod.GET, path, newUser("stranger")).andExpect(jsonPath("$.email").value("i***@example.com"))
        call(HttpMethod.GET, path, invitee).andExpect(jsonPath("$.email").value(invitee.email))
    }

    @Test
    fun `an expired invitation cannot be accepted`() {
        val invitee = newUser("invitee")
        val invitation = invite(owner, invitee.email).json().uuid()
        invitationRepository.save(
            invitationRepository.findById(invitation).orElseThrow().apply { expiresAt = Instant.now().minusSeconds(1) }
        )

        accept(invitee, invitation).andExpect(status().isGone)
    }
}
