package com.billpilot.transactions

import com.billpilot.accounts.Account
import com.billpilot.accounts.AccountEntry
import com.billpilot.accounts.AccountEntryRepository
import com.billpilot.accounts.AccountEntryType
import com.billpilot.accounts.AccountRepository
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.web.server.ResponseStatusException
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Instant
import java.util.UUID

@Service
class TransactionLedgerService(
    private val accountRepository: AccountRepository,
    private val accountEntryRepository: AccountEntryRepository
) {
    /** Locks every account the given transactions touch, plus any they are about to move to. */
    fun lockAccounts(workspaceId: UUID, transactions: Collection<Transaction>, alsoLock: Collection<UUID> = emptyList()) {
        val accountIds = transactions.flatMap { listOfNotNull(it.account.id, it.destinationAccount?.id) } + alsoLock
        if (accountIds.isNotEmpty()) {
            accountRepository.lockAllByIds(workspaceId, accountIds.toSet())
        }
    }

    fun apply(transaction: Transaction) {
        val transactionId = transaction.id ?: throw IllegalStateException("Transaction ID is missing")
        val now = Instant.now()
        val entries = when (transaction.type) {
            TransactionType.INCOME -> {
                transaction.account.currentBalance = transaction.account.currentBalance.add(transaction.amount).money()
                listOf(transaction.entry(AccountEntryType.ADJUSTMENT, transaction.amount, transaction.account.currentBalance, transactionId, now))
            }
            TransactionType.EXPENSE -> {
                transaction.account.currentBalance = transaction.account.currentBalance.subtract(transaction.amount).money()
                listOf(transaction.entry(AccountEntryType.ADJUSTMENT, transaction.amount.negate(), transaction.account.currentBalance, transactionId, now))
            }
            TransactionType.TRANSFER -> {
                val destination = transaction.destinationAccount
                    ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Destination account is required")
                transaction.account.currentBalance = transaction.account.currentBalance.subtract(transaction.amount).money()
                destination.currentBalance = destination.currentBalance.add(transaction.amount).money()
                val groupId = UUID.randomUUID()
                listOf(
                    transaction.entry(AccountEntryType.TRANSFER_DEBIT, transaction.amount.negate(), transaction.account.currentBalance, transactionId, now, groupId),
                    transaction.entry(AccountEntryType.TRANSFER_CREDIT, transaction.amount, destination.currentBalance, transactionId, now, groupId, destination)
                )
            }
        }
        transaction.account.updatedAt = now
        transaction.destinationAccount?.updatedAt = now
        accountEntryRepository.saveAll(entries)
    }

    fun reverse(transaction: Transaction) {
        val transactionId = transaction.id ?: return
        val entries = accountEntryRepository.findByTransactionId(transactionId)
        entries.forEach { entry ->
            entry.account.currentBalance = entry.account.currentBalance.subtract(entry.amount).money()
            entry.account.updatedAt = Instant.now()
        }
        accountEntryRepository.deleteByTransactionId(transactionId)
    }

    private fun Transaction.entry(
        entryType: AccountEntryType,
        delta: BigDecimal,
        balanceAfter: BigDecimal,
        transactionId: UUID,
        createdAt: Instant,
        transferGroupId: UUID? = null,
        entryAccount: Account = account
    ): AccountEntry =
        AccountEntry(
            workspace = workspace,
            account = entryAccount,
            type = entryType,
            amount = delta,
            balanceAfter = balanceAfter,
            description = description ?: type.name,
            transferGroupId = transferGroupId,
            transactionId = transactionId,
            createdAt = createdAt
        )

    private fun BigDecimal.money(): BigDecimal = setScale(2, RoundingMode.HALF_UP)
}
