package com.billpilot.recurringpayments

import com.billpilot.invoices.CreateInvoiceFromTemplateRequest
import com.billpilot.invoices.InvoiceService
import com.billpilot.transactions.TransactionRequest
import com.billpilot.transactions.TransactionService
import com.fasterxml.jackson.databind.ObjectMapper
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Propagation
import org.springframework.transaction.annotation.Transactional
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

/**
 * Runs one rule per database transaction. The generated record, the run entry and the next run
 * date are saved together or not at all. It is a separate bean from [RecurringRuleRunner] because
 * Spring only applies [Transactional] to calls that arrive from another bean.
 */
@Component
class RecurringRuleExecutor(
    private val ruleRepository: RecurringRuleRepository,
    private val runRepository: RecurringRuleRunRepository,
    private val transactionService: TransactionService,
    private val invoiceService: InvoiceService,
    private val objectMapper: ObjectMapper
) {
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    fun executeIfDue(ruleId: UUID) {
        ruleRepository.lockIfDue(ruleId, LocalDate.now(), Instant.now())?.let(::execute)
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    fun executeNow(ruleId: UUID) {
        ruleRepository.lockById(ruleId)?.let(::execute)
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    fun recordFailure(ruleId: UUID, message: String) {
        val rule = ruleRepository.lockById(ruleId) ?: return
        val now = Instant.now()
        rule.lastError = message
        rule.nextAttemptAt = now.plus(RETRY_DELAY)
        rule.updatedAt = now
        recordRun(rule, RecurringRunStatus.FAILED, null, message)
    }

    private fun execute(rule: RecurringRule) {
        val ruleId = rule.id ?: throw IllegalStateException("Recurring rule ID is missing")
        val endDate = rule.endDate
        if (endDate != null && rule.nextRunAt.isAfter(endDate)) {
            recordRun(rule, RecurringRunStatus.SKIPPED, null, "Rule has ended")
            return
        }

        val alreadyGenerated = runRepository.existsByRecurringRuleIdAndScheduledForAndStatus(
            ruleId,
            rule.nextRunAt,
            RecurringRunStatus.SUCCESS
        )
        if (alreadyGenerated) {
            recordRun(rule, RecurringRunStatus.SKIPPED, null, "Already generated for ${rule.nextRunAt}")
        } else {
            val targetId = when (rule.targetType) {
                RecurringTargetType.TRANSACTION -> generateTransaction(rule)
                RecurringTargetType.INVOICE -> generateInvoice(rule)
            }
            recordRun(rule, RecurringRunStatus.SUCCESS, targetId, "Generated ${rule.targetType.name.lowercase()}")
        }

        rule.lastError = null
        rule.nextAttemptAt = null
        rule.nextRunAt = rule.frequency.next(rule.nextRunAt)
        rule.updatedAt = Instant.now()
    }

    private fun generateTransaction(rule: RecurringRule): UUID {
        val template = objectMapper.readValue(rule.templateData, TransactionRequest::class.java)
        return transactionService.createSystem(
            workspaceId = rule.workspaceId(),
            createdBy = "recurring-rule:${rule.id}",
            request = template.copy(date = rule.nextRunAt)
        ).id
    }

    private fun generateInvoice(rule: RecurringRule): UUID {
        val template = objectMapper.readValue(rule.templateData, InvoiceTemplate::class.java)
        return invoiceService.createFromRecurringTemplate(
            workspaceId = rule.workspaceId(),
            createdBy = "recurring-rule:${rule.id}",
            request = CreateInvoiceFromTemplateRequest(
                template = template,
                issueDate = rule.nextRunAt,
                dueDate = rule.nextRunAt,
                recurringRuleId = rule.id
            )
        ).id
    }

    private fun recordRun(rule: RecurringRule, status: RecurringRunStatus, targetId: UUID?, message: String) {
        runRepository.save(
            RecurringRuleRun(
                workspace = rule.workspace,
                recurringRule = rule,
                status = status,
                targetId = targetId,
                scheduledFor = rule.nextRunAt,
                message = message
            )
        )
    }

    private fun RecurringRule.workspaceId(): UUID =
        workspace.id ?: throw IllegalStateException("Workspace ID is missing")

    private fun RecurringFrequency.next(date: LocalDate): LocalDate =
        when (this) {
            RecurringFrequency.WEEKLY -> date.plusWeeks(1)
            RecurringFrequency.MONTHLY -> date.plusMonths(1)
            RecurringFrequency.YEARLY -> date.plusYears(1)
        }

    private companion object {
        val RETRY_DELAY: Duration = Duration.ofHours(1)
    }
}
