import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterLink } from '@angular/router';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { DialogsService } from '../shared/dialogs.service';
import { MoneyPipe } from '../shared/format';
import { accountTypeIcons, accountTypeLabels } from '../shared/labels';
import { NotifyService } from '../shared/notify.service';
import { EmptyStateComponent } from '../shared/ui/empty-state.component';
import { IconTileComponent } from '../shared/ui/icon-tile.component';
import { PageHeaderComponent } from '../shared/ui/page-header.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { WorkspaceService } from '../workspaces/workspace.service';
import { AccountFormDialogComponent } from './account-form-dialog.component';
import { Account } from './account.models';
import { AccountService } from './account.service';
import { TransferDialogComponent } from './transfer-dialog.component';

@Component({
  selector: 'app-account-list',
  imports: [
    EmptyStateComponent, IconTileComponent, MatButtonModule, MatIconModule, MatMenuModule, MoneyPipe, PageHeaderComponent,
    QueryStateComponent, RouterLink, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header [heading]="'Accounts' | t">
        @if (workspace.canEdit() && accounts.activeAccounts().length) {
          @if (accounts.activeAccounts().length > 1) {
            <button mat-stroked-button type="button" (click)="transfer()">{{ 'Transfer' | t }}</button>
          }
          <button mat-stroked-button type="button" (click)="edit()">{{ 'Add account' | t }}</button>
        }
      </app-page-header>

      @if (!accounts.accountsQuery.isSuccess()) {
        <div class="card"><app-query-state [query]="accounts.accountsQuery" /></div>
      } @else {
        @if (accounts.activeAccounts().length) {
          <div class="stats">
            @for (total of accounts.totals(); track total.currency) {
              <div class="stat">
                <span>{{ 'Total balance' | t }}{{ accounts.totals().length > 1 ? ' · ' + total.currency : '' }}</span>
                <strong>{{ total.balance | money: total.currency }}</strong>
              </div>
            }
          </div>
        }

        <section class="card flush">
          <ul class="rows">
            @for (account of accounts.activeAccounts(); track account.id) {
              <li class="row">
                <app-icon-tile [icon]="icons[account.type]" />
                <div class="row-main">
                  <a class="row-title" [routerLink]="['/accounts', account.id]">{{ account.name }}</a>
                  <span class="row-meta">
                    {{ labels[account.type] | t }}
                    @if (account.creditLimit) { · {{ '{amount} available' | t: { amount: (available(account) | money: account.currency) } }} }
                  </span>
                </div>
                <span class="amount" [class.bad]="account.currentBalance < 0">
                  {{ account.currentBalance | money: account.currency }}
                </span>
                @if (workspace.canEdit()) {
                  <button mat-icon-button type="button" [matMenuTriggerFor]="menu" [attr.aria-label]="'Actions for {name}' | t: { name: account.name }">
                    <mat-icon fontSet="material-icons-outlined">more_vert</mat-icon>
                  </button>
                  <mat-menu #menu="matMenu">
                    <button mat-menu-item type="button" (click)="edit(account)">{{ 'Edit' | t }}</button>
                    <button mat-menu-item type="button" (click)="transfer(account)">{{ 'Transfer' | t }}</button>
                    <button mat-menu-item type="button" (click)="archive(account)">{{ 'Archive' | t }}</button>
                  </mat-menu>
                }
              </li>
            } @empty {
              <li>
                <app-empty-state
                  icon="account_balance"
                  [heading]="'Add your first account' | t"
                  [text]="'Accounts hold your balances. Every transaction belongs to one.' | t"
                >
                  @if (workspace.canEdit()) {
                    <button mat-flat-button type="button" (click)="edit()">{{ 'Add account' | t }}</button>
                  }
                </app-empty-state>
              </li>
            }
          </ul>
        </section>

        @if (accounts.archivedAccounts().length) {
          <div>
            <button mat-button type="button" [attr.aria-expanded]="showArchived()" (click)="showArchived.set(!showArchived())">
              {{ (showArchived() ? 'Hide archived ({count})' : 'Show archived ({count})') | t: { count: accounts.archivedAccounts().length } }}
            </button>
          </div>
          @if (showArchived()) {
            <section class="card flush">
              <ul class="rows">
                @for (account of accounts.archivedAccounts(); track account.id) {
                  <li class="row">
                    <app-icon-tile [icon]="icons[account.type]" />
                    <div class="row-main">
                      <a class="row-title" [routerLink]="['/accounts', account.id]">{{ account.name }}</a>
                      <span class="row-meta">{{ labels[account.type] | t }}</span>
                    </div>
                    <span class="amount muted">{{ account.currentBalance | money: account.currency }}</span>
                    @if (workspace.canEdit()) {
                      <button mat-button type="button" (click)="setArchived(account, false)">{{ 'Restore' | t }}</button>
                    }
                  </li>
                }
              </ul>
            </section>
          }
        }
      }
    </div>
  `
})
export class AccountListComponent {
  readonly accounts = inject(AccountService);
  readonly workspace = inject(WorkspaceService);
  private readonly dialogs = inject(DialogsService);
  private readonly notify = inject(NotifyService);
  private readonly i18n = inject(I18nService);
  readonly labels = accountTypeLabels;
  readonly icons = accountTypeIcons;
  readonly showArchived = signal(false);

  /** What can still be spent before the credit limit is reached. */
  available(account: Account): number {
    return Math.max(0, Number(account.creditLimit) + Number(account.currentBalance));
  }

  async edit(account?: Account): Promise<void> {
    if (await this.dialogs.open(AccountFormDialogComponent, { account })) {
      this.notify.show(account ? 'Account saved' : 'Account added');
    }
  }

  async transfer(source?: Account): Promise<void> {
    if (await this.dialogs.open(TransferDialogComponent, { sourceAccountId: source?.id })) {
      this.notify.show('Money transferred');
    }
  }

  async archive(account: Account): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: this.i18n.t('Archive {name}?', { name: account.name }),
      message: this.i18n.t('It keeps its history but can no longer be used for new transactions. You can restore it later.'),
      action: this.i18n.t('Archive')
    });
    if (confirmed) await this.setArchived(account, true);
  }

  async setArchived(account: Account, isArchived: boolean): Promise<void> {
    const { name, type, currency, creditLimit } = account;
    await this.notify.run(
      () =>
        this.accounts.updateAccountMutation.mutateAsync({
          accountId: account.id,
          request: { name, type, currency, creditLimit, isArchived }
        }),
      isArchived ? 'Account archived' : 'Account restored'
    );
  }
}
