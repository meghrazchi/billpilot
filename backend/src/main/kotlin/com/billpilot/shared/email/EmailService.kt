package com.billpilot.shared.email

import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpHeaders
import org.springframework.http.MediaType
import org.springframework.stereotype.Service
import org.springframework.web.client.RestClient
import org.springframework.web.client.RestClientException
import org.springframework.web.client.RestClientResponseException
import org.springframework.web.util.HtmlUtils

data class SendEmailRequest(
    val from: String,
    val to: List<String>,
    val subject: String,
    val html: String,
    val text: String
)

data class SendEmailResponse(
    val id: String? = null
)

@Service
class EmailService(
    restClientBuilder: RestClient.Builder,
    @Value("\${resend.api-key}") private val apiKey: String,
    @Value("\${resend.from-email}") private val fromEmail: String
) {
    private val logger = LoggerFactory.getLogger(EmailService::class.java)
    private val resendClient = restClientBuilder
        .baseUrl("https://api.resend.com")
        .build()

    fun sendWorkspaceInvitation(
        to: String,
        workspaceName: String,
        invitedByEmail: String,
        role: String,
        invitationUrl: String
    ) {
        if (!isConfigured()) {
            logger.warn("Resend is not configured. Skipping workspace invitation email to {}", to)
            return
        }

        val html = """
            <p>You were invited to join <strong>${workspaceName.escaped()}</strong> on BillPilot.</p>
            <p><strong>${invitedByEmail.escaped()}</strong> invited you as <strong>${role.escaped()}</strong>.</p>
            <p><a href="${invitationUrl.escaped()}">Open BillPilot</a></p>
        """.trimIndent()

        val text = """
            You were invited to join $workspaceName on BillPilot.
            $invitedByEmail invited you as $role.
            Open BillPilot: $invitationUrl
        """.trimIndent()

        try {
            val response = resendClient.post()
                .uri("/emails")
                .header(HttpHeaders.AUTHORIZATION, "Bearer $apiKey")
                .contentType(MediaType.APPLICATION_JSON)
                .body(
                    SendEmailRequest(
                        from = fromEmail,
                        to = listOf(to),
                        subject = "You were invited to $workspaceName on BillPilot",
                        html = html,
                        text = text
                    )
                )
                .retrieve()
                .body(SendEmailResponse::class.java)

            logger.info("Resend accepted workspace invitation email to {} with id {}", to, response?.id)
        } catch (exception: RestClientResponseException) {
            logger.error(
                "Resend rejected workspace invitation email to {} with status {} and body {}",
                to,
                exception.statusCode,
                exception.responseBodyAsString,
                exception
            )
        } catch (exception: RestClientException) {
            logger.error("Failed to send workspace invitation email to {}", to, exception)
        }
    }

    private fun String.escaped(): String = HtmlUtils.htmlEscape(this)

    private fun isConfigured(): Boolean =
        apiKey.isNotBlank() &&
            apiKey != "re_YOUR_RESEND_API_KEY" &&
            fromEmail.isNotBlank()
}
