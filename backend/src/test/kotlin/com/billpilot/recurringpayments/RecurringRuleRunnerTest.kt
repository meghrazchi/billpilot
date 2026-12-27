package com.billpilot.recurringpayments

import com.billpilot.support.IntegrationTest
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.HttpMethod
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.time.LocalDate
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.Executors

class RecurringRuleRunnerTest : IntegrationTest() {
    @Autowired lateinit var runner: RecurringRuleRunner
    @Autowired lateinit var ruleRepository: RecurringRuleRepository
    @Autowired lateinit var runRepository: RecurringRuleRunRepository

    private val today = LocalDate.now()
    private lateinit var owner: User
    private lateinit var workspace: UUID
    private lateinit var account: UUID

    @BeforeEach
    fun setUp() {
        owner = newUser()
        workspace = createWorkspace(owner)
        account = createAccount(owner, workspace, "100.00")
    }

    private fun createRule(accountId: UUID = account, start: LocalDate = today, end: LocalDate? = null): UUID =
        call(
            HttpMethod.POST, "/api/recurring-rules", owner, workspace,
            mapOf(
                "name" to "Rent", "targetType" to "TRANSACTION", "frequency" to "MONTHLY",
                "startDate" to start, "endDate" to end,
                "transactionTemplate" to expense(accountId, expenseCategory(workspace), "10.00")
            )
        ).json().uuid()

    private fun runs(rule: UUID) = runRepository.findTop10ByRecurringRuleIdOrderByRunAtDesc(rule).map { it.status }

    @Test
    fun `a due rule runs once, however often the scheduler ticks`() {
        val rule = createRule()

        repeat(3) { runner.runDueRules() }

        assertThat(balance(account)).isEqualByComparingTo("90.00")
        assertThat(runs(rule)).containsExactly(RecurringRunStatus.SUCCESS)
        assertThat(ruleRepository.findById(rule).orElseThrow().nextRunAt).isEqualTo(today.plusMonths(1))
    }

    @Test
    fun `several instances running at once generate one record`() {
        createRule()
        val pool = Executors.newFixedThreadPool(6)

        pool.invokeAll(List(6) { Callable { runner.runDueRules() } }).forEach { it.get() }
        pool.shutdown()

        assertThat(balance(account)).isEqualByComparingTo("90.00")
    }

    @Test
    fun `moving a rule back to a date it already ran does not repeat the record`() {
        val rule = createRule()
        runner.runDueRules()
        ruleRepository.save(ruleRepository.findById(rule).orElseThrow().apply { nextRunAt = today })

        runner.runDueRules()

        assertThat(balance(account)).isEqualByComparingTo("90.00")
        assertThat(runs(rule)).containsExactly(RecurringRunStatus.SKIPPED, RecurringRunStatus.SUCCESS)
    }

    @Test
    fun `a failed manual run is recorded and shown to the user`() {
        val rule = createRule(accountId = UUID.randomUUID())

        call(HttpMethod.POST, "/api/recurring-rules/$rule/run-now", owner, workspace)
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.lastError").value("Account not found"))
            .andExpect(jsonPath("$.recentRuns[0].status").value("FAILED"))
    }

    @Test
    fun `a failing rule waits before it is retried and does not stop other rules`() {
        val broken = createRule(accountId = UUID.randomUUID(), start = today.minusDays(1))
        createRule()

        repeat(2) { runner.runDueRules() }

        assertThat(runs(broken)).containsExactly(RecurringRunStatus.FAILED)
        assertThat(balance(account)).isEqualByComparingTo("90.00")
    }

    @Test
    fun `an ended rule is left alone`() {
        val rule = createRule(start = today.minusDays(5), end = today.minusDays(5))

        repeat(3) { runner.runDueRules() }

        assertThat(runs(rule)).containsExactly(RecurringRunStatus.SUCCESS)
    }
}
