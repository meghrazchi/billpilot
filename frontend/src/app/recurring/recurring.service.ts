import { HttpClient, HttpHeaders } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { injectMutation, injectQuery, QueryClient } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { WorkspaceService } from '../workspaces/workspace.service';
import { RecurringRule, RecurringRuleRequest, WorkspaceRecurringRun } from './recurring.models';

@Injectable({ providedIn: 'root' })
export class RecurringService {
  private readonly http = inject(HttpClient);
  private readonly queryClient = inject(QueryClient);
  private readonly workspaceService = inject(WorkspaceService);
  private readonly activeWorkspaceId = computed(() => this.workspaceService.activeWorkspace()?.id ?? null);

  readonly rulesQuery = injectQuery(() => ({
    queryKey: ['recurring-rules', this.activeWorkspaceId() ?? 'none'],
    queryFn: () => lastValueFrom(this.http.get<RecurringRule[]>('/api/recurring-rules', { headers: this.workspaceHeaders() })),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly runsQuery = injectQuery(() => ({
    queryKey: ['recurring-runs', this.activeWorkspaceId() ?? 'none'],
    queryFn: () =>
      lastValueFrom(
        this.http.get<WorkspaceRecurringRun[]>('/api/recurring-rules/runs', {
          headers: this.workspaceHeaders(),
          params: { limit: '50' }
        })
      ),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly createRuleMutation = injectMutation(() => ({
    mutationFn: (request: RecurringRuleRequest) =>
      lastValueFrom(this.http.post<RecurringRule>('/api/recurring-rules', request, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateRules()
  }));

  readonly updateRuleMutation = injectMutation(() => ({
    mutationFn: ({ ruleId, request }: { ruleId: string; request: RecurringRuleRequest }) =>
      lastValueFrom(this.http.patch<RecurringRule>(`/api/recurring-rules/${ruleId}`, request, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateRules()
  }));

  readonly pauseRuleMutation = injectMutation(() => ({
    mutationFn: (ruleId: string) =>
      lastValueFrom(this.http.post<RecurringRule>(`/api/recurring-rules/${ruleId}/pause`, {}, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateRules()
  }));

  readonly resumeRuleMutation = injectMutation(() => ({
    mutationFn: (ruleId: string) =>
      lastValueFrom(this.http.post<RecurringRule>(`/api/recurring-rules/${ruleId}/resume`, {}, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateRules()
  }));

  readonly runNowMutation = injectMutation(() => ({
    mutationFn: (ruleId: string) =>
      lastValueFrom(this.http.post<RecurringRule>(`/api/recurring-rules/${ruleId}/run-now`, {}, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateRules()
  }));

  readonly deleteRuleMutation = injectMutation(() => ({
    mutationFn: (ruleId: string) => lastValueFrom(this.http.delete<void>(`/api/recurring-rules/${ruleId}`, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateRules()
  }));

  invalidateRules(): void {
    this.queryClient.invalidateQueries({ queryKey: ['recurring-rules'] });
    this.queryClient.invalidateQueries({ queryKey: ['recurring-runs'] });
    this.queryClient.invalidateQueries({ queryKey: ['transactions'] });
    this.queryClient.invalidateQueries({ queryKey: ['accounts'] });
  }

  private workspaceHeaders(): HttpHeaders {
    const workspaceId = this.workspaceService.activeWorkspace()?.id;
    if (!workspaceId) {
      throw new Error('Select or create a workspace first');
    }
    return new HttpHeaders({ 'X-Workspace-Id': workspaceId });
  }
}
