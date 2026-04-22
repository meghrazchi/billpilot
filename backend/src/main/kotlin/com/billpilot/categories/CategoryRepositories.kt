package com.billpilot.categories

import org.springframework.data.jpa.repository.JpaRepository
import java.util.UUID

interface CategoryRepository : JpaRepository<Category, UUID> {
    fun findByWorkspaceIdOrderByTypeAscNameAsc(workspaceId: UUID): List<Category>
    fun findByWorkspaceIdAndTypeAndIsArchivedFalseOrderByNameAsc(workspaceId: UUID, type: CategoryType): List<Category>
    fun findByIdAndWorkspaceId(id: UUID, workspaceId: UUID): Category?
    fun existsByWorkspaceIdAndTypeAndNameIgnoreCase(workspaceId: UUID, type: CategoryType, name: String): Boolean
    fun existsByWorkspaceIdAndIsDefaultTrue(workspaceId: UUID): Boolean
}
