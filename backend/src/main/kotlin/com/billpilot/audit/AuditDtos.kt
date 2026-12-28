package com.billpilot.audit

import com.billpilot.shared.audit.AuditedType
import java.time.Instant

enum class AuditAction { CREATED, UPDATED, DELETED }

/** `from` is empty for new records and `to` for deleted ones. */
data class AuditChange(val field: String, val from: String?, val to: String?)

data class AuditEntryResponse(
    val id: String,
    val occurredAt: Instant,
    /** True when the scheduler made the change. */
    val automatic: Boolean,
    val actorEmail: String?,
    val action: AuditAction,
    val entityType: AuditedType,
    val label: String,
    val changes: List<AuditChange>
)

data class AuditPageResponse(
    val items: List<AuditEntryResponse>,
    val page: Int,
    val size: Int,
    val totalItems: Long,
    val totalPages: Int
)
