package com.billpilot.notifications

import com.fasterxml.jackson.annotation.JsonCreator
import com.fasterxml.jackson.annotation.JsonProperty
import com.fasterxml.jackson.databind.JsonNode
import java.time.Instant
import java.util.UUID

enum class NotificationKind { BUDGET, INVOICE_OVERDUE, BILL_DUE, RULE_FAILED }

/** `data` holds the values at the time of the event. Its fields depend on `kind`; see [AlertDetector]. */
data class NotificationResponse(
    val id: UUID,
    val kind: NotificationKind,
    val subjectId: UUID,
    val label: String,
    val data: JsonNode,
    val read: Boolean,
    val createdAt: Instant
)

data class NotificationPageResponse(
    val items: List<NotificationResponse>,
    val page: Int,
    val size: Int,
    val totalItems: Long,
    val unread: Long
)

data class UnreadResponse(val unread: Long)

data class NotificationPreference(val kind: NotificationKind, val inApp: Boolean, val email: Boolean)

data class NotificationPreferencesResponse(
    /** False when this server cannot send email. */
    val emailAvailable: Boolean,
    /** Where email goes. Empty when the token carries no verified address. */
    val verifiedEmail: String?,
    val preferences: List<NotificationPreference>
)

data class UpdatePreferenceRequest @JsonCreator constructor(
    @JsonProperty("inApp", required = true) val inApp: Boolean,
    @JsonProperty("email", required = true) val email: Boolean
)
