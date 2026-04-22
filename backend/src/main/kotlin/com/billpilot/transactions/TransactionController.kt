package com.billpilot.transactions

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
import java.math.BigDecimal
import java.time.LocalDate
import java.util.UUID

@RestController
@RequestMapping("/api/transactions")
class TransactionController(private val transactionService: TransactionService) {
    @GetMapping
    fun list(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestParam(required = false) accountId: UUID?,
        @RequestParam(required = false) categoryId: UUID?,
        @RequestParam(required = false) type: TransactionType?,
        @RequestParam(required = false) tag: String?,
        @RequestParam(required = false) dateFrom: LocalDate?,
        @RequestParam(required = false) dateTo: LocalDate?,
        @RequestParam(required = false) amountMin: BigDecimal?,
        @RequestParam(required = false) amountMax: BigDecimal?,
        @RequestParam(required = false) search: String?,
        @RequestParam(required = false) sort: String?,
        @RequestParam(defaultValue = "0") page: Int,
        @RequestParam(defaultValue = "20") size: Int
    ): TransactionPageResponse =
        transactionService.list(
            jwt,
            workspaceId,
            TransactionQuery(accountId, categoryId, type, tag, dateFrom, dateTo, amountMin, amountMax, search, sort, page, size)
        )

    @PostMapping
    fun create(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @Valid @RequestBody request: TransactionRequest
    ): TransactionResponse = transactionService.create(jwt, workspaceId, request)

    @GetMapping("/{transactionId}")
    fun detail(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable transactionId: UUID
    ): TransactionResponse = transactionService.detail(jwt, workspaceId, transactionId)

    @PatchMapping("/{transactionId}")
    fun update(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable transactionId: UUID,
        @Valid @RequestBody request: TransactionRequest
    ): TransactionResponse = transactionService.update(jwt, workspaceId, transactionId, request)

    @DeleteMapping("/{transactionId}")
    fun delete(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable transactionId: UUID
    ) {
        transactionService.delete(jwt, workspaceId, transactionId)
    }

    @PostMapping("/bulk-update")
    fun bulkUpdate(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestBody request: BulkUpdateTransactionsRequest
    ): BulkActionResponse = transactionService.bulkUpdate(jwt, workspaceId, request)

    @PostMapping("/bulk-delete")
    fun bulkDelete(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestBody request: BulkDeleteTransactionsRequest
    ): BulkActionResponse = transactionService.bulkDelete(jwt, workspaceId, request)
}
