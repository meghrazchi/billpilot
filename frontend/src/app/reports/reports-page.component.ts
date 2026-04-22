import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { AccountService } from '../accounts/account.service';
import { WorkspaceService } from '../workspaces/workspace.service';
import { ReportFilters } from './report.models';
import { ReportService } from './report.service';

@Component({
  selector: 'app-reports-page',
  imports: [CurrencyPipe, FormsModule, MatButtonModule, MatCardModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <section class="page-shell">
      <div class="reports-layout">
        <header class="page-header reports-header">
          <div>
            <span class="section-label">Analysis > Financial reports</span>
            <h1 class="page-title">Performance Reports</h1>
            <p class="page-subtitle">Detailed visualization of financial health across all accounts.</p>
          </div>
          <div class="filter-bar">
            <mat-form-field appearance="outline">
              <mat-label>From</mat-label>
              <input matInput type="date" [ngModel]="from()" (ngModelChange)="from.set($event)" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>To</mat-label>
              <input matInput type="date" [ngModel]="to()" (ngModelChange)="to.set($event)" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Account</mat-label>
              <mat-select [ngModel]="accountId()" (ngModelChange)="accountId.set($event)">
                <mat-option value="">All accounts</mat-option>
                @for (account of accountService.accounts(); track account.id) {
                  <mat-option [value]="account.id">{{ account.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </div>
        </header>

        <div class="report-grid">
          <mat-card appearance="outlined">
            <mat-card-header>
              <mat-card-title>Income vs expense by month</mat-card-title>
              <mat-card-subtitle>Monthly totals from transactions</mat-card-subtitle>
            </mat-card-header>
            <mat-card-content>
              <div class="bar-chart">
                @for (row of incomeExpenseQuery.data() ?? []; track row.month) {
                  <div class="bar-row">
                    <span>{{ row.month }}</span>
                    <div class="bar-stack">
                      <i class="income" [style.width.%]="scale(row.income)"></i>
                      <i class="expense" [style.width.%]="scale(row.expenses)"></i>
                    </div>
                    <strong>{{ row.net | currency:'USD':'symbol':'1.0-0' }}</strong>
                  </div>
                }
              </div>
              <button mat-stroked-button type="button" (click)="exportCsv('income-expense')">Export CSV</button>
            </mat-card-content>
          </mat-card>

          <mat-card appearance="outlined">
            <mat-card-header>
              <mat-card-title>Spending by category</mat-card-title>
              <mat-card-subtitle>Expense distribution</mat-card-subtitle>
            </mat-card-header>
            <mat-card-content>
              <div class="category-chart">
                @for (row of spendingQuery.data() ?? []; track row.categoryId) {
                  <div class="category-row">
                    <div>
                      <strong>{{ row.categoryName }}</strong>
                      <span>{{ row.percent }}%</span>
                    </div>
                    <div class="track"><i [style.width.%]="row.percent"></i></div>
                    <strong>{{ row.amount | currency:'USD':'symbol':'1.0-0' }}</strong>
                  </div>
                } @empty {
                  <p>No expense transactions in this range.</p>
                }
              </div>
              <button mat-stroked-button type="button" (click)="exportCsv('spending-by-category')">Export CSV</button>
            </mat-card-content>
          </mat-card>

          <mat-card appearance="outlined">
            <mat-card-header>
              <mat-card-title>Cash flow trend</mat-card-title>
              <mat-card-subtitle>Daily inflow and outflow</mat-card-subtitle>
            </mat-card-header>
            <mat-card-content>
              <svg class="line-chart" viewBox="0 0 520 220" role="img" aria-label="Cash flow trend">
                <line x1="36" y1="184" x2="500" y2="184" class="axis" />
                <line x1="36" y1="32" x2="36" y2="184" class="axis" />
                <polyline [attr.points]="cashFlowPoints()" class="net-line" />
              </svg>
              <button mat-stroked-button type="button" (click)="exportCsv('cash-flow')">Export CSV</button>
            </mat-card-content>
          </mat-card>

          <mat-card appearance="outlined">
            <mat-card-header>
              <mat-card-title>Unpaid invoices</mat-card-title>
              <mat-card-subtitle>Invoice module placeholder</mat-card-subtitle>
            </mat-card-header>
            <mat-card-content>
              @if ((unpaidInvoicesQuery.data() ?? []).length === 0) {
                <p>No invoice data yet. This report will populate when invoices are implemented.</p>
              }
              <button mat-stroked-button type="button" (click)="exportCsv('unpaid-invoices')">Export CSV</button>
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
        align-items: flex-start;
      }

      .filter-bar {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        justify-content: flex-end;
      }

      .filter-bar mat-form-field {
        width: 170px;
      }

      .report-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 18px;
      }

      .bar-chart,
      .category-chart {
        display: grid;
        gap: 12px;
        margin-bottom: 16px;
      }

      .bar-row,
      .category-row {
        display: grid;
        grid-template-columns: 90px minmax(120px, 1fr) auto;
        gap: 12px;
        align-items: center;
      }

      .bar-stack,
      .track {
        display: grid;
        gap: 4px;
      }

      .bar-stack i,
      .track i {
        display: block;
        height: 8px;
        border-radius: 999px;
      }

      .income {
        background: #047857;
      }

      .expense {
        background: #dc2626;
      }

      .track {
        height: 8px;
        border-radius: 999px;
        background: #e2e8f0;
        overflow: hidden;
      }

      .track i {
        background: #2563eb;
      }

      .category-row span {
        color: #64748b;
        display: block;
        font-size: 0.82rem;
      }

      .line-chart {
        width: 100%;
        height: 260px;
      }

      .axis {
        stroke: #cbd5e1;
      }

      .net-line {
        fill: none;
        stroke: #2563eb;
        stroke-linecap: round;
        stroke-linejoin: round;
        stroke-width: 4;
      }

      @media (max-width: 860px) {
        .reports-header,
        .filter-bar {
          align-items: stretch;
          flex-direction: column;
        }

        .filter-bar mat-form-field,
        .report-grid {
          width: 100%;
        }

        .report-grid,
        .bar-row,
        .category-row {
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
  readonly today = new Date();
  readonly from = signal(new Date(this.today.getFullYear(), this.today.getMonth() - 5, 1).toISOString().slice(0, 10));
  readonly to = signal(this.today.toISOString().slice(0, 10));
  readonly accountId = signal('');
  readonly filters = computed<ReportFilters>(() => ({
    from: this.from(),
    to: this.to(),
    accountId: this.accountId() || undefined
  }));
  readonly activeWorkspaceId = computed(() => this.workspaceService.activeWorkspace()?.id ?? null);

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

  readonly maxMonthly = computed(() =>
    Math.max(1, ...(this.incomeExpenseQuery.data() ?? []).flatMap((row) => [row.income, row.expenses]))
  );

  readonly cashFlowPoints = computed(() => {
    const rows = this.cashFlowQuery.data() ?? [];
    if (rows.length === 0) {
      return '';
    }
    const values = rows.map((row) => row.net);
    const min = Math.min(...values, 0);
    const max = Math.max(...values, 1);
    const range = max - min || 1;
    return values
      .map((value, index) => {
        const x = 36 + (index * 464) / Math.max(values.length - 1, 1);
        const y = 184 - ((value - min) / range) * 152;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  });

  scale(value: number): number {
    return Math.max(4, (value / this.maxMonthly()) * 100);
  }

  exportCsv(report: string): void {
    void this.reportService.downloadCsv(report, this.filters());
  }
}
