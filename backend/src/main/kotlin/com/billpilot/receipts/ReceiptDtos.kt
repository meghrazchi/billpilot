package com.billpilot.receipts

import com.billpilot.transactions.TransactionType
import com.fasterxml.jackson.annotation.JsonCreator
import com.fasterxml.jackson.annotation.JsonProperty
import jakarta.validation.constraints.DecimalMin
import jakarta.validation.constraints.NotNull
import java.math.BigDecimal
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

data class AttachmentResponse(
    val id: UUID,
    val originalFilename: String,
    val contentType: String,
    val sizeBytes: Long,
    val createdAt: Instant,
    val attachmentUrl: String
)

data class CreateReceiptExtractionRequest @JsonCreator constructor(
    @JsonProperty("attachmentId") @field:NotNull val attachmentId: UUID? = null
)

data class ConfirmReceiptTransactionRequest @JsonCreator constructor(
    @JsonProperty("accountId") @field:NotNull val accountId: UUID? = null,
    @JsonProperty("type") @field:NotNull val type: TransactionType = TransactionType.EXPENSE,
    @JsonProperty("categoryId") val categoryId: UUID? = null,
    @JsonProperty("amount") @field:DecimalMin("0.01") val amount: BigDecimal = BigDecimal.ZERO,
    @JsonProperty("currency") val currency: String? = null,
    @JsonProperty("date") @field:NotNull val date: LocalDate? = null,
    @JsonProperty("description") val description: String? = null,
    @JsonProperty("notes") val notes: String? = null,
    @JsonProperty("tags") val tags: Set<String> = emptySet()
)

data class ReceiptExtractionResponse(
    val id: UUID,
    val attachmentId: UUID,
    val attachmentContentType: String,
    val attachmentUrl: String,
    val status: ReceiptExtractionStatus,
    val model: String?,
    val data: ReceiptExtractionData?,
    val warnings: List<String>,
    val confidence: ReceiptExtractionConfidence?,
    val createdAt: Instant,
    val confirmedAt: Instant?
)

data class ReceiptExtractionData(
    val docType: ReceiptDocType,
    val suggestedTarget: ReceiptSuggestedTarget,
    val languageHint: String?,
    val merchantName: String?,
    val transactionTypeHint: TransactionType,
    val transactionDate: LocalDate?,
    val invoiceDate: LocalDate?,
    val dueOrDebitDate: LocalDate?,
    val currency: String?,
    val total: BigDecimal?,
    val taxTotal: BigDecimal?,
    val tip: BigDecimal?,
    val paymentHint: ReceiptPaymentHint?,
    val categoryIdSuggestion: UUID?,
    val categoryNameGuess: String?,
    val categoryMatchType: String?,
    val categoryReason: String?,
    val items: List<ReceiptLineItem>,
    val itemCount: Int,
    val references: List<ReceiptReference>
)

data class ReceiptLineItem(
    val description: String,
    val quantity: BigDecimal?,
    val unitPrice: BigDecimal?,
    val amount: BigDecimal?
)

data class ReceiptReference(
    val type: String,
    val value: String
)

data class ReceiptExtractionConfidence(
    val overall: BigDecimal?,
    val merchant: BigDecimal?,
    val total: BigDecimal?,
    val currency: BigDecimal?,
    val date: BigDecimal?,
    val items: BigDecimal?
)

data class AiReceiptExtraction(
    val docType: ReceiptDocType = ReceiptDocType.UNKNOWN,
    val suggestedTarget: ReceiptSuggestedTarget = ReceiptSuggestedTarget.TRANSACTION,
    val languageHint: String? = null,
    val merchantName: String? = null,
    val transactionTypeHint: TransactionType = TransactionType.EXPENSE,
    val transactionDate: String? = null,
    val invoiceDate: String? = null,
    val dueOrDebitDate: String? = null,
    val currency: String? = null,
    val total: BigDecimal? = null,
    val taxTotal: BigDecimal? = null,
    val tip: BigDecimal? = null,
    val paymentHint: ReceiptPaymentHint? = null,
    val categorySuggestion: AiCategorySuggestion = AiCategorySuggestion(),
    val items: List<AiReceiptLineItem> = emptyList(),
    val references: List<ReceiptReference> = emptyList(),
    val warnings: List<String> = emptyList(),
    val confidence: ReceiptExtractionConfidence? = null
)

data class AiCategorySuggestion(
    val categoryId: String? = null,
    val categoryNameGuess: String? = null,
    val matchType: String? = null,
    val reason: String? = null
)

data class AiReceiptLineItem(
    val description: String? = null,
    val quantity: BigDecimal? = null,
    val unitPrice: BigDecimal? = null,
    val amount: BigDecimal? = null
)

