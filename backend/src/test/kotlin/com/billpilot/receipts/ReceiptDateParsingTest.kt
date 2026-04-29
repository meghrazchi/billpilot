package com.billpilot.receipts

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.LocalDate

class ReceiptDateParsingTest {
    @Test
    fun `parses ISO dates without changing them`() {
        assertThat("2026-04-29".toLocalDateOrNull()).isEqualTo(LocalDate.of(2026, 4, 29))
    }

    @Test
    fun `parses common receipt date formats`() {
        assertThat("29.04.2026".toLocalDateOrNull()).isEqualTo(LocalDate.of(2026, 4, 29))
        assertThat("29/04/2026".toLocalDateOrNull()).isEqualTo(LocalDate.of(2026, 4, 29))
        assertThat("29-04-2026".toLocalDateOrNull()).isEqualTo(LocalDate.of(2026, 4, 29))
        assertThat("04/29/2026".toLocalDateOrNull()).isEqualTo(LocalDate.of(2026, 4, 29))
        assertThat("04-29-2026".toLocalDateOrNull()).isEqualTo(LocalDate.of(2026, 4, 29))
        assertThat("2026/04/29".toLocalDateOrNull()).isEqualTo(LocalDate.of(2026, 4, 29))
        assertThat("Apr 29, 2026".toLocalDateOrNull()).isEqualTo(LocalDate.of(2026, 4, 29))
        assertThat("29 April 2026".toLocalDateOrNull()).isEqualTo(LocalDate.of(2026, 4, 29))
    }

    @Test
    fun `parses ISO date time values by keeping the date`() {
        assertThat("2026-04-29T16:45:00Z".toLocalDateOrNull()).isEqualTo(LocalDate.of(2026, 4, 29))
    }

    @Test
    fun `returns null when date is blank or unsupported`() {
        assertThat(null.toLocalDateOrNull()).isNull()
        assertThat("".toLocalDateOrNull()).isNull()
        assertThat("not a date".toLocalDateOrNull()).isNull()
        assertThat("03/04/2026".toLocalDateOrNull()).isNull()
        assertThat("03-04-2026".toLocalDateOrNull()).isNull()
    }
}
