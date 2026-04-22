package com.billpilot.budgets

import com.fasterxml.jackson.annotation.JsonCreator
import com.fasterxml.jackson.annotation.JsonProperty
import jakarta.validation.constraints.DecimalMin
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import jakarta.validation.constraints.NotNull
import java.math.BigDecimal
import java.time.Instant
import java.util.UUID

data class BudgetRequest @JsonCreator constructor(
    @JsonProperty("categoryId") @field:NotNull val categoryId: UUID? = null,
    @JsonProperty("month") @field:Min(1) @field:Max(12) val month: Int = 1,
    @JsonProperty("year") @field:Min(2000) @field:Max(2100) val year: Int = 2026,
    @JsonProperty("plannedAmount") @field:DecimalMin("0.01") val plannedAmount: BigDecimal = BigDecimal.ZERO,
    @JsonProperty("alertThresholdPercent") @field:Min(1) @field:Max(100) val alertThresholdPercent: Int = 80
)

data class BudgetTemplateRequest @JsonCreator constructor(
    @JsonProperty("sourceMonth") @field:Min(1) @field:Max(12) val sourceMonth: Int = 1,
    @JsonProperty("sourceYear") @field:Min(2000) @field:Max(2100) val sourceYear: Int = 2026,
    @JsonProperty("targetMonth") @field:Min(1) @field:Max(12) val targetMonth: Int = 1,
    @JsonProperty("targetYear") @field:Min(2000) @field:Max(2100) val targetYear: Int = 2026,
    @JsonProperty("overwrite") val overwrite: Boolean = false
)

data class BudgetResponse(
    val id: UUID,
    val tenantId: UUID,
    val categoryId: UUID,
    val categoryName: String,
    val month: Int,
    val year: Int,
    val plannedAmount: BigDecimal,
    val alertThresholdPercent: Int,
    val spentAmount: BigDecimal,
    val remainingAmount: BigDecimal,
    val percentUsed: Int,
    val isThresholdExceeded: Boolean,
    val isOverBudget: Boolean,
    val createdAt: Instant,
    val updatedAt: Instant
)

data class BudgetSummaryResponse(
    val month: Int,
    val year: Int,
    val plannedAmount: BigDecimal,
    val spentAmount: BigDecimal,
    val remainingAmount: BigDecimal,
    val percentUsed: Int,
    val thresholdExceededCount: Int,
    val overBudgetCount: Int,
    val budgets: List<BudgetResponse>
)
