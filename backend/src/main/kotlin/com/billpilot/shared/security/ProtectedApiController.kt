package com.billpilot.shared.security

import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpStatus
import org.springframework.security.access.prepost.PreAuthorize
import org.springframework.security.core.Authentication
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.client.RestClient
import org.springframework.web.client.RestClientException
import org.springframework.web.server.ResponseStatusException

data class ApiMessage(val message: String)

data class ProfileResponse(
    val subject: String,
    val name: String?,
    val email: String?,
    val picture: String?,
    val roles: List<String>,
    val permissions: List<String>
)

data class TokenDebugResponse(
    val subject: String,
    val issuer: String?,
    val audience: List<String>,
    val email: String?,
    val claimNames: List<String>,
    val selectedClaims: Map<String, Any?>
)

private data class Auth0PasswordChangeRequest(
    val client_id: String,
    val email: String,
    val connection: String
)

@RestController
@RequestMapping("/api")
class ProtectedApiController(
    @Value("\${auth0.roles-claim}") private val rolesClaim: String,
    @Value("\${auth0.client-id}") private val auth0ClientId: String,
    @Value("\${auth0.database-connection}") private val databaseConnection: String,
    @Value("\${spring.security.oauth2.resourceserver.jwt.issuer-uri}") issuer: String,
    restClientBuilder: RestClient.Builder
) {
    private val auth0Client = restClientBuilder.baseUrl(issuer.trimEnd('/')).build()

    @GetMapping("/public")
    fun publicMessage() = ApiMessage("Public BillPilot API is reachable")

    @GetMapping("/protected")
    fun protectedMessage(authentication: Authentication) =
        ApiMessage("Authenticated as ${authentication.name}")

    @GetMapping("/owner")
    @PreAuthorize("hasRole('OWNER')")
    fun ownerMessage() = ApiMessage("Owner access granted")

    @GetMapping("/admin")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN')")
    fun adminMessage() = ApiMessage("Admin access granted")

    @GetMapping("/member")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN', 'MEMBER')")
    fun memberMessage() = ApiMessage("Member access granted")

    @GetMapping("/viewer")
    @PreAuthorize("hasAnyRole('OWNER', 'ADMIN', 'MEMBER', 'VIEWER')")
    fun viewerMessage() = ApiMessage("Viewer access granted")

    @GetMapping("/profile")
    fun profile(@AuthenticationPrincipal jwt: Jwt): ProfileResponse {
        val roles = jwt.claims[rolesClaim] as? List<*> ?: emptyList<String>()
        val permissions = jwt.claims["permissions"] as? List<*> ?: emptyList<String>()

        return ProfileResponse(
            subject = jwt.subject,
            name = jwt.claims["name"] as? String,
            email = jwt.emailClaim(),
            picture = jwt.claims["picture"] as? String,
            roles = roles.filterIsInstance<String>(),
            permissions = permissions.filterIsInstance<String>()
        )
    }

    @GetMapping("/debug/token")
    fun debugToken(@AuthenticationPrincipal jwt: Jwt): TokenDebugResponse =
        TokenDebugResponse(
            subject = jwt.subject,
            issuer = jwt.issuer?.toString(),
            audience = jwt.audience,
            email = jwt.emailClaim(),
            claimNames = jwt.claims.keys.sorted(),
            selectedClaims = mapOf(
                "email" to jwt.claims["email"],
                "https://billpilot.com/email" to jwt.claims["https://billpilot.com/email"],
                "https://billpilot-api/email" to jwt.claims["https://billpilot-api/email"],
                "scope" to jwt.claims["scope"],
                "permissions" to jwt.claims["permissions"],
                rolesClaim to jwt.claims[rolesClaim]
            )
        )

    @PostMapping("/auth/logout")
    fun logout() = ApiMessage("Logout is handled by Auth0; local API session is stateless")

    @PostMapping("/profile/password-change")
    fun passwordChange(@AuthenticationPrincipal jwt: Jwt): ApiMessage {
        val email = jwt.emailClaim()
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "The token does not include an email claim")

        auth0Client.post()
            .uri("/dbconnections/change_password")
            .body(
                Auth0PasswordChangeRequest(
                    client_id = auth0ClientId,
                    email = email,
                    connection = databaseConnection
                )
            )
            .retrieve()
            .body(String::class.java)

        return ApiMessage("Password reset email sent to $email")
    }

    @ExceptionHandler(RestClientException::class)
    @ResponseStatus(HttpStatus.BAD_GATEWAY)
    fun auth0Error() = ApiMessage("Auth0 password reset request failed")
}
