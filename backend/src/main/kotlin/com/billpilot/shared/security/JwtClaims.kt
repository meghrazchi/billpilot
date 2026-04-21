package com.billpilot.shared.security

import org.springframework.security.oauth2.jwt.Jwt

private val emailClaims = listOf(
    "email",
    "https://billpilot.com/email",
    "https://billpilot-api/email"
)

fun Jwt.emailClaim(): String? =
    emailClaims
        .asSequence()
        .mapNotNull { claims[it] as? String }
        .map { it.trim().lowercase() }
        .firstOrNull { it.isNotBlank() }
