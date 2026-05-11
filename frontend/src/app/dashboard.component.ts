import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { injectQuery } from '@tanstack/angular-query-experimental';
import type { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { DashboardService } from './dashboard/dashboard.service';
import { WorkspaceService } from './workspaces/workspace.service';

function apiErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'API is not reachable. Start the Kotlin backend on port 8080.';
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
  imports: [CurrencyPipe, DatePipe, MatButtonModule, MatCardModule, MatIconModule, RouterLink, BaseChartDirective],
  template: `
    <section class="main-dashboard">
      <header class="dashboard-head">
        <div>
          <h1>Financial Overview</h1>
          <p>Welcome back, here's what's happening with your accounts today.</p>
        </div>
        <div class="head-actions">
          <button mat-stroked-button type="button">Download Report</button>
          <button mat-flat-button type="button">Last 30 Days</button>
        </div>
      </header>

      @if (!activeWorkspaceId()) {
        <div class="warning-alert">
          <div>
            <strong>Select or create a workspace to view dashboard data.</strong>
            <span>Dashboard metrics are scoped to the active workspace.</span>
          </div>
          <a mat-flat-button routerLink="/workspaces">Go to Workspace</a>
        </div>
      } @else if (summaryQuery.isError()) {
        <p class="error">{{ summaryError() }}</p>
      }

      <div class="kpi-grid">
        @for (metric of metrics(); track metric.label) {
          <mat-card class="kpi-card" appearance="outlined">
            <mat-card-content>
              <div class="kpi-top">
                <span class="kpi-icon" [class]="metric.icon" [class.trend-negative]="metric.deltaTone === 'negative'">
                  <mat-icon aria-hidden="true">{{ metric.iconName }}</mat-icon>
                </span>
                <small [class]="metric.deltaTone">{{ metric.delta }}</small>
              </div>
              <span class="kpi-label">{{ metric.label }}</span>
              <strong>{{ metric.value | currency:metric.currency:metric.currencyDisplay:'1.0-0' }}</strong>
            </mat-card-content>
          </mat-card>
        }
      </div>

      <div class="content-grid">
        <mat-card class="cash-card" appearance="outlined">
          <mat-card-header>
            <mat-card-title>Cash Flow</mat-card-title>
            <mat-card-subtitle>Income vs Expense over the last 6 months</mat-card-subtitle>
            <div class="legend">
              <span><i></i>Income</span>
              <span><i class="expense"></i>Expense</span>
            </div>
          </mat-card-header>
          <mat-card-content>
            <div class="chart-canvas" aria-label="Cash flow chart">
              <canvas baseChart [type]="'bar'" [data]="cashFlowChartData()" [options]="cashFlowChartOptions()"></canvas>
            </div>
          </mat-card-content>
        </mat-card>

        <mat-card class="breakdown-card" appearance="outlined">
          <mat-card-header>
            <mat-card-title>Spending Breakdown</mat-card-title>
            <mat-card-subtitle>Categorized monthly usage</mat-card-subtitle>
          </mat-card-header>
          <mat-card-content>
            <div class="breakdown-list">
              @for (category of spendingBreakdown(); track category.name) {
                <div class="breakdown-row">
                  <div>
                    <strong>{{ category.name }}@if (!category.hasBudget) { - Budget Free }</strong>
                    <span>
                      {{ category.amount | currency:dashboardCurrency():dashboardCurrencyDisplay():'1.0-0' }}
                      @if (category.hasBudget) {
                        / {{ category.limit | currency:dashboardCurrency():dashboardCurrencyDisplay():'1.0-0' }}
                      }
                    </span>
                  </div>
                  <div class="track" [class.threshold-reached]="category.thresholdReached">
                    <i [style.width.%]="category.percent" [style.background]="category.lineColor"></i>
                  </div>
                </div>
              } @empty {
                <div class="empty-panel">
                  <strong>No spending data yet</strong>
                  <span>Add expense transactions with categories to see monthly usage here.</span>
                </div>
              }
            </div>
            <a mat-stroked-button routerLink="/budgets">View Detailed Budget</a>
          </mat-card-content>
        </mat-card>

        <mat-card class="transactions-card" appearance="outlined">
          <mat-card-header>
            <mat-card-title>Recent Transactions</mat-card-title>
            <a routerLink="/transactions">See All</a>
          </mat-card-header>
          <mat-card-content>
            <div class="transaction-table">
              <div class="table-head"><span>Merchant</span><span>Category</span><span>Date</span><span class="amount-head">Amount</span></div>
              @for (transaction of recentTransactions(); track transaction.id) {
                <div class="transaction-row">
                  <div class="merchant-cell">
                    <span class="merchant-icon" [style.background]="txIconBg(transaction)" [style.color]="txIconFg(transaction)">
                      <mat-icon aria-hidden="true">{{ txIcon(transaction) }}</mat-icon>
                    </span>
                    <div class="merchant-text">
                      <strong class="merchant-title">{{ transaction.title }}</strong>
                      <span class="merchant-meta">{{ transaction.accountName }}</span>
                    </div>
                  </div>
                  <span class="pill category-pill" [style.background]="txCategoryBg(transaction)" [style.color]="txCategoryFg(transaction)">
                    {{ transaction.category }}
                  </span>
                  <span>{{ transaction.date | date:'MMM d, y' }}</span>
                  <strong
                    class="amount"
                    [class.credit]="transaction.type === 'INCOME'"
                    [class.debit]="transaction.type === 'EXPENSE'"
                  >
                    {{ transaction.amountPrefix }}{{ transaction.amount | currency:transaction.currency:dashboardCurrencyDisplay():'1.0-0' }}
                  </strong>
                </div>
              } @empty {
                <div class="empty-panel transactions-empty">
                  <strong>No transactions yet</strong>
                  <span>Add income, expenses, or transfers to see recent activity here.</span>
                </div>
              }
            </div>
          </mat-card-content>
        </mat-card>

        <aside class="right-stack">
          <mat-card class="bills-card" appearance="outlined">
            <mat-card-header>
              <mat-card-title>Upcoming Bills</mat-card-title>
            </mat-card-header>
            <mat-card-content>
              @for (bill of upcomingBills(); track bill.name) {
                <div class="bill-row">
                  <span class="bill-logo">{{ bill.name.slice(0, 2).toUpperCase() }}</span>
                  <div><strong>{{ bill.name }}</strong><span>Due {{ bill.nextRunAt | date:'MMM d' }}</span></div>
                  <strong>{{ bill.amount | currency:dashboardCurrency():dashboardCurrencyDisplay():'1.0-0' }}</strong>
                </div>
              } @empty {
                <p>No upcoming bills.</p>
              }
            </mat-card-content>
          </mat-card>

          <mat-card class="savings-card" appearance="outlined">
            <mat-card-content>
              <h3>Automate Savings</h3>
              <p>Review your recurring spend and optimize account allocation to improve net monthly savings.</p>
              <a mat-flat-button routerLink="/accounts">Explore Rates</a>
            </mat-card-content>
          </mat-card>
        </aside>
      </div>
    </section>
  `,
  styles: [`
    .main-dashboard {
      width: min(1040px, 100%);
      margin: 0 auto;
      padding: 32px 26px;
    }

    .dashboard-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      margin-bottom: 26px;
    }

    .dashboard-head h1 {
      margin: 0;
      color: #111827;
      font-size: 34px;
      font-weight: 800;
      line-height: 1.05;
      letter-spacing: 0;
    }

    .dashboard-head p {
      margin: 8px 0 0;
      color: #64748b;
      font-size: 15px;
    }

    .head-actions {
      display: flex;
      gap: 10px;
    }

    .head-actions .mat-mdc-unelevated-button {
      --mdc-filled-button-container-color: #003366;
      --mdc-filled-button-label-text-color: #ffffff;
    }

    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 18px;
      margin-bottom: 24px;
    }

    .kpi-card mat-card-content {
      min-height: 128px;
      display: grid;
      gap: 12px;
      align-content: start;
    }

    .kpi-top {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      align-items: center;
    }

    .kpi-icon {
      width: 30px;
      height: 30px;
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 7px;
      background: #eef4ff;
      color: #003366;
    }

    .kpi-icon mat-icon {
      width: 20px;
      height: 20px;
      font-size: 20px;
      line-height: 20px;
      display: block;
    }

    .kpi-icon.income {
      background: #eef4ff;
      color: #007aff;
    }

    .kpi-icon.expense {
      background: #eef4ff;
      color: #007aff;
    }

    .kpi-icon.trend-negative {
      background: #ffe5df;
      color: #dc2626;
    }

    .kpi-icon.balance.trend-negative {
      background: #fee2e2;
      color: #dc2626;
    }

    .kpi-icon.invoice {
      background: #ffecdf;
      color: #592300;
    }

    .kpi-top small {
      padding: 3px 8px;
      border-radius: 999px;
      background: #eef4ff;
      color: #003366;
      font-size: 11px;
      font-weight: 800;
    }

    .kpi-top small.negative {
      background: #ffe5df;
      color: #dc2626;
    }

    .kpi-top small.warning {
      background: #ffecdf;
      color: #592300;
    }

    .kpi-label {
      color: #64748b;
      font-size: 13px;
      font-weight: 700;
    }

    .kpi-card strong {
      color: #111827;
      font-size: 30px;
      font-weight: 800;
      line-height: 1.05;
      letter-spacing: 0;
    }

    .content-grid {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(260px, 1fr);
      gap: 20px;
    }

    .cash-card {
      min-height: 354px;
    }

    .cash-card mat-card-header,
    .transactions-card mat-card-header {
      position: relative;
    }

    .legend {
      position: absolute;
      right: 20px;
      top: 26px;
      display: flex;
      gap: 14px;
      color: #334155;
      font-size: 12px;
    }

    .legend span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .legend i {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #003366;
    }

    .legend i.expense {
      background: #0067d8;
    }

    .chart-canvas {
      height: 230px;
      padding: 16px 6px 0 0;
    }

    .chart-canvas canvas {
      width: 100% !important;
      height: 100% !important;
    }

    .breakdown-list {
      display: grid;
      gap: 16px;
      margin-bottom: 18px;
    }

    .empty-panel {
      min-height: 148px;
      display: grid;
      place-content: center;
      gap: 6px;
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
      background: #f8fafc;
      text-align: center;
    }

    .empty-panel strong {
      color: #111827;
      font-size: 14px;
      font-weight: 800;
    }

    .empty-panel span {
      color: #64748b;
      font-size: 13px;
      font-weight: 700;
    }

    .transactions-empty {
      min-height: 224px;
    }

    .breakdown-row {
      display: grid;
      gap: 8px;
    }

    .breakdown-row > div:first-child {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      color: #334155;
      font-size: 13px;
    }

    .breakdown-row span {
      color: #64748b;
      font-weight: 700;
    }

    .track {
      height: 6px;
      border-radius: 999px;
      background: #e2e8f0;
      overflow: hidden;
    }

    .track.threshold-reached {
      background: #fee2e2;
    }

    .track i {
      display: block;
      height: 100%;
      border-radius: inherit;
    }

    .transactions-card {
      min-height: 382px;
    }

    .transactions-card mat-card-header a {
      position: absolute;
      right: 20px;
      top: 22px;
      color: #003366;
      font-size: 13px;
      font-weight: 800;
      text-decoration: none;
    }

    .transaction-table {
      display: grid;
      gap: 16px;
    }

    .table-head,
    .transaction-row {
      display: grid;
      grid-template-columns: 1.4fr 0.8fr 0.75fr 0.7fr;
      gap: 12px;
      align-items: center;
    }

    .table-head {
      color: #64748b;
      font-size: 12px;
      font-weight: 800;
    }

    .transaction-row {
      color: #334155;
      font-size: 13px;
    }

    .amount-head {
      text-align: right;
    }

    .merchant-cell {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .merchant-icon {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: 0 0 auto;
    }

    .merchant-icon mat-icon {
      font-size: 20px;
      width: 20px;
      height: 20px;
      line-height: 20px;
      display: block;
    }

    .merchant-text {
      display: grid;
      gap: 2px;
      min-width: 0;
    }

    .merchant-title {
      color: #0f172a;
      font-weight: 900;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .merchant-meta {
      color: #64748b;
      font-size: 12px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .pill {
      justify-self: start;
      padding: 4px 9px;
      border-radius: 999px;
      background: #eef4ff;
      color: #64748b;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }

    .category-pill {
      background: rgba(0, 51, 102, 0.12);
      color: #003366;
    }

    .amount {
      text-align: right;
      color: #0f172a;
      font-weight: 900;
      white-space: nowrap;
    }

    .amount.credit {
      color: #007aff;
    }

    .amount.debit {
      color: #dc2626;
    }

    .right-stack {
      display: grid;
      gap: 20px;
      align-content: start;
    }

    .bills-card mat-card-content {
      display: grid;
      gap: 12px;
    }

    .bill-row {
      display: grid;
      grid-template-columns: 48px 1fr auto;
      gap: 12px;
      align-items: center;
      padding: 14px;
      border-radius: 6px;
      background: #f1f5fb;
    }

    .bill-logo {
      display: grid;
      place-items: center;
      color: #0065d4;
      font-size: 18px;
      font-weight: 800;
    }

    .bill-row strong,
    .bill-row span {
      display: block;
    }

    .bill-row span {
      color: #64748b;
      font-size: 12px;
    }

    .savings-card {
      background: #003366;
      color: #fff;
    }

    .savings-card h3,
    .savings-card p {
      color: inherit;
    }

    .savings-card h3 {
      margin: 0 0 12px;
      font-size: 18px;
      font-weight: 800;
    }

    .savings-card p {
      margin: 0 0 18px;
      color: #bfdbfe;
      line-height: 1.45;
    }

    .savings-card .mat-mdc-unelevated-button {
      --mdc-filled-button-container-color: #ffffff;
      --mdc-filled-button-label-text-color: #003366;
    }

    .error {
      color: #b91c1c;
    }

    .warning-alert {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 22px;
      padding: 14px 16px;
      border: 1px solid #fed7aa;
      border-radius: 8px;
      background: #fff7ed;
      color: #92400e;
    }

    .warning-alert strong,
    .warning-alert span {
      display: block;
    }

    .warning-alert strong {
      font-size: 14px;
      font-weight: 800;
    }

    .warning-alert span {
      margin-top: 3px;
      font-size: 13px;
      color: #9a3412;
    }

    .warning-alert .mat-mdc-unelevated-button {
      flex: 0 0 auto;
      --mdc-filled-button-container-color: #f97316;
      --mdc-filled-button-label-text-color: #ffffff;
    }

    @media (max-width: 980px) {
      .kpi-grid,
      .content-grid {
        grid-template-columns: 1fr 1fr;
      }
    }

    @media (max-width: 720px) {
      .main-dashboard {
        padding: 18px;
      }

      .dashboard-head,
      .head-actions {
        flex-direction: column;
      }

      .kpi-grid,
      .content-grid,
      .table-head,
      .transaction-row {
        grid-template-columns: 1fr;
      }
    }
  `]
})
export class DashboardComponent {
  readonly workspaceService = inject(WorkspaceService);
  readonly dashboardService = inject(DashboardService);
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

