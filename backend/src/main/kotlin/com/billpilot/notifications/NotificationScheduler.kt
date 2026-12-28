package com.billpilot.notifications

import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

@Component
class NotificationScheduler(
    private val detector: AlertDetector,
    private val mailer: NotificationMailer
) {
    @Scheduled(fixedDelayString = "\${app.notifications.scheduler-delay-ms:60000}")
    fun run() {
        detector.detect()
        mailer.sendPending()
    }
}
