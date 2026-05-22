package com.billpilot.receipts

import com.fasterxml.jackson.databind.ObjectMapper
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpHeaders
import org.springframework.http.MediaType
import org.springframework.stereotype.Component
import org.springframework.web.client.RestClient
import org.springframework.web.client.RestClientException
import org.springframework.web.server.ResponseStatusException
import org.springframework.http.HttpStatus
import java.util.Base64

data class CategoryOption(
    val id: String,
    val name: String,
    val type: String
)

@Component
class OpenAiReceiptExtractionClient(
    restClientBuilder: RestClient.Builder,
    private val objectMapper: ObjectMapper,
    private val receiptImagePreprocessor: ReceiptImagePreprocessor,
    @Value("\${openai.api-key}") private val apiKey: String,
    @Value("\${openai.model}") private val model: String,
    @Value("\${openai.vision-detail}") private val visionDetail: String
) {
    private val logger = LoggerFactory.getLogger(OpenAiReceiptExtractionClient::class.java)
    private val openAiClient = restClientBuilder
        .baseUrl("https://api.openai.com")
        .build()

    fun extract(fileBytes: ByteArray, contentType: String, categories: List<CategoryOption>): AiReceiptExtraction {
        if (apiKey.isBlank()) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "OPENAI_API_KEY is not configured")
        }
        val preparedImage = receiptImagePreprocessor.normalizeForVision(fileBytes, contentType)
        if (!receiptImagePreprocessor.isVisionSupportedImage(preparedImage.contentType)) {
            throw ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Unsupported receipt image format. Use PNG, JPEG, GIF, or WEBP."
            )
        }

        val categoriesJson = objectMapper.writeValueAsString(categories)
        val effectiveVisionDetail = when (visionDetail.trim().lowercase()) {
            "low" -> "high"
            "high", "auto" -> visionDetail.trim().lowercase()
            else -> "high"
        }
        val userPrompt = """
            Extract receipt/invoice data and return only valid JSON matching schema.
            The image may be in any language.
            Return transactionDate, invoiceDate, and dueOrDebitDate as ISO dates in yyyy-MM-dd format.
            The year must match the visible digits exactly. Do not infer or correct the year from context.
            If a visible date cannot be converted to yyyy-MM-dd with confidence, return null for that date.
            Always infer ISO currency code when possible.
            Suggest category only from the given category options.
            If uncertain, return null for categoryId.

            Available categories:
            $categoriesJson
        """.trimIndent()

        val base64 = Base64.getEncoder().encodeToString(preparedImage.bytes)
        val dataUrl = "data:${preparedImage.contentType};base64,$base64"
        val request = mapOf(
            "model" to model,
            "temperature" to 0.0,
            "messages" to listOf(
                mapOf(
                    "role" to "system",
                    "content" to "You are a financial document extraction assistant. Return strict JSON only."
                ),
                mapOf(
                    "role" to "user",
                    "content" to listOf(
                        mapOf("type" to "text", "text" to userPrompt),
                        mapOf(
                            "type" to "image_url",
                            "image_url" to mapOf(
                                "url" to dataUrl,
                                "detail" to effectiveVisionDetail
                            )
                        )
                    )
                )
            ),
            "response_format" to mapOf(
                "type" to "json_schema",
                "json_schema" to mapOf(
                    "name" to "receipt_extraction",
                    "strict" to true,
                    "schema" to schema()
                )
            )
        )

        return try {
            val response = openAiClient.post()
                .uri("/v1/chat/completions")
                .header(HttpHeaders.AUTHORIZATION, "Bearer $apiKey")
                .contentType(MediaType.APPLICATION_JSON)
                .body(request)
                .retrieve()
                .body(OpenAiChatCompletionResponse::class.java)
                ?: throw ResponseStatusException(HttpStatus.BAD_GATEWAY, "OpenAI response was empty")

            val payload = response.choices.firstOrNull()?.message?.content
                ?: throw ResponseStatusException(HttpStatus.BAD_GATEWAY, "OpenAI extraction result missing")

            objectMapper.readValue(payload, AiReceiptExtraction::class.java)
        } catch (exception: RestClientException) {
            logger.error("OpenAI receipt extraction failed", exception)
            throw ResponseStatusException(HttpStatus.BAD_GATEWAY, "AI extraction failed")
        } catch (exception: Exception) {
            logger.error("OpenAI extraction parse failed", exception)
            throw ResponseStatusException(HttpStatus.BAD_GATEWAY, "AI extraction result could not be parsed")
        }
    }

    private fun schema(): Map<String, Any> =
        mapOf(
            "type" to "object",
            "additionalProperties" to false,
            "properties" to mapOf(
                "docType" to enumType("RECEIPT", "INVOICE", "BILL_NOTICE", "UNKNOWN"),
                "suggestedTarget" to enumType("TRANSACTION", "INVOICE"),
                "languageHint" to nullableString(),
                "merchantName" to nullableString(),
                "transactionTypeHint" to enumType("INCOME", "EXPENSE", "TRANSFER"),
                "transactionDate" to nullableDateString(),
                "invoiceDate" to nullableDateString(),
                "dueOrDebitDate" to nullableDateString(),
                "currency" to nullableString(),
                "total" to nullableNumber(),
                "taxTotal" to nullableNumber(),
                "tip" to nullableNumber(),
                "paymentHint" to nullableEnumType("CASH", "CARD", "BANK_TRANSFER", "DIRECT_DEBIT", "UNKNOWN"),
                "categorySuggestion" to mapOf(
                    "type" to "object",
                    "additionalProperties" to false,
                    "properties" to mapOf(
                        "categoryId" to nullableString(),
                        "categoryNameGuess" to nullableString(),
                        "matchType" to nullableString(),
                        "reason" to nullableString()
                    ),
                    "required" to listOf("categoryId", "categoryNameGuess", "matchType", "reason")
                ),
                "items" to mapOf(
                    "type" to "array",
                    "items" to mapOf(
                        "type" to "object",
                        "additionalProperties" to false,
                        "properties" to mapOf(
                            "description" to nullableString(),
                            "quantity" to nullableNumber(),
                            "unitPrice" to nullableNumber(),
                            "amount" to nullableNumber()
                        ),
                        "required" to listOf("description", "quantity", "unitPrice", "amount")
                    )
                ),
                "references" to mapOf(
                    "type" to "array",
                    "items" to mapOf(
                        "type" to "object",
                        "additionalProperties" to false,
                        "properties" to mapOf(
                            "type" to mapOf("type" to "string"),
                            "value" to mapOf("type" to "string")
                        ),
                        "required" to listOf("type", "value")
                    )
                ),
                "warnings" to mapOf(
                    "type" to "array",
                    "items" to mapOf("type" to "string")
                ),
                "confidence" to mapOf(
                    "type" to listOf("object", "null"),
                    "additionalProperties" to false,
                    "properties" to mapOf(
                        "overall" to nullableNumber(),
                        "merchant" to nullableNumber(),
                        "total" to nullableNumber(),
                        "currency" to nullableNumber(),
                        "date" to nullableNumber(),
                        "items" to nullableNumber()
                    ),
                    "required" to listOf("overall", "merchant", "total", "currency", "date", "items")
                )
            ),
            "required" to listOf(
                "docType",
                "suggestedTarget",
                "languageHint",
                "merchantName",
                "transactionTypeHint",
                "transactionDate",
                "invoiceDate",
                "dueOrDebitDate",
                "currency",
                "total",
                "taxTotal",
                "tip",
                "paymentHint",
                "categorySuggestion",
                "items",
                "references",
                "warnings",
                "confidence"
            )
        )

    private fun enumType(vararg values: String): Map<String, Any> = mapOf("type" to "string", "enum" to values.toList())
    private fun nullableEnumType(vararg values: String): Map<String, Any> =
        mapOf("type" to listOf("string", "null"), "enum" to values.toList() + listOf(null))
    private fun nullableString(): Map<String, Any> = mapOf("type" to listOf("string", "null"))
    private fun nullableDateString(): Map<String, Any> =
        mapOf(
            "type" to listOf("string", "null"),
            "pattern" to "^\\d{4}-\\d{2}-\\d{2}$",
            "description" to "ISO date in yyyy-MM-dd format, or null if unknown"
        )
    private fun nullableNumber(): Map<String, Any> = mapOf("type" to listOf("number", "null"))
}

data class OpenAiChatCompletionResponse(
    val choices: List<OpenAiChoice> = emptyList()
)

data class OpenAiChoice(
    val message: OpenAiMessage = OpenAiMessage()
)

data class OpenAiMessage(
    val content: String? = null
)
