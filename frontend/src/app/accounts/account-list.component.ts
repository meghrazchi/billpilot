import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { DashboardService } from '../dashboard/dashboard.service';
import { WorkspaceService } from '../workspaces/workspace.service';
import { Account } from './account.models';
import { AccountFormDialogComponent, AccountFormDialogResult } from './account-form-dialog.component';
import { AccountService } from './account.service';
import { TransferDialogComponent } from './transfer-dialog.component';

@Component({
  selector: 'app-account-list',
  imports: [CurrencyPipe, RouterLink, MatButtonModule, MatCardModule, MatChipsModule, MatDialogModule, MatIconModule],
  template: `
    <section class="page-shell">
      <div class="accounts-layout">
        <header class="accounts-header">
          <div>
            <h1 class="page-title">Accounts</h1>
            <p class="page-subtitle">Manage your liquid assets and credit facilities in one place.</p>
          </div>
        </header>

        <div class="summary-grid">
          <mat-card class="summary-card total-card" appearance="outlined">
            <mat-card-content>
              <div class="summary-top">
                <span class="summary-icon">
                  <mat-icon aria-hidden="true">account_balance</mat-icon>
                </span>
              </div>
              <div class="summary-body">
                <span class="summary-label">Total balance</span>
                <strong class="summary-value">
                  {{ (summaryQuery.data()?.totalBalance ?? accountService.totalBalance()) | currency:summaryCurrency():'symbol':'1.2-2' }}
                </strong>
                @if (totalBalanceDelta(); as trend) {
                  <span class="summary-delta" [class.negative]="trend.direction === 'DOWN'" [class.flat]="trend.direction === 'FLAT'">
                    <mat-icon aria-hidden="true">
                      {{ trend.direction === 'DOWN' ? 'trending_down' : trend.direction === 'FLAT' ? 'trending_flat' : 'trending_up' }}
                    </mat-icon>
                    {{ trend.label }} from last month
                  </span>
                }
              </div>
            </mat-card-content>
          </mat-card>

          <mat-card class="summary-card count-card" appearance="outlined">
            <mat-card-content>
              <div class="summary-top">
                <span class="summary-icon summary-icon-soft">
                  <mat-icon aria-hidden="true">account_balance_wallet</mat-icon>
                </span>
                <mat-chip class="summary-chip" disableRipple>Primary</mat-chip>
              </div>
              <div class="summary-body">
                <span class="summary-label">Active Accounts</span>
                <strong class="summary-count">{{ pad2(activeAccounts().length) }}</strong>
                <div class="progress-track" aria-hidden="true">
                  <div class="progress-bar" [style.width.%]="activeShare()"></div>
                </div>
              </div>
            </mat-card-content>
          </mat-card>

          <mat-card class="summary-card count-card archived-card" appearance="outlined">
            <mat-card-content>
              <div class="summary-top">
                <span class="summary-icon summary-icon-soft muted">
                  <mat-icon aria-hidden="true">inventory_2</mat-icon>
                </span>
              </div>
              <div class="summary-body">
                <span class="summary-label">Archived</span>
                <strong class="summary-count">{{ pad2(accountService.archivedAccounts().length) }}</strong>
                <span class="summary-note">{{ archivedAgeLabel() }}</span>
              </div>
            </mat-card-content>
          </mat-card>
        </div>

        <section class="portfolio-section">
          <div class="portfolio-header">
            <h2 class="portfolio-title">Your Portfolios</h2>
            <a class="portfolio-link" routerLink="/reports">
              View History
              <mat-icon aria-hidden="true">chevron_right</mat-icon>
            </a>
          </div>

          <div class="portfolio-list">
            @for (account of accountService.accounts(); track account.id) {
              <mat-card class="portfolio-card" appearance="outlined" [class.archived]="account.isArchived">
                <mat-card-content>
                  <div class="portfolio-row">
                    <div class="portfolio-left">
                      <span class="portfolio-icon" [style.background]="accountIconBg(account)" [style.color]="accountIconFg(account)">
                        <mat-icon aria-hidden="true">{{ accountIcon(account) }}</mat-icon>
                      </span>
                      <div class="portfolio-text">
                        <strong class="portfolio-name">{{ account.name }}</strong>
                        <span class="portfolio-meta">{{ label(account.type) }} • •••• {{ shortDigits(account.id) }}</span>
                      </div>
                    </div>

                    <div class="portfolio-balance">
                      <strong class="portfolio-amount" [class.negative]="account.currentBalance < 0">
                        {{ account.currentBalance | currency:account.currency:'symbol':'1.2-2' }}
                      </strong>
                      @if (account.type === 'CREDIT_CARD' && account.creditLimit !== null) {
                        <span class="portfolio-note">
                          Credit Limit: {{ account.creditLimit | currency:account.currency:'symbol':'1.0-0' }}
                        </span>
                      } @else {
                        <span class="portfolio-note">{{ accountBadge(account) }}</span>
                      }
                    </div>

                    <div class="portfolio-actions">
                      <a mat-stroked-button [routerLink]="['/accounts', account.id]">Details</a>
                      <button
                        mat-flat-button
                        type="button"
                        class="portfolio-primary"
                        [disabled]="activeAccounts().length < 2 || account.isArchived"
                        (click)="openTransfer(account.id)"
                      >
                        {{ account.type === 'CREDIT_CARD' ? 'Pay Bill' : 'Transfer' }}
                      </button>
                    </div>
                  </div>
                </mat-card-content>
              </mat-card>
            } @empty {
              <mat-card appearance="outlined">
                <mat-card-content class="empty-state">
                  Create your first bank account, wallet, credit card, or savings account.
                </mat-card-content>
              </mat-card>
            }
          </div>
        </section>

        <section class="connect-panel" aria-label="Connect external account">
          <div class="connect-body">
            <h3>Master Your Finances</h3>
            <p>Connect more accounts to get a holistic view of your wealth and personalized saving insights.</p>
            <button mat-flat-button type="button" class="connect-action" disabled>Connect External Account</button>
          </div>
          <div class="connect-visual" aria-hidden="true"></div>
        </section>

        <button mat-fab class="fab-add" type="button" (click)="openCreate()" aria-label="Create account">
          <mat-icon aria-hidden="true">add</mat-icon>
        </button>
      </div>
    </section>
  `,
  styles: [
    `
      .accounts-layout {
        width: min(1120px, 100%);
        margin: 0 auto;
      }

      .accounts-header {
        display: grid;
        gap: 10px;
        margin-bottom: 22px;
      }

      .summary-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 22px;
        margin-bottom: 28px;
      }

      .summary-card mat-card-content {
        display: grid;
        gap: 14px;
        min-height: 156px;
      }

      .summary-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }

      .summary-icon {
        width: 36px;
        height: 36px;
        border-radius: 10px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: rgba(255,255,255,0.14);
      }

      .summary-icon mat-icon {
        font-size: 20px;
        width: 20px;
        height: 20px;
      }

      .summary-icon-soft {
        background: rgba(0,51,102,0.10);
        color: #003366;
      }

      .summary-icon-soft.muted {
        background: rgba(100,116,139,0.12);
        color: #64748b;
      }

      .summary-chip {
        height: 22px;
        font-size: 11px;
        font-weight: 700;
        border-radius: 999px;
        background: rgba(0,122,255,0.12);
        color: #003366;
      }

      .summary-body {
        display: grid;
        gap: 8px;
      }

      .summary-label {
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.02em;
        text-transform: uppercase;
        color: rgba(255,255,255,0.72);
      }

      .summary-value {
        font-size: 30px;
        font-weight: 900;
        letter-spacing: 0;
        line-height: 1.05;
      }

      .summary-delta {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        color: #22c55e;
        font-size: 12px;
        font-weight: 700;
      }

      .summary-delta.negative {
        color: #dc2626;
      }

      .summary-delta.flat {
        color: #64748b;
      }

      .summary-delta mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }

      .total-card {
        background: #003366;
        color: #ffffff;
      }

      .total-card .summary-icon {
        background: rgba(255,255,255,0.14);
      }

      .total-card .summary-label {
        color: rgba(255,255,255,0.72);
      }

      .count-card .summary-label {
        color: var(--bp-neutral);
      }

      .summary-count {
        font-size: 28px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.05;
      }

      .progress-track {
        height: 3px;
        border-radius: 999px;
        background: rgba(0,51,102,0.12);
        overflow: hidden;
      }

      .progress-bar {
        height: 100%;
        background: #003366;
        border-radius: 999px;
        width: 0;
      }

      .summary-note {
        font-size: 12px;
        color: var(--bp-neutral);
        font-weight: 600;
      }

      .portfolio-section {
        display: grid;
        gap: 12px;
      }

      .portfolio-header {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
        margin: 2px 0 4px;
      }

      .portfolio-title {
        margin: 0;
        font-size: 16px;
        font-weight: 900;
        color: #111827;
      }

      .portfolio-link {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        color: #003366;
        font-weight: 700;
        text-decoration: none;
        font-size: 12px;
      }

      .portfolio-link mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }

      .portfolio-list {
        display: grid;
        gap: 12px;
      }

      .portfolio-card.archived {
        opacity: 0.7;
      }

      .portfolio-row {
        display: grid;
        grid-template-columns: minmax(240px, 1fr) minmax(170px, auto) auto;
        gap: 16px;
        align-items: center;
      }

      .portfolio-left {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
      }

      .portfolio-icon {
        width: 34px;
        height: 34px;
        border-radius: 999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: 0 0 auto;
      }

      .portfolio-icon mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }

      .portfolio-text {
        display: grid;
        gap: 3px;
        min-width: 0;
      }

      .portfolio-name {
        font-size: 13px;
        font-weight: 900;
        color: #0f172a;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .portfolio-meta {
        font-size: 12px;
        color: var(--bp-neutral);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .portfolio-balance {
        text-align: right;
        display: grid;
        gap: 3px;
      }

      .portfolio-amount {
        font-size: 14px;
        font-weight: 900;
        color: #0f172a;
      }

      .portfolio-amount.negative {
        color: #dc2626;
      }

      .portfolio-note {
        font-size: 11px;
        font-weight: 700;
        color: var(--bp-neutral);
      }

      .portfolio-actions {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        align-items: center;
      }

      .portfolio-primary {
        --mdc-filled-button-container-color: #003366;
        --mdc-filled-button-label-text-color: #ffffff;
      }

      .empty-state {
        color: var(--bp-neutral);
        text-align: center;
        padding: 22px 12px;
        font-weight: 600;
      }

      .connect-panel {
        margin-top: 18px;
        background: #dbeafe;
        border-radius: 14px;
        padding: 22px;
        display: grid;
        grid-template-columns: minmax(240px, 1fr) minmax(240px, 420px);
        gap: 18px;
        overflow: hidden;
      }

      .connect-body h3 {
        margin: 0;
        font-size: 22px;
        font-weight: 900;
        color: #0b223d;
      }

      .connect-body p {
        margin: 8px 0 16px;
        color: rgba(11,34,61,0.75);
        max-width: 44ch;
      }

      .connect-action {
        --mdc-filled-button-container-color: #0b223d;
        --mdc-filled-button-label-text-color: #ffffff;
        border-radius: 999px;
        padding: 0 18px;
      }

      .connect-visual {
        border-radius: 12px;
        background: #0b223d;
        position: relative;
        box-shadow: 0 18px 40px rgba(11, 34, 61, 0.24);
      }

      .connect-visual::before {
        content: '';
        position: absolute;
        inset: 18px;
        border-radius: 10px;
        background: linear-gradient(180deg, rgba(59,130,246,0.35), rgba(59,130,246,0.05));
      }

      .connect-visual::after {
        content: '';
        position: absolute;
        left: 26px;
        right: 26px;
        bottom: 28px;
        height: 42%;
        border-radius: 10px;
        background: rgba(15, 23, 42, 0.22);
        box-shadow: 0 -2px 0 rgba(255,255,255,0.08) inset;
      }

      .fab-add {
        position: fixed;
        right: 30px;
        bottom: 28px;
        --mdc-fab-container-color: #003366;
        --mdc-fab-icon-color: #ffffff;
        z-index: 20;
      }

      @media (max-width: 900px) {
        .summary-grid {
          grid-template-columns: 1fr;
        }

        .portfolio-row {
          grid-template-columns: 1fr;
          align-items: start;
        }

        .portfolio-balance {
          text-align: left;
        }

        .portfolio-actions {
          justify-content: flex-start;
          flex-wrap: wrap;
        }

        .connect-panel {
          grid-template-columns: 1fr;
        }

        .connect-visual {
          min-height: 160px;
        }
      }
    `
  ]
})
export class AccountListComponent {
  readonly accountService = inject(AccountService);
  private readonly dialog = inject(MatDialog);
  readonly activeAccounts = computed(() => this.accountService.activeAccounts());
  private readonly dashboardService = inject(DashboardService);
  private readonly workspaceService = inject(WorkspaceService);
  readonly activeWorkspaceId = computed(() => this.workspaceService.activeWorkspace()?.id ?? null);
  readonly month = signal(this.currentMonth());

