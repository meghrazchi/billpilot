package com.billpilot.accounts

import org.springframework.data.jpa.repository.JpaRepository
import java.util.UUID

interface AccountRepository : JpaRepository<Account, UUID> {
    fun findByWorkspaceIdOrderByCreatedAtAsc(workspaceId: UUID): List<Account>
    fun findByIdAndWorkspaceId(id: UUID, workspaceId: UUID): Account?
}

interface AccountEntryRepository : JpaRepository<AccountEntry, UUID> {
    fun findByAccountIdAndWorkspaceIdOrderByCreatedAtAsc(accountId: UUID, workspaceId: UUID): List<AccountEntry>
    fun findByTransactionId(transactionId: UUID): List<AccountEntry>
    fun deleteByTransactionId(transactionId: UUID)
}
