package com.billpilot.receipts

import com.billpilot.categories.CategoryRepository
import com.billpilot.transactions.TransactionRequest
import com.billpilot.transactions.TransactionResponse
import com.billpilot.transactions.TransactionService
import com.billpilot.transactions.TransactionType
import com.billpilot.workspaces.WorkspaceMembershipRepository
import com.billpilot.workspaces.WorkspaceRepository
import com.billpilot.workspaces.WorkspaceRole
import com.fasterxml.jackson.databind.ObjectMapper
import org.springframework.beans.factory.annotation.Value
import org.springframework.core.io.FileSystemResource
import org.springframework.core.io.Resource
import org.springframework.http.HttpStatus
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.multipart.MultipartFile
import org.springframework.web.server.ResponseStatusException
import java.math.BigDecimal
import java.math.RoundingMode
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.security.MessageDigest
import java.time.Instant
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeParseException
import java.util.Locale
import java.util.Base64
import java.util.UUID

@Service
class ReceiptService(
    private val workspaceRepository: WorkspaceRepository,
    private val membershipRepository: WorkspaceMembershipRepository,
    private val attachmentRepository: AttachmentRepository,
    private val extractionRepository: ReceiptExtractionRepository,
    private val categoryRepository: CategoryRepository,
    private val transactionService: TransactionService,
    private val openAiClient: OpenAiReceiptExtractionClient,
    private val objectMapper: ObjectMapper,
    @Value("\${attachments.storage-dir}") storageDir: String
) {
    private val storageRoot: Path = Path.of(storageDir).toAbsolutePath().normalize()

    init {
        Files.createDirectories(storageRoot)
    }

    @Transactional
    fun upload(jwt: Jwt, workspaceId: UUID, file: MultipartFile): AttachmentResponse {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        if (file.isEmpty) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Uploaded file is empty")
        }

        val workspace = workspaceRepository.findById(workspaceId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found") }
        val originalFilename = (file.originalFilename ?: "receipt").take(255)
        val contentType = (file.contentType ?: "application/octet-stream").take(120)
        val bytes = file.bytes
        val sha256 = bytes.sha256()
        val extension = originalFilename.substringAfterLast('.', "").lowercase().takeIf { it.isNotBlank() } ?: "bin"
        val filename = "${UUID.randomUUID()}.$extension"
        val absolutePath = storageRoot.resolve(filename).normalize()
        file.inputStream.use { input ->
            Files.copy(input, absolutePath, StandardCopyOption.REPLACE_EXISTING)
        }

        val attachment = attachmentRepository.save(
            Attachment(
                workspace = workspace,
                originalFilename = originalFilename,
                contentType = contentType,
                sizeBytes = file.size,
                sha256 = sha256,
                accessToken = Base64.getUrlEncoder().withoutPadding().encodeToString(UUID.randomUUID().toString().toByteArray()).take(48),
                storagePath = absolutePath.toString(),
                createdBy = jwt.subject
            )
        )

        return attachment.toResponse()
    }

    @Transactional
    fun extract(jwt: Jwt, workspaceId: UUID, request: CreateReceiptExtractionRequest): ReceiptExtractionResponse {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val attachmentId = request.attachmentId ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "attachmentId is required")
        val attachment = attachmentRepository.findByIdAndWorkspaceId(attachmentId, workspaceId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Attachment not found")

        val bytes = Files.readAllBytes(Path.of(attachment.storagePath))
        val categories = categoryRepository.findByWorkspaceIdOrderByTypeAscNameAsc(workspaceId)
            .filter { !it.isArchived }
            .map {
                CategoryOption(
                    id = (it.id ?: UUID.randomUUID()).toString(),
                    name = it.name,
                    type = it.type.name
                )
            }

        val extractionResult = openAiClient.extract(bytes, attachment.contentType, categories)
        val responseData = extractionResult.toReceiptData()
        val warnings = extractionResult.warnings.filter { it.isNotBlank() }
        val confidence = extractionResult.confidence
        val extraction = extractionRepository.save(
            ReceiptExtraction(
                workspace = attachment.workspace,
                attachment = attachment,
                status = ReceiptExtractionStatus.COMPLETED,
                model = null,
                resultJson = objectMapper.writeValueAsString(responseData),
                warningsJson = objectMapper.writeValueAsString(warnings),
                confidenceJson = objectMapper.writeValueAsString(confidence),
                createdBy = jwt.subject
            )
        )

        return extraction.toResponse(objectMapper)
    }

    @Transactional(readOnly = true)
    fun getExtraction(jwt: Jwt, workspaceId: UUID, extractionId: UUID): ReceiptExtractionResponse {
        requireMembership(jwt, workspaceId)
        val extraction = extractionRepository.findByIdAndWorkspaceId(extractionId, workspaceId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Receipt extraction not found")
        return extraction.toResponse(objectMapper)
    }

    @Transactional
    fun confirmTransaction(
        jwt: Jwt,
        workspaceId: UUID,
        extractionId: UUID,
        request: ConfirmReceiptTransactionRequest
    ): TransactionResponse {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val extraction = extractionRepository.findByIdAndWorkspaceId(extractionId, workspaceId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Receipt extraction not found")
        if (extraction.status == ReceiptExtractionStatus.CONFIRMED) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "This extraction was already confirmed")
        }
        val accountId = request.accountId ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "accountId is required")
        val date = request.date ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "date is required")
        if (request.type == TransactionType.TRANSFER) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Transfer is not supported for receipt confirmations")
        }

        val attachmentUrl = "/api/public/attachments/${extraction.attachment.accessToken}/content"
        val created = transactionService.createSystem(
            workspaceId = workspaceId,
            createdBy = jwt.subject,
            request = TransactionRequest(
                accountId = accountId,
                destinationAccountId = null,
                type = request.type,
                categoryId = request.categoryId,
                amount = request.amount,
                currency = request.currency,
                date = date,
                description = request.description,
                notes = request.notes,
                tags = request.tags,
                attachmentUrl = attachmentUrl
            )
        )

        extraction.status = ReceiptExtractionStatus.CONFIRMED
        extraction.confirmedBy = jwt.subject
        extraction.confirmedAt = Instant.now()
        return created
    }

    @Transactional(readOnly = true)
    fun contentByToken(accessToken: String): Pair<Resource, String> {
        val attachment = attachmentRepository.findByAccessToken(accessToken)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Attachment not found")
        val resource = FileSystemResource(attachment.storagePath)
        if (!resource.exists()) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Attachment file does not exist")
        }
        return resource to attachment.contentType
    }

    private fun requireMembership(jwt: Jwt, workspaceId: UUID) {
        if (!membershipRepository.existsByWorkspaceIdAndUserSubject(workspaceId, jwt.subject)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Forbidden")
        }
    }

    private fun requireAtLeast(jwt: Jwt, workspaceId: UUID, role: WorkspaceRole) {
        val membership = membershipRepository.findByWorkspaceIdAndUserSubject(workspaceId, jwt.subject)
            ?: throw ResponseStatusException(HttpStatus.FORBIDDEN, "Forbidden")
        if (membership.role.ordinal > role.ordinal) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Forbidden")
        }
    }

    private fun Attachment.toResponse(): AttachmentResponse =
        AttachmentResponse(
            id = id ?: throw IllegalStateException("Attachment ID is missing"),
            originalFilename = originalFilename,
            contentType = contentType,
            sizeBytes = sizeBytes,
            createdAt = createdAt,
            attachmentUrl = "/api/public/attachments/${accessToken}/content"
        )

    private fun ReceiptExtraction.toResponse(objectMapper: ObjectMapper): ReceiptExtractionResponse {
        val result = resultJson?.takeIf { it.isNotBlank() }?.let { objectMapper.readValue(it, ReceiptExtractionData::class.java) }
        val warnings = warningsJson?.takeIf { it.isNotBlank() }?.let {
            objectMapper.readerForListOf(String::class.java).readValue<List<String>>(it)
        } ?: emptyList()
        val confidence = confidenceJson?.takeIf { it.isNotBlank() }?.let {
            objectMapper.readValue(it, ReceiptExtractionConfidence::class.java)
        }
        return ReceiptExtractionResponse(
            id = id ?: throw IllegalStateException("Receipt extraction ID is missing"),
            attachmentId = attachment.id ?: throw IllegalStateException("Attachment ID is missing"),
            attachmentContentType = attachment.contentType,
            attachmentUrl = "/api/public/attachments/${attachment.accessToken}/content",
            status = status,
            model = model,
            data = result,
            warnings = warnings,
            confidence = confidence,
            createdAt = createdAt,
            confirmedAt = confirmedAt
        )
    }

    private fun AiReceiptExtraction.toReceiptData(): ReceiptExtractionData =
        ReceiptExtractionData(
            docType = docType,
            suggestedTarget = suggestedTarget,
            languageHint = languageHint?.clean(),
            merchantName = merchantName?.clean(),
            transactionTypeHint = if (transactionTypeHint == TransactionType.TRANSFER) TransactionType.EXPENSE else transactionTypeHint,
            transactionDate = transactionDate.toLocalDateOrNull(),
            invoiceDate = invoiceDate.toLocalDateOrNull(),
            dueOrDebitDate = dueOrDebitDate.toLocalDateOrNull(),
            currency = currency?.uppercase()?.take(3),
            total = total?.normalizeMoney(),
            taxTotal = taxTotal?.normalizeMoney(),
            tip = tip?.normalizeMoney(),
            paymentHint = paymentHint,
            categoryIdSuggestion = categorySuggestion.categoryId.toUuidOrNull(),
            categoryNameGuess = categorySuggestion.categoryNameGuess?.clean(),
            categoryMatchType = categorySuggestion.matchType?.clean(),
            categoryReason = categorySuggestion.reason?.clean(),
            items = items
                .mapNotNull { row ->
                    val description = row.description?.clean() ?: return@mapNotNull null
                    ReceiptLineItem(
                        description = description,
                        quantity = row.quantity?.normalizeMoney(),
                        unitPrice = row.unitPrice?.normalizeMoney(),
                        amount = row.amount?.normalizeMoney()
                    )
                },
            itemCount = items.count { !it.description.isNullOrBlank() },
            references = references.filter { it.type.isNotBlank() && it.value.isNotBlank() }
        )
}

