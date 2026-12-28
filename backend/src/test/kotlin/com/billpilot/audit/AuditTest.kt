package com.billpilot.audit

import com.billpilot.recurringpayments.RecurringRuleRunner
import com.billpilot.shared.audit.Audited
import com.billpilot.shared.audit.AuditedType
import com.billpilot.support.IntegrationTest
import com.billpilot.workspaces.WorkspaceRole
import com.fasterxml.jackson.databind.JsonNode
import jakarta.persistence.EntityManagerFactory
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.HttpMethod
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.time.LocalDate
import java.util.UUID

class AuditTest : IntegrationTest() {
    @Autowired lateinit var jdbcTemplate: JdbcTemplate
    @Autowired lateinit var entityManagerFactory: EntityManagerFactory
    @Autowired lateinit var ruleRunner: RecurringRuleRunner

    private lateinit var owner: User
    private lateinit var workspace: UUID

    @BeforeEach
    fun setUp() {
        owner = newUser("owner")
        workspace = createWorkspace(owner)
    }

    private fun history(query: String = ""): List<JsonNode> =
        call(HttpMethod.GET, "/api/workspaces/$workspace/history?$query", owner).json()["items"].toList()

    private fun JsonNode.summary() = "${get("action").asText()} ${get("entityType").asText()} ${get("label").asText()}"
    private fun JsonNode.changes() = get("changes").associate {
        it["field"].asText() to (it["from"].textValue() to it["to"].textValue())
    }

    @Test
    fun `a transaction is recorded from creation to deletion`() {
        val account = createAccount(owner, workspace)
        val category = expenseCategory(workspace)
        val categoryName = categoryRepository.findById(category).orElseThrow().name
        fun body(amount: String) = expense(account, category, amount) + ("description" to "Lunch")
        val id = call(HttpMethod.POST, "/api/transactions", owner, workspace, body("10.00")).json().uuid()
        call(HttpMethod.PATCH, "/api/transactions/$id", owner, workspace, body("12.50")).andExpect(status().isOk)
        call(HttpMethod.PATCH, "/api/transactions/$id", owner, workspace, body("12.50")).andExpect(status().isOk)
        call(HttpMethod.DELETE, "/api/transactions/$id", owner, workspace).andExpect(status().is2xxSuccessful)

        val (deleted, updated, created) = history("type=TRANSACTION").also { assertThat(it).hasSize(3) }
        assertThat(created.summary()).isEqualTo("CREATED TRANSACTION Lunch")
        assertThat(created.changes()).containsEntry("amount", null to "10.00")
            .containsEntry("account", null to "Account").containsEntry("category", null to categoryName)
        assertThat(updated.changes()).isEqualTo(mapOf("amount" to ("10.00" to "12.50")))
        assertThat(deleted.changes()).containsEntry("amount", "12.50" to null).containsEntry("account", "Account" to null)
        assertThat(updated["actorEmail"].asText()).isEqualTo(owner.email)
        assertThat(updated["automatic"].asBoolean()).isFalse()
    }

    @Test
    fun `balances and starting categories do not fill the history`() {
        createAccount(owner, workspace).also {
            call(HttpMethod.POST, "/api/transactions", owner, workspace, expense(it, expenseCategory(workspace), "1.00"))
        }

        assertThat(history().map { it["action"].asText() + " " + it["entityType"].asText() })
            .containsExactly("CREATED TRANSACTION", "CREATED ACCOUNT", "CREATED MEMBER")
    }

    @Test
    fun `membership changes are recorded, also after the person has left`() {
        val admin = newUser("admin")
        val invitation = call(
            HttpMethod.POST, "/api/workspaces/$workspace/invitations", owner,
            body = mapOf("email" to admin.email, "role" to "VIEWER")
        ).json().uuid()
        call(HttpMethod.POST, "/api/workspaces/invitations/$invitation/accept", admin).andExpect(status().isOk)
        val membership = membershipRepository.findByWorkspaceIdAndUserSubject(workspace, admin.subject)!!.id!!
        call(HttpMethod.PATCH, "/api/workspaces/$workspace/members/$membership/role", owner, body = mapOf("role" to "ADMIN"))
        call(HttpMethod.DELETE, "/api/workspaces/$workspace/members/$membership", admin).andExpect(status().isOk)

        val (left, promoted, joined) = history("type=MEMBER")
        assertThat(left.summary()).isEqualTo("DELETED MEMBER ${admin.email}")
        assertThat(left["actorEmail"].asText()).isEqualTo(admin.email)
        assertThat(promoted.changes()).isEqualTo(mapOf("role" to ("VIEWER" to "ADMIN")))
        assertThat(joined.summary()).isEqualTo("CREATED MEMBER ${admin.email}")
        assertThat(history("type=INVITATION").map { it["action"].asText() }).containsExactly("UPDATED", "CREATED")
    }

