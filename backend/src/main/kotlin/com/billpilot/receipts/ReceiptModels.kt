package com.billpilot.receipts

import com.billpilot.workspaces.Workspace
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.EnumType
import jakarta.persistence.Enumerated
import jakarta.persistence.FetchType
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.JoinColumn
import jakarta.persistence.ManyToOne
import jakarta.persistence.Table
import java.time.Instant
import java.util.UUID

enum class ReceiptDocType {
    RECEIPT,
    INVOICE,
    BILL_NOTICE,
    UNKNOWN
}

enum class ReceiptSuggestedTarget {
    TRANSACTION,
    INVOICE
}

enum class ReceiptExtractionStatus {
    COMPLETED,
    FAILED,
    CONFIRMED
}

enum class ReceiptPaymentHint {
    CASH,
    CARD,
    BANK_TRANSFER,
    DIRECT_DEBIT,
    UNKNOWN
}

@Entity
@Table(
    name = "attachments",
    indexes = [
        Index(name = "idx_attachments_workspace_created_at", columnList = "workspace_id,createdAt"),
        Index(name = "idx_attachments_workspace_sha256", columnList = "workspace_id,sha256"),
        Index(name = "idx_attachments_access_token", columnList = "accessToken", unique = true)
    ]
)
class Attachment(
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    var id: UUID? = null,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    var workspace: Workspace,

    @Column(nullable = false, length = 255)
    var originalFilename: String,

    @Column(nullable = false, length = 120)
    var contentType: String,

    @Column(nullable = false)
    var sizeBytes: Long,

    @Column(nullable = false, length = 64)
    var sha256: String,

    @Column(nullable = false, length = 64)
    var accessToken: String,

    @Column(nullable = false, length = 500)
    var storagePath: String,

    @Column(nullable = false)
    var createdBy: String,

    @Column(nullable = false)
    var createdAt: Instant = Instant.now()
)

@Entity
@Table(
    name = "receipt_extractions",
    indexes = [
        Index(name = "idx_receipt_extractions_workspace_created_at", columnList = "workspace_id,createdAt"),
        Index(name = "idx_receipt_extractions_workspace_attachment", columnList = "workspace_id,attachment_id")
    ]
)
class ReceiptExtraction(
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    var id: UUID? = null,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    var workspace: Workspace,

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "attachment_id", nullable = false)
    var attachment: Attachment,

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    var status: ReceiptExtractionStatus,

    @Column(length = 120)
    var model: String? = null,

    @Column(columnDefinition = "text")
    var resultJson: String? = null,

    @Column(columnDefinition = "text")
    var warningsJson: String? = null,

    @Column(columnDefinition = "text")
    var confidenceJson: String? = null,

    @Column(nullable = false)
    var createdBy: String,

    @Column(nullable = false)
    var createdAt: Instant = Instant.now(),

    @Column
    var confirmedBy: String? = null,

    @Column
    var confirmedAt: Instant? = null
)

