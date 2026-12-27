package com.billpilot.invoices

import com.billpilot.support.IntegrationTest
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.http.HttpMethod
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.time.LocalDate
import java.util.UUID

class InvoiceStatusTest : IntegrationTest() {
    private val today = LocalDate.now()

    private fun invoice(due: LocalDate, amount: String = "100.00", status: String? = null) = mapOf(
        "customerName" to "Customer", "amount" to amount, "currency" to "EUR",
        "issueDate" to today.minusDays(30), "dueDate" to due, "status" to status
    )

    private fun ids(user: User, workspace: UUID, status: String) =
        call(HttpMethod.GET, "/api/invoices?status=$status", user, workspace).json()["items"].map { it.uuid() }

    @Test
    fun `status filters agree with the status shown`() {
        val owner = newUser()
        val workspace = createWorkspace(owner)
        fun create(due: LocalDate) = call(HttpMethod.POST, "/api/invoices", owner, workspace, invoice(due)).json().uuid()
        val late = create(today.minusDays(1))
        val dueToday = create(today)

        assertThat(ids(owner, workspace, "OVERDUE")).containsExactly(late)
        assertThat(ids(owner, workspace, "SENT")).containsExactly(dueToday)
        call(HttpMethod.GET, "/api/invoices/$late", owner, workspace).andExpect(jsonPath("$.invoice.status").value("OVERDUE"))
        call(HttpMethod.GET, "/api/dashboard/summary", owner, workspace).andExpect(status().isOk)
    }

    @Test
    fun `an overdue invoice can be edited, part paid and paid`() {
        val owner = newUser()
        val workspace = createWorkspace(owner)
        val id = call(HttpMethod.POST, "/api/invoices", owner, workspace, invoice(today.minusDays(1))).json().uuid()
        fun pay(amount: String) = call(
            HttpMethod.POST, "/api/invoices/$id/payments", owner, workspace, mapOf("amount" to amount, "paidAt" to today)
        )

        pay("40.00").andExpect(jsonPath("$.invoice.status").value("OVERDUE"))
        call(HttpMethod.PATCH, "/api/invoices/$id", owner, workspace, invoice(today.plusDays(5), status = "OVERDUE"))
            .andExpect(status().isOk).andExpect(jsonPath("$.status").value("PARTIALLY_PAID"))
        call(HttpMethod.PATCH, "/api/invoices/$id", owner, workspace, invoice(today.plusDays(5), amount = "39.00"))
            .andExpect(status().isBadRequest)
        pay("60.01").andExpect(status().isBadRequest)
        pay("60.00").andExpect(jsonPath("$.invoice.status").value("PAID"))
    }
}
