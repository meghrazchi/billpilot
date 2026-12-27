import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { injectMutation, injectQuery } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { I18nService } from '../i18n/i18n.service';
import { WorkspaceService } from '../workspaces/workspace.service';
import { Category, CreateCategoryRequest, UpdateCategoryRequest } from './category.models';

@Injectable({ providedIn: 'root' })
export class CategoryService {
  private readonly http = inject(HttpClient);
  private readonly i18n = inject(I18nService);
  private readonly workspaceService = inject(WorkspaceService);
  private readonly activeWorkspaceId = computed(() => this.workspaceService.apiWorkspaceId());

  readonly categoriesQuery = injectQuery(() => ({
    queryKey: ['categories', this.activeWorkspaceId() ?? 'none'],
    queryFn: () => {
      return lastValueFrom(this.http.get<Category[]>('/api/categories'));
    },
    enabled: !!this.activeWorkspaceId()
  }));

  readonly categories = computed(() => this.categoriesQuery.data() ?? []);
  readonly incomeCategories = computed(() => this.categories().filter((category) => category.type === 'INCOME'));
  readonly expenseCategories = computed(() => this.categories().filter((category) => category.type === 'EXPENSE'));
  readonly selectableIncomeCategories = computed(() => this.incomeCategories().filter((category) => !category.isArchived));
  readonly selectableExpenseCategories = computed(() => this.expenseCategories().filter((category) => !category.isArchived));

  find(categoryId: string | null | undefined): Category | undefined {
    return this.categories().find((category) => category.id === categoryId);
  }

  /** Built-in categories are translated. Names that people chose themselves are left alone. */
  label(name: string, isDefault: boolean | null | undefined): string {
    return isDefault ? this.i18n.t(name) : name;
  }

  labelOf(categoryId: string, name: string): string {
    return this.label(name, this.find(categoryId)?.isDefault);
  }

  readonly createCategoryMutation = injectMutation(() => ({
    mutationFn: (request: CreateCategoryRequest) =>
      lastValueFrom(this.http.post<Category>('/api/categories', request))
  }));

  readonly updateCategoryMutation = injectMutation(() => ({
    mutationFn: ({ categoryId, request }: { categoryId: string; request: UpdateCategoryRequest }) =>
      lastValueFrom(this.http.patch<Category>(`/api/categories/${categoryId}`, request))
  }));

  readonly archiveCategoryMutation = injectMutation(() => ({
    mutationFn: (categoryId: string) =>
      lastValueFrom(this.http.delete<Category>(`/api/categories/${categoryId}`))
  }));
}
