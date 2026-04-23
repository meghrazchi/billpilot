export type CategoryType = 'INCOME' | 'EXPENSE';

export interface Category {
  id: string;
  tenantId: string;
  name: string;
  description?: string | null;
  type: CategoryType;
  icon: string;
  color: string;
  isDefault: boolean;
  isArchived: boolean;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCategoryRequest {
  name: string;
  description?: string | null;
  type: CategoryType;
  icon: string;
  color: string;
}

export interface UpdateCategoryRequest extends CreateCategoryRequest {
  isArchived: boolean;
}

export interface CategoryInsightItem {
  categoryId: string;
  monthTotal: number;
  monthlyAverage: number;
  budgetPlanned: number | null;
  alertThresholdPercent: number | null;
}

export interface CategoryInsightsResponse {
  month: string;
  currency: string;
  mixedCurrencies: boolean;
  items: CategoryInsightItem[];
}
