import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { injectMutation, QueryClient } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import {
  Invoice, InvoiceDetail, InvoiceFilters, InvoicePage, InvoicePaymentRequest, InvoiceRequest, InvoiceStatus, InvoiceSummary
} from './invoice.models';

@Injectable({ providedIn: 'root' })
export class InvoiceService {
  private readonly http = inject(HttpClient);
  private readonly queryClient = inject(QueryClient);

  readonly createMutation = injectMutation(() => ({
    mutationFn: (request: InvoiceRequest) => lastValueFrom(this.http.post<Invoice>('/api/invoices', request))
  }));

  readonly updateMutation = injectMutation(() => ({
    mutationFn: ({ invoiceId, request }: { invoiceId: string; request: InvoiceRequest }) =>
      lastValueFrom(this.http.patch<Invoice>(`/api/invoices/${invoiceId}`, request))
  }));

  readonly cancelMutation = injectMutation(() => ({
    mutationFn: (invoiceId: string) => lastValueFrom(this.http.post<Invoice>(`/api/invoices/${invoiceId}/cancel`, {}))
  }));

  readonly deleteMutation = injectMutation(() => ({
    mutationFn: async (invoiceId: string) => {
      await lastValueFrom(this.http.delete<void>(`/api/invoices/${invoiceId}`));
      // Otherwise the open page would ask for the deleted invoice again.
      this.queryClient.removeQueries({ queryKey: ['invoice', invoiceId] });
    }
  }));

  readonly payMutation = injectMutation(() => ({
    mutationFn: ({ invoiceId, request }: { invoiceId: string; request: InvoicePaymentRequest }) =>
      lastValueFrom(this.http.post<InvoiceDetail>(`/api/invoices/${invoiceId}/payments`, request))
  }));

  readonly removePaymentMutation = injectMutation(() => ({
    mutationFn: ({ invoiceId, paymentId }: { invoiceId: string; paymentId: string }) =>
      lastValueFrom(this.http.delete<InvoiceDetail>(`/api/invoices/${invoiceId}/payments/${paymentId}`))
  }));

  readonly noteReminderMutation = injectMutation(() => ({
    mutationFn: (invoiceId: string) =>
      lastValueFrom(this.http.post<InvoiceDetail>(`/api/invoices/${invoiceId}/reminders`, { channel: 'MANUAL' }))
  }));

  list({ status, search, page, size }: InvoiceFilters): Promise<InvoicePage> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (status.length) params = params.set('status', status.join(','));
    if (search) params = params.set('search', search);
    return lastValueFrom(this.http.get<InvoicePage>('/api/invoices', { params }));
  }

  detail(invoiceId: string): Promise<InvoiceDetail> {
    return lastValueFrom(this.http.get<InvoiceDetail>(`/api/invoices/${invoiceId}`));
  }

  summary(): Promise<InvoiceSummary[]> {
    return lastValueFrom(this.http.get<InvoiceSummary[]>('/api/invoices/summary'));
  }

  setStatus(invoice: Invoice, status: InvoiceStatus): Promise<Invoice> {
    const { customerName, description, notes, amount, currency, issueDate, dueDate } = invoice;
    return this.updateMutation.mutateAsync({
      invoiceId: invoice.id,
      request: { customerName, description, notes, amount, currency, issueDate, dueDate, status }
    });
  }
}
