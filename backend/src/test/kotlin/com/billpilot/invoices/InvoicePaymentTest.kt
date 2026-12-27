package com.billpilot.invoices

import com.billpilot.categories.CategoryType
import com.billpilot.support.IntegrationTest
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.http.HttpMethod
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.time.LocalDate
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.Executors

class InvoicePaymentTest : IntegrationTest() {
    private val today = LocalDate.now()
    private lateinit var owner: User
    private lateinit var workspace: UUID
    private lateinit var account: UUID
    private lateinit var category: UUID

    @BeforeEach
    fun setUp() {
        owner = newUser()
        workspace = createWorkspace(owner)
        account = createAccount(owner, workspace, "100.00")
        category = categoryRepository.findByWorkspaceIdOrderByTypeAscNameAsc(workspace)
            .first { it.type == CategoryType.INCOME }.id!!
    }

    private fun invoice(vararg changes: Pair<String, Any?>) = mapOf(
        "customerName" to "Customer", "amount" to "100.00", "currency" to "EUR", "issueDate" to today, "dueDate" to today
    ) + changes

    private fun create(vararg changes: Pair<String, Any?>): UUID =
        call(HttpMethod.POST, "/api/invoices", owner, workspace, invoice(*changes)).json().uuid()

    private fun pay(invoice: UUID, amount: String, vararg changes: Pair<String, Any?>) = call(
        HttpMethod.POST, "/api/invoices/$invoice/payments", owner, workspace,
        mapOf("amount" to amount, "paidAt" to today, "accountId" to account, "categoryId" to category) + changes
    )

    private fun transactionCount() =
        call(HttpMethod.GET, "/api/transactions", owner, workspace).json()["totalItems"].asInt()

    @Test
    fun `part payments reach the account until the invoice is paid`() {
        val id = create()
        pay(id, "40.00").andExpect(status().isOk)
            .andExpect(jsonPath("$.invoice.status").value("PARTIALLY_PAID"))
            .andExpect(jsonPath("$.invoice.outstandingAmount").value(60.0))
            .andExpect(jsonPath("$.payments[0].accountName").value("Account"))
        assertThat(balance(account)).isEqualByComparingTo("140.00")

        pay(id, "60.00").andExpect(jsonPath("$.invoice.status").value("PAID"))
        assertThat(balance(account)).isEqualByComparingTo("200.00")
        pay(id, "0.01").andExpect(status().isBadRequest)
        assertThat(balance(account)).isEqualByComparingTo("200.00")
    }

    @Test
    fun `removing a payment also takes the money off the account`() {
        val id = create()
        val payment = pay(id, "100.00").json()["payments"][0].uuid()

        call(HttpMethod.DELETE, "/api/invoices/$id/payments/$payment", owner, workspace)
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.invoice.status").value("SENT"))
            .andExpect(jsonPath("$.invoice.settledAt").isEmpty)
            .andExpect(jsonPath("$.payments").isEmpty)
        assertThat(balance(account)).isEqualByComparingTo("100.00")
        assertThat(transactionCount()).isZero()
    }

    @Test
    fun `income that is already booked is linked, not booked again or deleted`() {
        val income = mapOf(
            "accountId" to account, "type" to "INCOME", "categoryId" to category, "amount" to "100.00", "date" to today
        )
        val transaction = call(HttpMethod.POST, "/api/transactions", owner, workspace, income).json().uuid()
        val id = create()
        val payment = pay(id, "100.00", "accountId" to null, "transactionId" to transaction)
            .andExpect(jsonPath("$.invoice.status").value("PAID")).json()["payments"][0].uuid()
        assertThat(balance(account)).isEqualByComparingTo("200.00")

        call(HttpMethod.DELETE, "/api/invoices/$id/payments/$payment", owner, workspace).andExpect(status().isOk)
        assertThat(balance(account)).isEqualByComparingTo("200.00")
        assertThat(transactionCount()).isEqualTo(1)
    }

    @Test
    fun `the transaction of a payment cannot change its amount or be deleted on its own`() {
        val id = create()
        val transaction = pay(id, "100.00").json()["payments"][0].uuid("transactionId")
        fun edit(amount: String) = call(
            HttpMethod.PATCH, "/api/transactions/$transaction", owner, workspace,
            mapOf(
                "accountId" to account, "type" to "INCOME", "categoryId" to category, "amount" to amount,
                "date" to today, "description" to "Renamed"
            )
        )

        edit("90.00").andExpect(status().isConflict)
        call(HttpMethod.DELETE, "/api/transactions/$transaction", owner, workspace).andExpect(status().isConflict)
        call(
            HttpMethod.POST, "/api/transactions/bulk-delete", owner, workspace, mapOf("transactionIds" to listOf(transaction))
        ).andExpect(status().isConflict)
        edit("100.00").andExpect(status().isOk).andExpect(jsonPath("$.description").value("Renamed"))
        assertThat(balance(account)).isEqualByComparingTo("200.00")
    }

