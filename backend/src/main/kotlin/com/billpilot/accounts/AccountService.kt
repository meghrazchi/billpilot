package com.billpilot.accounts

import com.billpilot.shared.tenancy.WorkspaceAccessService
import com.billpilot.workspaces.Workspace
import com.billpilot.workspaces.WorkspaceRepository
import com.billpilot.workspaces.WorkspaceRole
import org.springframework.http.HttpStatus
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Instant
import java.util.UUID

@Service
class AccountService(
    private val accountRepository: AccountRepository,
    private val entryRepository: AccountEntryRepository,
    private val workspaceRepository: WorkspaceRepository,
    private val workspaceAccessService: WorkspaceAccessService
) {
    @Transactional(readOnly = true)
    fun list(jwt: Jwt, workspaceId: UUID): List<AccountResponse> {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        return accountRepository.findByWorkspaceIdOrderByCreatedAtAsc(workspaceId).map { it.toResponse() }
    }

    @Transactional(readOnly = true)
    fun detail(jwt: Jwt, workspaceId: UUID, accountId: UUID): AccountResponse {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        return requireAccount(workspaceId, accountId).toResponse()
    }

    @Transactional
    fun create(jwt: Jwt, workspaceId: UUID, request: CreateAccountRequest): AccountResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val workspace = workspaceRepository.findById(workspaceId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found") }
        val openingBalance = request.openingBalance.money()
        val now = Instant.now()

        val account = accountRepository.save(
            Account(
                workspace = workspace,
                name = request.name.trimRequired("Account name is required"),
                type = request.type,
                currency = request.currency.currencyCode(),
                openingBalance = openingBalance,
                currentBalance = openingBalance,
                creditLimit = request.creditLimit?.money(),
                createdAt = now,
                updatedAt = now
            )
        )
        entryRepository.save(
            AccountEntry(
                workspace = workspace,
                account = account,
                type = AccountEntryType.OPENING_BALANCE,
                amount = openingBalance,
                balanceAfter = openingBalance,
                description = "Opening balance",
                createdAt = now
            )
        )

        return account.toResponse()
    }

    @Transactional
    fun update(jwt: Jwt, workspaceId: UUID, accountId: UUID, request: UpdateAccountRequest): AccountResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val account = lockAccounts(workspaceId, accountId).getValue(accountId)
        val currency = request.currency.currencyCode()
        if (currency != account.currency && entryRepository.existsByAccountIdAndTypeNot(accountId, AccountEntryType.OPENING_BALANCE)) {
            throw ResponseStatusException(
                HttpStatus.CONFLICT,
                "The currency cannot be changed once the account has transactions"
            )
        }
        account.name = request.name.trimRequired("Account name is required")
        account.type = request.type
        account.currency = currency
        account.creditLimit = request.creditLimit?.money()
        account.isArchived = request.isArchived
        account.updatedAt = Instant.now()
        return account.toResponse()
    }

    @Transactional
    fun transfer(jwt: Jwt, workspaceId: UUID, request: TransferRequest): TransferResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val sourceId = request.sourceAccountId ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Source account is required")
        val destinationId = request.destinationAccountId ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Destination account is required")
        if (sourceId == destinationId) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Source and destination accounts must be different")
        }

        val accounts = lockAccounts(workspaceId, sourceId, destinationId)
        val source = accounts.getValue(sourceId)
        val destination = accounts.getValue(destinationId)
        if (source.isArchived || destination.isArchived) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Archived accounts cannot be used for transfers")
        }
        if (source.currency != destination.currency) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Transfers currently require matching account currencies")
        }

        val amount = request.amount.money()
        if (amount <= BigDecimal.ZERO) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Transfer amount must be greater than zero")
        }

        val now = Instant.now()
        val transferGroupId = UUID.randomUUID()
        val description = request.description?.trim()?.takeIf { it.isNotBlank() } ?: "Transfer"
        source.currentBalance = source.currentBalance.subtract(amount).money()
        destination.currentBalance = destination.currentBalance.add(amount).money()
        source.updatedAt = now
        destination.updatedAt = now

        val entries = entryRepository.saveAll(
            listOf(
                AccountEntry(
                    workspace = source.workspace,
                    account = source,
                    type = AccountEntryType.TRANSFER_DEBIT,
                    amount = amount.negate(),
                    balanceAfter = source.currentBalance,
                    description = description,
                    transferGroupId = transferGroupId,
                    createdAt = now
                ),
                AccountEntry(
                    workspace = destination.workspace,
                    account = destination,
                    type = AccountEntryType.TRANSFER_CREDIT,
                    amount = amount,
                    balanceAfter = destination.currentBalance,
                    description = description,
                    transferGroupId = transferGroupId,
                    createdAt = now
                )
            )
        )

        return TransferResponse(
            source = source.toResponse(),
            destination = destination.toResponse(),
            entries = entries.map { it.toResponse() }
        )
    }

    @Transactional(readOnly = true)
    fun balanceHistory(jwt: Jwt, workspaceId: UUID, accountId: UUID): List<AccountEntryResponse> {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        requireAccount(workspaceId, accountId)
        return entryRepository.findByAccountIdAndWorkspaceIdOrderByCreatedAtAsc(accountId, workspaceId)
            .map { it.toResponse() }
    }

    private fun requireAccount(workspaceId: UUID, accountId: UUID): Account =
        accountRepository.findByIdAndWorkspaceId(accountId, workspaceId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Account not found")

    private fun lockAccounts(workspaceId: UUID, vararg accountIds: UUID): Map<UUID, Account> {
        val accounts = accountRepository.lockAllByIds(workspaceId, accountIds.toSet()).associateBy { it.id!! }
        if (accountIds.any { it !in accounts }) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Account not found")
        }
        return accounts
    }

    private fun String.trimRequired(message: String): String =
        trim().takeIf { it.isNotBlank() } ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, message)

    private fun String.currencyCode(): String {
        val value = trim().uppercase()
        if (!Regex("[A-Z]{3}").matches(value)) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Currency must be a 3-letter ISO code")
        }
        return value
    }

    private fun BigDecimal.money(): BigDecimal = setScale(2, RoundingMode.HALF_UP)

    private fun Account.toResponse(): AccountResponse =
        AccountResponse(
            id = id ?: throw IllegalStateException("Account ID is missing"),
            tenantId = workspace.id ?: throw IllegalStateException("Workspace ID is missing"),
            name = name,
            type = type,
            currency = currency,
            openingBalance = openingBalance,
            currentBalance = currentBalance,
            creditLimit = creditLimit,
            isArchived = isArchived,
            createdAt = createdAt,
            updatedAt = updatedAt
        )

    private fun AccountEntry.toResponse(): AccountEntryResponse =
        AccountEntryResponse(
            id = id ?: throw IllegalStateException("Entry ID is missing"),
            accountId = account.id ?: throw IllegalStateException("Account ID is missing"),
            type = type,
            amount = amount,
            balanceAfter = balanceAfter,
            description = description,
            transferGroupId = transferGroupId,
            transactionId = transactionId,
            createdAt = createdAt
        )
}
