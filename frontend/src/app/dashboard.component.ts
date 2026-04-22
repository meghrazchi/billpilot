import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '@auth0/auth0-angular';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { CashFlowChartComponent } from './dashboard/cash-flow-chart.component';
import {
  CashFlowPoint,
  DashboardMetric,
  SpendingCategory
} from './dashboard/dashboard.models';
import { DashboardService } from './dashboard/dashboard.service';
import { DashboardHeaderComponent } from './dashboard/dashboard-header.component';
import { DashboardListCardComponent, DashboardListItem } from './dashboard/dashboard-list-card.component';
import { MetricGridComponent } from './dashboard/metric-grid.component';
import { SpendingBreakdownComponent } from './dashboard/spending-breakdown.component';
import { WorkspaceService } from './workspaces/workspace.service';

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
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    RouterLink,
    MetricGridComponent,
    SpendingBreakdownComponent
  ],
  template: `
    <section class="dashboard-shell">
      <app-dashboard-header
        [workspace]="workspaceService.activeWorkspace()"
        [userName]="user()?.name || user()?.email || null"
      />

      <div class="dashboard-toolbar">
        <mat-form-field appearance="outline">
          <mat-label>Month</mat-label>
          <input matInput type="month" [ngModel]="month()" (ngModelChange)="month.set($event)" />
        </mat-form-field>
        <a mat-stroked-button routerLink="/transactions">Transactions</a>
        <a mat-stroked-button routerLink="/reports">Reports</a>
      </div>

      @if (!activeWorkspaceId()) {
        <p>Select or create a workspace to view dashboard data.</p>
      } @else if (summaryQuery.isLoading()) {
        <p>Loading dashboard...</p>
      } @else if (summaryQuery.isError()) {
        <p class="error">{{ summaryError() }}</p>
      }

      <app-metric-grid [metrics]="metrics()" />

      <div class="dashboard-grid">
        <app-cash-flow-chart [points]="cashFlow()" />
        <app-spending-breakdown [categories]="spendingBreakdown()" />
        <app-dashboard-list-card
          title="Outstanding invoices"
          [subtitle]="outstandingSubtitle()"
          [items]="invoiceItems()"
        />
        <app-dashboard-list-card title="Upcoming recurring bills" [subtitle]="upcomingRecurringSubtitle()" [items]="recurringBillItems()" />
        <app-dashboard-list-card
          title="Recent transactions"
          [subtitle]="recentTransactionsSubtitle()"
          [items]="transactionItems()"
        />
        <app-dashboard-list-card
          title="Notifications"
          subtitle="Workspace preview"
          [items]="notificationItems()"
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

      .dashboard-toolbar {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 10px;
        margin-bottom: 14px;
      }

      .dashboard-toolbar mat-form-field {
        width: 180px;
      }

      .error {
        color: #b91c1c;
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

        .dashboard-grid,
        .dashboard-toolbar {
          align-items: stretch;
          flex-direction: column;
          grid-template-columns: 1fr;
        }

        .dashboard-toolbar mat-form-field {
          width: 100%;
        }

        .dashboard-grid {
          grid-template-columns: 1fr;
        }
      }
    `
  ]
})
export class DashboardComponent {
  readonly auth = inject(AuthService);
  readonly workspaceService = inject(WorkspaceService);
  readonly dashboardService = inject(DashboardService);
  readonly user = toSignal(this.auth.user$);
  readonly month = signal(this.currentMonth());
  readonly activeWorkspaceId = computed(() => this.workspaceService.activeWorkspace()?.id ?? null);

  readonly summaryQuery = injectQuery(() => ({
    queryKey: ['dashboard-summary', this.activeWorkspaceId(), this.month()],
    queryFn: () => this.dashboardService.summary(this.month()),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly summaryError = computed(() => apiErrorMessage(this.summaryQuery.error()));

  readonly metrics = computed<DashboardMetric[]>(() => {
    const summary = this.summaryQuery.data();
    return [
      {
        label: 'Total balance',
        value: summary?.totalBalance ?? 0,
        delta: 'Across active accounts',
        tone: 'neutral'
      },
      {
        label: 'Monthly income',
        value: summary?.monthIncome ?? 0,
        delta: `${this.month()} income transactions`,
        tone: 'positive'
      },
      {
        label: 'Monthly expenses',
        value: summary?.monthExpense ?? 0,
        delta: summary && summary.monthIncome > 0 ? `${Math.round((summary.monthExpense / summary.monthIncome) * 100)}% of income` : 'No income this month',
        tone: 'neutral'
      },
      {
        label: 'Outstanding invoices',
        value: summary?.outstandingInvoiceTotal ?? 0,
        delta: 'Invoice module pending',
        tone: 'warning'
      }
    ];
  });

  readonly cashFlow = computed<CashFlowPoint[]>(() =>
    (this.summaryQuery.data()?.cashFlowSeries ?? []).map((point) => ({
      month: new Date(`${point.month}-01T00:00:00`).toLocaleDateString('en-US', { month: 'short' }),
      income: point.income,
      expenses: point.expenses
    }))
  );

  readonly spendingBreakdown = computed<SpendingCategory[]>(() =>
    (this.summaryQuery.data()?.categoryBreakdown ?? []).map((category) => ({
      label: category.categoryName,
      value: category.amount,
      color: category.color ?? '#2563eb'
    }))
  );

  readonly outstandingSubtitle = computed(() => `${this.formatCurrency(this.summaryQuery.data()?.outstandingInvoiceTotal ?? 0)} open`);
  readonly upcomingRecurringSubtitle = computed(() => `${this.formatCurrency(this.summaryQuery.data()?.upcomingRecurringTotal ?? 0)} due in next 14 days`);
  readonly recentTransactionsSubtitle = computed(() => `${this.summaryQuery.data()?.recentTransactions.length ?? 0} latest posted items`);

  readonly invoiceItems = computed<DashboardListItem[]>(() => [
    {
      title: 'Invoice module',
      subtitle: 'Outstanding invoices will populate here',
      amount: this.summaryQuery.data()?.outstandingInvoiceTotal ?? 0
    }
  ]);

  readonly recurringBillItems = computed<DashboardListItem[]>(() =>
    (this.summaryQuery.data()?.upcomingRecurringBills ?? []).map((bill) => ({
      title: bill.name,
      subtitle: `${bill.targetType.toLowerCase()} · ${this.formatDate(bill.nextRunAt)}`,
      amount: bill.amount
    }))
  );

  readonly transactionItems = computed<DashboardListItem[]>(() =>
    (this.summaryQuery.data()?.recentTransactions ?? []).map((transaction) => ({
      title: transaction.description || transaction.accountName,
      subtitle: `${transaction.categoryName ?? transaction.type.toLowerCase()} · ${this.formatDate(transaction.date)}`,
      amount: transaction.amount,
      amountPrefix: transaction.type === 'INCOME' ? '+' : transaction.type === 'EXPENSE' ? '-' : '',
      positive: transaction.type === 'INCOME'
    }))
  );

  readonly notificationItems = computed<DashboardListItem[]>(() =>
    (this.summaryQuery.data()?.notifications ?? []).map((notification) => ({
      title: notification.title,
      subtitle: notification.message,
      amount: 0
    }))
  );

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

  private currentMonth(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
}
