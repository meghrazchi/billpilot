import { HttpClient, HttpHeaders } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { injectMutation, injectQuery, QueryClient } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { WorkspaceService } from '../workspaces/workspace.service';
import { Category, CategoryInsightsResponse, CategoryType, CreateCategoryRequest, UpdateCategoryRequest } from './category.models';

@Injectable({ providedIn: 'root' })
export class CategoryService {
  private readonly http = inject(HttpClient);
  private readonly queryClient = inject(QueryClient);
  private readonly workspaceService = inject(WorkspaceService);
  private readonly activeWorkspaceId = computed(() => this.workspaceService.activeWorkspace()?.id ?? null);

  readonly categoriesQuery = injectQuery(() => ({
    queryKey: ['categories', this.activeWorkspaceId() ?? 'none'],
    queryFn: () => {
      return lastValueFrom(this.http.get<Category[]>('/api/categories', { headers: this.workspaceHeaders() }));
    },
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly categories = computed(() => this.categoriesQuery.data() ?? []);
  readonly incomeCategories = computed(() => this.categories().filter((category) => category.type === 'INCOME'));
  readonly expenseCategories = computed(() => this.categories().filter((category) => category.type === 'EXPENSE'));
  readonly selectableIncomeCategories = computed(() => this.incomeCategories().filter((category) => !category.isArchived));
  readonly selectableExpenseCategories = computed(() => this.expenseCategories().filter((category) => !category.isArchived));

  readonly createCategoryMutation = injectMutation(() => ({
    mutationFn: (request: CreateCategoryRequest) =>
      lastValueFrom(this.http.post<Category>('/api/categories', request, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateCategoryQueries()
  }));

  readonly updateCategoryMutation = injectMutation(() => ({
    mutationFn: ({ categoryId, request }: { categoryId: string; request: UpdateCategoryRequest }) =>
      lastValueFrom(this.http.patch<Category>(`/api/categories/${categoryId}`, request, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateCategoryQueries()
  }));

  readonly archiveCategoryMutation = injectMutation(() => ({
    mutationFn: (categoryId: string) =>
      lastValueFrom(this.http.delete<Category>(`/api/categories/${categoryId}`, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateCategoryQueries()
  }));

  getPickerCategories(type: CategoryType): Promise<Category[]> {
    return lastValueFrom(
      this.http.get<Category[]>('/api/categories/picker', {
        headers: this.workspaceHeaders(),
        params: { type }
      })
    );
  }

  getInsights(month: string, months = 6): Promise<CategoryInsightsResponse> {
    return lastValueFrom(
      this.http.get<CategoryInsightsResponse>('/api/categories/insights', {
        headers: this.workspaceHeaders(),
        params: { month, months }
      })
    );
  }

  invalidateCategoryQueries(): void {
    this.queryClient.invalidateQueries({ queryKey: ['categories'] });
    this.queryClient.invalidateQueries({ queryKey: ['category-picker'] });
  }

  private workspaceHeaders(): HttpHeaders {
    const workspaceId = this.workspaceService.activeWorkspace()?.id;
    if (!workspaceId) {
      throw new Error('Select or create a workspace first');
    }
    return new HttpHeaders({ 'X-Workspace-Id': workspaceId });
  }
}
