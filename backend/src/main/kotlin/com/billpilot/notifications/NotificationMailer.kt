package com.billpilot.notifications

import com.billpilot.shared.email.EmailService
import com.fasterxml.jackson.databind.JsonNode
import com.fasterxml.jackson.databind.ObjectMapper
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.web.util.HtmlUtils
import java.math.BigDecimal
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.UUID

/**
 * Sends the notifications that people want by email. Everything new for one person in one workspace
 * goes into one email. The batch is saved before sending and is also the idempotency key, so a retry
 * after a crash does not deliver the same email twice.
 */
@Component
class NotificationMailer(
    private val jdbcTemplate: JdbcTemplate,
    private val transactionTemplate: TransactionTemplate,
    private val objectMapper: ObjectMapper,
    private val emailService: EmailService,
    @Value("\${app.frontend-base-url}") private val frontendBaseUrl: String
) {
    private val logger = LoggerFactory.getLogger(NotificationMailer::class.java)

    private data class Line(val kind: NotificationKind, val label: String, val data: JsonNode)
    private data class Recipient(val address: String, val workspaceId: UUID, val workspaceName: String)

    fun sendPending() {
        if (!emailService.isConfigured()) return
        jdbcTemplate.update(
            """
            with batches as materialized (
                select workspace_id, user_subject, email_address, gen_random_uuid() as batch
                from notifications
                where email_address is not null and email_sent_at is null and email_batch is null
                group by workspace_id, user_subject, email_address
            )
            update notifications n set email_batch = b.batch
            from batches b
            where n.workspace_id = b.workspace_id and n.user_subject = b.user_subject and n.email_address = b.email_address
              and n.email_sent_at is null and n.email_batch is null
            """
        )
        jdbcTemplate.queryForList("select distinct email_batch from notifications n where $DUE", UUID::class.java).forEach { batch ->
            runCatching { transactionTemplate.executeWithoutResult { send(batch) } }
                .onFailure { logger.error("Could not send notification email {}", batch, it) }
        }
    }

    private fun send(batch: UUID) {
        // Released at the end of the transaction. Another instance skips the batch meanwhile.
        val mine = jdbcTemplate.queryForObject(
            "select pg_try_advisory_xact_lock(hashtextextended(?, 0))", Boolean::class.java, batch.toString()
        )
        if (mine != true) return
        // Someone who has left the workspace since then gets nothing.
        val recipient = jdbcTemplate.query(
            """
            select n.email_address, w.id, w.name
            from notifications n
            join workspaces w on w.id = n.workspace_id
            join workspace_memberships m on m.workspace_id = n.workspace_id and m.user_subject = n.user_subject
            where n.email_batch = ? and $DUE limit 1
            """,
            { row, _ -> Recipient(row.getString(1), row.getObject(2, UUID::class.java), row.getString(3)) },
            batch
        ).firstOrNull()
        if (recipient == null) {
            jdbcTemplate.update("update notifications set email_address = null where email_batch = ? and email_sent_at is null", batch)
            return
        }
        val lines = jdbcTemplate.query(
            """
            select a.kind, a.label, a.data from notifications n join alerts a on a.id = n.alert_id
            where n.email_batch = ? order by a.kind, a.label, a.id
            """,
            { row, _ -> Line(NotificationKind.valueOf(row.getString(1)), row.getString(2), objectMapper.readTree(row.getString(3))) },
            batch
        ).map(::describe)

        if (deliver(recipient, lines, batch)) {
            jdbcTemplate.update("update notifications set email_sent_at = now() where email_batch = ?", batch)
        } else {
            jdbcTemplate.update(
                """
                update notifications set email_attempts = email_attempts + 1,
                    email_next_attempt_at = now() + interval '5 minutes' * power(2, email_attempts)
                where email_batch = ?
                """,
                batch
            )
        }
    }

    private fun deliver(recipient: Recipient, lines: List<String>, batch: UUID): Boolean {
        val url = "${frontendBaseUrl.trimEnd('/')}/notifications?workspace=${recipient.workspaceId}"
        val name = recipient.workspaceName
        val items = lines.joinToString("") { "<li>${HtmlUtils.htmlEscape(it)}</li>" }
        return emailService.send(
            to = recipient.address,
            subject = if (lines.size == 1) lines.single() else "${lines.size} new notifications in $name",
            html = """
                <p>New in <strong>${HtmlUtils.htmlEscape(name)}</strong>:</p>
                <ul>$items</ul>
                <p><a href="$url">Open BillPilot</a></p>
                <p>You can switch these emails off in your BillPilot profile.</p>
            """.trimIndent(),
            text = "New in $name:\n\n${lines.joinToString("\n") { "- $it" }}\n\nOpen BillPilot: $url\n\n" +
                "You can switch these emails off in your BillPilot profile.",
            idempotencyKey = batch.toString()
        )
    }

    private fun describe(line: Line): String {
        val (kind, label, data) = line
        return when (kind) {
            NotificationKind.BUDGET ->
                if (data["over"].asBoolean()) "$label: over budget (${data["percent"].asText()}% used)"
                else "$label: ${data["percent"].asText()}% of the budget used"
            NotificationKind.INVOICE_OVERDUE -> "Invoice for $label is overdue: ${data.money()}, due ${data.date()}"
            NotificationKind.BILL_DUE -> "$label is due on ${data.date()}: ${data.money()}"
            NotificationKind.RULE_FAILED -> "Recurring entry $label failed: ${data["reason"].asText()}"
        }.replace(Regex("\\s+"), " ")
    }

    private fun JsonNode.date(): String = LocalDate.parse(get("date").asText()).format(DATE)
    private fun JsonNode.money(): String =
        "${BigDecimal(get("amount").asText()).setScale(2).toPlainString()} ${get("currency").textValue().orEmpty()}".trim()

    private companion object {
        val DATE: DateTimeFormatter = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH)

        /** Five attempts over about two and a half hours, then the email is given up. */
        const val DUE = """
            n.email_batch is not null and n.email_address is not null and n.email_sent_at is null
            and n.email_attempts < 5 and (n.email_next_attempt_at is null or n.email_next_attempt_at <= now())
        """
    }
}
