package com.billpilot.audit

import com.billpilot.shared.audit.AuditedType
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
class AuditController(private val auditService: AuditService) {
    @GetMapping("/api/workspaces/{workspaceId}/history")
    fun history(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable workspaceId: UUID,
        @RequestParam(required = false) type: Set<AuditedType>?,
        @RequestParam(defaultValue = "0") page: Int,
        @RequestParam(defaultValue = "25") size: Int
    ): AuditPageResponse = auditService.list(jwt, workspaceId, type.orEmpty(), page, size)
}
