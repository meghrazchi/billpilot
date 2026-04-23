package com.billpilot.accounts

import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query
import java.math.BigDecimal
import java.time.Instant
import java.util.UUID

interface AccountRepository : JpaRepository<Account, UUID> {
    fun findByWorkspaceIdOrderByCreatedAtAsc(workspaceId: UUID): List<Account>
    fun findByIdAndWorkspaceId(id: UUID, workspaceId: UUID): Account?
}

interface AccountEntryRepository : JpaRepository<AccountEntry, UUID> {
    fun findByAccountIdAndWorkspaceIdOrderByCreatedAtAsc(accountId: UUID, workspaceId: UUID): List<AccountEntry>
    fun findByTransactionId(transactionId: UUID): List<AccountEntry>
    fun deleteByTransactionId(transactionId: UUID)

    @Query(
        """
        select coalesce(sum(e.amount), 0)
        from AccountEntry e
        where e.workspace.id = :workspaceId
        and e.createdAt <= :asOf
        and e.account.isArchived = false
        """
    )
    fun sumEntriesUntil(workspaceId: UUID, asOf: Instant): BigDecimal
}
