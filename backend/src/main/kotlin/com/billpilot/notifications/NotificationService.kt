package com.billpilot.notifications

import com.billpilot.shared.tenancy.WorkspaceAccessService
import com.fasterxml.jackson.databind.ObjectMapper
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

/** A person's own notifications. Any member may read them and mark them as read, viewers included. */
@Service
class NotificationService(
    private val jdbcTemplate: NamedParameterJdbcTemplate,
    private val objectMapper: ObjectMapper,
    private val workspaceAccessService: WorkspaceAccessService
) {
    @Transactional(readOnly = true)
    fun list(jwt: Jwt, workspaceId: UUID, page: Int, size: Int): NotificationPageResponse {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        val safePage = page.coerceAtLeast(0)
        val safeSize = size.coerceIn(1, 100)
        val items = jdbcTemplate.query(
            """
            select n.id, n.read_at, n.created_at, a.kind, a.subject_id, a.label, a.data
            from notifications n join alerts a on a.id = n.alert_id
            where $MINE
            order by n.created_at desc, n.id
            limit :limit offset :offset
            """,
            mine(jwt, workspaceId) + mapOf("limit" to safeSize, "offset" to safePage.toLong() * safeSize)
        ) { row, _ ->
            NotificationResponse(
                id = row.getObject("id", UUID::class.java),
                kind = NotificationKind.valueOf(row.getString("kind")),
                subjectId = row.getObject("subject_id", UUID::class.java),
                label = row.getString("label"),
                data = objectMapper.readTree(row.getString("data")),
                read = row.getTimestamp("read_at") != null,
                createdAt = row.getTimestamp("created_at").toInstant()
            )
        }
        val total = count("true", jwt, workspaceId)
        return NotificationPageResponse(items, safePage, safeSize, total, count("n.read_at is null", jwt, workspaceId))
    }

    @Transactional(readOnly = true)
    fun unread(jwt: Jwt, workspaceId: UUID): UnreadResponse {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        return UnreadResponse(count("n.read_at is null", jwt, workspaceId))
    }

    /** Marks one notification, or all of them without an ID. */
    @Transactional
    fun markRead(jwt: Jwt, workspaceId: UUID, notificationId: UUID?) {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        val one = if (notificationId == null) "" else "and n.id = :id"
        jdbcTemplate.update(
            "update notifications n set read_at = now() where $MINE and n.read_at is null $one",
            mine(jwt, workspaceId) + mapOf("id" to notificationId)
        )
    }

    private fun count(condition: String, jwt: Jwt, workspaceId: UUID): Long =
        jdbcTemplate.queryForObject(
            "select count(*) from notifications n where $MINE and $condition", mine(jwt, workspaceId), Long::class.java
        ) ?: 0

    private fun mine(jwt: Jwt, workspaceId: UUID) = mapOf("workspaceId" to workspaceId, "subject" to jwt.subject)

    private companion object {
        const val MINE = "n.workspace_id = :workspaceId and n.user_subject = :subject and n.in_app"
    }
}
