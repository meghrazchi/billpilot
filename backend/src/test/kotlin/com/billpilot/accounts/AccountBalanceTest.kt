package com.billpilot.accounts

import com.billpilot.support.IntegrationTest
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.http.HttpMethod
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.util.concurrent.Callable
import java.util.concurrent.Executors

class AccountBalanceTest : IntegrationTest() {
    private fun <T> simultaneously(tasks: List<() -> T>): List<T> {
        val pool = Executors.newFixedThreadPool(8)
        try {
            return pool.invokeAll(tasks.map { Callable(it) }).map { it.get() }
        } finally {
            pool.shutdown()
        }
    }

    @Test
    fun `simultaneous transactions on one account all reach the balance`() {
        val owner = newUser()
        val workspace = createWorkspace(owner)
        val account = createAccount(owner, workspace, "100.00")
        val body = expense(account, expenseCategory(workspace), "1.00")

        val statuses = simultaneously(List(20) {
            { call(HttpMethod.POST, "/api/transactions", owner, workspace, body).andReturn().response.status }
        })

        assertThat(statuses).containsOnly(200)
        assertThat(balance(account)).isEqualByComparingTo("80.00")
    }

    @Test
    fun `transfers in opposite directions neither deadlock nor lose money`() {
        val owner = newUser()
        val workspace = createWorkspace(owner)
        val first = createAccount(owner, workspace, "100.00")
        val second = createAccount(owner, workspace, "100.00")

        val statuses = simultaneously(List(20) { index ->
            {
                val (source, destination) = if (index % 2 == 0) first to second else second to first
                call(
                    HttpMethod.POST, "/api/accounts/transfer", owner, workspace,
                    mapOf("sourceAccountId" to source, "destinationAccountId" to destination, "amount" to "5.00")
                ).andReturn().response.status
            }
        })

        assertThat(statuses).containsOnly(200)
        assertThat(balance(first)).isEqualByComparingTo("100.00")
        assertThat(balance(second)).isEqualByComparingTo("100.00")
    }

    @Test
    fun `editing and deleting a transaction restores the balance`() {
        val owner = newUser()
        val workspace = createWorkspace(owner)
        val first = createAccount(owner, workspace, "100.00")
        val second = createAccount(owner, workspace, "100.00")
        val category = expenseCategory(workspace)
        val id = call(HttpMethod.POST, "/api/transactions", owner, workspace, expense(first, category, "30.00")).json().uuid()

        call(HttpMethod.PATCH, "/api/transactions/$id", owner, workspace, expense(second, category, "10.00"))
            .andExpect(status().isOk)
        assertThat(balance(first)).isEqualByComparingTo("100.00")
        assertThat(balance(second)).isEqualByComparingTo("90.00")

        call(HttpMethod.DELETE, "/api/transactions/$id", owner, workspace).andExpect(status().is2xxSuccessful)
        assertThat(balance(second)).isEqualByComparingTo("100.00")
    }

    @Test
    fun `the currency is fixed once an account has transactions`() {
        val owner = newUser()
        val workspace = createWorkspace(owner)
        val account = createAccount(owner, workspace)
        fun changeCurrency(currency: String) = call(
            HttpMethod.PATCH, "/api/accounts/$account", owner, workspace,
            mapOf("name" to "Account", "type" to "BANK_ACCOUNT", "currency" to currency)
        )

        changeCurrency("USD").andExpect(status().isOk)
        call(HttpMethod.POST, "/api/transactions", owner, workspace, expense(account, expenseCategory(workspace), "1.00"))
            .andExpect(status().isOk)
        changeCurrency("EUR").andExpect(status().isConflict)
        changeCurrency("USD").andExpect(status().isOk)
    }

    @Test
    fun `a member of another workspace cannot see or use an account`() {
        val owner = newUser()
        val workspace = createWorkspace(owner)
        val account = createAccount(owner, workspace)
        val outsider = newUser("outsider")
        val otherWorkspace = createWorkspace(outsider)

        call(HttpMethod.GET, "/api/accounts/$account", outsider, workspace).andExpect(status().isForbidden)
        call(HttpMethod.GET, "/api/accounts/$account", outsider, otherWorkspace).andExpect(status().isNotFound)
        call(
            HttpMethod.POST, "/api/transactions", outsider, otherWorkspace,
            expense(account, expenseCategory(otherWorkspace), "1.00")
        ).andExpect(status().isNotFound)
        assertThat(balance(account)).isEqualByComparingTo("100.00")
    }
}
