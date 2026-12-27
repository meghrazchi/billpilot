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
