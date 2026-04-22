import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { Account } from './account.models';
import { AccountFormDialogComponent, AccountFormDialogResult } from './account-form-dialog.component';
import { AccountService } from './account.service';
import { TransferDialogComponent } from './transfer-dialog.component';

@Component({
  selector: 'app-account-list',
  imports: [CurrencyPipe, RouterLink, MatButtonModule, MatCardModule, MatChipsModule, MatDialogModule],
  template: `
    <section class="page-shell">
      <div class="accounts-layout">
        <header class="page-header accounts-header">
          <div>
            <span class="section-label">Accounts / wallets</span>
            <h1 class="page-title">Accounts</h1>
            <p class="page-subtitle">Manage your liquid assets and credit facilities in one place.</p>
          </div>
          <div class="actions-list">
            <button mat-stroked-button type="button" (click)="openTransfer()" [disabled]="activeAccounts().length < 2">Transfer</button>
            <button mat-flat-button type="button" (click)="openCreate()">Create account</button>
          </div>
        </header>

        <div class="summary-grid">
          <mat-card class="summary-card primary-card" appearance="outlined">
            <mat-card-content>
              <span>Total balance</span>
              <strong>{{ accountService.totalBalance() | currency:'USD':'symbol':'1.0-0' }}</strong>
            </mat-card-content>
          </mat-card>
          <mat-card class="summary-card" appearance="outlined">
            <mat-card-content>
              <span>Active accounts</span>
              <strong>{{ activeAccounts().length }}</strong>
            </mat-card-content>
          </mat-card>
          <mat-card class="summary-card" appearance="outlined">
            <mat-card-content>
              <span>Archived</span>
              <strong>{{ accountService.archivedAccounts().length }}</strong>
            </mat-card-content>
          </mat-card>
        </div>

        <mat-card class="wide-panel" appearance="outlined">
          <mat-card-header>
            <mat-card-title>Account list</mat-card-title>
            <mat-card-subtitle>Balances are derived from opening balances and transfer entries</mat-card-subtitle>
          </mat-card-header>
          <mat-card-content>
            <div class="table-like">
              @for (account of accountService.accounts(); track account.id) {
                <div class="table-row account-row" [class.archived]="account.isArchived">
                  <div>
                    <strong>{{ account.name }}</strong>
                    <span>{{ label(account.type) }} · {{ account.currency }}</span>
                  </div>
                  <div class="account-balance">
                    <strong>{{ account.currentBalance | currency:account.currency:'symbol':'1.0-0' }}</strong>
                    @if (account.creditLimit !== null) {
                      <span>Limit {{ account.creditLimit | currency:account.currency:'symbol':'1.0-0' }}</span>
                    }
                  </div>
                  <mat-chip>{{ account.isArchived ? 'ARCHIVED' : 'ACTIVE' }}</mat-chip>
                  <div class="row-actions">
                    <a mat-stroked-button [routerLink]="['/accounts', account.id]">Details</a>
                    <button mat-button type="button" (click)="openEdit(account)">Edit</button>
                  </div>
                </div>
              } @empty {
                <p>Create your first bank account, wallet, credit card, or savings account.</p>
              }
            </div>
          </mat-card-content>
        </mat-card>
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
        align-items: flex-start;
      }

      .summary-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 22px;
        margin-bottom: 28px;
      }

      .summary-card mat-card-content {
        display: grid;
        align-content: center;
        gap: 14px;
        min-height: 150px;
      }

      .summary-grid span,
      .account-row span {
        color: #64748b;
      }

      .summary-grid strong {
        font-size: 2rem;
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

      .account-row {
        grid-template-columns: minmax(180px, 1fr) minmax(140px, auto) auto auto;
      }

      .account-row.archived {
        opacity: 0.72;
      }

      .account-balance {
        text-align: right;
      }

      .row-actions {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
      }

      @media (max-width: 760px) {
        .row-actions {
          align-items: stretch;
          flex-direction: column;
        }

        .summary-grid,
        .account-row {
          grid-template-columns: 1fr;
        }

        .account-balance {
          text-align: left;
        }
      }
    `
  ]
})
export class AccountListComponent {
  readonly accountService = inject(AccountService);
  private readonly dialog = inject(MatDialog);
  readonly activeAccounts = computed(() => this.accountService.activeAccounts());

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

  openTransfer(): void {
    this.dialog.open(TransferDialogComponent, { data: { accounts: this.activeAccounts() } }).afterClosed().subscribe((result) => {
      if (result) {
        this.accountService.transferMutation.mutate(result);
      }
    });
  }

  label(type: string): string {
    return type.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
  }
}