    @Test
    fun `payments, budgets and rules have names people recognise`() {
        val today = LocalDate.now()
        val invoice = call(
            HttpMethod.POST, "/api/invoices", owner, workspace,
            mapOf("customerName" to "Ada", "amount" to "50.00", "currency" to "EUR", "issueDate" to today, "dueDate" to today)
        ).json().uuid()
        val payment = call(
            HttpMethod.POST, "/api/invoices/$invoice/payments", owner, workspace, mapOf("amount" to "20.00")
        ).json()["payments"][0].uuid()
        call(HttpMethod.DELETE, "/api/invoices/$invoice/payments/$payment", owner, workspace).andExpect(status().isOk)
        val category = expenseCategory(workspace)
        val budget = mapOf("categoryId" to category, "month" to 3, "year" to 2026, "plannedAmount" to "80.00")
        val budgetId = call(HttpMethod.POST, "/api/budgets", owner, workspace, budget).json().uuid()
        call(HttpMethod.PATCH, "/api/budgets/$budgetId", owner, workspace, budget + ("plannedAmount" to "90.00"))
            .andExpect(status().isOk)

        assertThat(history("type=PAYMENT").map { it.summary() }).containsExactly("DELETED PAYMENT Ada", "CREATED PAYMENT Ada")
        val categoryName = categoryRepository.findById(category).orElseThrow().name
        assertThat(history("type=BUDGET").first().summary()).isEqualTo("UPDATED BUDGET $categoryName 03/2026")
        assertThat(history("type=BUDGET").first().changes()).containsEntry("plannedAmount", "80.00" to "90.00")
    }

    @Test
    fun `the scheduler is not mistaken for a person`() {
        call(
            HttpMethod.POST, "/api/recurring-rules", owner, workspace,
            mapOf(
                "name" to "Retainer", "targetType" to "INVOICE", "frequency" to "MONTHLY", "startDate" to LocalDate.now(),
                "invoiceTemplate" to mapOf("customerName" to "Ada", "amount" to "99.00", "currency" to "EUR")
            )
        ).andExpect(status().isOk)
        ruleRunner.runDueRules()

        val invoice = history("type=INVOICE").single()
        assertThat(invoice["automatic"].asBoolean()).isTrue()
        assertThat(invoice["actorEmail"].isNull).isTrue()
        val rule = history("type=RECURRING_RULE").single()
        assertThat(rule.changes()).containsEntry("amount", null to "99.00")
    }

    @Test
    fun `a refused change leaves no entry`() {
        val account = createAccount(owner, workspace)
        val before = history().size
        call(HttpMethod.POST, "/api/transactions", owner, workspace, expense(account, UUID.randomUUID(), "1.00"))
            .andExpect(status().isNotFound)
        val categoryName = categoryRepository.findById(expenseCategory(workspace)).orElseThrow().name
        call(HttpMethod.POST, "/api/categories", owner, workspace, mapOf("name" to categoryName, "type" to "EXPENSE"))
            .andExpect(status().is4xxClientError)
        assertThat(history()).hasSize(before)
    }

    @Test
    fun `entries cannot be changed or deleted, except with their workspace`() {
        assertThatThrownBy { jdbcTemplate.update("update audit_entries set label = 'x' where workspace_id = ?", workspace) }
            .hasMessageContaining("append-only")
        assertThatThrownBy { jdbcTemplate.update("delete from audit_entries where workspace_id = ?", workspace) }
            .hasMessageContaining("append-only")
        listOf("workspace_memberships", "categories").forEach { jdbcTemplate.update("delete from $it where workspace_id = ?", workspace) }
        assertThat(jdbcTemplate.update("delete from workspaces where id = ?", workspace)).isEqualTo(1)
        assertThat(
            jdbcTemplate.queryForObject("select count(*) from audit_entries where workspace_id = ?", Int::class.java, workspace)
        ).isZero()
    }

    @Test
    fun `only admins can read the history`() {
        fun statusFor(role: WorkspaceRole): Int {
            val user = newUser().also { addMember(workspace, it, role) }
            return call(HttpMethod.GET, "/api/workspaces/$workspace/history", user).andReturn().response.status
        }

        assertThat(statusFor(WorkspaceRole.ADMIN)).isEqualTo(200)
        assertThat(statusFor(WorkspaceRole.MEMBER)).isEqualTo(403)
    }

    @Test
    fun `every kind of record is covered and names existing properties`() {
        val audited = entityManagerFactory.metamodel.entities.filter { Audited::class.java.isAssignableFrom(it.javaType) }
        assertThat(audited).hasSize(AuditedType.entries.size)
        audited.forEach { assertThat(it.attributes.map { attribute -> attribute.name }).contains("workspace") }
    }
}
