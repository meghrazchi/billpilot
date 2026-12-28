package com.billpilot.notifications

import com.billpilot.recurringpayments.RecurringRuleRunner
import com.billpilot.shared.email.EmailService
import com.billpilot.support.IntegrationTest
import com.billpilot.workspaces.WorkspaceRole
import com.fasterxml.jackson.databind.JsonNode
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.mockito.Mockito
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.mock.mockito.MockBean
import org.springframework.http.HttpMethod
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.time.LocalDate
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executors

class NotificationTest : IntegrationTest() {
    @Autowired lateinit var scheduler: NotificationScheduler
    @Autowired lateinit var ruleRunner: RecurringRuleRunner
    @Autowired lateinit var jdbcTemplate: JdbcTemplate
    @MockBean lateinit var emailService: EmailService

    private data class Email(val to: String, val subject: String, val text: String, val key: String?)

    private val today = LocalDate.now()
    private val emails = CopyOnWriteArrayList<Email>()
    private var accepted = true
    private lateinit var owner: User
    private lateinit var workspace: UUID
    private lateinit var account: UUID
    private lateinit var category: UUID

    @BeforeEach
    fun setUp() {
        Mockito.`when`(emailService.isConfigured()).thenReturn(true)
        Mockito.doAnswer {
            emails += Email(it.getArgument(0), it.getArgument(1), it.getArgument(3), it.getArgument(4))
            accepted
        }.`when`(emailService).send(anyText(), anyText(), anyText(), anyText(), anyText())
        owner = newUser("owner")
        workspace = createWorkspace(owner)
        account = createAccount(owner, workspace, "1000.00")
        category = expenseCategory(workspace)
    }

    /** Mockito's matcher returns null, which Kotlin does not accept for these parameters. */
    private fun anyText(): String = Mockito.any<String>() ?: ""

    private fun spend(amount: String): UUID =
        call(HttpMethod.POST, "/api/transactions", owner, workspace, expense(account, category, amount) + ("date" to today)).json().uuid()

    private fun budgetBody(amount: String, threshold: Int = 80) = mapOf(
        "categoryId" to category, "month" to today.monthValue, "year" to today.year,
        "plannedAmount" to amount, "alertThresholdPercent" to threshold
    )

    private fun createBudget(amount: String): UUID =
        call(HttpMethod.POST, "/api/budgets", owner, workspace, budgetBody(amount)).json().uuid()

    private fun createRule(start: LocalDate, accountId: UUID = account): UUID = call(
        HttpMethod.POST, "/api/recurring-rules", owner, workspace,
        mapOf(
            "name" to "Rent", "targetType" to "TRANSACTION", "frequency" to "MONTHLY", "startDate" to start,
            "transactionTemplate" to expense(accountId, category, "800.00")
        )
    ).json().uuid()

    private fun sentInvoice(due: LocalDate): UUID = call(
        HttpMethod.POST, "/api/invoices", owner, workspace,
        mapOf(
            "customerName" to "Studio Nord", "amount" to "120.00", "currency" to "EUR", "status" to "SENT",
            "issueDate" to due.minusDays(14), "dueDate" to due
        )
    ).andExpect(status().is2xxSuccessful).json().uuid()

    private fun prefer(user: User, kind: NotificationKind, inApp: Boolean, email: Boolean) = call(
        HttpMethod.PUT, "/api/notification-preferences/$kind", user, body = mapOf("inApp" to inApp, "email" to email)
    )

    private fun notifications(user: User = owner): List<JsonNode> =
        call(HttpMethod.GET, "/api/notifications", user, workspace).andExpect(status().isOk).json()["items"].toList()

    private fun unread(user: User = owner): Int = call(HttpMethod.GET, "/api/notifications/unread", user, workspace).json()["unread"].asInt()

    private fun emailsTo(user: User) = emails.filter { it.to == user.email }

    @Test
    fun `a budget warns once at its threshold and once when it is exceeded`() {
        createBudget("100.00")
        spend("79.00")
        scheduler.run()
        assertThat(notifications()).isEmpty()

        spend("1.00")
        repeat(3) { scheduler.run() }
        assertThat(notifications().map { it["data"]["over"].asBoolean() }).containsExactly(false)
        assertThat(notifications().single()["data"]["percent"].asInt()).isEqualTo(80)

        spend("30.00")
        repeat(2) { scheduler.run() }
        assertThat(notifications().map { it["data"]["over"].asBoolean() }).containsExactly(true, false)
    }

