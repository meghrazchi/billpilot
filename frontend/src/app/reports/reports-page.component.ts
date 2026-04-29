import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { injectQuery } from '@tanstack/angular-query-experimental';
import type { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { AccountService } from '../accounts/account.service';
import { WorkspaceService } from '../workspaces/workspace.service';
import { ReportFilters, SpendingByCategory } from './report.models';
import { ReportService } from './report.service';

type RangePreset = 'LAST_6_MONTHS' | 'LAST_30_DAYS' | 'THIS_MONTH' | 'CUSTOM';

@Component({
  selector: 'app-reports-page',
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    BaseChartDirective
  ],
  template: `
    <section class="page-shell">
      <div class="reports-layout">
        <header class="reports-header">
          <div class="reports-title">
            <span class="section-label">Analysis &gt; Financial Reports</span>
            <h1 class="page-title">Performance Reports</h1>
            <p class="page-subtitle">Detailed visualization of your financial health across all accounts.</p>
          </div>

          <div class="reports-controls">
            <mat-form-field appearance="outline" class="control">
              <mat-icon matPrefix aria-hidden="true">calendar_today</mat-icon>
              <mat-select [ngModel]="rangePreset()" (ngModelChange)="setPreset($event)">
                <mat-option value="LAST_6_MONTHS">Last 6 Months</mat-option>
                <mat-option value="LAST_30_DAYS">Last 30 Days</mat-option>
                <mat-option value="THIS_MONTH">This Month</mat-option>
                <mat-option value="CUSTOM">Custom</mat-option>
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline" class="control">
              <mat-icon matPrefix aria-hidden="true">account_balance</mat-icon>
              <mat-select [ngModel]="accountId()" (ngModelChange)="accountId.set($event)">
                <mat-option value="">All Accounts</mat-option>
                @for (account of accountService.accounts(); track account.id) {
                  <mat-option [value]="account.id">{{ account.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <button mat-flat-button type="button" class="full-export" (click)="exportCsv('full')" [disabled]="!activeWorkspaceId()">
              <mat-icon aria-hidden="true">download</mat-icon>
              Full Export
            </button>
          </div>
        </header>

        @if (rangePreset() === 'CUSTOM') {
          <div class="custom-range">
            <mat-form-field appearance="outline">
              <mat-label>From</mat-label>
              <input matInput type="date" [ngModel]="from()" (ngModelChange)="from.set($event)" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>To</mat-label>
              <input matInput type="date" [ngModel]="to()" (ngModelChange)="to.set($event)" />
            </mat-form-field>
          </div>
        }

        @if (!activeWorkspaceId()) {
          <div class="warning-alert">
            <div>
              <strong>Select or create a workspace to view reports.</strong>
              <span>Report data is scoped to the active workspace.</span>
            </div>
            <a mat-flat-button routerLink="/workspaces">Go to Workspace</a>
          </div>
        }

        <div class="reports-grid">
          <mat-card appearance="outlined" class="report-card income-card">
            <mat-card-content>
              <div class="card-head">
                <div class="card-title">
                  <span class="card-icon tone-blue">
                    <mat-icon aria-hidden="true">stacked_bar_chart</mat-icon>
                  </span>
                  <div>
                    <strong>Income vs Expense by Month</strong>
                    <span>Historical comparison of earnings and outgoings</span>
                  </div>
                </div>
                <button mat-button type="button" class="export-link" (click)="exportCsv('income-expense')" [disabled]="!activeWorkspaceId()">
                  Export CSV
                </button>
              </div>

              @if (incomeExpenseQuery.isLoading()) {
                <div class="chart-empty">Loading...</div>
              } @else if ((incomeExpenseQuery.data() ?? []).length === 0) {
                <div class="chart-empty">No transaction data in this range.</div>
              } @else {
                <div class="chart-canvas" aria-label="Income vs expense chart">
                  <canvas
                    baseChart
                    [type]="'bar'"
                    [data]="incomeExpenseChartData()"
                    [options]="incomeExpenseChartOptions()"
                  ></canvas>
                </div>

                <div class="legend">
                  <span><i class="income-dot"></i>Income</span>
                  <span><i class="expense-dot"></i>Expense</span>
                </div>
              }
            </mat-card-content>
          </mat-card>

          <mat-card appearance="outlined" class="report-card spending-card">
            <mat-card-content>
              <div class="card-head">
                <div class="card-title compact">
                  <div>
                    <strong>Spending by Category</strong>
                  </div>
                </div>
                <button mat-button type="button" class="export-link" (click)="exportCsv('spending-by-category')" [disabled]="!activeWorkspaceId()">
                  Export CSV
                </button>
              </div>

              <div class="category-list">
                @for (row of topSpending(); track row.categoryId) {
                  <div class="category-row">
                    <div class="category-meta">
                      <strong>{{ row.categoryName }}</strong>
                      <strong class="amount">{{ row.amount | currency:currencyCode():'symbol':'1.0-2' }}</strong>
                    </div>
                    <div class="track">
                      <i [style.width.%]="row.percent" [style.background]="categoryBarColor(row)"></i>
                    </div>
                  </div>
                } @empty {
                  <div class="chart-empty">No expense data yet.</div>
                }
              </div>

              <a class="view-link" routerLink="/categories">View All Categories</a>
            </mat-card-content>
          </mat-card>

          <mat-card appearance="outlined" class="report-card cash-card">
            <mat-card-content>
              <div class="card-head">
                <div class="card-title">
                  <span class="card-icon tone-peach">
                    <mat-icon aria-hidden="true">trending_up</mat-icon>
                  </span>
                  <div>
                    <strong>Cash Flow Trend</strong>
                  </div>
                </div>
                <button mat-button type="button" class="export-link" (click)="exportCsv('cash-flow')" [disabled]="!activeWorkspaceId()">
                  Export CSV
                </button>
              </div>

              @if (cashFlowQuery.isLoading()) {
                <div class="chart-empty">Loading...</div>
              } @else if (cashFlowSeries().length === 0) {
                <div class="chart-empty">No cash flow data yet.</div>
              } @else {
                <div class="chart-canvas" aria-label="Cash flow trend line">
                  <canvas baseChart [type]="'line'" [data]="cashFlowChartData()" [options]="cashFlowChartOptions()"></canvas>
                </div>
              }
            </mat-card-content>
          </mat-card>

          <mat-card appearance="outlined" class="report-card invoices-card">
            <mat-card-content>
              <div class="card-head">
                <div class="card-title compact">
                  <div>
                    <strong>Unpaid Invoices</strong>
                  </div>
                </div>
                <button mat-button type="button" class="export-link" (click)="exportCsv('unpaid-invoices')" [disabled]="!activeWorkspaceId()">
                  Export CSV
                </button>
              </div>

              <div class="invoice-table">
                <div class="invoice-head">
                  <span>Client</span>
                  <span>Due</span>
                  <span class="right">Amount</span>
                </div>
                @for (inv of unpaidInvoicesQuery.data() ?? []; track inv.invoiceId) {
                  <div class="invoice-row">
                    <div class="client">
                      <span class="avatar">{{ initials(inv.customerName) }}</span>
                      <div>
                        <strong>{{ inv.customerName }}</strong>
                      </div>
                    </div>
                    <span class="due">{{ inv.dueDate | date:'MMM d' }}</span>
                    <span class="right amount overdue">{{ inv.amount | currency:currencyCode():'symbol':'1.0-2' }}</span>
                  </div>
                } @empty {
                  <div class="invoice-empty">
                    <strong>No invoices yet.</strong>
                    <span>This report will populate once invoices are implemented.</span>
                  </div>
                }
              </div>

              <div class="invoice-footer">
                <div class="overdue-pill">
                  <mat-icon aria-hidden="true">warning</mat-icon>
                  <span>OVERDUE: {{ overdueTotal() | currency:currencyCode():'symbol':'1.0-2' }}</span>
                </div>
                <button mat-flat-button type="button" class="reminders" disabled>Send Reminders</button>
              </div>
            </mat-card-content>
          </mat-card>
        </div>
      </div>
    </section>
  `,
  styles: [
    `
      .reports-layout {
        width: min(1220px, 100%);
        margin: 0 auto;
      }

      .reports-header {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 18px;
        align-items: start;
        margin-bottom: 18px;
      }

      .reports-controls {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        justify-content: flex-end;
        align-items: center;
      }

      .control {
        width: 190px;
      }

      .control ::ng-deep .mat-mdc-form-field-subscript-wrapper {
        display: none;
      }

      .control ::ng-deep .mat-mdc-form-field-icon-prefix {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding-right: 8px;
      }

      .control ::ng-deep .mat-mdc-form-field-icon-prefix .mat-icon {
        width: 18px;
        height: 18px;
        font-size: 18px;
        line-height: 18px;
        display: block;
        margin: 0;
        color: #64748b;
      }

      .full-export {
        height: 40px;
        border-radius: 10px;
        font-weight: 900;
        text-transform: none;
        padding: 0 14px;
      }

      .full-export mat-icon {
        width: 18px;
        height: 18px;
        font-size: 18px;
        line-height: 18px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        margin-right: 8px;
      }

      .custom-range {
        display: flex;
        gap: 12px;
        margin: 0 0 18px;
        flex-wrap: wrap;
      }

      .custom-range mat-form-field {
        width: 190px;
      }

      .reports-grid {
        display: grid;
        grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
        gap: 18px;
        align-items: start;
      }

      .report-card mat-card-content {
        padding: 18px !important;
      }

      .income-card {
        min-height: 360px;
      }

      .card-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        padding-bottom: 12px;
        border-bottom: 1px solid #eef2f7;
        margin-bottom: 14px;
      }

      .card-title {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
      }

      .card-title.compact {
        align-items: flex-start;
      }

      .card-title strong {
        display: block;
        font-size: 14px;
        font-weight: 900;
        color: #0f172a;
      }

      .card-title span {
        display: block;
        margin-top: 3px;
        color: #64748b;
        font-size: 12.5px;
      }

      .card-icon {
        width: 34px;
        height: 34px;
        border-radius: 12px;
        display: inline-grid;
        place-items: center;
        flex: 0 0 auto;
        overflow: hidden;
      }

      .card-icon mat-icon {
        width: 100%;
        height: 100%;
        font-size: 18px;
        line-height: 34px;
        display: block;
        text-align: center;
        margin: 0;
      }

      .tone-blue {
        background: #eaf2ff;
        color: #1d4ed8;
      }

      .tone-peach {
        background: #ffedd5;
        color: #ea580c;
      }

      .export-link {
        color: #1d4ed8;
        font-weight: 900;
        text-transform: none;
        padding: 0 4px;
        min-width: 0;
      }

      .chart-empty {
        height: 240px;
        border-radius: 12px;
        border: 1px dashed #e2e8f0;
        background: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #94a3b8;
        font-weight: 900;
      }

      .chart-canvas {
        height: 240px;
      }

      .chart-canvas canvas {
        width: 100% !important;
        height: 100% !important;
      }

      .axis {
        stroke: #cbd5e1;
        stroke-width: 1;
      }

      .income-bar {
        fill: #2563eb;
      }

      .expense-bar {
        fill: #fecaca;
      }

      .x-label {
        fill: #94a3b8;
        font-size: 11px;
        font-weight: 900;
      }

      .y-label {
        fill: #94a3b8;
        font-size: 10px;
        font-weight: 900;
      }

      .bar-value {
        font-size: 10px;
        font-weight: 900;
        fill: #0f172a;
        pointer-events: none;
      }

      .bar-value.income-value {
        fill: #1d4ed8;
      }

      .bar-value.expense-value {
        fill: #f87171;
      }

      .legend {
        margin-top: 10px;
        display: flex;
        justify-content: center;
        gap: 18px;
        color: #64748b;
        font-size: 12px;
        font-weight: 900;
      }

      .legend i {
        width: 8px;
        height: 8px;
        border-radius: 999px;
        display: inline-block;
        margin-right: 8px;
      }

      .income-dot {
        background: #2563eb;
      }

      .expense-dot {
        background: #fecaca;
      }

      .category-list {
        display: grid;
        gap: 12px;
        margin: 6px 0 14px;
      }

      .category-row {
        display: grid;
        gap: 8px;
      }

      .category-meta {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
      }

      .category-meta strong {
        color: #0f172a;
        font-weight: 900;
        font-size: 12.5px;
      }

      .category-meta .amount {
        color: #0f172a;
      }

      .track {
        height: 6px;
        border-radius: 999px;
        background: #e2e8f0;
        overflow: hidden;
      }

      .track i {
        display: block;
        height: 100%;
        border-radius: 999px;
      }

      .view-link {
        display: block;
        text-align: center;
        color: #1d4ed8;
        font-weight: 900;
        font-size: 12.5px;
        text-decoration: none;
      }

      .line {
        fill: none;
        stroke: #2563eb;
        stroke-width: 4;
        stroke-linecap: round;
        stroke-linejoin: round;
      }

      .dot {
        fill: #2563eb;
        stroke: #ffffff;
        stroke-width: 3;
      }

      .point {
        fill: #ffffff;
        stroke: #2563eb;
        stroke-width: 3;
        opacity: 0.95;
      }

      .bubble {
        fill: #0f172a;
        opacity: 0.92;
      }

      .bubble-text {
        fill: #ffffff;
        font-size: 11px;
        font-weight: 900;
      }

      .invoice-table {
        display: grid;
        gap: 0;
        border: 1px solid #eef2f7;
        border-radius: 12px;
        overflow: hidden;
        background: #ffffff;
      }

      .invoice-head,
      .invoice-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 70px 100px;
        gap: 12px;
        align-items: center;
        padding: 12px 12px;
      }

      .invoice-head {
        background: #f8fafc;
        color: #94a3b8;
        font-size: 11px;
        font-weight: 900;
        text-transform: uppercase;
        letter-spacing: 0.06em;
      }

      .invoice-row {
        border-top: 1px solid #eef2f7;
      }

      .client {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
      }

      .avatar {
        width: 28px;
        height: 28px;
        border-radius: 999px;
        background: #eaf2ff;
        color: #1d4ed8;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-weight: 900;
        font-size: 11px;
        flex: 0 0 auto;
      }

      .client strong {
        font-weight: 900;
        color: #0f172a;
        font-size: 12.5px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .due {
        color: #64748b;
        font-size: 12px;
        font-weight: 900;
      }

      .right {
        text-align: right;
      }

      .amount.overdue {
        color: #dc2626;
        font-weight: 900;
      }

      .invoice-empty {
        padding: 14px 12px;
        border-top: 1px solid #eef2f7;
        display: grid;
        gap: 4px;
      }

      .invoice-empty strong {
        font-weight: 900;
        color: #0f172a;
        font-size: 12.5px;
      }

      .invoice-empty span {
        color: #94a3b8;
        font-size: 12px;
      }

      .invoice-footer {
        margin-top: 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }

      .overdue-pill {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 10px 12px;
        border-radius: 12px;
        background: #fef2f2;
        color: #b91c1c;
        font-weight: 900;
        font-size: 12px;
      }

      .overdue-pill mat-icon {
        width: 16px;
        height: 16px;
        font-size: 16px;
        line-height: 16px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }

      .reminders {
        height: 36px;
        border-radius: 10px;
        font-weight: 900;
        text-transform: none;
        padding: 0 12px;
        --mdc-filled-button-container-color: #dc2626;
        --mdc-filled-button-label-text-color: #ffffff;
      }

      @media (max-width: 980px) {
        .reports-header {
          grid-template-columns: 1fr;
        }

        .reports-controls {
          justify-content: flex-start;
        }

        .reports-grid {
          grid-template-columns: 1fr;
        }
      }
    `
  ]
})
export class ReportsPageComponent {
  readonly reportService = inject(ReportService);
  readonly accountService = inject(AccountService);
  readonly workspaceService = inject(WorkspaceService);

