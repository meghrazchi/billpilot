import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { injectMutation, injectQuery } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { WorkspaceService } from '../workspaces/workspace.service';
import { RecurringRule, RecurringRuleRequest, WorkspaceRecurringRun } from './recurring.models';

@Injectable({ providedIn: 'root' })
export class RecurringService {
  private readonly http = inject(HttpClient);
  private readonly workspaceService = inject(WorkspaceService);
  private readonly activeWorkspaceId = computed(() => this.workspaceService.apiWorkspaceId());

  readonly rulesQuery = injectQuery(() => ({
    queryKey: ['recurring-rules', this.activeWorkspaceId() ?? 'none'],
    queryFn: () => lastValueFrom(this.http.get<RecurringRule[]>('/api/recurring-rules')),
    enabled: !!this.activeWorkspaceId()
  }));

  readonly runsQuery = injectQuery(() => ({
    queryKey: ['recurring-runs', this.activeWorkspaceId() ?? 'none'],
    queryFn: () =>
      lastValueFrom(
        this.http.get<WorkspaceRecurringRun[]>('/api/recurring-rules/runs', {
          params: { limit: '50' }
        })
      ),
    enabled: !!this.activeWorkspaceId()
  }));

  readonly createRuleMutation = injectMutation(() => ({
    mutationFn: (request: RecurringRuleRequest) =>
      lastValueFrom(this.http.post<RecurringRule>('/api/recurring-rules', request))
  }));

  readonly updateRuleMutation = injectMutation(() => ({
    mutationFn: ({ ruleId, request }: { ruleId: string; request: RecurringRuleRequest }) =>
      lastValueFrom(this.http.patch<RecurringRule>(`/api/recurring-rules/${ruleId}`, request))
  }));

  readonly pauseRuleMutation = injectMutation(() => ({
    mutationFn: (ruleId: string) =>
      lastValueFrom(this.http.post<RecurringRule>(`/api/recurring-rules/${ruleId}/pause`, {}))
  }));

  readonly resumeRuleMutation = injectMutation(() => ({
    mutationFn: (ruleId: string) =>
      lastValueFrom(this.http.post<RecurringRule>(`/api/recurring-rules/${ruleId}/resume`, {}))
  }));

  readonly runNowMutation = injectMutation(() => ({
    mutationFn: (ruleId: string) =>
      lastValueFrom(this.http.post<RecurringRule>(`/api/recurring-rules/${ruleId}/run-now`, {}))
  }));

  readonly deleteRuleMutation = injectMutation(() => ({
    mutationFn: (ruleId: string) => lastValueFrom(this.http.delete<void>(`/api/recurring-rules/${ruleId}`))
  }));
}
