package com.billpilot.categories

import com.billpilot.workspaces.Workspace
import com.billpilot.workspaces.WorkspaceRepository
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

@Service
class CategoryDefaultsService(
    private val categoryRepository: CategoryRepository,
    private val workspaceRepository: WorkspaceRepository
) {
    @Transactional
    fun seedDefaults(workspaceId: UUID) {
        val workspace = workspaceRepository.findById(workspaceId)
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found") }
        seedDefaults(workspace)
    }

    @Transactional
    fun seedDefaults(workspace: Workspace) {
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
}
