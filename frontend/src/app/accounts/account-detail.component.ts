import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { injectQuery } from '@tanstack/angular-query-experimental';
import type { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { AccountFormDialogComponent, AccountFormDialogResult } from './account-form-dialog.component';
import { AccountService } from './account.service';
import { TransferDialogComponent } from './transfer-dialog.component';

@Component({
  selector: 'app-account-detail',
  imports: [CurrencyPipe, DatePipe, RouterLink, MatButtonModule, MatCardModule, MatDialogModule, BaseChartDirective],
  template: `
    <section class="page-shell">
      <div class="account-detail">
        <a mat-button routerLink="/accounts">Back to accounts</a>

        @if (accountQuery.data(); as account) {
          <header class="page-header detail-header">
            <div>
              <span class="section-label">{{ label(account.type) }} · {{ account.currency }}</span>
              <h1 class="page-title">{{ account.name }}</h1>
              <p class="page-subtitle">Review current balance, transfer activity, and balance history.</p>
            </div>
            <div class="actions-list">
              <button mat-stroked-button type="button" (click)="openTransfer(account.id)">Transfer</button>
              <button mat-flat-button type="button" (click)="openEdit()">Edit</button>
            </div>
          </header>

          <div class="summary-grid">
            <mat-card class="summary-card primary-card" appearance="outlined">
              <mat-card-content>
                <span>Current balance</span>
                <strong>{{ account.currentBalance | currency:account.currency:'symbol':'1.0-0' }}</strong>
              </mat-card-content>
            </mat-card>
            <mat-card class="summary-card" appearance="outlined">
              <mat-card-content>
                <span>Opening balance</span>
                <strong>{{ account.openingBalance | currency:account.currency:'symbol':'1.0-0' }}</strong>
              </mat-card-content>
            </mat-card>
            <mat-card class="summary-card" appearance="outlined">
              <mat-card-content>
                <span>Status</span>
                <strong>{{ account.isArchived ? 'Archived' : 'Active' }}</strong>
              </mat-card-content>
            </mat-card>
          </div>

          <mat-card appearance="outlined">
            <mat-card-header>
              <mat-card-title>Balance history</mat-card-title>
              <mat-card-subtitle>Derived from opening balance and account entries</mat-card-subtitle>
            </mat-card-header>
            <mat-card-content>
              @if ((historyQuery.data() ?? []).length === 0) {
                <div class="chart-empty">No balance history yet.</div>
              } @else {
                <div class="chart-canvas" aria-label="Balance history chart">
                  <canvas baseChart [type]="'line'" [data]="balanceHistoryChartData()" [options]="balanceHistoryChartOptions()"></canvas>
                </div>
              }

              <div class="table-like">
                @for (entry of historyQuery.data() ?? []; track entry.id) {
                  <div class="table-row">
                    <div>
                      <strong>{{ label(entry.type) }}</strong>
                      <span>{{ entry.description || 'Account entry' }} · {{ entry.createdAt | date:'MMM d, y, h:mm a' }}</span>
                    </div>
                    <div class="amount-column">
                      <strong>{{ entry.amount | currency:account.currency:'symbol':'1.0-0' }}</strong>
                      <span>{{ entry.balanceAfter | currency:account.currency:'symbol':'1.0-0' }} balance</span>
                    </div>
                  </div>
                }
              </div>
            </mat-card-content>
          </mat-card>
        }
      </div>
    </section>
  `,
  styles: [
    `
      .account-detail {
        width: min(1120px, 100%);
        margin: 0 auto;
      }

      .detail-header {
        align-items: flex-start;
      }

      .summary-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 22px;
        margin-bottom: 22px;
      }

      .summary-card mat-card-content {
        display: grid;
        align-content: center;
        gap: 12px;
        min-height: 120px;
      }

      .summary-grid span,
      .amount-column span {
        color: #64748b;
      }

      .summary-grid strong {
        font-size: 1.8rem;
        font-weight: 800;
      }

      .primary-card {
        background: #003366;
        color: #fff;
      }

      .primary-card span,
      .primary-card strong {
        color: #fff;
      }

      .chart-empty {
        height: 240px;
        border-radius: 12px;
        border: 1px dashed #e2e8f0;
        display: grid;
        place-content: center;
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

      .amount-column {
        text-align: right;
      }

      @media (max-width: 760px) {
        .actions-list {
          align-items: stretch;
          flex-direction: column;
        }

        .summary-grid,
        .table-row {
          grid-template-columns: 1fr;
        }

        .amount-column {
          text-align: left;
        }
      }
    `
  ]
})
export class AccountDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  readonly accountService = inject(AccountService);
  readonly accountId = this.route.snapshot.paramMap.get('accountId') ?? '';

  readonly accountQuery = injectQuery(() => ({
    queryKey: ['account-detail', this.accountId],
    queryFn: () => this.accountService.getAccount(this.accountId),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly historyQuery = injectQuery(() => ({
    queryKey: ['account-balance-history', this.accountId],
    queryFn: () => this.accountService.getBalanceHistory(this.accountId),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly balanceHistoryChartData = computed<ChartConfiguration<'line'>['data']>(() => {
    const history = this.historyQuery.data() ?? [];
    return {
      labels: history.map((entry) => {
        const dt = new Date(entry.createdAt);
        if (!Number.isFinite(dt.getTime())) return '';
        return dt.toLocaleDateString(undefined, { month: 'short', day: '2-digit' });
      }),
      datasets: [
        {
          label: 'Balance',
          data: history.map((entry) => Number(entry.balanceAfter)),
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37, 99, 235, 0.12)',
          tension: 0.35,
          pointRadius: 3,
          pointHoverRadius: 4,
          pointBackgroundColor: '#ffffff',
          pointBorderColor: '#2563eb',
          pointBorderWidth: 2,
          fill: true
        }
      ]
    };
  });

  readonly balanceHistoryChartOptions = computed<ChartOptions<'line'>>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx) => `Balance: ${this.formatMoney(Number(ctx.parsed?.y ?? 0))}`
        }
      },
      datalabels: {
        color: '#0f172a',
        anchor: 'end',
        align: 'top',
        offset: 6,
        font: { weight: 900, size: 10 },
        formatter: (_value, ctx) => {
          const ds = ctx.chart.data.datasets[0];
          const lastIndex = (ds?.data?.length ?? 0) - 1;
          if (ctx.dataIndex !== lastIndex) return '';
          const value = ds?.data?.[ctx.dataIndex];
          return this.formatMoney(Number(value ?? 0));
        }
      }
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: '#64748b', font: { size: 11, weight: 700 }, maxRotation: 0, autoSkip: true }
      },
      y: {
        grid: { color: 'rgba(203, 213, 225, 0.6)' },
        ticks: {
          color: '#64748b',
          font: { size: 11, weight: 700 },
          callback: (value) => this.formatMoneyCompact(Number(value))
        }
      }
    }
  }));

  private formatMoney(value: number): string {
    const currency = this.accountQuery.data()?.currency ?? 'USD';
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);
    } catch {
      return `${currency} ${Math.round(value)}`;
    }
  }

  private formatMoneyCompact(value: number): string {
    const currency = this.accountQuery.data()?.currency ?? 'USD';
    const abs = Math.abs(value);
    const fractionDigits = abs < 100 ? 2 : 0;
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: fractionDigits }).format(value);
    } catch {
      return `${currency} ${value.toFixed(fractionDigits)}`;
    }
  }

  openEdit(): void {
    const account = this.accountQuery.data();
    if (!account) {
      return;
    }
    this.dialog.open(AccountFormDialogComponent, { data: { account } }).afterClosed().subscribe((result?: AccountFormDialogResult) => {
      if (result) {
        this.accountService.updateAccountMutation.mutate({ accountId: account.id, request: result as never });
      }
    });
  }

  openTransfer(sourceAccountId: string): void {
    this.dialog.open(TransferDialogComponent, {
      data: { accounts: this.accountService.activeAccounts(), sourceAccountId }
    }).afterClosed().subscribe((result) => {
      if (result) {
        this.accountService.transferMutation.mutate(result);
      }
    });
  }

  label(type: string): string {
    return type.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
  }
}
