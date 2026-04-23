package com.billpilot.categories

import jakarta.validation.Valid
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PatchMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.time.YearMonth
import java.util.UUID

@RestController
@RequestMapping("/api/categories")
class CategoryController(private val categoryService: CategoryService) {
    @GetMapping
    fun list(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestParam(required = false) type: CategoryType?,
        @RequestParam(defaultValue = "true") includeArchived: Boolean
    ): List<CategoryResponse> = categoryService.list(jwt, workspaceId, type, includeArchived)

    @GetMapping("/picker")
    fun picker(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestParam type: CategoryType
    ): List<CategoryResponse> = categoryService.picker(jwt, workspaceId, type)

    @GetMapping("/insights")
    fun insights(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @RequestParam month: String,
        @RequestParam(defaultValue = "6") months: Int
    ): CategoryInsightsResponse =
        categoryService.insights(jwt, workspaceId, YearMonth.parse(month), months.coerceIn(1, 24))

    @PostMapping
    fun create(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @Valid @RequestBody request: CreateCategoryRequest
    ): CategoryResponse = categoryService.create(jwt, workspaceId, request)

    @PatchMapping("/{categoryId}")
    fun update(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable categoryId: UUID,
        @Valid @RequestBody request: UpdateCategoryRequest
    ): CategoryResponse = categoryService.update(jwt, workspaceId, categoryId, request)

    @DeleteMapping("/{categoryId}")
    fun archive(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestHeader("X-Workspace-Id") workspaceId: UUID,
        @PathVariable categoryId: UUID
    ): CategoryResponse = categoryService.archive(jwt, workspaceId, categoryId)
}
