package com.billpilot.transactions

import org.springframework.data.jpa.repository.JpaRepository
import java.time.LocalDate
import java.util.UUID

interface TransactionRepository : JpaRepository<Transaction, UUID> {
    fun findByWorkspaceIdOrderByDateDescCreatedAtDesc(workspaceId: UUID): List<Transaction>
    fun findByIdAndWorkspaceId(id: UUID, workspaceId: UUID): Transaction?
    fun findByIdInAndWorkspaceId(ids: List<UUID>, workspaceId: UUID): List<Transaction>
    fun countByCategoryId(categoryId: UUID): Long
    fun findByWorkspaceIdAndTypeAndDateBetween(workspaceId: UUID, type: TransactionType, from: LocalDate, to: LocalDate): List<Transaction>
}
