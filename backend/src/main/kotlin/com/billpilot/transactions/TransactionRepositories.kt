package com.billpilot.transactions

import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.JpaSpecificationExecutor
import org.springframework.data.jpa.repository.Query
import java.time.LocalDate
import java.util.UUID

interface CategoryUsageCountProjection {
    val categoryId: UUID
    val usageCount: Long
}

interface TransactionRepository : JpaRepository<Transaction, UUID>, JpaSpecificationExecutor<Transaction> {
    @Query(
        """
        select distinct t
        from Transaction t
        left join fetch t.account
        left join fetch t.destinationAccount
        left join fetch t.category
        where t.workspace.id = :workspaceId
        order by t.date desc, t.createdAt desc
        """
    )
    fun findReportTransactions(workspaceId: UUID): List<Transaction>

    fun findByIdAndWorkspaceId(id: UUID, workspaceId: UUID): Transaction?
    fun findByIdInAndWorkspaceId(ids: List<UUID>, workspaceId: UUID): List<Transaction>
    fun countByCategoryId(categoryId: UUID): Long
    fun findByWorkspaceIdAndTypeAndDateBetween(workspaceId: UUID, type: TransactionType, from: LocalDate, to: LocalDate): List<Transaction>

    @Query(
        """
        select t.category.id as categoryId, count(t) as usageCount
        from Transaction t
        where t.workspace.id = :workspaceId
          and t.category.id in :categoryIds
        group by t.category.id
        """
    )
    fun countByWorkspaceAndCategoryIds(
        workspaceId: UUID,
        categoryIds: List<UUID>
    ): List<CategoryUsageCountProjection>
}
