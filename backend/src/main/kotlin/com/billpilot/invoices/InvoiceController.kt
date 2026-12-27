package com.billpilot.invoices

import jakarta.validation.Valid
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PatchMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
@RequestMapping("/api/invoices")
class InvoiceController(private val invoiceService: InvoiceService) {
    @GetMapping
    fun list(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestParam(required = false) status: Set<InvoiceStatus>?,
        @RequestParam(required = false) currency: String?,
        @RequestParam(required = false) member: String?,
        @RequestParam(required = false) search: String?,
        @RequestParam(defaultValue = "0") page: Int,
        @RequestParam(defaultValue = "25") size: Int
    ): InvoicePageResponse = invoiceService.list(
        jwt,
        workspaceId,
        InvoiceQuery(status.orEmpty(), currency, member, search, page, size)
    )

    @GetMapping("/summary")
    fun summary(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID
    ): List<InvoiceSummaryResponse> = invoiceService.summary(jwt, workspaceId)

    @PostMapping
    fun create(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @Valid @RequestBody request: InvoiceCreateRequest
    ): InvoiceResponse = invoiceService.create(jwt, workspaceId, request)

    @GetMapping("/{invoiceId}")
    fun detail(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable invoiceId: UUID
    ): InvoiceDetailResponse = invoiceService.detail(jwt, workspaceId, invoiceId)

    @PatchMapping("/{invoiceId}")
    fun update(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable invoiceId: UUID,
        @Valid @RequestBody request: InvoiceUpdateRequest
    ): InvoiceResponse = invoiceService.update(jwt, workspaceId, invoiceId, request)

    @PostMapping("/{invoiceId}/payments")
    fun recordPayment(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable invoiceId: UUID,
        @Valid @RequestBody request: InvoicePaymentRequest
    ): InvoiceDetailResponse = invoiceService.recordPayment(jwt, workspaceId, invoiceId, request)

    @DeleteMapping("/{invoiceId}/payments/{paymentId}")
    fun removePayment(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable invoiceId: UUID,
        @PathVariable paymentId: UUID
    ): InvoiceDetailResponse = invoiceService.removePayment(jwt, workspaceId, invoiceId, paymentId)

    @PostMapping("/{invoiceId}/reminders")
    fun sendReminder(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable invoiceId: UUID,
        @Valid @RequestBody request: InvoiceReminderRequest
    ): InvoiceDetailResponse = invoiceService.addReminder(jwt, workspaceId, invoiceId, request)

    @PostMapping("/{invoiceId}/cancel")
    fun cancel(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable invoiceId: UUID
    ): InvoiceResponse = invoiceService.cancel(jwt, workspaceId, invoiceId)

    @DeleteMapping("/{invoiceId}")
    fun delete(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable invoiceId: UUID
    ) {
        invoiceService.delete(jwt, workspaceId, invoiceId)
    }
}