  readonly metrics = computed(() => {
    const summary = this.summaryQuery.data();
    const balanceDelta = this.trendDisplay(summary?.totalBalanceTrend);
    const incomeDelta = this.trendDisplay(summary?.monthIncomeTrend);
    const expenseDelta = this.trendDisplay(summary?.monthExpenseTrend);
    return [
      {
        label: 'Total Balance',
        value: summary?.totalBalance ?? 0,
        delta: balanceDelta.label,
        deltaTone: balanceDelta.tone,
        icon: 'balance',
        iconName: balanceDelta.icon,
        currency: this.dashboardCurrency(),
        currencyDisplay: this.dashboardCurrencyDisplay()
      },
      {
        label: 'Monthly Income',
        value: summary?.monthIncome ?? 0,
        delta: incomeDelta.label,
        deltaTone: incomeDelta.tone,
        icon: 'income',
        iconName: incomeDelta.icon,
        currency: this.dashboardCurrency(),
        currencyDisplay: this.dashboardCurrencyDisplay()
      },
      {
        label: 'Monthly Expenses',
        value: summary?.monthExpense ?? 0,
        delta: expenseDelta.label,
        deltaTone: expenseDelta.tone,
        icon: 'expense',
        iconName: expenseDelta.icon,
        currency: this.dashboardCurrency(),
        currencyDisplay: this.dashboardCurrencyDisplay()
      },
      {
        label: 'Outstanding Invoices',
        value: summary?.outstandingInvoiceTotal ?? 0,
        delta: 'Awaiting payment',
        deltaTone: 'warning',
        icon: 'invoice',
        iconName: 'description',
        currency: this.dashboardCurrency(),
        currencyDisplay: this.dashboardCurrencyDisplay()
      }
    ];
  });

