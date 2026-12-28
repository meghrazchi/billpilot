package com.billpilot.notifications

import com.billpilot.shared.email.EmailService
import org.slf4j.LoggerFactory
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.stereotype.Component
import java.time.LocalDate
import java.time.YearMonth

/**
 * Looks for events in all workspaces and creates the notifications for them.
 *
 * Every event has a key. A unique index on it lets only the first insert through, so repeated scans and
 * several running instances announce an event once. The event and the notifications of all members are
 * written by one statement: either all of them exist or none.
 */
@Component
class AlertDetector(
    private val jdbcTemplate: NamedParameterJdbcTemplate,
    private val emailService: EmailService
) {
    private val logger = LoggerFactory.getLogger(AlertDetector::class.java)

    fun detect(today: LocalDate = LocalDate.now()) {
        // A problem with one kind must not hold back the others.
        for ((name, check) in mapOf(
            "budgets" to ::budgets, "overdue invoices" to ::overdueInvoices,
            "upcoming bills" to ::upcomingBills, "failed rules" to ::failedRules
        )) {
            runCatching { check(today) }.onFailure { logger.error("Could not check {}", name, it) }
        }
    }

    /** Uses the same rounding as the budget page, so both agree on when a limit is reached. */
    private fun budgets(today: LocalDate) {
        val month = mapOf(
            "year" to today.year, "month" to today.monthValue,
            "period" to YearMonth.from(today).toString(),
            "from" to today.withDayOfMonth(1), "to" to today.withDayOfMonth(today.lengthOfMonth())
        )
        jdbcTemplate.update(
            """
            with $BUDGET_USAGE
            update alerts a set active = false
            from usage u
            where a.active and a.kind = 'BUDGET' and a.workspace_id = u.workspace_id and a.subject_id = u.id
              and case when (a.data->>'over')::boolean then not u.is_over else u.percent < u.threshold end
              and ((a.data->>'limit')::numeric <> u.planned or (a.data->>'threshold')::integer <> u.threshold)
            """,
            month
        )
        val event = """
            select u.workspace_id, 'budget:' || u.id || ':' || :period || %s as event_key, u.id as subject_id, u.label,
                   jsonb_build_object('over', u.is_over, 'percent', u.percent, 'threshold', u.threshold, 'limit', u.planned) as data
            from usage u where %s
        """
        announce(NotificationKind.BUDGET, event.format("':over'", "u.is_over"), month, "$BUDGET_USAGE,")
        // Going over the limit was announced already, so a refund after that is no reason to warn.
        val notAnnouncedAsOver = """
            not u.is_over and u.percent >= u.threshold and not exists (
                select 1 from alerts a where a.active and a.workspace_id = u.workspace_id
                and a.event_key = 'budget:' || u.id || ':' || :period || ':over')
        """
        announce(NotificationKind.BUDGET, event.format("':warn'", notAnnouncedAsOver), month, "$BUDGET_USAGE,")
    }

    private fun overdueInvoices(today: LocalDate) = announce(
        NotificationKind.INVOICE_OVERDUE,
        """
        select i.workspace_id, 'invoice:' || i.id || ':' || i.due_date as event_key, i.id as subject_id, i.customer_name as label,
               jsonb_build_object('date', i.due_date, 'amount', i.total_amount - i.paid_amount, 'currency', i.currency) as data
        from invoices i
        where i.status in ('SENT', 'PARTIALLY_PAID') and i.due_date < :today
        """,
        mapOf("today" to today)
    )

    private fun upcomingBills(today: LocalDate) = announce(
        NotificationKind.BILL_DUE,
        """
        select r.workspace_id, 'bill:' || r.id || ':' || r.next_run_at as event_key, r.id as subject_id, r.name as label,
               jsonb_build_object('date', r.next_run_at, 'amount', (r.template_data::jsonb->>'amount')::numeric,
                                  'currency', c.currency) as data
        from recurring_rules r
        left join accounts c on c.workspace_id = r.workspace_id and c.id::text = r.template_data::jsonb->>'accountId'
        where not r.is_paused and r.target_type = 'TRANSACTION' and r.template_data::jsonb->>'type' = 'EXPENSE'
          and r.next_run_at > :today and r.next_run_at <= :soon and (r.end_date is null or r.next_run_at <= r.end_date)
        """,
        mapOf("today" to today, "soon" to today.plusDays(BILL_NOTICE_DAYS))
    )

    /** The scheduler tries a failed rule every hour. All attempts for one date are one event. */
    private fun failedRules(@Suppress("UNUSED_PARAMETER") today: LocalDate) = announce(
        NotificationKind.RULE_FAILED,
        """
        select r.workspace_id, 'failed:' || r.id || ':' || r.next_run_at as event_key, r.id as subject_id, r.name as label,
               jsonb_build_object('date', r.next_run_at, 'reason', r.last_error) as data
        from recurring_rules r
        where not r.is_paused and r.last_error is not null
        """,
        emptyMap()
    )

    private fun announce(kind: NotificationKind, events: String, parameters: Map<String, Any>, with: String = "") {
        val created = jdbcTemplate.update(
            """
            with $with event as (
                insert into alerts (workspace_id, kind, event_key, subject_id, label, data)
                select workspace_id, :kind, event_key, subject_id, label, data from ($events) found
                on conflict (workspace_id, event_key) where active do nothing
                returning id, workspace_id
            )
            insert into notifications (alert_id, workspace_id, user_subject, in_app, email_address)
            select e.id, e.workspace_id, m.user_subject, coalesce(p.in_app, true),
                   case when :canEmail then p.email_address end
            from event e
            join workspace_memberships m on m.workspace_id = e.workspace_id
            left join notification_preferences p on p.user_subject = m.user_subject and p.kind = :kind
            where coalesce(p.in_app, true) or (:canEmail and p.email_address is not null)
            """,
            parameters + mapOf("kind" to kind.name, "canEmail" to emailService.isConfigured())
        )
        if (created > 0) logger.info("Created {} notifications of kind {}", created, kind)
    }

    private companion object {
        const val BILL_NOTICE_DAYS = 3L

        /** Budgets of one month with what was spent in their category. */
        const val BUDGET_USAGE = """
            usage as (
                select b.id, b.workspace_id, c.name as label, b.planned_amount as planned, b.alert_threshold_percent as threshold,
                       round(coalesce(sum(t.amount), 0) * 100 / b.planned_amount)::integer as percent,
                       coalesce(sum(t.amount), 0) > b.planned_amount as is_over
                from budgets b
                join categories c on c.id = b.category_id
                left join transactions t on t.workspace_id = b.workspace_id and t.category_id = b.category_id
                    and t.type = 'EXPENSE' and t.transaction_date between :from and :to
                where b.year = :year and b.month = :month
                group by b.id, c.name
            )
        """
    }
}
