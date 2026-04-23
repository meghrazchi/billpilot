package com.billpilot.recurringpayments

import org.springframework.data.domain.Pageable
import org.springframework.data.jpa.repository.JpaRepository
import java.time.LocalDate
import java.util.UUID

interface RecurringRuleRepository : JpaRepository<RecurringRule, UUID> {
    fun findByWorkspaceIdOrderByNextRunAtAsc(workspaceId: UUID): List<RecurringRule>
    fun findByIdAndWorkspaceId(id: UUID, workspaceId: UUID): RecurringRule?
    fun findByIsPausedFalseAndNextRunAtLessThanEqual(nextRunAt: LocalDate): List<RecurringRule>
}

interface RecurringRuleRunRepository : JpaRepository<RecurringRuleRun, UUID> {
    fun findTop10ByRecurringRuleIdOrderByRunAtDesc(recurringRuleId: UUID): List<RecurringRuleRun>
    fun findByWorkspaceIdOrderByRunAtDesc(workspaceId: UUID, pageable: Pageable): List<RecurringRuleRun>
}
