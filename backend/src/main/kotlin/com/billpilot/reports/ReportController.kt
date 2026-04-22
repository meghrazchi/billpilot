package com.billpilot.reports

import org.springframework.http.HttpHeaders
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.time.LocalDate
import java.util.UUID

@RestController
@RequestMapping("/api/reports")
class ReportController(private val reportService: ReportService) {
    @GetMapping("/income-expense")
    fun incomeExpense(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestParam(required = false) from: LocalDate?,
        @RequestParam(required = false) to: LocalDate?,
        @RequestParam(required = false) accountId: UUID?
    ): List<MonthlyIncomeExpenseResponse> =
        reportService.incomeExpense(jwt, workspaceId, from ?: ReportService.defaultFrom, to ?: ReportService.defaultTo, accountId)

    @GetMapping("/spending-by-category")
    fun spendingByCategory(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestParam(required = false) from: LocalDate?,
        @RequestParam(required = false) to: LocalDate?,
        @RequestParam(required = false) accountId: UUID?
    ): List<SpendingByCategoryResponse> =
        reportService.spendingByCategory(jwt, workspaceId, from ?: ReportService.defaultFrom, to ?: ReportService.defaultTo, accountId)

    @GetMapping("/cash-flow")
    fun cashFlow(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestParam(required = false) from: LocalDate?,
        @RequestParam(required = false) to: LocalDate?,
        @RequestParam(required = false) accountId: UUID?
    ): List<CashFlowResponse> =
        reportService.cashFlow(jwt, workspaceId, from ?: ReportService.defaultFrom, to ?: ReportService.defaultTo, accountId)

    @GetMapping("/top-customers")
    fun topCustomers(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID
    ): List<TopCustomerResponse> = reportService.topCustomers(jwt, workspaceId)

    @GetMapping("/unpaid-invoices")
    fun unpaidInvoices(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID
    ): List<UnpaidInvoiceResponse> = reportService.unpaidInvoices(jwt, workspaceId)

    @GetMapping("/export.csv")
    fun exportCsv(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestParam report: String,
        @RequestParam(required = false) from: LocalDate?,
        @RequestParam(required = false) to: LocalDate?,
        @RequestParam(required = false) accountId: UUID?
    ): ResponseEntity<String> {
        val csv = reportService.exportCsv(jwt, workspaceId, report, from ?: ReportService.defaultFrom, to ?: ReportService.defaultTo, accountId)
        val filename = "${report}-${LocalDate.now().format(ReportService.fileDateFormatter)}.csv"
        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType("text/csv"))
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"$filename\"")
            .body(csv)
    }
}
