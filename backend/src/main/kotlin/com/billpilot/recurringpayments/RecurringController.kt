package com.billpilot.recurringpayments

import jakarta.validation.Valid
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PatchMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
@RequestMapping("/api/recurring-rules")
class RecurringController(private val recurringService: RecurringService) {
    @GetMapping
    fun list(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID
    ): List<RecurringRuleResponse> = recurringService.list(jwt, workspaceId)

    @GetMapping("/runs")
    fun runs(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestParam(defaultValue = "25") limit: Int
    ): List<WorkspaceRecurringRunResponse> = recurringService.listRuns(jwt, workspaceId, limit)

    @PostMapping
    fun create(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @Valid @RequestBody request: RecurringRuleRequest
    ): RecurringRuleResponse = recurringService.create(jwt, workspaceId, request)

    @PatchMapping("/{ruleId}")
    fun update(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable ruleId: UUID,
        @Valid @RequestBody request: RecurringRuleRequest
    ): RecurringRuleResponse = recurringService.update(jwt, workspaceId, ruleId, request)

    @PostMapping("/{ruleId}/pause")
    fun pause(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable ruleId: UUID
    ): RecurringRuleResponse = recurringService.pause(jwt, workspaceId, ruleId)

    @PostMapping("/{ruleId}/resume")
    fun resume(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable ruleId: UUID
    ): RecurringRuleResponse = recurringService.resume(jwt, workspaceId, ruleId)

    @PostMapping("/{ruleId}/run-now")
    fun runNow(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable ruleId: UUID
    ): RecurringRuleResponse = recurringService.runNow(jwt, workspaceId, ruleId)

    @DeleteMapping("/{ruleId}")
    fun delete(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable ruleId: UUID
    ) {
        recurringService.delete(jwt, workspaceId, ruleId)
    }
}
