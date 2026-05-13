package com.billpilot.categories

import com.billpilot.accounts.AccountRepository
import com.billpilot.budgets.BudgetRepository
import com.billpilot.shared.tenancy.WorkspaceAccessService
import com.billpilot.transactions.TransactionRepository
import com.billpilot.transactions.TransactionType
import com.billpilot.workspaces.WorkspaceRepository
import com.billpilot.workspaces.WorkspaceRole
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.http.HttpStatus
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Instant
import java.time.YearMonth
import java.util.UUID

@Service
class CategoryService(
    private val categoryRepository: CategoryRepository,
    private val categoryDefaultsService: CategoryDefaultsService,
    private val transactionRepository: TransactionRepository,
    private val budgetRepository: BudgetRepository,
    private val accountRepository: AccountRepository,
    private val workspaceRepository: WorkspaceRepository,
    private val workspaceAccessService: WorkspaceAccessService
) {
    @Transactional
    fun list(jwt: Jwt, workspaceId: UUID, type: CategoryType?, includeArchived: Boolean): List<CategoryResponse> {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        categoryDefaultsService.seedDefaults(workspaceId)

        val categories = categoryRepository.findByWorkspaceIdOrderByTypeAscNameAsc(workspaceId)
            .asSequence()
            .filter { type == null || it.type == type }
            .filter { includeArchived || !it.isArchived }
            .toList()

        val categoryIds = categories.mapNotNull { it.id }
        val usageByCategoryId = if (categoryIds.isEmpty()) {
            emptyMap()
        } else {
            transactionRepository.countByWorkspaceAndCategoryIds(workspaceId, categoryIds)
                .associate { it.categoryId to it.usageCount }
        }

        return categories.map { category ->
            val categoryId = category.id ?: throw IllegalStateException("Category ID is missing")
            category.toResponse(usageByCategoryId[categoryId] ?: 0L)
        }
    }

    @Transactional
    fun create(jwt: Jwt, workspaceId: UUID, request: CreateCategoryRequest): CategoryResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val workspace = workspaceRepository.findById(workspaceId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found") }
        categoryDefaultsService.seedDefaults(workspace)
        val name = request.name.trimRequired("Category name is required")
        ensureNameAvailable(workspaceId, request.type, name)

        return saveCategory(
            Category(
                workspace = workspace,
                name = name,
                description = request.description?.trim()?.takeIf { it.isNotBlank() },
                type = request.type,
                icon = request.icon.trimRequired("Category icon is required"),
                color = request.color.color()
            )
        ).toResponse()
    }

    @Transactional
    fun update(jwt: Jwt, workspaceId: UUID, categoryId: UUID, request: UpdateCategoryRequest): CategoryResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val category = requireCategory(workspaceId, categoryId)
        val name = request.name.trimRequired("Category name is required")
        if (!category.name.equals(name, ignoreCase = true) || category.type != request.type) {
            ensureNameAvailable(workspaceId, request.type, name)
        }

        category.name = name
        category.description = request.description?.trim()?.takeIf { it.isNotBlank() }
        category.type = request.type
        category.icon = request.icon.trimRequired("Category icon is required")
        category.color = request.color.color()
        category.isArchived = request.isArchived
        category.updatedAt = Instant.now()
        return saveCategory(category).toResponse()
    }

    @Transactional
    fun archive(jwt: Jwt, workspaceId: UUID, categoryId: UUID): CategoryResponse {
        workspaceAccessService.requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val category = requireCategory(workspaceId, categoryId)
        category.isArchived = true
        category.updatedAt = Instant.now()
        return category.toResponse()
    }

    @Transactional(readOnly = true)
    fun picker(jwt: Jwt, workspaceId: UUID, type: CategoryType): List<CategoryResponse> {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        return categoryRepository.findByWorkspaceIdAndTypeAndIsArchivedFalseOrderByNameAsc(workspaceId, type)
            .map { it.toResponse() }
    }

    @Transactional(readOnly = true)
    fun insights(jwt: Jwt, workspaceId: UUID, month: YearMonth, months: Int): CategoryInsightsResponse {
        workspaceAccessService.requireMembership(jwt, workspaceId)
        categoryDefaultsService.seedDefaults(workspaceId)
        val monthEnd = month.atEndOfMonth()
        val startMonth = month.minusMonths((months - 1).toLong())
        val from = startMonth.atDay(1)
        val to = monthEnd

        val activeAccounts = accountRepository.findByWorkspaceIdOrderByCreatedAtAsc(workspaceId).filter { !it.isArchived }
        val currencies = activeAccounts.map { it.currency }.distinct()
        val currency = currencies.singleOrNull() ?: activeAccounts.firstOrNull()?.currency ?: "USD"

        val budgetsByCategory = budgetRepository.findByWorkspaceIdAndYearAndMonthOrderByCategoryNameAsc(
            workspaceId,
            month.year,
            month.monthValue
        ).associateBy { it.category.id ?: throw IllegalStateException("Category ID is missing") }

        val transactions = transactionRepository.findReportTransactions(workspaceId)
            .filter { !it.date.isBefore(from) && !it.date.isAfter(to) }
            .filter { it.category != null }

        val totalsByCategoryMonthType: Map<Triple<UUID, YearMonth, TransactionType>, BigDecimal> = transactions
            .groupBy {
                Triple(
                    it.category!!.id ?: throw IllegalStateException("Category ID is missing"),
                    YearMonth.from(it.date),
                    it.type
                )
            }
            .mapValues { (_, txns) -> txns.sumOf { it.amount }.money() }

        val categories = categoryRepository.findByWorkspaceIdOrderByTypeAscNameAsc(workspaceId)
            .filter { !it.isArchived }

        val monthSequence = generateSequence(startMonth) { it.plusMonths(1) }.take(months).toList()

        val items = categories.map { category ->
            val categoryId = category.id ?: throw IllegalStateException("Category ID is missing")
            val txnType = if (category.type == CategoryType.INCOME) TransactionType.INCOME else TransactionType.EXPENSE

            val monthTotal = totalsByCategoryMonthType[Triple(categoryId, month, txnType)] ?: BigDecimal.ZERO
            val average = monthSequence
                .map { totalsByCategoryMonthType[Triple(categoryId, it, txnType)] ?: BigDecimal.ZERO }
                .map { it.money() }
                .reduce { acc, value -> acc.add(value) }
                .divide(BigDecimal(months), 2, RoundingMode.HALF_UP)

            val budget = budgetsByCategory[categoryId]
            CategoryInsightItemResponse(
                categoryId = categoryId,
                monthTotal = monthTotal.money(),
                monthlyAverage = average.money(),
                budgetPlanned = budget?.plannedAmount?.money(),
                alertThresholdPercent = budget?.alertThresholdPercent
            )
        }

        return CategoryInsightsResponse(
            month = month.toString(),
            currency = currency,
            mixedCurrencies = currencies.size > 1,
            items = items
        )
    }

    private fun ensureNameAvailable(workspaceId: UUID, type: CategoryType, name: String) {
        if (categoryRepository.existsByWorkspaceIdAndTypeAndNameIgnoreCase(workspaceId, type, name)) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Category already exists for this type")
        }
    }

    private fun saveCategory(category: Category): Category =
        try {
            categoryRepository.save(category)
        } catch (exception: DataIntegrityViolationException) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Category already exists for this type", exception)
        }

    private fun requireCategory(workspaceId: UUID, categoryId: UUID): Category =
        categoryRepository.findByIdAndWorkspaceId(categoryId, workspaceId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Category not found")

    private fun String.trimRequired(message: String): String =
        trim().takeIf { it.isNotBlank() } ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, message)

    private fun String.color(): String {
        val value = trim()
        if (!Regex("#[0-9a-fA-F]{6}").matches(value)) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Color must be a hex value like #2563eb")
        }
        return value
    }

    private fun Category.toResponse(usageCount: Long? = null): CategoryResponse =
        CategoryResponse(
            id = id ?: throw IllegalStateException("Category ID is missing"),
            tenantId = workspace.id ?: throw IllegalStateException("Workspace ID is missing"),
            name = name,
            description = description,
            type = type,
            icon = icon,
            color = color,
            isDefault = isDefault,
            isArchived = isArchived,
            usageCount = usageCount ?: transactionRepository.countByCategoryId(id ?: throw IllegalStateException("Category ID is missing")),
            createdAt = createdAt,
            updatedAt = updatedAt
        )

    private fun BigDecimal.money(): BigDecimal = setScale(2, RoundingMode.HALF_UP)
}