    @Test
    fun `one large expense causes one alert, and a refund after it none`() {
        createBudget("100.00")
        spend("90.00")
        val large = spend("60.00")
        scheduler.run()
        call(HttpMethod.DELETE, "/api/transactions/$large", owner, workspace).andExpect(status().is2xxSuccessful)
        scheduler.run()

        assertThat(notifications().map { it["data"]["over"].asBoolean() }).containsExactly(true)
    }

    @Test
    fun `a raised budget warns again when it is reached again, a slightly changed one does not`() {
        val budget = createBudget("100.00")
        fun change(amount: String) =
            call(HttpMethod.PATCH, "/api/budgets/$budget", owner, workspace, budgetBody(amount)).andExpect(status().isOk)
        spend("90.00")
        scheduler.run()
        change("101.00")
        scheduler.run()
        assertThat(notifications()).hasSize(1)

        change("200.00")
        scheduler.run()
        assertThat(notifications()).hasSize(1)
        spend("80.00")
        scheduler.run()
        assertThat(notifications()).hasSize(2)
    }

    @Test
    fun `an overdue invoice is announced once, and again after a new due date has passed`() {
        val invoice = sentInvoice(today.minusDays(1))
        sentInvoice(today)
        repeat(2) { scheduler.run() }

        val alert = notifications().single()
        assertThat(alert["kind"].asText()).isEqualTo("INVOICE_OVERDUE")
        assertThat(alert["subjectId"].asText()).isEqualTo(invoice.toString())
        assertThat(alert["label"].asText()).isEqualTo("Studio Nord")
        assertThat(alert["data"]["amount"].decimalValue()).isEqualByComparingTo("120.00")

        jdbcTemplate.update("update invoices set due_date = ? where id = ?", today.minusDays(2), invoice)
        scheduler.run()
        assertThat(notifications()).hasSize(2)
    }

    @Test
    fun `an expense is announced three days before it is booked`() {
        createRule(today.plusDays(4))
        scheduler.run()
        assertThat(notifications()).isEmpty()

        createRule(today.plusDays(3))
        repeat(2) { scheduler.run() }
        val alert = notifications().single()
        assertThat(alert["kind"].asText()).isEqualTo("BILL_DUE")
        assertThat(alert["data"]["currency"].asText()).isEqualTo("EUR")
        assertThat(alert["data"]["date"].asText()).isEqualTo(today.plusDays(3).toString())
    }

    @Test
    fun `a rule that keeps failing is announced once`() {
        val rule = createRule(today, accountId = UUID.randomUUID())
        repeat(3) {
            jdbcTemplate.update("update recurring_rules set next_attempt_at = null where id = ?", rule)
            ruleRunner.runDueRules()
            scheduler.run()
        }

        val alert = notifications().single()
        assertThat(alert["kind"].asText()).isEqualTo("RULE_FAILED")
        assertThat(alert["data"]["reason"].asText()).isEqualTo("Account not found")
    }

    @Test
    fun `several instances announce an event once`() {
        prefer(owner, NotificationKind.INVOICE_OVERDUE, inApp = true, email = true).andExpect(status().isOk)
        sentInvoice(today.minusDays(1))
        val pool = Executors.newFixedThreadPool(6)

        pool.invokeAll(List(6) { Callable { scheduler.run() } }).forEach { it.get() }
        pool.shutdown()

        assertThat(notifications()).hasSize(1)
        assertThat(emailsTo(owner)).hasSize(1)
    }

