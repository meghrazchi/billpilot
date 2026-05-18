package com.billpilot.invoices

import com.billpilot.recurringpayments.InvoiceTemplate
import com.fasterxml.jackson.annotation.JsonCreator
import com.fasterxml.jackson.annotation.JsonProperty
import jakarta.validation.constraints.DecimalMin
import jakarta.validation.constraints.NotBlank
import java.math.BigDecimal
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

data class InvoiceCreateRequest @JsonCreator constructor(
    @JsonProperty("customerName") @field:NotBlank val customerName: String = "",
    @JsonProperty("description") val description: String? = null,
    @JsonProperty("notes") val notes: String? = null,
    @JsonProperty("amount") @field:DecimalMin("0.01") val amount: BigDecimal = BigDecimal.ZERO,
    @JsonProperty("currency") @field:NotBlank val currency: String = "USD",
    @JsonProperty("issueDate") val issueDate: LocalDate = LocalDate.now(),
    @JsonProperty("dueDate") val dueDate: LocalDate = LocalDate.now(),
    @JsonProperty("status") val status: InvoiceStatus? = null
)

data class InvoiceUpdateRequest @JsonCreator constructor(
    @JsonProperty("customerName") @field:NotBlank val customerName: String = "",
    @JsonProperty("description") val description: String? = null,
    @JsonProperty("notes") val notes: String? = null,
    @JsonProperty("amount") @field:DecimalMin("0.01") val amount: BigDecimal = BigDecimal.ZERO,
    @JsonProperty("currency") @field:NotBlank val currency: String = "USD",
    @JsonProperty("issueDate") val issueDate: LocalDate = LocalDate.now(),
    @JsonProperty("dueDate") val dueDate: LocalDate = LocalDate.now(),
    @JsonProperty("status") val status: InvoiceStatus? = null
)

data class InvoicePaymentRequest @JsonCreator constructor(
    @JsonProperty("amount") @field:DecimalMin("0.01") val amount: BigDecimal = BigDecimal.ZERO,
    @JsonProperty("paidAt") val paidAt: LocalDate = LocalDate.now(),
    @JsonProperty("reference") val reference: String? = null,
    @JsonProperty("transactionId") val transactionId: UUID? = null
)

data class InvoiceReminderRequest @JsonCreator constructor(
    @JsonProperty("channel") @field:NotBlank val channel: String = "EMAIL",
    @JsonProperty("recipient") val recipient: String? = null,
    @JsonProperty("message") val message: String? = null
)

data class InvoiceResponse(
    val id: UUID,
    val tenantId: UUID,
    val customerName: String,
    val description: String?,
    val notes: String?,
    val amount: BigDecimal,
    val paidAmount: BigDecimal,
    val outstandingAmount: BigDecimal,
    val currency: String,
    val issueDate: LocalDate,
    val dueDate: LocalDate,
    val settledAt: LocalDate?,
    val status: InvoiceStatus,
    val source: InvoiceSource,
    val recurringRuleId: UUID?,
    val reminderCount: Int,
    val lastReminderAt: Instant?,
    val createdBy: String,
    val createdAt: Instant,
    val updatedAt: Instant
)

data class InvoicePaymentResponse(
    val id: UUID,
    val invoiceId: UUID,
    val amount: BigDecimal,
    val paidAt: LocalDate,
    val reference: String?,
    val transactionId: UUID?,
    val recordedBy: String,
    val createdAt: Instant
)

data class InvoiceReminderResponse(
    val id: UUID,
    val invoiceId: UUID,
    val channel: String,
    val recipient: String?,
    val message: String?,
    val sentBy: String,
    val sentAt: Instant
)

data class InvoiceDetailResponse(
    val invoice: InvoiceResponse,
    val payments: List<InvoicePaymentResponse>,
    val reminders: List<InvoiceReminderResponse>
)

data class InvoiceSummaryStatsResponse(
    val openCount: Int,
    val overdueCount: Int,
    val outstandingTotal: BigDecimal,
    val currency: String?
)

data class CreateInvoiceFromTemplateRequest(
    val template: InvoiceTemplate,
    val issueDate: LocalDate,
    val dueDate: LocalDate,
    val recurringRuleId: UUID?
)
