package com.billpilot.receipts

import com.billpilot.transactions.TransactionResponse
import jakarta.validation.Valid
import org.springframework.core.io.Resource
import org.springframework.http.HttpHeaders
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.multipart.MultipartFile
import java.util.UUID

@RestController
@RequestMapping("/api/receipts")
class ReceiptController(private val receiptService: ReceiptService) {
    @PostMapping("/attachments")
    fun upload(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestParam("file") file: MultipartFile
    ): AttachmentResponse = receiptService.upload(jwt, workspaceId, file)

    @PostMapping("/extractions")
    fun extract(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @Valid @RequestBody request: CreateReceiptExtractionRequest
    ): ReceiptExtractionResponse = receiptService.extract(jwt, workspaceId, request)

    @GetMapping("/extractions/{extractionId}")
    fun getExtraction(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable extractionId: UUID
    ): ReceiptExtractionResponse = receiptService.getExtraction(jwt, workspaceId, extractionId)

    @PostMapping("/extractions/{extractionId}/confirm-transaction")
    fun confirmTransaction(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable extractionId: UUID,
        @Valid @RequestBody request: ConfirmReceiptTransactionRequest
    ): TransactionResponse = receiptService.confirmTransaction(jwt, workspaceId, extractionId, request)
}

@RestController
@RequestMapping("/api/public/attachments")
class PublicAttachmentController(private val receiptService: ReceiptService) {
    @GetMapping("/{accessToken}/content")
    fun content(@PathVariable accessToken: String): ResponseEntity<Resource> {
        val (resource, contentType) = receiptService.contentByToken(accessToken)
        return ResponseEntity.ok()
            .header(HttpHeaders.CACHE_CONTROL, "public, max-age=86400")
            .contentType(MediaType.parseMediaType(contentType))
            .body(resource)
    }
}

