import { HttpClient, HttpHeaders } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { injectMutation, injectQuery, QueryClient } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { WorkspaceService } from '../workspaces/workspace.service';
import {
  Account,
  AccountEntry,
  CreateAccountRequest,
  TransferRequest,
  TransferResponse,
  UpdateAccountRequest
} from './account.models';

@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);
  private readonly queryClient = inject(QueryClient);
  private readonly workspaceService = inject(WorkspaceService);

  readonly accountsQuery = injectQuery(() => ({
    queryKey: ['accounts', this.workspaceService.activeWorkspace()?.id ?? 'none'],
    queryFn: () => {
      if (!this.workspaceService.activeWorkspace()) {
        return Promise.resolve([]);
      }
      return lastValueFrom(this.http.get<Account[]>('/api/accounts', { headers: this.workspaceHeaders() }));
    },
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly accounts = computed(() => this.accountsQuery.data() ?? []);
  readonly activeAccounts = computed(() => this.accounts().filter((account) => !account.isArchived));
  readonly archivedAccounts = computed(() => this.accounts().filter((account) => account.isArchived));
  readonly totalBalance = computed(() =>
    this.activeAccounts().reduce((total, account) => total + Number(account.currentBalance), 0)
  );

  readonly createAccountMutation = injectMutation(() => ({
    mutationFn: (request: CreateAccountRequest) =>
      lastValueFrom(this.http.post<Account>('/api/accounts', request, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateAccountQueries()
  }));

  readonly updateAccountMutation = injectMutation(() => ({
    mutationFn: ({ accountId, request }: { accountId: string; request: UpdateAccountRequest }) =>
      lastValueFrom(this.http.patch<Account>(`/api/accounts/${accountId}`, request, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateAccountQueries()
  }));

  readonly transferMutation = injectMutation(() => ({
    mutationFn: (request: TransferRequest) =>
      lastValueFrom(this.http.post<TransferResponse>('/api/accounts/transfer', request, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateAccountQueries()
  }));

  getAccount(accountId: string): Promise<Account> {
    return lastValueFrom(this.http.get<Account>(`/api/accounts/${accountId}`, { headers: this.workspaceHeaders() }));
  }

  getBalanceHistory(accountId: string): Promise<AccountEntry[]> {
    return lastValueFrom(
      this.http.get<AccountEntry[]>(`/api/accounts/${accountId}/balance-history`, { headers: this.workspaceHeaders() })
    );
  }

  invalidateAccountQueries(): void {
    this.queryClient.invalidateQueries({ queryKey: ['accounts'] });
    this.queryClient.invalidateQueries({ queryKey: ['account-detail'] });
    this.queryClient.invalidateQueries({ queryKey: ['account-balance-history'] });
  }

  private workspaceHeaders(): HttpHeaders {
    const workspaceId = this.workspaceService.activeWorkspace()?.id;
    if (!workspaceId) {
      throw new Error('Select or create a workspace first');
    }
    return new HttpHeaders({ 'X-Workspace-Id': workspaceId });
  }
}
