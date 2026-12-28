package com.billpilot.notifications

import com.billpilot.shared.email.EmailService
import com.billpilot.shared.security.verifiedEmail
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException

/** What a person wants to hear about, and how. It applies to all their workspaces. */
@Service
class NotificationPreferenceService(
    private val jdbcTemplate: JdbcTemplate,
    private val emailService: EmailService
) {
    @Transactional(readOnly = true)
    fun get(jwt: Jwt): NotificationPreferencesResponse {
        val saved = jdbcTemplate.query(
            "select kind, in_app, email_address from notification_preferences where user_subject = ?",
            { row, _ ->
                NotificationPreference(
                    NotificationKind.valueOf(row.getString("kind")),
                    row.getBoolean("in_app"),
                    row.getString("email_address") != null
                )
            },
            jwt.subject
        ).associateBy { it.kind }
        return NotificationPreferencesResponse(
            emailAvailable = emailService.isConfigured(),
            verifiedEmail = jwt.verifiedEmail(),
            preferences = NotificationKind.entries.map { saved[it] ?: NotificationPreference(it, inApp = true, email = false) }
        )
    }

    @Transactional
    fun update(jwt: Jwt, kind: NotificationKind, request: UpdatePreferenceRequest): NotificationPreferencesResponse {
        // Only a verified address, or anyone could have us send email to somebody else.
        val address = if (request.email) jwt.verifiedEmail() ?: savedAddress(jwt, kind) else null
        if (request.email && address == null) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Verify your email address, then sign in again to receive emails")
        }
        jdbcTemplate.update(
            """
            insert into notification_preferences (user_subject, kind, in_app, email_address) values (?, ?, ?, ?)
            on conflict (user_subject, kind) do update set in_app = excluded.in_app, email_address = excluded.email_address
            """,
            jwt.subject, kind.name, request.inApp, address
        )
        return get(jwt)
    }

    private fun savedAddress(jwt: Jwt, kind: NotificationKind): String? =
        jdbcTemplate.queryForList(
            "select email_address from notification_preferences where user_subject = ? and kind = ? and email_address is not null",
            String::class.java, jwt.subject, kind.name
        ).firstOrNull()
}
