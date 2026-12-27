package com.billpilot.shared.security

import org.springframework.context.annotation.Profile
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RestController

data class TokenDebugResponse(
    val subject: String,
    val issuer: String?,
    val audience: List<String>,
    val email: String?,
    val verifiedEmail: String?,
    val claimNames: List<String>
)

/** Helps with Auth0 setup. It only exists in the `dev` profile. */
@RestController
@Profile("dev")
class TokenDebugController {
    @GetMapping("/api/debug/token")
    fun debugToken(@AuthenticationPrincipal jwt: Jwt): TokenDebugResponse =
        TokenDebugResponse(
            subject = jwt.subject,
            issuer = jwt.issuer?.toString(),
            audience = jwt.audience,
            email = jwt.emailClaim(),
            verifiedEmail = jwt.verifiedEmail(),
            claimNames = jwt.claims.keys.sorted()
        )
}
