package com.billpilot.reports

import com.billpilot.transactions.Transaction
import com.billpilot.transactions.TransactionType
import org.springframework.stereotype.Service
import java.math.BigDecimal
import java.math.MathContext
import java.math.RoundingMode
import java.time.LocalDate
import java.time.YearMonth
import kotlin.math.pow
import kotlin.math.sqrt

@Service
class ReportAnalyticsService {
    fun merchantKey(transaction: Transaction): String =
        transaction.description?.trim()?.takeIf { it.isNotBlank() }
            ?: transaction.category?.name
            ?: transaction.account.name

    fun monthRange(from: LocalDate, to: LocalDate): List<YearMonth> {
        val start = YearMonth.from(from)
        val end = YearMonth.from(to)
        return generateSequence(start) { it.plusMonths(1) }
            .takeWhile { !it.isAfter(end) }
            .toList()
    }

    fun ratioPercent(numerator: BigDecimal, denominator: BigDecimal): BigDecimal =
        // Not `==`: 0.00 and 0 have a different scale and are not equal.
        if (denominator.signum() == 0) {
            BigDecimal.ZERO.setScale(2)
        } else {
            numerator.divide(denominator, 6, RoundingMode.HALF_UP)
                .multiply(BigDecimal(100))
                .setScale(2, RoundingMode.HALF_UP)
        }

    fun sumByMonthAndType(transactions: List<Transaction>, month: YearMonth, type: TransactionType): BigDecimal =
        transactions.filter { it.type == type && YearMonth.from(it.date) == month }
            .sumOf { it.amount }
            .money()

    fun stdDev(values: List<BigDecimal>): BigDecimal {
        if (values.isEmpty()) return BigDecimal.ZERO.setScale(2)
        val avg = values.reduce(BigDecimal::add).divide(BigDecimal(values.size), 8, RoundingMode.HALF_UP)
        val variance = values
            .map { it.subtract(avg).toDouble().pow(2) }
            .average()
        return BigDecimal(sqrt(variance), MathContext.DECIMAL64).setScale(2, RoundingMode.HALF_UP)
    }

    fun percentile(values: List<BigDecimal>, percentile: Double): BigDecimal {
        if (values.isEmpty()) return BigDecimal.ZERO.setScale(2)
        val sorted = values.sorted()
        val index = ((sorted.size - 1) * percentile).toInt().coerceIn(0, sorted.size - 1)
        return sorted[index].money()
    }

    fun detectAnomalies(transactions: List<Transaction>): List<String> {
        val amounts = transactions.map { it.amount.toDouble() }
        if (amounts.size < 8) return emptyList()
        val avg = amounts.average()
        val variance = amounts.map { (it - avg).pow(2) }.average()
        val std = sqrt(variance)
        if (std == 0.0) return emptyList()
        return transactions
            .filter { txn ->
                val z = (txn.amount.toDouble() - avg) / std
                z >= 2.5
            }
            .mapNotNull { it.id?.toString() }
    }

    fun forecastMape(monthlyActuals: List<BigDecimal>): BigDecimal? {
        if (monthlyActuals.size < 3) return null
        val pairs = monthlyActuals
            .zipWithNext { previous, current -> previous to current }
            .filter { (_, actual) -> actual > BigDecimal.ZERO }
        if (pairs.isEmpty()) return null
        val errors = pairs.map { (forecast, actual) ->
            actual.subtract(forecast).abs()
                .divide(actual, 6, RoundingMode.HALF_UP)
        }
        return errors.reduce(BigDecimal::add)
            .divide(BigDecimal(errors.size), 6, RoundingMode.HALF_UP)
            .multiply(BigDecimal(100))
            .setScale(2, RoundingMode.HALF_UP)
    }

    private fun BigDecimal.money(): BigDecimal = setScale(2, RoundingMode.HALF_UP)
}