  private readonly today = new Date();
  readonly rangePreset = signal<RangePreset>('LAST_6_MONTHS');
  readonly from = signal(this.startOfMonthOffset(-5).toISOString().slice(0, 10));
  readonly to = signal(this.today.toISOString().slice(0, 10));
  readonly accountId = signal('');

  readonly activeWorkspaceId = computed(() => this.workspaceService.activeWorkspace()?.id ?? null);
  readonly filters = computed<ReportFilters>(() => ({
    from: this.from(),
    to: this.to(),
    accountId: this.accountId() || undefined
  }));

  readonly incomeExpenseQuery = injectQuery(() => ({
    queryKey: ['report-income-expense', this.activeWorkspaceId(), this.filters()],
    queryFn: () => this.reportService.incomeExpense(this.filters()),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly spendingQuery = injectQuery(() => ({
    queryKey: ['report-spending-category', this.activeWorkspaceId(), this.filters()],
    queryFn: () => this.reportService.spendingByCategory(this.filters()),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly cashFlowQuery = injectQuery(() => ({
    queryKey: ['report-cash-flow', this.activeWorkspaceId(), this.filters()],
    queryFn: () => this.reportService.cashFlow(this.filters()),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly unpaidInvoicesQuery = injectQuery(() => ({
    queryKey: ['report-unpaid-invoices', this.activeWorkspaceId()],
    queryFn: () => this.reportService.unpaidInvoices(),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly currencyCode = computed(() => {
    const account = this.accountId() ? this.accountService.accounts().find((a) => a.id === this.accountId()) : null;
    return account?.currency || 'USD';
  });

  readonly maxMonthly = computed(() => {
    const rows = this.incomeExpenseQuery.data() ?? [];
    return Math.max(1, ...rows.flatMap((row) => [Number(row.income), Number(row.expenses)]));
  });

  readonly incomeExpenseBars = computed(() => {
    const rows = this.incomeExpenseQuery.data() ?? [];
    const max = this.maxMonthly();
    const left = 56;
    const width = 560;
    const barW = Math.max(10, Math.floor(width / Math.max(rows.length * 3, 1)));
    const gap = barW;
    const maxH = 190;

    return rows.map((row, index) => {
      const baseX = left + index * (barW * 2 + gap);
      const income = Number(row.income);
      const expenses = Number(row.expenses);
      const incomeH = Math.max(2, (income / max) * maxH);
      const expenseH = Math.max(2, (expenses / max) * maxH);
      const incomeY = 236 - incomeH;
      const expenseY = 236 - expenseH;
      const incomeMidX = baseX + barW / 2;
      const expenseMidX = baseX + barW + 6 + barW / 2;
      return {
        key: row.month,
        w: barW,
        incomeX: baseX,
        incomeY,
        incomeH,
        incomeTitle: `${this.shortMonth(row.month)} income: ${this.formatMoney(income)}`,
        incomeLabel: this.formatMoneyCompact(income),
        incomeMidX,
        expenseX: baseX + barW + 6,
        expenseY,
        expenseH,
        expenseTitle: `${this.shortMonth(row.month)} expense: ${this.formatMoney(expenses)}`,
        expenseLabel: this.formatMoneyCompact(expenses),
        expenseMidX,
        label: this.shortMonth(row.month),
        labelX: baseX + barW
      };
    });
  });

  readonly topSpending = computed(() => (this.spendingQuery.data() ?? []).slice(0, 4));

  readonly cashFlowSeries = computed(() => {
    const rows = this.cashFlowQuery.data() ?? [];
    if (rows.length === 0) return [];
    const sorted = rows.slice().sort((a, b) => a.date.localeCompare(b.date));
    const byWeek = new Map<string, number>();
    for (const row of sorted) {
      const key = this.weekKey(row.date);
      byWeek.set(key, (byWeek.get(key) ?? 0) + Number(row.net));
    }
    const points = Array.from(byWeek.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-4)
      .map(([key, net], idx) => ({ key, net, label: `Week ${idx + 1}` }));
    return points;
  });

  readonly cashFlowLinePoints = computed(() => {
    const series = this.cashFlowSeries();
    if (series.length === 0) return '';
    const left = 40;
    const top = 22;
    const width = 580;
    const height = 190;
    const values = series.map((p) => p.net);
    const min = Math.min(...values, 0);
    const max = Math.max(...values, 1);
    const range = max - min || 1;
    return series
      .map((point, index) => {
        const x = left + (index * width) / Math.max(series.length - 1, 1);
        const y = top + height - ((point.net - min) / range) * height;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  });

  readonly cashFlowLast = computed(() => {
    const series = this.cashFlowSeries();
    if (series.length === 0) return { x: 40, y: 214, label: '' };
    const left = 40;
    const top = 22;
    const width = 580;
    const height = 190;
    const values = series.map((p) => p.net);
    const min = Math.min(...values, 0);
    const max = Math.max(...values, 1);
    const range = max - min || 1;
    const last = series[series.length - 1];
    const index = series.length - 1;
    const x = left + (index * width) / Math.max(series.length - 1, 1);
    const y = top + height - ((last.net - min) / range) * height;
    return { x, y, label: this.formatMoney(last.net) };
  });

  readonly cashFlowPlotPoints = computed(() => {
    const series = this.cashFlowSeries();
    if (series.length === 0) return [];
    const left = 40;
    const top = 22;
    const width = 580;
    const height = 190;
    const values = series.map((p) => p.net);
    const min = Math.min(...values, 0);
    const max = Math.max(...values, 1);
    const range = max - min || 1;
    return series.map((point, index) => {
      const x = left + (index * width) / Math.max(series.length - 1, 1);
      const y = top + height - ((point.net - min) / range) * height;
      return {
        key: point.key,
        x,
        y,
        title: `${point.label}: ${this.formatMoney(point.net)}`
      };
    });
  });

  readonly cashFlowTicks = computed(() => {
    const series = this.cashFlowSeries();
    const left = 40;
    const width = 580;
    return series.map((point, index) => ({
      key: point.key,
      x: left + (index * width) / Math.max(series.length - 1, 1),
      label: point.label
    }));
  });

  readonly cashFlowYAxis = computed(() => {
    const series = this.cashFlowSeries();
    if (series.length === 0) return [];
    const top = 22;
    const height = 190;
    const values = series.map((p) => p.net);
    const min = Math.min(...values, 0);
    const max = Math.max(...values, 1);
    const mid = (min + max) / 2;
    const range = max - min || 1;
    const yFor = (value: number) => top + height - ((value - min) / range) * height;
    return [
      { key: 'max', y: yFor(max), label: this.formatMoneyCompact(max) },
      { key: 'mid', y: yFor(mid), label: this.formatMoneyCompact(mid) },
      { key: 'min', y: yFor(min), label: this.formatMoneyCompact(min) }
    ];
  });

  readonly incomeExpenseChartData = computed<ChartConfiguration<'bar'>['data']>(() => {
    const rows = (this.incomeExpenseQuery.data() ?? []).slice().sort((a, b) => a.month.localeCompare(b.month));
    return {
      labels: rows.map((row) => this.shortMonth(row.month)),
      datasets: [
        {
          label: 'Income',
          data: rows.map((row) => Number(row.income)),
          backgroundColor: '#2563eb',
          borderRadius: 8,
          barPercentage: 0.75,
          categoryPercentage: 0.7
        },
        {
          label: 'Expense',
          data: rows.map((row) => Number(row.expenses)),
          backgroundColor: '#fecaca',
          borderRadius: 8,
          barPercentage: 0.75,
          categoryPercentage: 0.7
        }
      ]
    };
  });

  readonly incomeExpenseChartOptions = computed<ChartOptions<'bar'>>(() => ({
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
        display: true,
        color: (ctx) => (ctx.datasetIndex === 0 ? '#1d4ed8' : '#f87171'),
        anchor: 'end',
        align: 'end',
        offset: 4,
        clamp: true,
        font: { weight: 700, size: 10 },
        formatter: (value) => this.formatMoneyCompact(Number(value))
      }
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: '#94a3b8', font: { size: 11, weight: 700 } }
      },
      y: {
        grid: { color: 'rgba(203, 213, 225, 0.6)' },
        ticks: {
          color: '#94a3b8',
          font: { size: 10, weight: 700 },
          callback: (value) => this.formatMoneyCompact(Number(value))
        }
      }
    }
  }));

  readonly cashFlowChartData = computed<ChartConfiguration<'line'>['data']>(() => {
    const series = this.cashFlowSeries();
    return {
      labels: series.map((point) => point.label),
      datasets: [
        {
          label: 'Net',
          data: series.map((point) => Number(point.net)),
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37, 99, 235, 0.12)',
          tension: 0.35,
          pointRadius: 4,
          pointHoverRadius: 5,
          pointBackgroundColor: '#ffffff',
          pointBorderColor: '#2563eb',
          pointBorderWidth: 2,
          fill: true
        }
      ]
    };
  });

  readonly cashFlowChartOptions = computed<ChartOptions<'line'>>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx) => `Net: ${this.formatMoney(Number(ctx.parsed?.y ?? 0))}`
        }
      },
      datalabels: {
        display: true,
        color: '#ffffff',
        backgroundColor: 'rgba(15, 23, 42, 0.92)',
        borderRadius: 6,
        padding: { top: 4, bottom: 4, left: 8, right: 8 },
        anchor: 'end',
        align: (ctx) => {
          const value = Number(ctx.dataset.data?.[ctx.dataIndex] ?? 0);
          return value >= 0 ? 'top' : 'bottom';
        },
        offset: 6,
        clamp: true,
        clip: false,
        font: { weight: 800, size: 11 },
        formatter: (value) => this.formatMoney(Number(value ?? 0))
      }
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: '#94a3b8', font: { size: 11, weight: 700 } }
      },
      y: {
        grid: { color: 'rgba(203, 213, 225, 0.6)' },
        ticks: {
          color: '#94a3b8',
          font: { size: 10, weight: 700 },
          callback: (value) => this.formatMoneyCompact(Number(value))
        }
      }
    }
  }));

