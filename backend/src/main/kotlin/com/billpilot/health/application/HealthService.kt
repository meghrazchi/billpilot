package com.billpilot.health.application

import org.springframework.stereotype.Service
import java.sql.SQLException
import javax.sql.DataSource

@Service
class HealthService(private val dataSource: DataSource) {

    fun status(): Map<String, String> {
        val databaseUp = isDatabaseUp()
        val databaseStatus = if (databaseUp) "UP" else "DOWN"
        val appStatus = if (databaseUp) "UP" else "DEGRADED"
        return mapOf("status" to appStatus, "database" to databaseStatus)
    }

    private fun isDatabaseUp(): Boolean {
        return try {
            dataSource.connection.use { it.isValid(2) }
        } catch (ex: SQLException) {
            false
        }
    }
}
