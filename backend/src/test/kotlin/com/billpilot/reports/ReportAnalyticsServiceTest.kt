package com.billpilot.reports

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test
import java.math.BigDecimal

class ReportAnalyticsServiceTest {
    private val service = ReportAnalyticsService()

    @Test
    fun `a share of nothing is zero, whatever the scale of the zero`() {
        assertEquals(BigDecimal("0.00"), service.ratioPercent(BigDecimal("12.50"), BigDecimal("0.00")))
        assertEquals(BigDecimal("0.00"), service.ratioPercent(BigDecimal("12.50"), BigDecimal.ZERO))
        assertEquals(BigDecimal("25.00"), service.ratioPercent(BigDecimal("1.00"), BigDecimal("4.00")))
    }
}
