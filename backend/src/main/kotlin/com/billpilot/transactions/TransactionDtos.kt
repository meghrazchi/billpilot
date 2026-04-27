package com.billpilot.transactions

import com.fasterxml.jackson.annotation.JsonCreator
import com.fasterxml.jackson.annotation.JsonProperty
import jakarta.validation.constraints.DecimalMin
import jakarta.validation.constraints.NotNull
import java.math.BigDecimal
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

data class TransactionRequest @JsonCreator constructor(
    @JsonProperty("accountId") @field:NotNull val accountId: UUID? = null,
    @JsonProperty("destinationAccountId") val destinationAccountId: UUID? = null,
    @JsonProperty("type") @field:NotNull val type: TransactionType = TransactionType.EXPENSE,
    @JsonProperty("categoryId") val categoryId: UUID? = null,
    @JsonProperty("amount") @field:DecimalMin("0.01") val amount: BigDecimal = BigDecimal.ZERO,
    @JsonProperty("currency") val currency: String? = null,
    @JsonProperty("date") val date: LocalDate = LocalDate.now(),
    @JsonProperty("description") val description: String? = null,
    @JsonProperty("notes") val notes: String? = null,
    @JsonProperty("tags") val tags: Set<String> = emptySet(),
    @JsonProperty("attachmentUrl") val attachmentUrl: String? = null,
    @JsonProperty("priorAttachmentUrls") val priorAttachmentUrls: List<String>? = null
)

data class BulkUpdateTransactionsRequest @JsonCreator constructor(
    @JsonProperty("transactionIds") val transactionIds: List<UUID> = emptyList(),
    @JsonProperty("categoryId") val categoryId: UUID? = null,
    @JsonProperty("addTags") val addTags: Set<String> = emptySet(),
    @JsonProperty("removeTags") val removeTags: Set<String> = emptySet()
)

data class BulkDeleteTransactionsRequest @JsonCreator constructor(
    @JsonProperty("transactionIds") val transactionIds: List<UUID> = emptyList()
)

data class TransactionResponse(
    val id: UUID,
    val tenantId: UUID,
    val accountId: UUID,
    val accountName: String,
    val destinationAccountId: UUID?,
    val destinationAccountName: String?,
    val type: TransactionType,
    val categoryId: UUID?,
    val categoryName: String?,
    val categoryIcon: String?,
    val categoryColor: String?,
    val categoryIsDefault: Boolean?,
    val amount: BigDecimal,
    val currency: String,
    val date: LocalDate,
    val description: String?,
    val notes: String?,
    val tags: Set<String>,
    val attachmentUrl: String?,
    val priorAttachmentUrls: List<String>,
    val createdBy: String,
    val createdAt: Instant,
    val updatedAt: Instant
)

data class TransactionPageResponse(
    val items: List<TransactionResponse>,
    val page: Int,
    val size: Int,
    val totalItems: Int,
    val totalPages: Int
)

data class BulkActionResponse(
    val updated: Int = 0,
    val deleted: Int = 0
)
