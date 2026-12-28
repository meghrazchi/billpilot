package com.billpilot.workspaces

import com.billpilot.support.IntegrationTest
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.http.HttpMethod
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.Executors

class MembershipTest : IntegrationTest() {
    private lateinit var owner: User
    private lateinit var workspace: UUID
    private lateinit var ownerId: UUID

    @BeforeEach
    fun setUp() {
        owner = newUser("owner")
        workspace = createWorkspace(owner)
        ownerId = membershipRepository.findByWorkspaceIdAndUserSubject(workspace, owner.subject)!!.id!!
    }

    private fun join(name: String, role: WorkspaceRole): Pair<User, UUID> =
        newUser(name).let { it to addMember(workspace, it, role) }

    private fun remove(actor: User, member: UUID) =
        call(HttpMethod.DELETE, "/api/workspaces/$workspace/members/$member", actor)

    private fun transfer(actor: User, member: UUID) =
        call(HttpMethod.POST, "/api/workspaces/$workspace/members/$member/transfer-ownership", actor)

    private fun role(member: UUID) = membershipRepository.findById(member).map { it.role }.orElse(null)

    @Test
    fun `a removed member loses access with the next request`() {
        val (admin) = join("admin", WorkspaceRole.ADMIN)
        val (member, memberId) = join("member", WorkspaceRole.MEMBER)
        call(HttpMethod.GET, "/api/accounts", member, workspace).andExpect(status().isOk)

        remove(admin, memberId).andExpect(status().isOk)
        call(HttpMethod.GET, "/api/accounts", member, workspace).andExpect(status().isForbidden)
        assertThat(call(HttpMethod.GET, "/api/workspaces", member).json()).isEmpty()
    }

    @Test
    fun `an open invitation does not let a removed member back in`() {
        val (member, memberId) = join("member", WorkspaceRole.MEMBER)
        val invitation = call(
            HttpMethod.POST, "/api/workspaces/$workspace/invitations", owner,
            body = mapOf("email" to member.email.uppercase(), "role" to "MEMBER")
        ).json().uuid()

        remove(owner, memberId).andExpect(status().isOk)
        call(HttpMethod.POST, "/api/workspaces/invitations/$invitation/accept", member).andExpect(status().isConflict)
    }

    @Test
    fun `everyone can leave, but only admins remove others and only owners remove owners`() {
        val (admin) = join("admin", WorkspaceRole.ADMIN)
        val (member, memberId) = join("member", WorkspaceRole.MEMBER)
        val (viewer, viewerId) = join("viewer", WorkspaceRole.VIEWER)

        remove(member, viewerId).andExpect(status().isForbidden)
        remove(viewer, viewerId).andExpect(status().isOk)
        remove(admin, ownerId).andExpect(status().isForbidden)
        assertThat(role(ownerId)).isEqualTo(WorkspaceRole.OWNER)
        assertThat(role(memberId)).isEqualTo(WorkspaceRole.MEMBER)
    }

    @Test
    fun `the last owner can only leave after handing over`() {
        val (member, memberId) = join("member", WorkspaceRole.MEMBER)
        remove(owner, ownerId).andExpect(status().isConflict)
        transfer(member, memberId).andExpect(status().isForbidden)
        transfer(owner, ownerId).andExpect(status().isBadRequest)

        transfer(owner, memberId).andExpect(status().isOk)
        assertThat(role(memberId)).isEqualTo(WorkspaceRole.OWNER)
        assertThat(role(ownerId)).isEqualTo(WorkspaceRole.ADMIN)
        remove(owner, ownerId).andExpect(status().isOk)
    }

    @Test
    fun `a member of another workspace cannot be reached through this one`() {
        val other = newUser("other")
        val otherWorkspace = createWorkspace(other)
        val otherId = membershipRepository.findByWorkspaceIdAndUserSubject(otherWorkspace, other.subject)!!.id!!

        remove(owner, otherId).andExpect(status().isNotFound)
        transfer(owner, otherId).andExpect(status().isNotFound)
        assertThat(role(otherId)).isEqualTo(WorkspaceRole.OWNER)
    }

    @Test
    fun `two owners who leave at the same moment do not leave the workspace without one`() {
        val (second, secondId) = join("second", WorkspaceRole.OWNER)
        val pool = Executors.newFixedThreadPool(2)
        val statuses = try {
            pool.invokeAll(
                listOf(owner to ownerId, second to secondId).map { (user, id) ->
                    Callable { remove(user, id).andReturn().response.status }
                }
            ).map { it.get() }
        } finally {
            pool.shutdown()
        }

        assertThat(statuses).containsExactlyInAnyOrder(200, 409)
        assertThat(membershipRepository.countByWorkspaceIdAndRole(workspace, WorkspaceRole.OWNER)).isEqualTo(1)
    }
}
