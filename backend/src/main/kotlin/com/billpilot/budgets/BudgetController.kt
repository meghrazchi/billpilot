package com.billpilot.budgets

import jakarta.validation.Valid
import org.springframework.http.HttpStatus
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
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
@RequestMapping("/api/budgets")
class BudgetController(private val budgetService: BudgetService) {
    @GetMapping
    fun list(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestParam month: Int,
        @RequestParam year: Int
    ): List<BudgetResponse> = budgetService.list(jwt, workspaceId, month, year)

    @GetMapping("/summary")
    fun summary(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestParam month: Int,
        @RequestParam year: Int
    ): BudgetSummaryResponse = budgetService.summary(jwt, workspaceId, month, year)

    @PostMapping
    fun create(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @Valid @RequestBody request: BudgetRequest
    ): BudgetResponse = budgetService.create(jwt, workspaceId, request)

    @PatchMapping("/{budgetId}")
    fun update(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable budgetId: UUID,
        @Valid @RequestBody request: BudgetRequest
    ): BudgetResponse = budgetService.update(jwt, workspaceId, budgetId, request)

    @DeleteMapping("/{budgetId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun delete(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable budgetId: UUID
    ) = budgetService.delete(jwt, workspaceId, budgetId)

    @PostMapping("/copy-template")
    fun copyTemplate(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestBody request: BudgetTemplateRequest
    ): List<BudgetResponse> = budgetService.copyTemplate(jwt, workspaceId, request)
}
