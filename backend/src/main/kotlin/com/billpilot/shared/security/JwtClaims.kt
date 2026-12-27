package com.billpilot.shared.security

import org.springframework.security.oauth2.jwt.Jwt

/** Auth0 only allows custom claims in access tokens under a namespace. */
private val claimPrefixes = listOf("", "https://billpilot.com/", "https://billpilot-api/")

fun Jwt.emailClaim(): String? = claimPrefixes.firstNotNullOfOrNull(::emailWithPrefix)

/** The email address, but only when the token itself says that Auth0 verified it. */
fun Jwt.verifiedEmail(): String? =
    claimPrefixes.firstNotNullOfOrNull { prefix ->
        emailWithPrefix(prefix)?.takeIf { claims["${prefix}email_verified"] == true }
    }

private fun Jwt.emailWithPrefix(prefix: String): String? =
    (claims["${prefix}email"] as? String)?.trim()?.lowercase()?.takeIf { it.isNotBlank() }