private fun ByteArray.sha256(): String {
    val digest = MessageDigest.getInstance("SHA-256").digest(this)
    return digest.joinToString("") { byte -> "%02x".format(byte) }
}

internal fun String?.toLocalDateOrNull(): LocalDate? {
    if (this.isNullOrBlank()) return null
    val value = trim()
    if (isAmbiguousNumericDayMonth(value)) return null
    parseLocalDate(value)?.let { return it }

    val dateOnly = value.substringBefore('T').substringBefore(' ')
    if (dateOnly != value) {
        parseLocalDate(dateOnly)?.let { return it }
    }

    val normalized = value
        .replace(',', ' ')
        .replace(Regex("\\s+"), " ")
        .trim()

    return parseLocalDate(normalized)
}

private fun isAmbiguousNumericDayMonth(value: String): Boolean {
    val match = Regex("^(\\d{1,2})[./-](\\d{1,2})[./-](\\d{4})$").matchEntire(value) ?: return false
    val first = match.groupValues[1].toIntOrNull() ?: return false
    val second = match.groupValues[2].toIntOrNull() ?: return false
    return first in 1..12 && second in 1..12
}

private fun parseLocalDate(value: String): LocalDate? {
    val formatters = listOf(
        DateTimeFormatter.ISO_LOCAL_DATE,
        DateTimeFormatter.ofPattern("d.M.uuuu"),
        DateTimeFormatter.ofPattern("d/M/uuuu"),
        DateTimeFormatter.ofPattern("M/d/uuuu"),
        DateTimeFormatter.ofPattern("d-M-uuuu"),
        DateTimeFormatter.ofPattern("M-d-uuuu"),
        DateTimeFormatter.ofPattern("uuuu/M/d"),
        DateTimeFormatter.ofPattern("uuuu.M.d"),
        DateTimeFormatter.ofPattern("uuuu-M-d"),
        DateTimeFormatter.ofPattern("MMM d uuuu", Locale.ENGLISH),
        DateTimeFormatter.ofPattern("MMMM d uuuu", Locale.ENGLISH),
        DateTimeFormatter.ofPattern("d MMM uuuu", Locale.ENGLISH),
        DateTimeFormatter.ofPattern("d MMMM uuuu", Locale.ENGLISH)
    )

    return formatters.firstNotNullOfOrNull { formatter ->
        try {
            LocalDate.parse(value, formatter)
        } catch (_: DateTimeParseException) {
            null
        }
    }
}

private fun String?.toUuidOrNull(): UUID? =
    try {
        this?.trim()?.takeIf { it.isNotBlank() }?.let(UUID::fromString)
    } catch (_: IllegalArgumentException) {
        null
    }

private fun String.clean(): String? = trim().takeIf { it.isNotBlank() }

private fun BigDecimal.normalizeMoney(): BigDecimal = setScale(2, RoundingMode.HALF_UP)
