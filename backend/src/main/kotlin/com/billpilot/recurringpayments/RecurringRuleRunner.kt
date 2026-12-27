package com.billpilot.recurringpayments

import org.slf4j.LoggerFactory
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component
import org.springframework.web.server.ResponseStatusException
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

/**
 * Decides which rules to run and records failures. It is deliberately not transactional: a failed
 * run rolls back completely, and the failure is then saved in a transaction of its own.
 */
@Component
class RecurringRuleRunner(
    private val ruleRepository: RecurringRuleRepository,
    private val executor: RecurringRuleExecutor
) {
    private val logger = LoggerFactory.getLogger(RecurringRuleRunner::class.java)

    @Scheduled(fixedDelayString = "\${app.recurring.scheduler-delay-ms:60000}")
    fun runDueRules() {
        ruleRepository.findDueIds(LocalDate.now(), Instant.now()).forEach { ruleId ->
            // One broken rule must not stop the others, even if its failure cannot be saved.
            runCatching { attempt(ruleId) { executor.executeIfDue(ruleId) } }
                .onFailure { logger.error("Could not record the failure of recurring rule {}", ruleId, it) }
        }
    }

    fun runNow(ruleId: UUID) = attempt(ruleId) { executor.executeNow(ruleId) }

    private fun attempt(ruleId: UUID, run: () -> Unit) {
        try {
            run()
        } catch (exception: Exception) {
            logger.warn("Recurring rule {} failed", ruleId, exception)
            executor.recordFailure(ruleId, exception.userMessage())
        }
    }

    private fun Exception.userMessage(): String =
        (this as? ResponseStatusException)?.reason ?: "Recurring generation failed"
}