  readonly dashboardCurrency = computed(() => this.summaryQuery.data()?.currency ?? 'USD');
  readonly dashboardCurrencyDisplay = computed(() => this.summaryQuery.data()?.mixedCurrencies ? 'code' : 'symbol');

  readonly cashFlowBars = computed(() => {
    const rows = this.summaryQuery.data()?.cashFlowSeries ?? [];
    const max = this.cashFlowMax();
    return rows.map((row) => ({
      label: new Date(`${row.month}-01T00:00:00`).toLocaleDateString('en-US', { month: 'short' }),
      month: row.month,
      income: row.income,
      expenses: row.expenses,
      incomeHeight: Math.max(14, (row.income / max) * 100),
      expenseHeight: Math.max(14, (row.expenses / max) * 100)
    }));
  });

  readonly cashFlowMax = computed(() => {
    const rows = this.summaryQuery.data()?.cashFlowSeries ?? [];
    const max = Math.max(1, ...rows.flatMap((row) => [row.income, row.expenses]));
    return Math.ceil(max / 1000) * 1000;
  });

  readonly cashFlowAxis = computed(() => {
    const max = this.cashFlowMax();
    return [max, Math.round(max * 0.75), Math.round(max * 0.5), Math.round(max * 0.25), 0];
  });

  readonly cashFlowChartData = computed<ChartConfiguration<'bar'>['data']>(() => {
    const rows = this.summaryQuery.data()?.cashFlowSeries ?? [];
    return {
      labels: rows.map((row) => new Date(`${row.month}-01T00:00:00`).toLocaleDateString('en-US', { month: 'short' })),
      datasets: [
        {
          label: 'Income',
          data: rows.map((row) => Number(row.income)),
          backgroundColor: '#003366',
          borderRadius: 8,
          barPercentage: 0.75,
          categoryPercentage: 0.7
        },
        {
          label: 'Expense',
          data: rows.map((row) => Number(row.expenses)),
          backgroundColor: '#0067d8',
          borderRadius: 8,
          barPercentage: 0.75,
          categoryPercentage: 0.7
        }
      ]
    };
  });

