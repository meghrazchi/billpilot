package com.billpilot.recurringpayments

import com.billpilot.transactions.TransactionRequest
import com.fasterxml.jackson.annotation.JsonCreator
import com.fasterxml.jackson.annotation.JsonProperty
import jakarta.validation.Valid
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.NotNull
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

data class InvoiceTemplate @JsonCreator constructor(
    @JsonProperty("customerName") @field:NotBlank val customerName: String = "",
    @JsonProperty("description") val description: String? = null,
    @JsonProperty("amount") val amount: String = "0.00",
    @JsonProperty("currency") val currency: String = "USD"
)

data class RecurringRuleRequest @JsonCreator constructor(
    @JsonProperty("name") @field:NotBlank val name: String = "",
    @JsonProperty("targetType") @field:NotNull val targetType: RecurringTargetType = RecurringTargetType.TRANSACTION,
    @JsonProperty("frequency") @field:NotNull val frequency: RecurringFrequency = RecurringFrequency.MONTHLY,
    @JsonProperty("startDate") val startDate: LocalDate = LocalDate.now(),
    @JsonProperty("endDate") val endDate: LocalDate? = null,
    @JsonProperty("nextRunAt") val nextRunAt: LocalDate? = null,
    @JsonProperty("transactionTemplate") @field:Valid val transactionTemplate: TransactionRequest? = null,
    @JsonProperty("invoiceTemplate") @field:Valid val invoiceTemplate: InvoiceTemplate? = null
)

data class RecurringRuleResponse(
    val id: UUID,
    val tenantId: UUID,
    val name: String,
    val targetType: RecurringTargetType,
    val frequency: RecurringFrequency,
    val startDate: LocalDate,
    val endDate: LocalDate?,
    val nextRunAt: LocalDate,
    val isPaused: Boolean,
    val templateData: String,
    val lastError: String?,
    val createdBy: String,
    val createdAt: Instant,
    val updatedAt: Instant,
    val recentRuns: List<RecurringRunResponse>
)

data class RecurringRunResponse(
    val id: UUID,
    val status: RecurringRunStatus,
    val targetId: UUID?,
    val message: String?,
    val runAt: Instant
)

data class WorkspaceRecurringRunResponse(
    val id: UUID,
    val ruleId: UUID,
    val ruleName: String,
    val status: RecurringRunStatus,
    val message: String?,
    val runAt: Instant
)
