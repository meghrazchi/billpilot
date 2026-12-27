package com.billpilot.receipts

import org.springframework.data.jpa.repository.JpaRepository
import java.util.UUID

interface AttachmentRepository : JpaRepository<Attachment, UUID> {
    fun findByIdAndWorkspaceId(id: UUID, workspaceId: UUID): Attachment?
}

interface ReceiptExtractionRepository : JpaRepository<ReceiptExtraction, UUID> {
    fun findByIdAndWorkspaceId(id: UUID, workspaceId: UUID): ReceiptExtraction?
}

