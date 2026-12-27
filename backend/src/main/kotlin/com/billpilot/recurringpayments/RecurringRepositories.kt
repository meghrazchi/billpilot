package com.billpilot.recurringpayments

import jakarta.persistence.LockModeType
import jakarta.persistence.QueryHint
import org.springframework.data.domain.Pageable
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Lock
import org.springframework.data.jpa.repository.Query
import org.springframework.data.jpa.repository.QueryHints
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

private const val IS_DUE = """
    r.isPaused = false
    and r.nextRunAt <= :today
    and (r.endDate is null or r.nextRunAt <= r.endDate)
    and (r.nextAttemptAt is null or r.nextAttemptAt <= :now)
"""

/** Hibernate's value for `for update skip locked`. */
private const val SKIP_LOCKED = "-2"

interface RecurringRuleRepository : JpaRepository<RecurringRule, UUID> {
    fun findByWorkspaceIdOrderByNextRunAtAsc(workspaceId: UUID): List<RecurringRule>
    fun findByIdAndWorkspaceId(id: UUID, workspaceId: UUID): RecurringRule?

    @Query("select r.id from RecurringRule r where $IS_DUE order by r.nextRunAt, r.id")
    fun findDueIds(today: LocalDate, now: Instant): List<UUID>

    /** Returns null when the rule is no longer due or another instance is already running it. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(QueryHint(name = "jakarta.persistence.lock.timeout", value = SKIP_LOCKED))
    @Query("select r from RecurringRule r where r.id = :id and $IS_DUE")
    fun lockIfDue(id: UUID, today: LocalDate, now: Instant): RecurringRule?

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from RecurringRule r where r.id = :id")
    fun lockById(id: UUID): RecurringRule?
}

interface RecurringRuleRunRepository : JpaRepository<RecurringRuleRun, UUID> {
    fun findTop10ByRecurringRuleIdOrderByRunAtDesc(recurringRuleId: UUID): List<RecurringRuleRun>
    fun findByWorkspaceIdOrderByRunAtDesc(workspaceId: UUID, pageable: Pageable): List<RecurringRuleRun>
    fun existsByRecurringRuleIdAndScheduledForAndStatus(
        recurringRuleId: UUID,
        scheduledFor: LocalDate,
        status: RecurringRunStatus
    ): Boolean
}
