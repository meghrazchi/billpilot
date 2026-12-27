import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { injectMutation, injectQuery } from '@tanstack/angular-query-experimental';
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
  private readonly workspaceService = inject(WorkspaceService);

  readonly accountsQuery = injectQuery(() => ({
    queryKey: ['accounts', this.workspaceService.apiWorkspaceId() ?? 'none'],
    queryFn: () => lastValueFrom(this.http.get<Account[]>('/api/accounts')),
    enabled: !!this.workspaceService.apiWorkspaceId()
  }));

  readonly accounts = computed(() => this.accountsQuery.data() ?? []);
  readonly activeAccounts = computed(() => this.accounts().filter((account) => !account.isArchived));
  readonly archivedAccounts = computed(() => this.accounts().filter((account) => account.isArchived));

  /** Balances in different currencies cannot be added up, so there is one total for each. */
  readonly totals = computed(() => {
    const totals = new Map<string, number>();
    for (const account of this.activeAccounts()) {
      totals.set(account.currency, (totals.get(account.currency) ?? 0) + Number(account.currentBalance));
    }
    return [...totals].map(([currency, balance]) => ({ currency, balance }));
  });
  /** The currency to start with: the one used by the first account. */
  readonly mainCurrency = computed(() => this.activeAccounts()[0]?.currency ?? 'EUR');

  readonly createAccountMutation = injectMutation(() => ({
    mutationFn: (request: CreateAccountRequest) =>
      lastValueFrom(this.http.post<Account>('/api/accounts', request))
  }));

  readonly updateAccountMutation = injectMutation(() => ({
    mutationFn: ({ accountId, request }: { accountId: string; request: UpdateAccountRequest }) =>
      lastValueFrom(this.http.patch<Account>(`/api/accounts/${accountId}`, request))
  }));

  readonly transferMutation = injectMutation(() => ({
    mutationFn: (request: TransferRequest) =>
      lastValueFrom(this.http.post<TransferResponse>('/api/accounts/transfer', request))
  }));

  getAccount(accountId: string): Promise<Account> {
    return lastValueFrom(this.http.get<Account>(`/api/accounts/${accountId}`));
  }

  getBalanceHistory(accountId: string): Promise<AccountEntry[]> {
    return lastValueFrom(
      this.http.get<AccountEntry[]>(`/api/accounts/${accountId}/balance-history`)
    );
  }
}
