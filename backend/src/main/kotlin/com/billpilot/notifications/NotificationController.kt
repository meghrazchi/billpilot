package com.billpilot.notifications

import org.springframework.http.HttpStatus
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
class NotificationController(
    private val notificationService: NotificationService,
    private val preferenceService: NotificationPreferenceService
) {
    @GetMapping("/api/notifications")
    fun list(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestParam(defaultValue = "0") page: Int,
        @RequestParam(defaultValue = "25") size: Int
    ): NotificationPageResponse = notificationService.list(jwt, workspaceId, page, size)

    @GetMapping("/api/notifications/unread")
    fun unread(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID
    ): UnreadResponse = notificationService.unread(jwt, workspaceId)

    @PostMapping("/api/notifications/{notificationId}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun markRead(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable notificationId: UUID
    ) = notificationService.markRead(jwt, workspaceId, notificationId)

    @PostMapping("/api/notifications/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun markAllRead(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID
    ) = notificationService.markRead(jwt, workspaceId, null)

    @GetMapping("/api/notification-preferences")
    fun preferences(@AuthenticationPrincipal jwt: Jwt): NotificationPreferencesResponse = preferenceService.get(jwt)

    @PutMapping("/api/notification-preferences/{kind}")
    fun updatePreference(
        @AuthenticationPrincipal jwt: Jwt,
        @PathVariable kind: NotificationKind,
        @RequestBody request: UpdatePreferenceRequest
    ): NotificationPreferencesResponse = preferenceService.update(jwt, kind, request)
}
