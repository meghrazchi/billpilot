import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { injectMutation, QueryClient } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { WorkspaceService } from '../workspaces/workspace.service';
import {
  BulkActionResponse,
  BulkDeleteTransactionsRequest,
  BulkUpdateTransactionsRequest,
  Transaction,
  TransactionFilters,
  TransactionPage,
  TransactionRequest
} from './transaction.models';

@Injectable({ providedIn: 'root' })
export class TransactionService {
  private readonly http = inject(HttpClient);
  private readonly queryClient = inject(QueryClient);
  private readonly workspaceService = inject(WorkspaceService);

  readonly createTransactionMutation = injectMutation(() => ({
    mutationFn: (request: TransactionRequest) =>
      lastValueFrom(this.http.post<Transaction>('/api/transactions', request, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateTransactionQueries()
  }));

  readonly updateTransactionMutation = injectMutation(() => ({
    mutationFn: ({ transactionId, request }: { transactionId: string; request: TransactionRequest }) =>
      lastValueFrom(this.http.patch<Transaction>(`/api/transactions/${transactionId}`, request, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateTransactionQueries()
  }));

  readonly deleteTransactionMutation = injectMutation(() => ({
    mutationFn: (transactionId: string) =>
      lastValueFrom(this.http.delete<void>(`/api/transactions/${transactionId}`, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateTransactionQueries()
  }));

  readonly bulkUpdateMutation = injectMutation(() => ({
    mutationFn: (request: BulkUpdateTransactionsRequest) =>
      lastValueFrom(this.http.post<BulkActionResponse>('/api/transactions/bulk-update', request, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateTransactionQueries()
  }));

  readonly bulkDeleteMutation = injectMutation(() => ({
    mutationFn: (request: BulkDeleteTransactionsRequest) =>
      lastValueFrom(this.http.post<BulkActionResponse>('/api/transactions/bulk-delete', request, { headers: this.workspaceHeaders() })),
    onSuccess: () => this.invalidateTransactionQueries()
  }));

  list(filters: TransactionFilters): Promise<TransactionPage> {
    return lastValueFrom(
      this.http.get<TransactionPage>('/api/transactions', {
        headers: this.workspaceHeaders(),
        params: this.params(filters)
      })
    );
  }

  get(transactionId: string): Promise<Transaction> {
    return lastValueFrom(this.http.get<Transaction>(`/api/transactions/${transactionId}`, { headers: this.workspaceHeaders() }));
  }

  update(transactionId: string, request: TransactionRequest): Promise<Transaction> {
    return lastValueFrom(this.http.patch<Transaction>(`/api/transactions/${transactionId}`, request, { headers: this.workspaceHeaders() }));
  }

  invalidateTransactionQueries(): void {
    this.queryClient.invalidateQueries({ queryKey: ['transactions'] });
    this.queryClient.invalidateQueries({ queryKey: ['transaction-detail'] });
    this.queryClient.invalidateQueries({ queryKey: ['accounts'] });
    this.queryClient.invalidateQueries({ queryKey: ['account-balance-history'] });
  }

  private params(filters: TransactionFilters): HttpParams {
    let params = new HttpParams()
      .set('page', filters.page)
      .set('size', filters.size);
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '' && key !== 'page' && key !== 'size') {
        params = params.set(key, String(value));
      }
    });
    return params;
  }

  private workspaceHeaders(): HttpHeaders {
    const workspaceId = this.workspaceService.apiWorkspaceId();
    if (!workspaceId) {
      throw new Error('Select or create a workspace first');
    }
    return new HttpHeaders({ 'X-Workspace-Id': workspaceId });
  }
}
