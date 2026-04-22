import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { injectMutation, QueryClient } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { WorkspaceService } from '../workspaces/workspace.service';
import { Budget, BudgetRequest, BudgetSummary, BudgetTemplateRequest } from './budget.models';

@Injectable({ providedIn: 'root' })
export class BudgetService {
  private readonly http = inject(HttpClient);
  private readonly queryClient = inject(QueryClient);
  private readonly workspaceService = inject(WorkspaceService);

  readonly createBudgetMutation = injectMutation(() => ({
    mutationFn: (request: BudgetRequest) =>
      lastValueFrom(this.http.post<Budget>('/api/budgets', request, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateBudgetQueries()
  }));

  readonly updateBudgetMutation = injectMutation(() => ({
    mutationFn: ({ budgetId, request }: { budgetId: string; request: BudgetRequest }) =>
      lastValueFrom(this.http.patch<Budget>(`/api/budgets/${budgetId}`, request, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateBudgetQueries()
  }));

  readonly copyTemplateMutation = injectMutation(() => ({
    mutationFn: (request: BudgetTemplateRequest) =>
      lastValueFrom(this.http.post<Budget[]>('/api/budgets/copy-template', request, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateBudgetQueries()
  }));

  list(month: number, year: number): Promise<Budget[]> {
    return lastValueFrom(
      this.http.get<Budget[]>('/api/budgets', {
        headers: this.workspaceHeaders(),
        params: { month, year }
      })
    );
  }

  summary(month: number, year: number): Promise<BudgetSummary> {
    return lastValueFrom(
      this.http.get<BudgetSummary>('/api/budgets/summary', {
        headers: this.workspaceHeaders(),
        params: { month, year }
      })
    );
  }

  invalidateBudgetQueries(): void {
    this.queryClient.invalidateQueries({ queryKey: ['budgets'] });
    this.queryClient.invalidateQueries({ queryKey: ['budget-summary'] });
  }

  private workspaceHeaders(): HttpHeaders {
    const workspaceId = this.workspaceService.activeWorkspace()?.id;
    if (!workspaceId) {
      throw new Error('Select or create a workspace first');
    }
    return new HttpHeaders({ 'X-Workspace-Id': workspaceId });
  }
}
