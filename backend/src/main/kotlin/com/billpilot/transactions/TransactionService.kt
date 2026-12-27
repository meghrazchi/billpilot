package com.billpilot.transactions

import com.billpilot.shared.tenancy.WorkspaceAccessService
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
    private val transactionLedgerService: TransactionLedgerService,
    private val transactionValidationService: TransactionValidationService,
    private val workspaceRepository: WorkspaceRepository,
    private val workspaceAccessService: WorkspaceAccessService,
    private val transactionGuards: List<TransactionGuard>
) {
    @Transactional(readOnly = true)
    fun list(jwt: Jwt, workspaceId: UUID, query: TransactionQuery): TransactionPageResponse {
        workspaceAccessService.requireMembership(jwt, workspaceId)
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
        workspaceAccessService.requireMembership(jwt, workspaceId)
        return requireTransaction(workspaceId, transactionId).toResponse()
    }

    @Transactional
    fun create(jwt: Jwt, workspaceId: UUID, request: TransactionRequest): TransactionResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        return createInternal(workspaceId, jwt.subject, request)
    }

    @Transactional
    fun createSystem(workspaceId: UUID, createdBy: String, request: TransactionRequest): TransactionResponse =
        createInternal(workspaceId, createdBy, request)

    private fun createInternal(workspaceId: UUID, createdBy: String, request: TransactionRequest): TransactionResponse {
        val workspace = workspaceRepository.findById(workspaceId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found") }
        val resolved = transactionValidationService.resolveForRequest(workspaceId, request)
        val now = Instant.now()

        val transaction = transactionRepository.save(
            Transaction(
                workspace = workspace,
                account = resolved.account,
                destinationAccount = resolved.destinationAccount,
                type = request.type,
                category = resolved.category,
                amount = resolved.amount,
                currency = resolved.currency,
                date = request.date,
                description = request.description.clean(),
                notes = request.notes.clean(),
                attachmentUrl = request.attachmentUrl.clean()?.requireSafeLink(),
                createdBy = createdBy,
                createdAt = now,
                updatedAt = now,
                tags = request.tags.normalizedTags().toMutableSet()
            )
        )
        transactionLedgerService.apply(transaction)
        return transaction.toResponse()
    }

    @Transactional
    fun update(jwt: Jwt, workspaceId: UUID, transactionId: UUID, request: TransactionRequest): TransactionResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val transaction = requireTransaction(workspaceId, transactionId)
        transactionLedgerService.lockAccounts(
            workspaceId,
            listOf(transaction),
            alsoLock = listOfNotNull(request.accountId, request.destinationAccountId)
        )
        transactionLedgerService.reverse(transaction)
        val resolved = transactionValidationService.resolveForRequest(workspaceId, request)
        val sameMoney = resolved.amount.compareTo(transaction.amount) == 0 &&
            resolved.currency == transaction.currency &&
            request.type == transaction.type
        if (!sameMoney) requireChangeable(listOf(transaction))

        val newAttachmentUrl = request.attachmentUrl.clean()?.requireSafeLink()
        val oldAttachmentUrl = transaction.attachmentUrl.clean()
        val attachmentUrlChanged = oldAttachmentUrl != newAttachmentUrl
        mergePriorAttachments(transaction, newAttachmentUrl, request.priorAttachmentUrls, attachmentUrlChanged)

        transaction.account = resolved.account
        transaction.destinationAccount = resolved.destinationAccount
        transaction.type = request.type
        transaction.category = resolved.category
        transaction.amount = resolved.amount
        transaction.currency = resolved.currency
        transaction.date = request.date
        transaction.description = request.description.clean()
        transaction.notes = request.notes.clean()
        transaction.attachmentUrl = newAttachmentUrl
        transaction.tags = request.tags.normalizedTags().toMutableSet()
        transaction.updatedAt = Instant.now()
        transactionLedgerService.apply(transaction)
        return transaction.toResponse()
    }

    @Transactional
    fun delete(jwt: Jwt, workspaceId: UUID, transactionId: UUID) {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val transaction = requireTransaction(workspaceId, transactionId)
        requireChangeable(listOf(transaction))
        transactionLedgerService.lockAccounts(workspaceId, listOf(transaction))
        transactionLedgerService.reverse(transaction)
        transactionRepository.delete(transaction)
    }

    @Transactional
    fun bulkUpdate(jwt: Jwt, workspaceId: UUID, request: BulkUpdateTransactionsRequest): BulkActionResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val transactions = transactionRepository.findByIdInAndWorkspaceId(request.transactionIds.distinct(), workspaceId)
        val category = transactionValidationService.resolveCategory(workspaceId, request.categoryId)
        transactions.forEach { transaction ->
            if (category != null) {
                if (transaction.type == TransactionType.TRANSFER) {
                    throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Transfer transactions cannot have categories")
                }
                transactionValidationService.validateCategoryForType(category, transaction.type)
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
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val transactions = transactionRepository.findByIdInAndWorkspaceId(request.transactionIds.distinct(), workspaceId)
        requireChangeable(transactions)
        transactionLedgerService.lockAccounts(workspaceId, transactions)
        transactions.forEach { transaction ->
            transactionLedgerService.reverse(transaction)
            transactionRepository.delete(transaction)
        }
        return BulkActionResponse(deleted = transactions.size)
    }

    private fun requireChangeable(transactions: Collection<Transaction>) {
        val ids = transactions.mapNotNull { it.id }
        transactionGuards.forEach { it.requireChangeable(ids) }
    }

    private fun requireTransaction(workspaceId: UUID, transactionId: UUID): Transaction =
        transactionRepository.findByIdAndWorkspaceId(transactionId, workspaceId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Transaction not found")

    private fun BigDecimal.money(): BigDecimal = setScale(2, RoundingMode.HALF_UP)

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
            ?.mapNotNull { it.clean()?.requireSafeLink() }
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

    /** Links are opened in the browser, so schemes such as `javascript:` must not be stored. */
    private fun String.requireSafeLink(): String =
        takeIf { it.startsWith("/api/attachments/") || it.startsWith("https://") || it.startsWith("http://") }
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "The attachment must be an uploaded file or a web link")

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
