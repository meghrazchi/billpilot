package com.billpilot.accounts

import jakarta.persistence.LockModeType
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Lock
import org.springframework.data.jpa.repository.Query
import java.math.BigDecimal
import java.time.Instant
import java.util.UUID

interface AccountRepository : JpaRepository<Account, UUID> {
    fun findByWorkspaceIdOrderByCreatedAtAsc(workspaceId: UUID): List<Account>
    fun findByIdAndWorkspaceId(id: UUID, workspaceId: UUID): Account?

    /**
     * Locks accounts until the transaction ends. Every balance change must load its accounts
     * through this query first; the fixed order prevents deadlocks between concurrent changes.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Account a where a.workspace.id = :workspaceId and a.id in :ids order by a.id")
    fun lockAllByIds(workspaceId: UUID, ids: Collection<UUID>): List<Account>
}

interface AccountEntryRepository : JpaRepository<AccountEntry, UUID> {
    fun findByAccountIdAndWorkspaceIdOrderByCreatedAtAsc(accountId: UUID, workspaceId: UUID): List<AccountEntry>
    fun findByTransactionId(transactionId: UUID): List<AccountEntry>
    fun deleteByTransactionId(transactionId: UUID)
    fun existsByAccountIdAndTypeNot(accountId: UUID, type: AccountEntryType): Boolean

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
