package com.billpilot.categories

import com.fasterxml.jackson.annotation.JsonCreator
import com.fasterxml.jackson.annotation.JsonProperty
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.NotNull
import java.time.Instant
import java.util.UUID

data class CreateCategoryRequest @JsonCreator constructor(
    @JsonProperty("name") @field:NotBlank val name: String = "",
    @JsonProperty("type") @field:NotNull val type: CategoryType = CategoryType.EXPENSE,
    @JsonProperty("icon") @field:NotBlank val icon: String = "tag",
    @JsonProperty("color") @field:NotBlank val color: String = "#2563eb"
)

data class UpdateCategoryRequest @JsonCreator constructor(
    @JsonProperty("name") @field:NotBlank val name: String = "",
    @JsonProperty("type") @field:NotNull val type: CategoryType = CategoryType.EXPENSE,
    @JsonProperty("icon") @field:NotBlank val icon: String = "tag",
    @JsonProperty("color") @field:NotBlank val color: String = "#2563eb",
    @JsonProperty("isArchived") val isArchived: Boolean = false
)

data class CategoryResponse(
    val id: UUID,
    val tenantId: UUID,
    val name: String,
    val type: CategoryType,
    val icon: String,
    val color: String,
    val isDefault: Boolean,
    val isArchived: Boolean,
    val usageCount: Long,
    val createdAt: Instant,
    val updatedAt: Instant
)
