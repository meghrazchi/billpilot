package com.billpilot.budgets

import com.billpilot.categories.Category
import com.billpilot.categories.CategoryRepository
import com.billpilot.categories.CategoryType
import com.billpilot.transactions.TransactionRepository
import com.billpilot.transactions.TransactionType
import com.billpilot.workspaces.WorkspaceMembershipRepository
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
import java.time.LocalDate
import java.time.YearMonth
import java.util.UUID

@Service
class BudgetService(
    private val budgetRepository: BudgetRepository,
    private val categoryRepository: CategoryRepository,
    private val transactionRepository: TransactionRepository,
    private val workspaceRepository: WorkspaceRepository,
    private val membershipRepository: WorkspaceMembershipRepository
) {
    @Transactional(readOnly = true)
    fun list(jwt: Jwt, workspaceId: UUID, month: Int, year: Int): List<BudgetResponse> {
        requireMembership(jwt, workspaceId)
        validateMonthYear(month, year)
        return budgetRepository.findByWorkspaceIdAndYearAndMonthOrderByCategoryNameAsc(workspaceId, year, month)
            .map { it.toResponse(spentByCategory(workspaceId, month, year)) }
    }

    @Transactional(readOnly = true)
    fun summary(jwt: Jwt, workspaceId: UUID, month: Int, year: Int): BudgetSummaryResponse {
        val budgets = list(jwt, workspaceId, month, year)
        val planned = budgets.sumOf { it.plannedAmount }
        val spent = budgets.sumOf { it.spentAmount }
        val remaining = planned.subtract(spent).money()
        return BudgetSummaryResponse(
            month = month,
            year = year,
            plannedAmount = planned,
            spentAmount = spent,
            remainingAmount = remaining,
            percentUsed = percent(spent, planned),
            thresholdExceededCount = budgets.count { it.isThresholdExceeded },
            overBudgetCount = budgets.count { it.isOverBudget },
            budgets = budgets
        )
    }

    @Transactional
    fun create(jwt: Jwt, workspaceId: UUID, request: BudgetRequest): BudgetResponse {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        validateMonthYear(request.month, request.year)
        val workspace = workspaceRepository.findById(workspaceId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found") }
        val category = requireExpenseCategory(workspaceId, request.categoryId)
        budgetRepository.findByWorkspaceIdAndCategoryIdAndYearAndMonth(workspaceId, category.id!!, request.year, request.month)
            ?.let { throw ResponseStatusException(HttpStatus.CONFLICT, "Budget already exists for this category and month") }
        val now = Instant.now()
        val budget = budgetRepository.save(
            Budget(
                workspace = workspace,
                category = category,
                month = request.month,
                year = request.year,
                plannedAmount = request.plannedAmount.money().positive(),
                alertThresholdPercent = request.alertThresholdPercent,
                createdAt = now,
                updatedAt = now
            )
        )
        return budget.toResponse(spentByCategory(workspaceId, request.month, request.year))
    }

    @Transactional
    fun update(jwt: Jwt, workspaceId: UUID, budgetId: UUID, request: BudgetRequest): BudgetResponse {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        validateMonthYear(request.month, request.year)
        val budget = budgetRepository.findByIdAndWorkspaceId(budgetId, workspaceId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Budget not found")
        val category = requireExpenseCategory(workspaceId, request.categoryId)
        val duplicate = budgetRepository.findByWorkspaceIdAndCategoryIdAndYearAndMonth(workspaceId, category.id!!, request.year, request.month)
        if (duplicate != null && duplicate.id != budget.id) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Budget already exists for this category and month")
        }
        budget.category = category
        budget.month = request.month
        budget.year = request.year
        budget.plannedAmount = request.plannedAmount.money().positive()
        budget.alertThresholdPercent = request.alertThresholdPercent
        budget.updatedAt = Instant.now()
        return budget.toResponse(spentByCategory(workspaceId, request.month, request.year))
    }

    @Transactional
    fun copyTemplate(jwt: Jwt, workspaceId: UUID, request: BudgetTemplateRequest): List<BudgetResponse> {
        requireAtLeast(jwt, workspaceId, WorkspaceRole.MEMBER)
        validateMonthYear(request.sourceMonth, request.sourceYear)
        validateMonthYear(request.targetMonth, request.targetYear)
        val workspace = workspaceRepository.findById(workspaceId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found") }
        val sourceBudgets = budgetRepository.findByWorkspaceIdAndYearAndMonthOrderByCategoryNameAsc(
            workspaceId,
            request.sourceYear,
            request.sourceMonth
        )
        sourceBudgets.forEach { source ->
            val categoryId = source.category.id ?: throw IllegalStateException("Category ID is missing")
            val existing = budgetRepository.findByWorkspaceIdAndCategoryIdAndYearAndMonth(
                workspaceId,
                categoryId,
                request.targetYear,
                request.targetMonth
            )
            if (existing == null) {
                budgetRepository.save(source.copyFor(workspace, request.targetMonth, request.targetYear))
            } else if (request.overwrite) {
                existing.plannedAmount = source.plannedAmount
                existing.alertThresholdPercent = source.alertThresholdPercent
                existing.updatedAt = Instant.now()
            }
        }
        return list(jwt, workspaceId, request.targetMonth, request.targetYear)
    }

    private fun spentByCategory(workspaceId: UUID, month: Int, year: Int): Map<UUID, BigDecimal> {
        val yearMonth = YearMonth.of(year, month)
        val from = yearMonth.atDay(1)
        val to = yearMonth.atEndOfMonth()
        return transactionRepository.findByWorkspaceIdAndTypeAndDateBetween(workspaceId, TransactionType.EXPENSE, from, to)
            .filter { it.category?.id != null }
            .groupBy { it.category!!.id!! }
            .mapValues { (_, transactions) -> transactions.sumOf { it.amount }.money() }
    }

    private fun requireExpenseCategory(workspaceId: UUID, categoryId: UUID?): Category {
        val category = categoryRepository.findByIdAndWorkspaceId(
            categoryId ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Category is required"),
            workspaceId
        ) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Category not found")
        if (category.type != CategoryType.EXPENSE) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Budgets require an expense category")
        }
        if (category.isArchived) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Archived categories cannot be used for budgets")
        }
        return category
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

    private val WorkspaceRole.rank: Int
        get() = when (this) {
            WorkspaceRole.OWNER -> 4
            WorkspaceRole.ADMIN -> 3
            WorkspaceRole.MEMBER -> 2
            WorkspaceRole.VIEWER -> 1
        }

    private fun validateMonthYear(month: Int, year: Int) {
        if (month !in 1..12 || year !in 2000..2100) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid budget month or year")
        }
    }

    private fun BigDecimal.money(): BigDecimal = setScale(2, RoundingMode.HALF_UP)
    private fun BigDecimal.positive(): BigDecimal =
        takeIf { it > BigDecimal.ZERO } ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Planned amount must be greater than zero")

    private fun percent(spent: BigDecimal, planned: BigDecimal): Int =
        if (planned <= BigDecimal.ZERO) 0 else spent.multiply(BigDecimal(100)).divide(planned, 0, RoundingMode.HALF_UP).toInt()

    private fun Budget.toResponse(spentByCategory: Map<UUID, BigDecimal>): BudgetResponse {
        val categoryId = category.id ?: throw IllegalStateException("Category ID is missing")
        val spent = spentByCategory[categoryId] ?: BigDecimal.ZERO.setScale(2)
        val remaining = plannedAmount.subtract(spent).money()
        val used = percent(spent, plannedAmount)
        return BudgetResponse(
            id = id ?: throw IllegalStateException("Budget ID is missing"),
            tenantId = workspace.id ?: throw IllegalStateException("Workspace ID is missing"),
            categoryId = categoryId,
            categoryName = category.name,
            month = month,
            year = year,
            plannedAmount = plannedAmount,
            alertThresholdPercent = alertThresholdPercent,
            spentAmount = spent,
            remainingAmount = remaining,
            percentUsed = used,
            isThresholdExceeded = used >= alertThresholdPercent,
            isOverBudget = spent > plannedAmount,
            createdAt = createdAt,
            updatedAt = updatedAt
        )
    }

    private fun Budget.copyFor(workspace: com.billpilot.workspaces.Workspace, targetMonth: Int, targetYear: Int): Budget =
        Budget(
            workspace = workspace,
            category = category,
            month = targetMonth,
            year = targetYear,
            plannedAmount = plannedAmount,
            alertThresholdPercent = alertThresholdPercent
        )
}
