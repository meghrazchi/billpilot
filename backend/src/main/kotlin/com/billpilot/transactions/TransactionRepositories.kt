package com.billpilot.transactions

import org.springframework.data.jpa.repository.JpaRepository
import java.util.UUID

interface TransactionRepository : JpaRepository<Transaction, UUID> {
    fun findByWorkspaceIdOrderByDateDescCreatedAtDesc(workspaceId: UUID): List<Transaction>
    fun findByIdAndWorkspaceId(id: UUID, workspaceId: UUID): Transaction?
    fun findByIdInAndWorkspaceId(ids: List<UUID>, workspaceId: UUID): List<Transaction>
    fun countByCategoryId(categoryId: UUID): Long
}