  readonly cashFlowChartOptions = computed<ChartOptions<'bar'>>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx) => {
            const dataset = ctx.dataset.label ?? 'Value';
            const value = Number(ctx.parsed?.y ?? 0);
            return `${dataset}: ${this.formatMoney(value)}`;
          }
        }
      },
      datalabels: {
        color: '#334155',
        anchor: 'end',
        align: 'end',
        offset: 4,
        clamp: true,
        font: { weight: 800, size: 10 },
        formatter: (value) => this.formatMoneyCompact(Number(value))
      }
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: '#64748b', font: { size: 11, weight: 700 } }
      },
      y: {
        grid: { color: 'rgba(226, 232, 240, 1)' },
        border: { display: false },
        ticks: {
          color: '#64748b',
          font: { size: 11, weight: 700 },
          callback: (value) => this.formatMoneyCompact(Number(value))
        }
      }
    }
  }));

  readonly spendingBreakdown = computed(() =>
    (this.summaryQuery.data()?.categoryBreakdown ?? []).slice(0, 4).map((category) => {
      const budgetPercent = category.plannedAmount > 0
        ? Math.round((category.amount / category.plannedAmount) * 100)
        : category.percent;
      const threshold = category.alertThresholdPercent ?? 100;
      const thresholdReached = category.plannedAmount > 0 && budgetPercent >= threshold;

      return {
        name: category.categoryName,
        amount: category.amount,
        hasBudget: category.plannedAmount > 0,
        limit: category.plannedAmount > 0 ? category.plannedAmount : category.amount,
        percent: category.plannedAmount > 0 ? Math.min(100, budgetPercent) : 100,
        thresholdReached,
        lineColor: category.plannedAmount > 0
          ? thresholdReached ? '#dc2626' : '#007aff'
          : '#94a3b8'
      };
    })
  );

  readonly recentTransactions = computed(() =>
    (this.summaryQuery.data()?.recentTransactions ?? []).slice(0, 4).map((transaction) => ({
      id: transaction.id,
      title: transaction.description || transaction.accountName,
      accountName: transaction.accountName,
      category: transaction.categoryName ?? transaction.type,
      date: transaction.date,
      amount: transaction.amount,
      currency: transaction.currency,
      type: transaction.type,
      amountPrefix: transaction.type === 'INCOME' ? '+' : transaction.type === 'EXPENSE' ? '-' : '',
      categoryIcon: transaction.categoryIcon,
      categoryColor: transaction.categoryColor,
      categoryIsDefault: transaction.categoryIsDefault
    }))
  );

  readonly upcomingBills = computed(() => this.summaryQuery.data()?.upcomingRecurringBills.slice(0, 3) ?? []);

  private currentMonth(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }

  private trendDisplay(trend?: { label: string; direction: 'UP' | 'DOWN' | 'FLAT' }): { label: string; tone: 'positive' | 'negative' | 'neutral'; icon: 'trending_up' | 'trending_down' } {
    if (!trend || trend.direction === 'FLAT') {
      return { label: trend?.label ?? 'No data', tone: 'neutral', icon: 'trending_up' };
    }
    return {
      label: trend.label,
      tone: trend.direction === 'DOWN' ? 'negative' : 'positive',
      icon: trend.direction === 'DOWN' ? 'trending_down' : 'trending_up'
    };
  }

  private formatMoney(value: number): string {
    const currency = this.dashboardCurrency();
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency,
        maximumFractionDigits: 0
      }).format(value);
    } catch {
      return `${currency} ${Math.round(value)}`;
    }
  }

  private formatMoneyCompact(value: number): string {
    const currency = this.dashboardCurrency();
    const abs = Math.abs(value);
    const fractionDigits = abs < 100 ? 2 : 0;
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency,
        maximumFractionDigits: fractionDigits
      }).format(value);
    } catch {
      return `${currency} ${value.toFixed(fractionDigits)}`;
    }
  }

  txIcon(transaction: { type: 'INCOME' | 'EXPENSE' | 'TRANSFER'; categoryIcon: string | null; categoryIsDefault: boolean | null }): string {
    if (transaction.categoryIsDefault === false) {
      return 'account_balance_wallet';
    }
    if (transaction.categoryIcon) {
      return transaction.categoryIcon;
    }
    return transaction.type === 'TRANSFER' ? 'swap_horiz' : 'account_balance_wallet';
  }

  txIconBg(transaction: { categoryColor: string | null }): string {
    const base = transaction.categoryColor ?? '#003366';
    return `${base}1f`;
  }

  txIconFg(transaction: { categoryColor: string | null }): string {
    return transaction.categoryColor ?? '#003366';
  }

  txCategoryBg(transaction: { categoryColor: string | null }): string {
    const base = transaction.categoryColor ?? '#003366';
    return `${base}1f`;
  }

  txCategoryFg(transaction: { categoryColor: string | null }): string {
    return transaction.categoryColor ?? '#003366';
  }
}
