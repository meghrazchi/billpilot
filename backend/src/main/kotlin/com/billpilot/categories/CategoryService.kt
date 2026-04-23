package com.billpilot.categories

import com.billpilot.accounts.AccountRepository
import com.billpilot.budgets.BudgetRepository
import com.billpilot.workspaces.Workspace
import com.billpilot.transactions.TransactionRepository
import com.billpilot.transactions.TransactionType
import com.billpilot.workspaces.WorkspaceMembershipRepository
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
    private val transactionRepository: TransactionRepository,
    private val budgetRepository: BudgetRepository,
    private val accountRepository: AccountRepository,
    private val workspaceRepository: WorkspaceRepository,
    private val membershipRepository: WorkspaceMembershipRepository
) {
    @Transactional
    fun list(jwt: Jwt, workspaceId: UUID, type: CategoryType?, includeArchived: Boolean): List<CategoryResponse> {
        requireMembership(jwt, workspaceId)
        val workspace = workspaceRepository.findById(workspaceId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found") }
        seedDefaults(workspace)

        return categoryRepository.findByWorkspaceIdOrderByTypeAscNameAsc(workspaceId)
            .asSequence()
            .filter { type == null || it.type == type }
            .filter { includeArchived || !it.isArchived }
            .map { it.toResponse() }
            .toList()
    }

    @Transactional
    fun create(jwt: Jwt, workspaceId: UUID, request: CreateCategoryRequest): CategoryResponse {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val workspace = workspaceRepository.findById(workspaceId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found") }
        seedDefaults(workspace)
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
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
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
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        val category = requireCategory(workspaceId, categoryId)
        category.isArchived = true
        category.updatedAt = Instant.now()
        return category.toResponse()
    }

    @Transactional(readOnly = true)
    fun picker(jwt: Jwt, workspaceId: UUID, type: CategoryType): List<CategoryResponse> {
        requireMembership(jwt, workspaceId)
        return categoryRepository.findByWorkspaceIdAndTypeAndIsArchivedFalseOrderByNameAsc(workspaceId, type)
            .map { it.toResponse() }
    }

    @Transactional(readOnly = true)
    fun insights(jwt: Jwt, workspaceId: UUID, month: YearMonth, months: Int): CategoryInsightsResponse {
        requireMembership(jwt, workspaceId)
        val workspace = workspaceRepository.findById(workspaceId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found") }
        seedDefaults(workspace)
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

    private fun seedDefaults(workspace: Workspace) {
        val workspaceId = workspace.id ?: throw IllegalStateException("Workspace ID is missing")
        defaultCategories.forEach { template ->
            if (!categoryRepository.existsByWorkspaceIdAndTypeAndNameIgnoreCase(workspaceId, template.type, template.name)) {
                categoryRepository.save(
                    Category(
                        workspace = workspace,
                        name = template.name,
                        description = template.description,
                        type = template.type,
                        icon = template.icon,
                        color = template.color,
                        isDefault = true
                    )
                )
            }
        }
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

    private fun requireMembership(jwt: Jwt, workspaceId: UUID) =
        membershipRepository.findByWorkspaceIdAndUserSubject(workspaceId, jwt.subject)
            ?: throw ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this workspace")

    private fun requireAtLeast(jwt: Jwt, workspaceId: UUID, role: WorkspaceRole) {
        val membership = requireMembership(jwt, workspaceId)
        if (membership.role.rank < role.rank) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Your workspace role does not allow this action")
        }
    }

    private fun requireCategory(workspaceId: UUID, categoryId: UUID): Category =
        categoryRepository.findByIdAndWorkspaceId(categoryId, workspaceId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Category not found")

    private val WorkspaceRole.rank: Int
        get() = when (this) {
            WorkspaceRole.OWNER -> 4
            WorkspaceRole.ADMIN -> 3
            WorkspaceRole.MEMBER -> 2
            WorkspaceRole.VIEWER -> 1
        }

    private fun String.trimRequired(message: String): String =
        trim().takeIf { it.isNotBlank() } ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, message)

    private fun String.color(): String {
        val value = trim()
        if (!Regex("#[0-9a-fA-F]{6}").matches(value)) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Color must be a hex value like #2563eb")
        }
        return value
    }

    private fun Category.toResponse(): CategoryResponse =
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
            usageCount = transactionRepository.countByCategoryId(id ?: throw IllegalStateException("Category ID is missing")),
            createdAt = createdAt,
            updatedAt = updatedAt
        )

    private data class DefaultCategory(
        val name: String,
        val description: String,
        val type: CategoryType,
        val icon: String,
        val color: String
    )

    private companion object {
        val defaultCategories = listOf(
            DefaultCategory("Salary", "Primary employment income", CategoryType.INCOME, "payments", "#047857"),
            DefaultCategory("Freelance", "Side projects and consultations", CategoryType.INCOME, "work", "#0891b2"),
            DefaultCategory("Investments", "Stocks, dividends, and interest", CategoryType.INCOME, "trending_up", "#ca8a04"),
            DefaultCategory("Refunds", "Returns and reimbursements", CategoryType.INCOME, "undo", "#2563eb"),
            DefaultCategory("Interest", "Savings and investment interest", CategoryType.INCOME, "percent", "#7c3aed"),
            DefaultCategory("Rent & Utilities", "Housing, electricity, water, internet", CategoryType.EXPENSE, "home", "#dc2626"),
            DefaultCategory("Mortgage", "Home loan payments", CategoryType.EXPENSE, "real_estate_agent", "#b91c1c"),
            DefaultCategory("Groceries", "Daily food and supplies", CategoryType.EXPENSE, "shopping_cart", "#65a30d"),
            DefaultCategory("Dining", "Restaurants and takeout", CategoryType.EXPENSE, "restaurant", "#f97316"),
            DefaultCategory("Transport", "Fuel, maintenance, public", CategoryType.EXPENSE, "directions_car", "#2563eb"),
            DefaultCategory("Fuel", "Gas and charging", CategoryType.EXPENSE, "local_gas_station", "#0891b2"),
            DefaultCategory("Utilities", "Electricity, water, heating", CategoryType.EXPENSE, "bolt", "#ca8a04"),
            DefaultCategory("Internet", "Home internet and broadband", CategoryType.EXPENSE, "wifi", "#0f766e"),
            DefaultCategory("Phone", "Mobile and phone plans", CategoryType.EXPENSE, "smartphone", "#4f46e5"),
            DefaultCategory("Entertainment", "Movies, hobbies, events", CategoryType.EXPENSE, "movie", "#db2777"),
            DefaultCategory("Healthcare", "Insurance, meds, gym", CategoryType.EXPENSE, "medical_services", "#7c3aed"),
            DefaultCategory("Insurance", "Policies and premiums", CategoryType.EXPENSE, "shield", "#0369a1"),
            DefaultCategory("Education", "Courses and tuition", CategoryType.EXPENSE, "school", "#9333ea"),
            DefaultCategory("Travel", "Flights and stays", CategoryType.EXPENSE, "flight", "#0284c7"),
            DefaultCategory("Shopping", "Retail and online purchases", CategoryType.EXPENSE, "shopping_bag", "#be123c"),
            DefaultCategory("Subscriptions", "Apps and services", CategoryType.EXPENSE, "subscriptions", "#475569"),
            DefaultCategory("Taxes", "Government and local taxes", CategoryType.EXPENSE, "receipt_long", "#92400e"),
            DefaultCategory("Pets", "Food and vet care", CategoryType.EXPENSE, "pets", "#a16207"),
            DefaultCategory("Gifts", "Birthdays and celebrations", CategoryType.EXPENSE, "redeem", "#c026d3"),
            DefaultCategory("Personal Care", "Beauty and wellness", CategoryType.EXPENSE, "spa", "#db2777")
        )
    }

    private fun BigDecimal.money(): BigDecimal = setScale(2, RoundingMode.HALF_UP)
}
