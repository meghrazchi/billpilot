import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { lastValueFrom } from 'rxjs';
import { WorkspaceService } from '../workspaces/workspace.service';
import {
  CashFlowPoint,
  MonthlyIncomeExpense,
  ReportFilters,
  SpendingByCategory,
  TopCustomer,
  UnpaidInvoice
} from './report.models';

@Injectable({ providedIn: 'root' })
export class ReportService {
  private readonly http = inject(HttpClient);
  private readonly workspaceService = inject(WorkspaceService);

  incomeExpense(filters: ReportFilters): Promise<MonthlyIncomeExpense[]> {
    return lastValueFrom(this.http.get<MonthlyIncomeExpense[]>('/api/reports/income-expense', this.options(filters)));
  }

  spendingByCategory(filters: ReportFilters): Promise<SpendingByCategory[]> {
    return lastValueFrom(this.http.get<SpendingByCategory[]>('/api/reports/spending-by-category', this.options(filters)));
  }

  cashFlow(filters: ReportFilters): Promise<CashFlowPoint[]> {
    return lastValueFrom(this.http.get<CashFlowPoint[]>('/api/reports/cash-flow', this.options(filters)));
  }

  topCustomers(): Promise<TopCustomer[]> {
    return lastValueFrom(this.http.get<TopCustomer[]>('/api/reports/top-customers', { headers: this.workspaceHeaders() }));
  }

  unpaidInvoices(): Promise<UnpaidInvoice[]> {
    return lastValueFrom(this.http.get<UnpaidInvoice[]>('/api/reports/unpaid-invoices', { headers: this.workspaceHeaders() }));
  }

  async downloadCsv(report: string, filters: ReportFilters): Promise<void> {
    const params = this.params(filters).set('report', report);
    const response = await lastValueFrom(this.http.get('/api/reports/export.csv', {
      headers: this.workspaceHeaders(),
      params,
      observe: 'response',
      responseType: 'blob'
    }));
    const contentDisposition = response.headers.get('content-disposition') ?? '';
    const filename = /filename="([^"]+)"/.exec(contentDisposition)?.[1] ?? `${report}.csv`;
    const url = URL.createObjectURL(response.body ?? new Blob([], { type: 'text/csv' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  private options(filters: ReportFilters) {
    return { headers: this.workspaceHeaders(), params: this.params(filters) };
  }

  private params(filters: ReportFilters): HttpParams {
    let params = new HttpParams().set('from', filters.from).set('to', filters.to);
    if (filters.accountId) {
      params = params.set('accountId', filters.accountId);
    }
    return params;
  }

  private workspaceHeaders(): HttpHeaders {
    const workspaceId = this.workspaceService.activeWorkspace()?.id;
    if (!workspaceId) {
      throw new Error('Select or create a workspace first');
    }
    return new HttpHeaders({ 'X-Workspace-Id': workspaceId });
  }
}
