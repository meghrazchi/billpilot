package com.billpilot.recurringpayments

import com.billpilot.transactions.TransactionRequest
import com.billpilot.transactions.TransactionService
import com.billpilot.workspaces.WorkspaceMembershipRepository
import com.billpilot.workspaces.WorkspaceRepository
import com.billpilot.workspaces.WorkspaceRole
import com.fasterxml.jackson.databind.ObjectMapper
import org.slf4j.LoggerFactory
import org.springframework.data.domain.PageRequest
import org.springframework.http.HttpStatus
import org.springframework.scheduling.annotation.Scheduled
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
    private val membershipRepository: WorkspaceMembershipRepository,
    private val transactionService: TransactionService,
    private val objectMapper: ObjectMapper
) {
    private val logger = LoggerFactory.getLogger(RecurringService::class.java)

    @Transactional(readOnly = true)
    fun list(jwt: Jwt, workspaceId: UUID): List<RecurringRuleResponse> {
        requireMembership(jwt, workspaceId)
        return ruleRepository.findByWorkspaceIdOrderByNextRunAtAsc(workspaceId).map { it.toResponse() }
    }

    @Transactional(readOnly = true)
    fun listRuns(jwt: Jwt, workspaceId: UUID, limit: Int): List<WorkspaceRecurringRunResponse> {
        requireMembership(jwt, workspaceId)
        val page = PageRequest.of(0, limit.coerceIn(1, 100))
        return runRepository.findByWorkspaceIdOrderByRunAtDesc(workspaceId, page).map { it.toWorkspaceResponse() }
    }

    @Transactional
    fun create(jwt: Jwt, workspaceId: UUID, request: RecurringRuleRequest): RecurringRuleResponse {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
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
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val rule = requireRule(workspaceId, ruleId)
        validateDates(request.startDate, request.endDate)
        rule.name = request.name.trimRequired("Rule name is required")
        rule.targetType = request.targetType
        rule.frequency = request.frequency
        rule.startDate = request.startDate
        rule.endDate = request.endDate
        rule.nextRunAt = request.nextRunAt ?: rule.nextRunAt
        rule.templateData = serializeTemplate(request)
        rule.updatedAt = Instant.now()
        return rule.toResponse()
    }

    @Transactional
    fun pause(jwt: Jwt, workspaceId: UUID, ruleId: UUID): RecurringRuleResponse {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val rule = requireRule(workspaceId, ruleId)
        rule.isPaused = true
        rule.updatedAt = Instant.now()
        return rule.toResponse()
    }

    @Transactional
    fun resume(jwt: Jwt, workspaceId: UUID, ruleId: UUID): RecurringRuleResponse {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val rule = requireRule(workspaceId, ruleId)
        rule.isPaused = false
        rule.updatedAt = Instant.now()
        return rule.toResponse()
    }

    @Transactional
    fun runNow(jwt: Jwt, workspaceId: UUID, ruleId: UUID): RecurringRuleResponse {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val rule = requireRule(workspaceId, ruleId)
        runRule(rule, manual = true)
        return rule.toResponse()
    }

    @Transactional
    fun delete(jwt: Jwt, workspaceId: UUID, ruleId: UUID) {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val rule = requireRule(workspaceId, ruleId)
        ruleRepository.delete(rule)
    }

    @Scheduled(fixedDelayString = "\${app.recurring.scheduler-delay-ms:60000}")
    fun runDueRules() {
        ruleRepository.findByIsPausedFalseAndNextRunAtLessThanEqual(LocalDate.now()).forEach { rule ->
            try {
                runRule(rule, manual = false)
            } catch (exception: Exception) {
                logger.warn("Recurring rule {} failed", rule.id, exception)
            }
        }
    }

    @Transactional
    fun runRule(rule: RecurringRule, manual: Boolean) {
        if (rule.isPaused && !manual) {
            createRun(rule, RecurringRunStatus.SKIPPED, null, "Rule is paused")
            return
        }
        if (rule.endDate != null && rule.nextRunAt.isAfter(rule.endDate)) {
            createRun(rule, RecurringRunStatus.SKIPPED, null, "Rule has ended")
            return
        }

        try {
            val targetId = when (rule.targetType) {
                RecurringTargetType.TRANSACTION -> generateTransaction(rule)
                RecurringTargetType.INVOICE -> null
            }
            val message = if (rule.targetType == RecurringTargetType.INVOICE) {
                "Invoice module is not implemented yet; template retained for future generation"
            } else {
                "Generated ${rule.targetType.name.lowercase()}"
            }
            rule.lastError = null
            createRun(rule, if (targetId == null && rule.targetType == RecurringTargetType.INVOICE) RecurringRunStatus.SKIPPED else RecurringRunStatus.SUCCESS, targetId, message)
            rule.nextRunAt = nextDate(rule.nextRunAt, rule.frequency)
            rule.updatedAt = Instant.now()
        } catch (exception: Exception) {
            rule.lastError = exception.message
            rule.updatedAt = Instant.now()
            createRun(rule, RecurringRunStatus.FAILED, null, exception.message ?: "Recurring generation failed")
        }
    }

    private fun generateTransaction(rule: RecurringRule): UUID {
        val template = objectMapper.readValue(rule.templateData, TransactionRequest::class.java)
        val request = template.copy(date = rule.nextRunAt)
        return transactionService.createSystem(
            rule.workspace.id ?: throw IllegalStateException("Workspace ID is missing"),
            "recurring-rule:${rule.id}",
            request
        ).id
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

    private fun createRun(rule: RecurringRule, status: RecurringRunStatus, targetId: UUID?, message: String?) {
        runRepository.save(
            RecurringRuleRun(
                workspace = rule.workspace,
                recurringRule = rule,
                status = status,
                targetId = targetId,
                message = message
            )
        )
    }

    private fun nextDate(date: LocalDate, frequency: RecurringFrequency): LocalDate =
        when (frequency) {
            RecurringFrequency.WEEKLY -> date.plusWeeks(1)
            RecurringFrequency.MONTHLY -> date.plusMonths(1)
            RecurringFrequency.YEARLY -> date.plusYears(1)
        }

    private fun validateDates(startDate: LocalDate, endDate: LocalDate?) {
        if (endDate != null && endDate.isBefore(startDate)) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "End date cannot be before start date")
        }
    }

    private fun requireRule(workspaceId: UUID, ruleId: UUID): RecurringRule =
        ruleRepository.findByIdAndWorkspaceId(ruleId, workspaceId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Recurring rule not found")

    private fun requireMembership(jwt: Jwt, workspaceId: UUID) =
        membershipRepository.findByWorkspaceIdAndUserSubject(workspaceId, jwt.subject)
            ?: throw ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this workspace")

    private fun requireAtLeast(jwt: Jwt, workspaceId: UUID, role: WorkspaceRole) {
        val membership = requireMembership(jwt, workspaceId)
        if (membership.role.rank < role.rank) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Your workspace role does not allow this action")
        }
    }

    private val WorkspaceRole.rank: Int
        get() = when (this) {
            WorkspaceRole.OWNER -> 4
            WorkspaceRole.ADMIN -> 3
            WorkspaceRole.MEMBER -> 2
            WorkspaceRole.VIEWER -> 1
        }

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
