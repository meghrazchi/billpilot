package com.billpilot.accounts

import jakarta.validation.Valid
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PatchMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
@RequestMapping("/api/accounts")
class AccountController(private val accountService: AccountService) {
    @GetMapping
    fun list(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID
    ): List<AccountResponse> = accountService.list(jwt, workspaceId)

    @PostMapping
    fun create(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @Valid @RequestBody request: CreateAccountRequest
    ): AccountResponse = accountService.create(jwt, workspaceId, request)

    @GetMapping("/{accountId}")
    fun detail(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable accountId: UUID
    ): AccountResponse = accountService.detail(jwt, workspaceId, accountId)

    @PatchMapping("/{accountId}")
    fun update(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable accountId: UUID,
        @Valid @RequestBody request: UpdateAccountRequest
    ): AccountResponse = accountService.update(jwt, workspaceId, accountId, request)

    @PostMapping("/transfer")
    fun transfer(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @Valid @RequestBody request: TransferRequest
    ): TransferResponse = accountService.transfer(jwt, workspaceId, request)

    @GetMapping("/{accountId}/balance-history")
    fun balanceHistory(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable accountId: UUID
    ): List<AccountEntryResponse> = accountService.balanceHistory(jwt, workspaceId, accountId)
}
