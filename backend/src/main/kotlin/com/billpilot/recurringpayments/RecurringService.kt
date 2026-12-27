package com.billpilot.recurringpayments

import com.billpilot.shared.tenancy.WorkspaceAccessService
import com.billpilot.transactions.TransactionRequest
import com.billpilot.workspaces.WorkspaceRepository
import com.billpilot.workspaces.WorkspaceRole
import com.fasterxml.jackson.databind.ObjectMapper
import org.springframework.data.domain.PageRequest
import org.springframework.http.HttpStatus
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

@Service
class RecurringService(
    private val ruleRepository: RecurringRuleRepository,
    private val runRepository: RecurringRuleRunRepository,
    private val workspaceRepository: WorkspaceRepository,
    private val workspaceAccessService: WorkspaceAccessService,
    private val ruleRunner: RecurringRuleRunner,
    private val objectMapper: ObjectMapper
) {
    @Transactional(readOnly = true)
    fun list(jwt: Jwt, workspaceId: UUID): List<RecurringRuleResponse> {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        return ruleRepository.findByWorkspaceIdOrderByNextRunAtAsc(workspaceId).map { it.toResponse() }
    }

    @Transactional(readOnly = true)
    fun listRuns(jwt: Jwt, workspaceId: UUID, limit: Int): List<WorkspaceRecurringRunResponse> {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        val page = PageRequest.of(0, limit.coerceIn(1, 100))
        return runRepository.findByWorkspaceIdOrderByRunAtDesc(workspaceId, page).map { it.toWorkspaceResponse() }
    }

    @Transactional
    fun create(jwt: Jwt, workspaceId: UUID, request: RecurringRuleRequest): RecurringRuleResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val workspace = workspaceRepository.findById(workspaceId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found") }
        validateDates(request.startDate, request.endDate)
        val now = Instant.now()
        val rule = ruleRepository.save(
            RecurringRule(
                workspace = workspace,
                name = request.name.trimRequired("Rule name is required"),
                targetType = request.targetType,
                frequency = request.frequency,
                startDate = request.startDate,
                endDate = request.endDate,
                nextRunAt = request.nextRunAt ?: request.startDate,
                templateData = serializeTemplate(request),
                createdBy = jwt.subject,
                createdAt = now,
                updatedAt = now
            )
        )
        return rule.toResponse()
    }

    @Transactional
    fun update(jwt: Jwt, workspaceId: UUID, ruleId: UUID, request: RecurringRuleRequest): RecurringRuleResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val rule = requireRule(workspaceId, ruleId)
        validateDates(request.startDate, request.endDate)
        rule.name = request.name.trimRequired("Rule name is required")
        rule.targetType = request.targetType
        rule.frequency = request.frequency
        rule.startDate = request.startDate
        rule.endDate = request.endDate
        rule.nextRunAt = request.nextRunAt ?: rule.nextRunAt
        rule.templateData = serializeTemplate(request)
        rule.nextAttemptAt = null
        rule.updatedAt = Instant.now()
        return rule.toResponse()
    }

    @Transactional
    fun pause(jwt: Jwt, workspaceId: UUID, ruleId: UUID): RecurringRuleResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val rule = requireRule(workspaceId, ruleId)
        rule.isPaused = true
        rule.updatedAt = Instant.now()
        return rule.toResponse()
    }

    @Transactional
    fun resume(jwt: Jwt, workspaceId: UUID, ruleId: UUID): RecurringRuleResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val rule = requireRule(workspaceId, ruleId)
        rule.isPaused = false
        rule.nextAttemptAt = null
        rule.updatedAt = Instant.now()
        return rule.toResponse()
    }

    /** Not transactional, so that a failed run is still recorded. See [RecurringRuleRunner]. */
    fun runNow(jwt: Jwt, workspaceId: UUID, ruleId: UUID): RecurringRuleResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        requireRule(workspaceId, ruleId)
        ruleRunner.runNow(ruleId)
        return requireRule(workspaceId, ruleId).toResponse()
    }

    @Transactional
    fun delete(jwt: Jwt, workspaceId: UUID, ruleId: UUID) {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val rule = requireRule(workspaceId, ruleId)
        ruleRepository.delete(rule)
    }

    private fun serializeTemplate(request: RecurringRuleRequest): String =
        when (request.targetType) {
            RecurringTargetType.TRANSACTION -> objectMapper.writeValueAsString(
                request.transactionTemplate ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Transaction template is required")
            )
            RecurringTargetType.INVOICE -> objectMapper.writeValueAsString(
                request.invoiceTemplate ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Invoice template is required")
            )
        }

    private fun validateDates(startDate: LocalDate, endDate: LocalDate?) {
        if (endDate != null && endDate.isBefore(startDate)) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "End date cannot be before start date")
        }
    }

    private fun requireRule(workspaceId: UUID, ruleId: UUID): RecurringRule =
        ruleRepository.findByIdAndWorkspaceId(ruleId, workspaceId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Recurring rule not found")

    private fun String.trimRequired(message: String): String =
        trim().takeIf { it.isNotBlank() } ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, message)

    private fun RecurringRule.toResponse(): RecurringRuleResponse =
        RecurringRuleResponse(
            id = id ?: throw IllegalStateException("Recurring rule ID is missing"),
            tenantId = workspace.id ?: throw IllegalStateException("Workspace ID is missing"),
            name = name,
            targetType = targetType,
            frequency = frequency,
            startDate = startDate,
            endDate = endDate,
            nextRunAt = nextRunAt,
            isPaused = isPaused,
            templateData = templateData,
            lastError = lastError,
            createdBy = createdBy,
            createdAt = createdAt,
            updatedAt = updatedAt,
            recentRuns = runRepository.findTop10ByRecurringRuleIdOrderByRunAtDesc(id!!).map { it.toResponse() }
        )

    private fun RecurringRuleRun.toResponse(): RecurringRunResponse =
        RecurringRunResponse(
            id = id ?: throw IllegalStateException("Recurring run ID is missing"),
            status = status,
            targetId = targetId,
            message = message,
            runAt = runAt
        )

    private fun RecurringRuleRun.toWorkspaceResponse(): WorkspaceRecurringRunResponse =
        WorkspaceRecurringRunResponse(
            id = id ?: throw IllegalStateException("Recurring run ID is missing"),
            ruleId = recurringRule.id ?: throw IllegalStateException("Recurring rule ID is missing"),
            ruleName = recurringRule.name,
            status = status,
            message = message,
            runAt = runAt
        )
}
