package com.billpilot.audit

import com.billpilot.shared.audit.AuditedType
import com.billpilot.shared.tenancy.WorkspaceAccessService
import com.billpilot.workspaces.WorkspaceRole
import com.fasterxml.jackson.databind.ObjectMapper
import com.fasterxml.jackson.module.kotlin.readValue
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

@Service
class AuditService(
    private val jdbcTemplate: NamedParameterJdbcTemplate,
    private val objectMapper: ObjectMapper,
    private val workspaceAccessService: WorkspaceAccessService
) {
    @Transactional(readOnly = true)
    fun list(jwt: Jwt, workspaceId: UUID, types: Set<AuditedType>, page: Int, size: Int): AuditPageResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.ADMIN)
        val safePage = page.coerceAtLeast(0)
        val safeSize = size.coerceIn(1, 100)
        val parameters = mapOf(
            "workspaceId" to workspaceId,
            "types" to types.ifEmpty { AuditedType.entries }.map { it.name },
            "limit" to safeSize,
            "offset" to safePage.toLong() * safeSize
        )
        val filter = "from audit_entries where workspace_id = :workspaceId and entity_type in (:types)"
        val total = jdbcTemplate.queryForObject("select count(*) $filter", parameters, Long::class.java) ?: 0
        val items = jdbcTemplate.query("select * $filter order by id desc limit :limit offset :offset", parameters) { row, _ ->
            AuditEntryResponse(
                id = row.getString("id"),
                occurredAt = row.getTimestamp("occurred_at").toInstant(),
                automatic = row.getString("actor_subject") == null,
                actorEmail = row.getString("actor_email"),
                action = AuditAction.valueOf(row.getString("action")),
                entityType = AuditedType.valueOf(row.getString("entity_type")),
                label = row.getString("label"),
                changes = objectMapper.readValue(row.getString("changes"))
            )
        }
        return AuditPageResponse(items, safePage, safeSize, total, ((total + safeSize - 1) / safeSize).toInt())
    }
}
