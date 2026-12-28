package com.billpilot.shared

import com.billpilot.support.IntegrationTest
import com.billpilot.workspaces.WorkspaceRole
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.HttpMethod
import org.springframework.http.MediaType
import org.springframework.mock.web.MockMultipartFile
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping
import java.util.UUID

/** Finds the endpoints by itself, so a new one is checked as soon as it exists. */
class EndpointAccessTest : IntegrationTest() {
    @Autowired lateinit var requestMappingHandlerMapping: RequestMappingHandlerMapping

    private val adminOnly = setOf("/api/workspaces/{workspaceId}/history")
    /** These only touch what belongs to the caller, so viewers may use them too. */
    private val personal = setOf("/api/notifications/read-all", "/api/notifications/{notificationId}/read")

    private data class Endpoint(val method: HttpMethod, val path: String) {
        override fun toString() = "$method $path"
    }

    private fun workspaceEndpoints(): List<Endpoint> =
        requestMappingHandlerMapping.handlerMethods.flatMap { (mapping, handler) ->
            val usesHeader = handler.methodParameters.any {
                it.getParameterAnnotation(RequestHeader::class.java)?.value == "X-Workspace-Id"
            }
            mapping.pathPatternsCondition!!.patternValues
                .filter { usesHeader || "{workspaceId}" in it }
                .flatMap { path -> mapping.methodsCondition.methods.map { Endpoint(it.asHttpMethod(), path) } }
        }

    /** Valid input, so that a refusal can only come from the access check. */
    private fun body(path: String): Map<String, Any> {
        val id = UUID.randomUUID()
        val common = mapOf(
            "name" to "Name", "amount" to "1.00", "currency" to "EUR", "accountId" to id, "categoryId" to id,
            "attachmentId" to id, "sourceAccountId" to id, "destinationAccountId" to id, "date" to "2026-01-15",
            "plannedAmount" to "1.00", "customerName" to "Customer", "email" to "new@example.com", "role" to "VIEWER",
            "openingBalance" to "0.00"
        )
        val type = when {
            path.startsWith("/api/accounts") -> mapOf("type" to "BANK_ACCOUNT")
            path.startsWith("/api/recurring-rules") || path.startsWith("/api/invoices") -> emptyMap()
            else -> mapOf("type" to "EXPENSE")
        }
        return common + type
    }

    private fun statusOf(endpoint: Endpoint, user: User, workspaceId: UUID): Int {
        val path = endpoint.path.replace("{workspaceId}", workspaceId.toString())
            .replace(Regex("\\{\\w+}")) { UUID.randomUUID().toString() }
        val builder = if (endpoint.path == "/api/receipts/attachments") {
            multipart(path).file(MockMultipartFile("file", "receipt.png", "image/png", byteArrayOf(1)))
        } else {
            request(endpoint.method, path)
                .param("month", if (endpoint.path.startsWith("/api/budgets")) "1" else "2026-01")
                .param("year", "2026").param("type", if ("history" in endpoint.path) "MEMBER" else "EXPENSE").param("report", "cash-flow")
                .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body(endpoint.path)))
        }
        return mockMvc.perform(builder.with(user.token()).header("X-Workspace-Id", workspaceId)).andReturn().response.status
    }

    @Test
    fun `every workspace endpoint refuses people from another workspace`() {
        val workspace = createWorkspace(newUser())
        val outsider = newUser("outsider").also { createWorkspace(it) }
        val endpoints = workspaceEndpoints()

        assertThat(endpoints).hasSizeGreaterThan(45)
        assertThat(endpoints.associateWith { statusOf(it, outsider, workspace) }.filterValues { it != 403 }).isEmpty()
    }

    @Test
    fun `viewers can read everything and change nothing`() {
        val workspace = createWorkspace(newUser())
        val viewer = newUser("viewer").also { addMember(workspace, it, WorkspaceRole.VIEWER) }
        val (own, others) = workspaceEndpoints().partition { it.path in personal }
        val (reads, writes) = others.partition { it.method == HttpMethod.GET }

        assertThat(own).hasSameSizeAs(personal)
        assertThat(own.associateWith { statusOf(it, viewer, workspace) }.filterValues { it != 204 }).isEmpty()

        assertThat(writes.associateWith { statusOf(it, viewer, workspace) }.filterValues { it != 403 }).isEmpty()
        val (adminReads, sharedReads) = reads.partition { it.path in adminOnly }
        assertThat(sharedReads.associateWith { statusOf(it, viewer, workspace) }.filterValues { it != 200 && it != 404 }).isEmpty()
        assertThat(adminReads).hasSameSizeAs(adminOnly)
        assertThat(adminReads.associateWith { statusOf(it, viewer, workspace) }.filterValues { it != 403 }).isEmpty()
    }

    @Test
    fun `a malformed month is a bad request`() {
        val owner = newUser()
        val workspace = createWorkspace(owner)
        for (path in listOf("/api/dashboard/summary", "/api/categories/insights")) {
            call(HttpMethod.GET, "$path?month=1", owner, workspace).andExpect(status().isBadRequest)
        }
    }
}