  overdueTotal(): number {
    const invoices = this.unpaidInvoicesQuery.data() ?? [];
    return invoices.reduce((sum, inv) => sum + Number(inv.amount), 0);
  }

  categoryBarColor(row: SpendingByCategory): string {
    const rows = this.topSpending();
    const index = rows.findIndex((candidate) => candidate.categoryId === row.categoryId);
    if (index === 1) return '#ea580c';
    if (index === 3) return '#64748b';
    return '#2563eb';
  }

  initials(name: string): string {
    const parts = name.trim().split(/\s+/).slice(0, 2);
    return parts.map((part) => part[0]?.toUpperCase() ?? '').join('');
  }

  exportCsv(report: string): void {
    void this.reportService.downloadCsv(report, this.filters());
  }

  setPreset(value: RangePreset): void {
    this.rangePreset.set(value);
    if (value === 'CUSTOM') return;
    const today = new Date();
    if (value === 'LAST_30_DAYS') {
      const from = new Date(today);
      from.setDate(from.getDate() - 29);
      this.from.set(from.toISOString().slice(0, 10));
      this.to.set(today.toISOString().slice(0, 10));
      return;
    }
    if (value === 'THIS_MONTH') {
      this.from.set(new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10));
      this.to.set(today.toISOString().slice(0, 10));
      return;
    }
    this.from.set(this.startOfMonthOffset(-5).toISOString().slice(0, 10));
    this.to.set(today.toISOString().slice(0, 10));
  }

  private startOfMonthOffset(monthOffset: number): Date {
    return new Date(this.today.getFullYear(), this.today.getMonth() + monthOffset, 1);
  }

  private shortMonth(ym: string): string {
    const [year, month] = ym.split('-').map((x) => Number(x));
    const dt = new Date(year, (month ?? 1) - 1, 1);
    return dt.toLocaleString(undefined, { month: 'short' });
  }

  private weekKey(dateIso: string): string {
    // ISO-like week bucket key: YYYY-WW using Monday as week start.
    const dt = new Date(`${dateIso}T00:00:00`);
    const day = (dt.getDay() + 6) % 7; // 0=Mon
    const monday = new Date(dt);
    monday.setDate(dt.getDate() - day);
    const year = monday.getFullYear();
    const start = new Date(year, 0, 1);
    const diff = (monday.getTime() - start.getTime()) / 86400000;
    const week = Math.floor(diff / 7) + 1;
    return `${year}-W${String(week).padStart(2, '0')}`;
  }

  private formatMoney(value: number): string {
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency: this.currencyCode(), maximumFractionDigits: 0 }).format(value);
    } catch {
      return `${this.currencyCode()} ${Math.round(value)}`;
    }
  }

  private formatMoneyCompact(value: number): string {
    const currency = this.currencyCode();
    const abs = Math.abs(value);
    const fractionDigits = abs < 100 ? 2 : 0;
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: fractionDigits }).format(value);
    } catch {
      return `${currency} ${value.toFixed(fractionDigits)}`;
    }
  }
}
