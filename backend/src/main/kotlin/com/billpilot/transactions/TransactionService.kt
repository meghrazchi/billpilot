package com.billpilot.transactions

import com.billpilot.accounts.Account
import com.billpilot.accounts.AccountEntry
import com.billpilot.accounts.AccountEntryRepository
import com.billpilot.accounts.AccountEntryType
import com.billpilot.accounts.AccountRepository
import com.billpilot.categories.Category
import com.billpilot.categories.CategoryRepository
import com.billpilot.categories.CategoryType
import com.billpilot.workspaces.WorkspaceMembershipRepository
import com.billpilot.workspaces.WorkspaceRepository
import com.billpilot.workspaces.WorkspaceRole
import jakarta.persistence.criteria.JoinType
import jakarta.persistence.criteria.Predicate
import org.springframework.data.domain.PageRequest
import org.springframework.data.domain.Sort
import org.springframework.data.jpa.domain.Specification
import org.springframework.http.HttpStatus
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

@Service
class TransactionService(
    private val transactionRepository: TransactionRepository,
    private val accountRepository: AccountRepository,
    private val accountEntryRepository: AccountEntryRepository,
    private val categoryRepository: CategoryRepository,
    private val workspaceRepository: WorkspaceRepository,
    private val membershipRepository: WorkspaceMembershipRepository
) {
    @Transactional(readOnly = true)
    fun list(jwt: Jwt, workspaceId: UUID, query: TransactionQuery): TransactionPageResponse {
        requireMembership(jwt, workspaceId)
        val page = query.page.coerceAtLeast(0)
        val size = query.size.coerceIn(1, 100)
        val sort = if (query.sort == "amount") {
            Sort.by(Sort.Order.desc("amount"), Sort.Order.desc("date"), Sort.Order.desc("createdAt"))
        } else {
            Sort.by(Sort.Order.desc("date"), Sort.Order.desc("createdAt"))
        }
        val paged = transactionRepository.findAll(
            transactionListSpec(workspaceId, query),
            PageRequest.of(page, size, sort)
        )

        return TransactionPageResponse(
            items = paged.content.map { it.toResponse() },
            page = page,
            size = size,
            totalItems = paged.totalElements.toInt(),
            totalPages = paged.totalPages
        )
    }

    private fun transactionListSpec(workspaceId: UUID, query: TransactionQuery): Specification<Transaction> {
        val tag = query.tag?.trim()?.lowercase()?.takeIf { it.isNotBlank() }
        val searchLike = query.search?.trim()?.lowercase()?.takeIf { it.isNotBlank() }?.let { "%$it%" }
        val amountMin = query.amountMin?.money()
        val amountMax = query.amountMax?.money()

        return Specification { root, criteriaQuery, criteriaBuilder ->
            criteriaQuery?.distinct(true)
            val predicates = mutableListOf<Predicate>()
            predicates += criteriaBuilder.equal(root.get<UUID>("workspace").get<UUID>("id"), workspaceId)

            query.accountId?.let { accountId ->
                val accountPredicate = criteriaBuilder.equal(root.get<Any>("account").get<UUID>("id"), accountId)
                val destinationPredicate =
                    criteriaBuilder.equal(root.get<Any>("destinationAccount").get<UUID>("id"), accountId)
                predicates += criteriaBuilder.or(accountPredicate, destinationPredicate)
            }

            query.categoryId?.let { categoryId ->
                predicates += criteriaBuilder.equal(root.get<Any>("category").get<UUID>("id"), categoryId)
            }

            query.type?.let { type ->
                predicates += criteriaBuilder.equal(root.get<TransactionType>("type"), type)
            }

            tag?.let { normalizedTag ->
                val tagsJoin = root.joinSet<Transaction, String>("tags", JoinType.LEFT)
                predicates += criteriaBuilder.equal(criteriaBuilder.lower(tagsJoin), normalizedTag)
            }

            query.dateFrom?.let { dateFrom ->
                predicates += criteriaBuilder.greaterThanOrEqualTo(root.get("date"), dateFrom)
            }

            query.dateTo?.let { dateTo ->
                predicates += criteriaBuilder.lessThanOrEqualTo(root.get("date"), dateTo)
            }

            amountMin?.let { min ->
                predicates += criteriaBuilder.greaterThanOrEqualTo(root.get("amount"), min)
            }

            amountMax?.let { max ->
                predicates += criteriaBuilder.lessThanOrEqualTo(root.get("amount"), max)
            }

            searchLike?.let { search ->
                val accountJoin = root.join<Any, Any>("account", JoinType.LEFT)
                val destinationJoin = root.join<Any, Any>("destinationAccount", JoinType.LEFT)
                val categoryJoin = root.join<Any, Any>("category", JoinType.LEFT)
                val tagsJoin = root.joinSet<Transaction, String>("tags", JoinType.LEFT)

                predicates += criteriaBuilder.or(
                    criteriaBuilder.like(criteriaBuilder.lower(criteriaBuilder.coalesce(root.get("description"), "")), search),
                    criteriaBuilder.like(criteriaBuilder.lower(criteriaBuilder.coalesce(root.get("notes"), "")), search),
                    criteriaBuilder.like(criteriaBuilder.lower(accountJoin.get("name")), search),
                    criteriaBuilder.like(criteriaBuilder.lower(criteriaBuilder.coalesce(destinationJoin.get("name"), "")), search),
                    criteriaBuilder.like(criteriaBuilder.lower(criteriaBuilder.coalesce(categoryJoin.get("name"), "")), search),
                    criteriaBuilder.like(criteriaBuilder.lower(tagsJoin), search)
                )
            }

            criteriaBuilder.and(*predicates.toTypedArray())
        }
    }

    @Transactional(readOnly = true)
    fun detail(jwt: Jwt, workspaceId: UUID, transactionId: UUID): TransactionResponse {
        requireMembership(jwt, workspaceId)
        return requireTransaction(workspaceId, transactionId).toResponse()
    }

    @Transactional
    fun create(jwt: Jwt, workspaceId: UUID, request: TransactionRequest): TransactionResponse {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        return createInternal(workspaceId, jwt.subject, request)
    }

    @Transactional
    fun createSystem(workspaceId: UUID, createdBy: String, request: TransactionRequest): TransactionResponse =
        createInternal(workspaceId, createdBy, request)

    private fun createInternal(workspaceId: UUID, createdBy: String, request: TransactionRequest): TransactionResponse {
        val workspace = workspaceRepository.findById(workspaceId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found") }
        val account = requireAccount(workspaceId, request.accountId, "Account is required")
        val destination = if (request.type == TransactionType.TRANSFER) {
            requireAccount(workspaceId, request.destinationAccountId, "Destination account is required")
        } else {
            null
        }
        val category = resolveCategory(workspaceId, request)
        val amount = request.amount.money().positive()
        val currency = (request.currency ?: account.currency).currencyCode()
        validateTransaction(account, destination, category, request.type, currency)
        val now = Instant.now()

        val transaction = transactionRepository.save(
            Transaction(
                workspace = workspace,
                account = account,
                destinationAccount = destination,
                type = request.type,
                category = category,
                amount = amount,
                currency = currency,
                date = request.date,
                description = request.description.clean(),
                notes = request.notes.clean(),
                attachmentUrl = request.attachmentUrl.clean(),
                createdBy = createdBy,
                createdAt = now,
                updatedAt = now,
                tags = request.tags.normalizedTags().toMutableSet()
            )
        )
        applyEffects(transaction)
        return transaction.toResponse()
    }

    @Transactional
    fun update(jwt: Jwt, workspaceId: UUID, transactionId: UUID, request: TransactionRequest): TransactionResponse {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val transaction = requireTransaction(workspaceId, transactionId)
        reverseEffects(transaction)
        val account = requireAccount(workspaceId, request.accountId, "Account is required")
        val destination = if (request.type == TransactionType.TRANSFER) {
            requireAccount(workspaceId, request.destinationAccountId, "Destination account is required")
        } else {
            null
        }
        val category = resolveCategory(workspaceId, request)
        val amount = request.amount.money().positive()
        val currency = (request.currency ?: account.currency).currencyCode()
        validateTransaction(account, destination, category, request.type, currency)

        val newAttachmentUrl = request.attachmentUrl.clean()
        val oldAttachmentUrl = transaction.attachmentUrl.clean()
        val attachmentUrlChanged = oldAttachmentUrl != newAttachmentUrl
        mergePriorAttachments(transaction, newAttachmentUrl, request.priorAttachmentUrls, attachmentUrlChanged)

        transaction.account = account
        transaction.destinationAccount = destination
        transaction.type = request.type
        transaction.category = category
        transaction.amount = amount
        transaction.currency = currency
        transaction.date = request.date
        transaction.description = request.description.clean()
        transaction.notes = request.notes.clean()
        transaction.attachmentUrl = newAttachmentUrl
        transaction.tags = request.tags.normalizedTags().toMutableSet()
        transaction.updatedAt = Instant.now()
        applyEffects(transaction)
        return transaction.toResponse()
    }

    @Transactional
    fun delete(jwt: Jwt, workspaceId: UUID, transactionId: UUID) {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val transaction = requireTransaction(workspaceId, transactionId)
        reverseEffects(transaction)
        transactionRepository.delete(transaction)
    }

    @Transactional
    fun bulkUpdate(jwt: Jwt, workspaceId: UUID, request: BulkUpdateTransactionsRequest): BulkActionResponse {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val transactions = transactionRepository.findByIdInAndWorkspaceId(request.transactionIds.distinct(), workspaceId)
        val category = request.categoryId?.let {
            categoryRepository.findByIdAndWorkspaceId(it, workspaceId)
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Category not found")
        }
        transactions.forEach { transaction ->
            if (category != null) {
                if (transaction.type == TransactionType.TRANSFER) {
                    throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Transfer transactions cannot have categories")
                }
                validateCategory(category, transaction.type)
                transaction.category = category
            }
            transaction.tags.addAll(request.addTags.normalizedTags())
            transaction.tags.removeAll(request.removeTags.normalizedTags())
            transaction.updatedAt = Instant.now()
        }
        return BulkActionResponse(updated = transactions.size)
    }

    @Transactional
    fun bulkDelete(jwt: Jwt, workspaceId: UUID, request: BulkDeleteTransactionsRequest): BulkActionResponse {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val transactions = transactionRepository.findByIdInAndWorkspaceId(request.transactionIds.distinct(), workspaceId)
        transactions.forEach { transaction ->
            reverseEffects(transaction)
            transactionRepository.delete(transaction)
        }
        return BulkActionResponse(deleted = transactions.size)
    }

    private fun applyEffects(transaction: Transaction) {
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
                val destination = transaction.destinationAccount ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Destination account is required")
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

    private fun reverseEffects(transaction: Transaction) {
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

    private fun validateTransaction(account: Account, destination: Account?, category: Category?, type: TransactionType, currency: String) {
        if (account.isArchived || destination?.isArchived == true) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Archived accounts cannot be used for new transactions")
        }
        if (account.currency != currency || destination?.currency?.let { it != currency } == true) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Transaction currency must match account currency")
        }
        if (type == TransactionType.TRANSFER && (destination == null || destination.id == account.id)) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Transfer requires a different destination account")
        }
        if (type != TransactionType.TRANSFER && category == null) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Income and expense transactions require a category")
        }
        if (type == TransactionType.TRANSFER && category != null) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Transfer transactions cannot have categories")
        }
        category?.let { validateCategory(it, type) }
    }

    private fun validateCategory(category: Category, type: TransactionType) {
        if (category.isArchived) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Archived categories cannot be used for new transactions")
        }
        if (type == TransactionType.INCOME && category.type != CategoryType.INCOME) {
            throw ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Income transactions require an income category; selected category '${category.name}' is ${category.type}"
            )
        }
        if (type == TransactionType.EXPENSE && category.type != CategoryType.EXPENSE) {
            throw ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Expense transactions require an expense category; selected category '${category.name}' is ${category.type}"
            )
        }
    }

    private fun resolveCategory(workspaceId: UUID, request: TransactionRequest): Category? =
        request.categoryId?.let {
            categoryRepository.findByIdAndWorkspaceId(it, workspaceId)
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Category not found")
        }

    private fun requireAccount(workspaceId: UUID, accountId: UUID?, message: String): Account =
        accountRepository.findByIdAndWorkspaceId(accountId ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, message), workspaceId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Account not found")

    private fun requireTransaction(workspaceId: UUID, transactionId: UUID): Transaction =
        transactionRepository.findByIdAndWorkspaceId(transactionId, workspaceId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Transaction not found")

    private fun requireMembership(jwt: Jwt, workspaceId: UUID) =
        membershipRepository.findByWorkspaceIdAndUserSubject(workspaceId, jwt.subject)
            ?: throw ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this workspace")

    private fun requireAtLeast(jwt: Jwt, workspaceId: UUID, role: WorkspaceRole) {
        val membership = requireMembership(jwt, workspaceId)
        if (membership.role.rank < role.rank) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Your workspace role does not allow this action")
        }
    }

    private val WorkspaceRole.rank: Int
        get() = when (this) {
            WorkspaceRole.OWNER -> 4
            WorkspaceRole.ADMIN -> 3
            WorkspaceRole.MEMBER -> 2
            WorkspaceRole.VIEWER -> 1
        }

    private fun BigDecimal.money(): BigDecimal = setScale(2, RoundingMode.HALF_UP)
    private fun BigDecimal.positive(): BigDecimal =
        takeIf { it > BigDecimal.ZERO } ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Amount must be greater than zero")

    private fun String.currencyCode(): String {
        val value = trim().uppercase()
        if (!Regex("[A-Z]{3}").matches(value)) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Currency must be a 3-letter ISO code")
        }
        return value
    }

    private fun mergePriorAttachments(
        transaction: Transaction,
        newAttachmentUrl: String?,
        clientPriorSnapshot: List<String>?,
        attachmentUrlChanged: Boolean
    ) {
        if (!attachmentUrlChanged) {
            return
        }
        val newClean = newAttachmentUrl.clean()
        val oldClean = transaction.attachmentUrl.clean()
        val merged = transaction.priorAttachmentUrls.toMutableList()
        if (oldClean != null) {
            merged.remove(oldClean)
            merged.add(0, oldClean)
        }
        clientPriorSnapshot
            ?.mapNotNull { it.clean() }
            ?.filter { it != newClean }
            ?.distinct()
            ?.take(25)
            ?.reversed()
            ?.forEach { url ->
                merged.remove(url)
                merged.add(0, url)
            }
        val capped = merged.take(40)
        transaction.priorAttachmentUrls.clear()
        transaction.priorAttachmentUrls.addAll(capped)
    }

    private fun String?.clean(): String? = this?.trim()?.takeIf { it.isNotBlank() }
    private fun Set<String>.normalizedTags(): Set<String> = mapNotNull { it.trim().lowercase().takeIf(String::isNotBlank) }.toSet()

    private fun Transaction.toResponse(): TransactionResponse =
        TransactionResponse(
            id = id ?: throw IllegalStateException("Transaction ID is missing"),
            tenantId = workspace.id ?: throw IllegalStateException("Workspace ID is missing"),
            accountId = account.id ?: throw IllegalStateException("Account ID is missing"),
            accountName = account.name,
            destinationAccountId = destinationAccount?.id,
            destinationAccountName = destinationAccount?.name,
            type = type,
            categoryId = category?.id,
            categoryName = category?.name,
            categoryIcon = category?.icon,
            categoryColor = category?.color,
            categoryIsDefault = category?.isDefault,
            amount = amount,
            currency = currency,
            date = date,
            description = description,
            notes = notes,
            tags = tags,
            attachmentUrl = attachmentUrl,
            priorAttachmentUrls = priorAttachmentUrls.toList(),
            createdBy = createdBy,
            createdAt = createdAt,
            updatedAt = updatedAt
        )
}

data class TransactionQuery(
    val accountId: UUID?,
    val categoryId: UUID?,
    val type: TransactionType?,
    val tag: String?,
    val dateFrom: LocalDate?,
    val dateTo: LocalDate?,
    val amountMin: BigDecimal?,
    val amountMax: BigDecimal?,
    val search: String?,
    val sort: String?,
    val page: Int,
    val size: Int
)
