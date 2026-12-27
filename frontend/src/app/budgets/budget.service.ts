import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { injectMutation } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { Budget, BudgetRequest, BudgetSummary, BudgetTemplateRequest } from './budget.models';

@Injectable({ providedIn: 'root' })
export class BudgetService {
  private readonly http = inject(HttpClient);

  readonly createBudgetMutation = injectMutation(() => ({
    mutationFn: (request: BudgetRequest) =>
      lastValueFrom(this.http.post<Budget>('/api/budgets', request))
  }));

  readonly updateBudgetMutation = injectMutation(() => ({
    mutationFn: ({ budgetId, request }: { budgetId: string; request: BudgetRequest }) =>
      lastValueFrom(this.http.patch<Budget>(`/api/budgets/${budgetId}`, request))
  }));

  readonly deleteBudgetMutation = injectMutation(() => ({
    mutationFn: (budgetId: string) => lastValueFrom(this.http.delete<void>(`/api/budgets/${budgetId}`))
  }));

  readonly copyTemplateMutation = injectMutation(() => ({
    mutationFn: (request: BudgetTemplateRequest) =>
      lastValueFrom(this.http.post<Budget[]>('/api/budgets/copy-template', request))
  }));

  summary(month: number, year: number): Promise<BudgetSummary> {
    return lastValueFrom(
      this.http.get<BudgetSummary>('/api/budgets/summary', {
        params: { month, year }
      })
    );
  }
}