  readonly summaryQuery = injectQuery(() => ({
    queryKey: ['accounts-dashboard-summary', this.activeWorkspaceId() ?? 'none', this.month()],
    queryFn: () => this.dashboardService.summary(this.month()),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  openCreate(): void {
    this.dialog.open(AccountFormDialogComponent, { data: {} }).afterClosed().subscribe((result?: AccountFormDialogResult) => {
      if (result) {
        this.accountService.createAccountMutation.mutate(result as never);
      }
    });
  }

  openEdit(account: Account): void {
    this.dialog.open(AccountFormDialogComponent, { data: { account } }).afterClosed().subscribe((result?: AccountFormDialogResult) => {
      if (result) {
        this.accountService.updateAccountMutation.mutate({ accountId: account.id, request: result as never });
      }
    });
  }

  openTransfer(sourceAccountId?: string): void {
    this.dialog.open(TransferDialogComponent, { data: { accounts: this.activeAccounts(), sourceAccountId } }).afterClosed().subscribe((result) => {
      if (result) {
        this.accountService.transferMutation.mutate(result);
      }
    });
  }

  label(type: string): string {
    return type.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  pad2(value: number): string {
    return String(value).padStart(2, '0');
  }

  summaryCurrency(): string {
    const active = this.activeAccounts();
    const currencies = new Set(active.map((account) => account.currency));
    if (currencies.size === 1) {
      return active[0]?.currency ?? 'USD';
    }
    return this.summaryQuery.data()?.currency ?? active[0]?.currency ?? 'USD';
  }

  totalBalanceDelta(): null | { label: string; direction: 'UP' | 'DOWN' | 'FLAT' } {
    const summary = this.summaryQuery.data();
    if (!summary) return null;
    const previous = Number(summary.previousMonthTotalBalance ?? NaN);
    const current = Number(summary.totalBalance ?? NaN);
    if (!Number.isFinite(previous) || !Number.isFinite(current) || Math.abs(previous) < 0.000001) return null;

    const percent = ((current - previous) / Math.abs(previous)) * 100;
    const rounded = Math.round(percent * 10) / 10;
    const direction = rounded > 0.05 ? 'UP' : rounded < -0.05 ? 'DOWN' : 'FLAT';
    const label = `${rounded >= 0 ? '+' : ''}${rounded}%`;
    return { label, direction };
  }

  activeShare(): number {
    const active = this.accountService.activeAccounts().length;
    const archived = this.accountService.archivedAccounts().length;
    const total = active + archived;
    if (total <= 0) return 0;
    return Math.round((active / total) * 100);
  }

  archivedAgeLabel(): string {
    const archived = this.accountService.archivedAccounts();
    if (archived.length === 0) return 'No archived accounts yet';
    const latest = archived
      .map((account) => new Date(account.updatedAt).getTime())
      .filter((value) => Number.isFinite(value))
      .sort((a, b) => b - a)[0];
    if (!latest) return 'Archived recently';
    const days = Math.max(1, Math.floor((Date.now() - latest) / (1000 * 60 * 60 * 24)));
    return `Last archived ${days} day${days === 1 ? '' : 's'} ago`;
  }

  shortDigits(value: string): string {
    if (!value) return '0000';
    const digits = value.replaceAll('-', '');
    return digits.slice(-4).toUpperCase();
  }

  accountIcon(account: Account): string {
    switch (account.type) {
      case 'BANK_ACCOUNT':
        return 'home';
      case 'CASH_WALLET':
        return 'account_balance_wallet';
      case 'CREDIT_CARD':
        return 'credit_card';
      case 'SAVINGS_ACCOUNT':
        return 'savings';
      default:
        return 'account_balance_wallet';
    }
  }

  accountIconBg(account: Account): string {
    switch (account.type) {
      case 'BANK_ACCOUNT':
        return 'rgba(37,99,235,0.12)';
      case 'CASH_WALLET':
        return 'rgba(0,122,255,0.12)';
      case 'CREDIT_CARD':
        return 'rgba(239,68,68,0.14)';
      case 'SAVINGS_ACCOUNT':
        return 'rgba(16,185,129,0.14)';
      default:
        return 'rgba(0,122,255,0.12)';
    }
  }

  accountIconFg(account: Account): string {
    switch (account.type) {
      case 'BANK_ACCOUNT':
        return '#2563eb';
      case 'CASH_WALLET':
        return '#003366';
      case 'CREDIT_CARD':
        return '#dc2626';
      case 'SAVINGS_ACCOUNT':
        return '#047857';
      default:
        return '#003366';
    }
  }

  accountBadge(account: Account): string {
    if (account.type === 'BANK_ACCOUNT') return 'Standard';
    if (account.type === 'SAVINGS_ACCOUNT') return 'Savings';
    if (account.type === 'CASH_WALLET') return 'Cash';
    if (account.type === 'CREDIT_CARD') return 'Credit Card';
    return 'Account';
  }

  private currentMonth(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  }
}
