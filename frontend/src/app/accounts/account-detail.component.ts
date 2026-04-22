import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { AccountFormDialogComponent, AccountFormDialogResult } from './account-form-dialog.component';
import { AccountService } from './account.service';
import { TransferDialogComponent } from './transfer-dialog.component';

@Component({
  selector: 'app-account-detail',
  imports: [CurrencyPipe, DatePipe, RouterLink, MatButtonModule, MatCardModule, MatDialogModule],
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
              <svg class="history-chart" viewBox="0 0 520 220" role="img" aria-label="Balance history chart">
                <line x1="36" y1="184" x2="500" y2="184" class="axis" />
                <line x1="36" y1="32" x2="36" y2="184" class="axis" />
                <polyline [attr.points]="historyPoints()" class="balance-line" />
              </svg>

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

      .history-chart {
        width: 100%;
        height: 240px;
      }

      .axis {
        stroke: #cbd5e1;
        stroke-width: 1;
      }

      .balance-line {
        fill: none;
        stroke: #2563eb;
        stroke-width: 4;
        stroke-linecap: round;
        stroke-linejoin: round;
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

  readonly historyPoints = computed(() => {
    const history = this.historyQuery.data() ?? [];
    if (history.length === 0) {
      return '';
    }
    const values = history.map((entry) => Number(entry.balanceAfter));
    const min = Math.min(...values) * 0.9;
    const max = Math.max(...values) * 1.05;
    const width = 464;
    const height = 152;
    const range = max - min || 1;

    return values
      .map((value, index) => {
        const x = 36 + (index * width) / Math.max(values.length - 1, 1);
        const y = 184 - ((value - min) / range) * height;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  });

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