    @Test
    fun `everyone hears about an event through the channels they chose`() {
        val (both, onlyEmail, nothing, viewer) = listOf("both", "email", "nothing", "viewer").map { newUser(it) }
        listOf(both, onlyEmail, nothing).forEach { addMember(workspace, it, WorkspaceRole.MEMBER) }
        addMember(workspace, viewer, WorkspaceRole.VIEWER)
        prefer(both, NotificationKind.INVOICE_OVERDUE, inApp = true, email = true)
        prefer(onlyEmail, NotificationKind.INVOICE_OVERDUE, inApp = false, email = true)
        prefer(nothing, NotificationKind.INVOICE_OVERDUE, inApp = false, email = false)
        sentInvoice(today.minusDays(1))

        repeat(2) { scheduler.run() }

        assertThat(listOf(owner, both, onlyEmail, nothing, viewer).map { notifications(it).size }).containsExactly(1, 1, 0, 0, 1)
        assertThat(listOf(owner, both, onlyEmail, nothing, viewer).map { emailsTo(it).size }).containsExactly(0, 1, 1, 0, 0)
    }

    @Test
    fun `new events share one email`() {
        NotificationKind.entries.forEach { prefer(owner, it, inApp = true, email = true) }
        createBudget("100.00")
        spend("150.00")
        sentInvoice(today.minusDays(1))
        createRule(today.plusDays(2))

        scheduler.run()

        val email = emailsTo(owner).single()
        assertThat(email.subject).isEqualTo("3 new notifications in Workspace")
        assertThat(email.text).contains("over budget (150% used)", "Invoice for Studio Nord is overdue: 120.00 EUR", "Rent is due on", "800.00 EUR")
            .contains("http://localhost:4200/notifications?workspace=$workspace")
    }

    @Test
    fun `a refused email is retried later with the same key`() {
        prefer(owner, NotificationKind.INVOICE_OVERDUE, inApp = true, email = true)
        sentInvoice(today.minusDays(1))
        accepted = false
        repeat(2) { scheduler.run() }
        assertThat(emailsTo(owner)).hasSize(1)

        accepted = true
        jdbcTemplate.update("update notifications set email_next_attempt_at = now() where user_subject = ?", owner.subject)
        repeat(2) { scheduler.run() }

        assertThat(emailsTo(owner)).hasSize(2)
        assertThat(emailsTo(owner).map { it.key }.toSet()).hasSize(1).doesNotContainNull()
    }

    @Test
    fun `someone who left gets no email`() {
        val member = newUser("member")
        val membership = addMember(workspace, member, WorkspaceRole.MEMBER)
        prefer(member, NotificationKind.INVOICE_OVERDUE, inApp = true, email = true)
        sentInvoice(today.minusDays(1))
        accepted = false
        scheduler.run()
        call(HttpMethod.DELETE, "/api/workspaces/$workspace/members/$membership", owner).andExpect(status().is2xxSuccessful)
        jdbcTemplate.update("update notifications set email_next_attempt_at = now() where user_subject = ?", member.subject)
        scheduler.run()

        assertThat(emailsTo(member)).hasSize(1)
        call(HttpMethod.GET, "/api/notifications", member, workspace).andExpect(status().isForbidden)
    }

    @Test
    fun `reading only affects your own notifications`() {
        val member = newUser("member").also { addMember(workspace, it, WorkspaceRole.MEMBER) }
        sentInvoice(today.minusDays(1))
        sentInvoice(today.minusDays(2))
        scheduler.run()
        val first = notifications().first().uuid()

        call(HttpMethod.POST, "/api/notifications/$first/read", member, workspace).andExpect(status().isNoContent)
        assertThat(unread()).isEqualTo(2)
        call(HttpMethod.POST, "/api/notifications/$first/read", owner, workspace).andExpect(status().isNoContent)
        assertThat(unread()).isEqualTo(1)
        call(HttpMethod.POST, "/api/notifications/read-all", owner, workspace).andExpect(status().isNoContent)
        assertThat(unread()).isZero()
        assertThat(unread(member)).isEqualTo(2)
    }

    @Test
    fun `email needs a verified address`() {
        val unverified = newUser("unverified", emailVerified = false)
        prefer(unverified, NotificationKind.BUDGET, inApp = true, email = true).andExpect(status().isConflict)
        prefer(unverified, NotificationKind.BUDGET, inApp = false, email = false).andExpect(status().isOk)
            .andExpect(jsonPath("$.verifiedEmail").doesNotExist())
            .andExpect(jsonPath("$.preferences[0].inApp").value(false))
            .andExpect(jsonPath("$.preferences[1].inApp").value(true))
            .andExpect(jsonPath("$.preferences[1].email").value(false))
    }
}
