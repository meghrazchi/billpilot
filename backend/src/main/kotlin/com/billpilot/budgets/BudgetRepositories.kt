package com.billpilot.budgets

import org.springframework.data.jpa.repository.JpaRepository
import java.util.UUID

interface BudgetRepository : JpaRepository<Budget, UUID> {
    fun findByWorkspaceIdAndYearAndMonthOrderByCategoryNameAsc(workspaceId: UUID, year: Int, month: Int): List<Budget>
    fun findByWorkspaceIdOrderByYearAscMonthAsc(workspaceId: UUID): List<Budget>
    fun findByIdAndWorkspaceId(id: UUID, workspaceId: UUID): Budget?
    fun findByWorkspaceIdAndCategoryIdAndYearAndMonth(workspaceId: UUID, categoryId: UUID, year: Int, month: Int): Budget?
}