    @Test
    fun `repeating a request changes nothing`() {
        val requestId = UUID.randomUUID()
        val id = create("requestId" to requestId)
        assertThat(create("requestId" to requestId)).isEqualTo(id)

        repeat(2) { pay(id, "30.00", "requestId" to requestId).andExpect(jsonPath("$.invoice.paidAmount").value(30.0)) }
        assertThat(balance(account)).isEqualByComparingTo("130.00")
    }

    @Test
    fun `simultaneous payments cannot pay an invoice twice`() {
        val id = create()
        val pool = Executors.newFixedThreadPool(6)
        val statuses = try {
            pool.invokeAll(List(6) { Callable { pay(id, "100.00").andReturn().response.status } }).map { it.get() }
        } finally {
            pool.shutdown()
        }

        assertThat(statuses.count { it == 200 }).isEqualTo(1)
        assertThat(statuses.filter { it != 200 }).allMatch { it == 409 || it == 400 }
        assertThat(balance(account)).isEqualByComparingTo("200.00")
    }

    @Test
    fun `a refused payment leaves nothing behind`() {
        val dollars = createAccount(owner, workspace, "0.00", "USD")
        val id = create()
        pay(id, "10.00", "accountId" to dollars).andExpect(status().isBadRequest)
        pay(id, "10.00", "categoryId" to null).andExpect(status().isBadRequest)
        pay(id, "10.00", "categoryId" to expenseCategory(workspace)).andExpect(status().isBadRequest)
        pay(create("status" to "DRAFT"), "10.00").andExpect(status().isBadRequest)

        call(HttpMethod.GET, "/api/invoices/$id", owner, workspace).andExpect(jsonPath("$.payments").isEmpty)
        assertThat(transactionCount()).isZero()
    }

    @Test
    fun `payments keep an invoice from being deleted, cancelled or moved to another currency`() {
        val id = create()
        val payment = pay(id, "100.00").json()["payments"][0].uuid()

        call(HttpMethod.DELETE, "/api/invoices/$id", owner, workspace).andExpect(status().isConflict)
        call(HttpMethod.POST, "/api/invoices/$id/cancel", owner, workspace).andExpect(status().isConflict)
        call(HttpMethod.PATCH, "/api/invoices/$id", owner, workspace, invoice("status" to "CANCELLED")).andExpect(status().isConflict)
        call(HttpMethod.PATCH, "/api/invoices/$id", owner, workspace, invoice("currency" to "USD")).andExpect(status().isConflict)

        call(HttpMethod.DELETE, "/api/invoices/$id/payments/$payment", owner, workspace).andExpect(status().isOk)
        call(HttpMethod.POST, "/api/invoices/$id/cancel", owner, workspace).andExpect(status().isOk)
        pay(id, "10.00").andExpect(status().isBadRequest)
        call(HttpMethod.DELETE, "/api/invoices/$id", owner, workspace).andExpect(status().is2xxSuccessful)
    }

    @Test
    fun `the list is searched, filtered and paged, and totals stay apart by currency`() {
        val late = create("customerName" to "Late Ltd", "issueDate" to today.minusDays(9), "dueDate" to today.minusDays(2))
        val dollars = create("customerName" to "Dollar Inc", "currency" to "USD", "dueDate" to today.plusDays(3))
        val draft = create("customerName" to "Draft GmbH", "status" to "DRAFT")
        fun ids(query: String) =
            call(HttpMethod.GET, "/api/invoices?$query", owner, workspace).json()["items"].map { it.uuid() }

        assertThat(ids("status=SENT,PARTIALLY_PAID,OVERDUE")).containsExactly(late, dollars)
        assertThat(ids("status=DRAFT")).containsExactly(draft)
        assertThat(ids("search=dollar")).containsExactly(dollars)
        assertThat(ids("size=2")).hasSize(2)
        assertThat(ids("size=2&page=1")).containsExactly(late)

        call(HttpMethod.GET, "/api/invoices/summary", owner, workspace)
            .andExpect(jsonPath("$.length()").value(2))
            .andExpect(jsonPath("$[0].currency").value("EUR"))
            .andExpect(jsonPath("$[0].overdueTotal").value(100.0))
            .andExpect(jsonPath("$[1].overdueCount").value(0))
    }
}
