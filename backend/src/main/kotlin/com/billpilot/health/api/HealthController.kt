package com.billpilot.health.api

import com.billpilot.health.application.HealthService
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RestController

@RestController
class HealthController(private val healthService: HealthService) {

    @GetMapping("/health")
    fun health(): ResponseEntity<Map<String, String>> {
        val health = healthService.status()
        val statusCode = if (health["database"] == "UP") HttpStatus.OK else HttpStatus.SERVICE_UNAVAILABLE
        return ResponseEntity.status(statusCode).body(health)
    }
}
