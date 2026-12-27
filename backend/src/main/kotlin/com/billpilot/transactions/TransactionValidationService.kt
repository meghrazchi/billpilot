package com.billpilot.transactions

import com.billpilot.accounts.Account
import com.billpilot.accounts.AccountRepository
import com.billpilot.categories.Category
import com.billpilot.categories.CategoryRepository
import com.billpilot.categories.CategoryType
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.web.server.ResponseStatusException
import java.math.BigDecimal
import java.math.RoundingMode
import java.util.UUID

data class ResolvedTransactionInput(
    val account: Account,
    val destinationAccount: Account?,
    val category: Category?,
    val amount: BigDecimal,
    val currency: String
)

@Service
class TransactionValidationService(
    private val accountRepository: AccountRepository,
    private val categoryRepository: CategoryRepository
) {
    fun resolveForRequest(workspaceId: UUID, request: TransactionRequest): ResolvedTransactionInput {
        val accountId = request.accountId.required("Account is required")
        val destinationAccountId = if (request.type == TransactionType.TRANSFER) {
            request.destinationAccountId.required("Destination account is required")
        } else {
            null
        }
        val accounts = accountRepository.lockAllByIds(workspaceId, setOfNotNull(accountId, destinationAccountId))
            .associateBy { it.id }
        val account = accounts[accountId].orNotFound()
        val destinationAccount = destinationAccountId?.let { accounts[it].orNotFound() }
        val category = resolveCategory(workspaceId, request.categoryId)
        val amount = request.amount.money().positive()
        val currency = (request.currency ?: account.currency).currencyCode()
        validateTransaction(account, destinationAccount, category, request.type, currency)

        return ResolvedTransactionInput(
            account = account,
            destinationAccount = destinationAccount,
            category = category,
            amount = amount,
            currency = currency
        )
    }

    fun resolveCategory(workspaceId: UUID, categoryId: UUID?): Category? =
        categoryId?.let {
            categoryRepository.findByIdAndWorkspaceId(it, workspaceId)
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Category not found")
        }

    fun validateCategoryForType(category: Category, type: TransactionType) {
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
        category?.let { validateCategoryForType(it, type) }
    }

    private fun UUID?.required(message: String): UUID =
        this ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, message)

    private fun Account?.orNotFound(): Account =
        this ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Account not found")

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
}
