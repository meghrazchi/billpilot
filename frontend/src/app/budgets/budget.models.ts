export interface Budget {
  id: string;
  tenantId: string;
  categoryId: string;
  categoryName: string;
  month: number;
  year: number;
  plannedAmount: number;
  alertThresholdPercent: number;
  spentAmount: number;
  remainingAmount: number;
  percentUsed: number;
  isThresholdExceeded: boolean;
  isOverBudget: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetRequest {
  categoryId: string;
  month: number;
  year: number;
  plannedAmount: number;
  alertThresholdPercent: number;
}

export interface BudgetSummary {
  month: number;
  year: number;
  plannedAmount: number;
  spentAmount: number;
  remainingAmount: number;
  percentUsed: number;
  thresholdExceededCount: number;
  overBudgetCount: number;
  budgets: Budget[];
}

export interface BudgetTemplateRequest {
  sourceMonth: number;
  sourceYear: number;
  targetMonth: number;
  targetYear: number;
  overwrite: boolean;
}
