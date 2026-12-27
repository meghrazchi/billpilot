import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { injectMutation } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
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

  readonly createTransactionMutation = injectMutation(() => ({
    mutationFn: (request: TransactionRequest) =>
      lastValueFrom(this.http.post<Transaction>('/api/transactions', request))
  }));

  readonly updateTransactionMutation = injectMutation(() => ({
    mutationFn: ({ transactionId, request }: { transactionId: string; request: TransactionRequest }) =>
      lastValueFrom(this.http.patch<Transaction>(`/api/transactions/${transactionId}`, request))
  }));

  readonly deleteTransactionMutation = injectMutation(() => ({
    mutationFn: (transactionId: string) =>
      lastValueFrom(this.http.delete<void>(`/api/transactions/${transactionId}`))
  }));

  readonly bulkUpdateMutation = injectMutation(() => ({
    mutationFn: (request: BulkUpdateTransactionsRequest) =>
      lastValueFrom(this.http.post<BulkActionResponse>('/api/transactions/bulk-update', request))
  }));

  readonly bulkDeleteMutation = injectMutation(() => ({
    mutationFn: (request: BulkDeleteTransactionsRequest) =>
      lastValueFrom(this.http.post<BulkActionResponse>('/api/transactions/bulk-delete', request))
  }));

  list(filters: TransactionFilters): Promise<TransactionPage> {
    return lastValueFrom(
      this.http.get<TransactionPage>('/api/transactions', {
        params: this.params(filters)
      })
    );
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
}
