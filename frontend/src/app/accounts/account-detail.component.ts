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
                @for (tick of historyTicks(); track tick.value) {
                  <line x1="36" [attr.y1]="tick.y" x2="500" [attr.y2]="tick.y" class="grid-line" />
                  <text x="32" [attr.y]="tick.y + 4" class="tick-label" text-anchor="end">
                    {{ tick.value | currency:account.currency:'symbol':'1.0-0' }}
                  </text>
                }

                <line x1="36" y1="184" x2="500" y2="184" class="axis" />
                <line x1="36" y1="32" x2="36" y2="184" class="axis" />
                <polyline [attr.points]="historyPoints()" class="balance-line" />

                @if (lastPoint(); as point) {
                  <circle [attr.cx]="point.x" [attr.cy]="point.y" r="5" class="last-point" />
                  <text [attr.x]="point.x - 8" [attr.y]="point.y - 10" class="value-label" text-anchor="end">
                    {{ point.value | currency:account.currency:'symbol':'1.0-0' }}
                  </text>
                }

                @if (xLabels(); as labels) {
                  <text x="36" y="208" class="x-label" text-anchor="start">{{ labels.start }}</text>
                  <text x="500" y="208" class="x-label" text-anchor="end">{{ labels.end }}</text>
                }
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

      .grid-line {
        stroke: rgba(203, 213, 225, 0.65);
        stroke-width: 1;
      }

      .tick-label {
        fill: #64748b;
        font-size: 10px;
        font-weight: 700;
      }

      .balance-line {
        fill: none;
        stroke: #2563eb;
        stroke-width: 4;
        stroke-linecap: round;
        stroke-linejoin: round;
      }

      .last-point {
        fill: #2563eb;
        stroke: #ffffff;
        stroke-width: 2;
      }

      .value-label {
        fill: #0f172a;
        font-size: 10px;
        font-weight: 900;
      }

      .x-label {
        fill: #64748b;
        font-size: 10px;
        font-weight: 700;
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
    const scale = this.historyScale();
    if (!scale) {
      return '';
    }

    return scale.values
      .map((value, index) => {
        const x = scale.leftX + (index * scale.width) / Math.max(scale.values.length - 1, 1);
        const y = scale.bottomY - ((value - scale.min) / scale.range) * scale.height;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  });

  readonly historyTicks = computed(() => {
    const scale = this.historyScale();
    if (!scale) {
      return [] as Array<{ y: number; value: number }>;
    }
    const max = scale.max;
    const min = scale.min;
    const mid = (max + min) / 2;
    const values = [max, mid, min];
    return values.map((value) => ({
      value,
      y: scale.bottomY - ((value - scale.min) / scale.range) * scale.height
    }));
  });

  readonly lastPoint = computed(() => {
    const scale = this.historyScale();
    if (!scale || scale.values.length === 0) {
      return null as null | { x: number; y: number; value: number };
    }
    const index = scale.values.length - 1;
    const value = scale.values[index];
    const x = scale.leftX + (index * scale.width) / Math.max(scale.values.length - 1, 1);
    const y = scale.bottomY - ((value - scale.min) / scale.range) * scale.height;
    return { x, y, value };
  });

  readonly xLabels = computed(() => {
    const history = this.historyQuery.data() ?? [];
    if (history.length === 0) {
      return null as null | { start: string; end: string };
    }

    const start = new Date(history[0].createdAt);
    const end = new Date(history[history.length - 1].createdAt);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
      return null as null | { start: string; end: string };
    }

    const label = (value: Date) =>
      value.toLocaleDateString(undefined, { month: 'short', day: '2-digit', year: 'numeric' });
    return { start: label(start), end: label(end) };
  });

  private readonly historyScale = computed(() => {
    const history = this.historyQuery.data() ?? [];
    if (history.length === 0) {
      return null as null | {
        values: number[];
        min: number;
        max: number;
        range: number;
        leftX: number;
        rightX: number;
        topY: number;
        bottomY: number;
        width: number;
        height: number;
      };
    }

    const values = history.map((entry) => Number(entry.balanceAfter)).filter((value) => Number.isFinite(value));
    if (values.length === 0) {
      return null;
    }

    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const min = rawMin - Math.abs(rawMin) * 0.08;
    const max = rawMax + Math.abs(rawMax) * 0.08;

    const leftX = 36;
    const rightX = 500;
    const topY = 32;
    const bottomY = 184;
    const width = rightX - leftX;
    const height = bottomY - topY;
    const range = max - min || 1;
    return { values, min, max, range, leftX, rightX, topY, bottomY, width, height };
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
