import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '@auth0/auth0-angular';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { CashFlowChartComponent } from './dashboard/cash-flow-chart.component';
import {
  cashFlow,
  dashboardMetrics,
  invoices,
  recurringBills,
  spendingBreakdown,
  transactions
} from './dashboard/dashboard.data';
import { DashboardHeaderComponent } from './dashboard/dashboard-header.component';
import { DashboardListCardComponent, DashboardListItem } from './dashboard/dashboard-list-card.component';
import { MetricGridComponent } from './dashboard/metric-grid.component';
import { SpendingBreakdownComponent } from './dashboard/spending-breakdown.component';
import { AccountService } from './accounts/account.service';
import { WorkspaceService } from './workspaces/workspace.service';

interface ApiMessage {
  message: string;
}

function apiErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'API is not reachable. Start the Kotlin backend on port 8080 and restart Angular if proxy config changed.';
    }

    const backendMessage = typeof error.error === 'object' && error.error !== null && 'message' in error.error
      ? String(error.error.message)
      : error.message;

    return `API request failed with HTTP ${error.status}: ${backendMessage}`;
  }

  return 'API request failed.';
}

@Component({
  selector: 'app-dashboard',
  imports: [
    CashFlowChartComponent,
    DashboardHeaderComponent,
    DashboardListCardComponent,
    MetricGridComponent,
    SpendingBreakdownComponent
  ],
  template: `
    <section class="dashboard-shell">
      <app-dashboard-header
        [workspace]="workspaceService.activeWorkspace()"
        [userName]="user()?.name || user()?.email || null"
      />

      @if (protectedQuery.isError()) {
        <p class="error">{{ protectedError() }}</p>
      }

      <app-metric-grid [metrics]="metrics()" />

      <div class="dashboard-grid">
        <app-cash-flow-chart [points]="cashFlow" />
        <app-spending-breakdown [categories]="spendingBreakdown" />
        <app-dashboard-list-card
          title="Outstanding invoices"
          [subtitle]="outstandingSubtitle"
          [items]="invoiceItems"
        />
        <app-dashboard-list-card title="Upcoming recurring bills" subtitle="Next 14 days" [items]="recurringBillItems" />
        <app-dashboard-list-card
          title="Recent transactions"
          [subtitle]="recentTransactionsSubtitle"
          [items]="transactionItems"
        />
      </div>
    </section>
  `,
  styles: [
    `
      .dashboard-shell {
        width: min(1200px, 100%);
        margin: 0 auto;
        padding: 28px;
      }

      .dashboard-grid {
        display: grid;
        grid-template-columns: 1.4fr 1fr;
        gap: 14px;
      }

      @media (max-width: 980px) {
        .dashboard-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }

      @media (max-width: 700px) {
        .dashboard-shell {
          padding: 16px;
        }

        .dashboard-grid {
          grid-template-columns: 1fr;
        }
      }
    `
  ]
})
export class DashboardComponent {
  private readonly http = inject(HttpClient);
  readonly auth = inject(AuthService);
  readonly workspaceService = inject(WorkspaceService);
  readonly accountService = inject(AccountService);
  readonly user = toSignal(this.auth.user$);

  readonly metrics = computed(() =>
    dashboardMetrics.map((metric) =>
      metric.label === 'Total balance'
        ? { ...metric, value: this.accountService.totalBalance() }
        : metric
    )
  );
  readonly cashFlow = cashFlow;
  readonly spendingBreakdown = spendingBreakdown;
  readonly transactions = transactions;

  readonly outstandingTotal = invoices.reduce((total, invoice) => total + invoice.amount, 0);
  readonly outstandingSubtitle = `${this.formatCurrency(this.outstandingTotal)} open`;
  readonly recentTransactionsSubtitle = `${transactions.length} latest posted items`;
  readonly invoiceItems: DashboardListItem[] = invoices.map((invoice) => ({
    title: invoice.customer,
    subtitle: `${invoice.status} · ${this.formatDate(invoice.dueDate)}`,
    amount: invoice.amount
  }));
  readonly recurringBillItems: DashboardListItem[] = recurringBills.map((bill) => ({
    title: bill.vendor,
    subtitle: this.formatDate(bill.dueDate),
    amount: bill.amount
  }));
  readonly transactionItems: DashboardListItem[] = transactions.map((transaction) => ({
    title: transaction.merchant,
    subtitle: `${transaction.category} · ${this.formatDate(transaction.date)}`,
    amount: transaction.amount,
    amountPrefix: transaction.type === 'credit' ? '+' : '-',
    positive: transaction.type === 'credit'
  }));

  readonly protectedQuery = injectQuery(() => ({
    queryKey: ['protected-api'],
    queryFn: () => lastValueFrom(this.http.get<ApiMessage>('/api/protected')),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly protectedError = computed(() => apiErrorMessage(this.protectedQuery.error()));

  private formatDate(value: string): string {
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(value));
  }

  private formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0
    }).format(value);
  }
}
