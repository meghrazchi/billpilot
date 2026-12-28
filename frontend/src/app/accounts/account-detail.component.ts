import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { TranslatePipe } from '../i18n/translate.pipe';
import { DialogsService } from '../shared/dialogs.service';
import { DayPipe, Formatter, MoneyPipe } from '../shared/format';
import { accountEntryLabels, accountTypeLabels } from '../shared/labels';
import { NotifyService } from '../shared/notify.service';
import { ChartComponent } from '../shared/ui/chart.component';
import { PageHeaderComponent } from '../shared/ui/page-header.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { toIsoDate } from '../shared/utils/date.utils';
import { WorkspaceService } from '../workspaces/workspace.service';
import { AccountFormDialogComponent } from './account-form-dialog.component';
import { AccountService } from './account.service';
import { TransferDialogComponent } from './transfer-dialog.component';

@Component({
  selector: 'app-account-detail',
  imports: [
    ChartComponent, DayPipe, MatButtonModule, MoneyPipe, PageHeaderComponent, QueryStateComponent, RouterLink, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      @if (accountQuery.data(); as account) {
        <a class="back" routerLink="/accounts">← {{ 'Accounts' | t }}</a>
        <app-page-header [heading]="account.name" [subheading]="typeLabels[account.type] | t">
          <a mat-button routerLink="/transactions" [queryParams]="{ accountId: account.id }">{{ 'Show transactions' | t }}</a>
          @if (workspace.canEdit()) {
            <button mat-stroked-button type="button" (click)="edit()">{{ 'Edit' | t }}</button>
            @if (!account.isArchived) {
              <button mat-stroked-button type="button" (click)="transfer()">{{ 'Transfer' | t }}</button>
            }
          }
        </app-page-header>

        <div class="stats">
          <div class="stat">
            <span>{{ 'Current balance' | t }}</span>
            <strong>{{ account.currentBalance | money: account.currency }}</strong>
          </div>
          <div class="stat">
            <span>{{ 'Opening balance' | t }}</span>
            <strong>{{ account.openingBalance | money: account.currency }}</strong>
          </div>
          @if (account.creditLimit) {
            <div class="stat">
              <span>{{ 'Credit limit' | t }}</span>
              <strong>{{ account.creditLimit | money: account.currency }}</strong>
            </div>
          }
        </div>

        @if (historyQuery.data(); as history) {
          @if (balances().length > 1) {
            <section class="card">
              <div class="card-head"><h2>{{ 'Balance over time' | t }}</h2></div>
              <app-chart
                type="line"
                [name]="'Balance over time' | t"
                [labels]="chartLabels()"
                [series]="[{ label: 'Balance' | t, data: balances() }]"
                [currency]="account.currency"
              />
            </section>
          }
          <section class="card flush">
            <div class="card-head"><h2>{{ 'Latest changes' | t }}</h2></div>
            <ul class="rows">
              @for (entry of latest(); track entry.id) {
                <li class="row">
                  <div class="row-main">
                    <span class="row-title">{{ entry.description || (entryLabels[entry.type] | t) }}</span>
                    <span class="row-meta">{{ 'Entered {date}' | t: { date: (entry.createdAt | day) } }}</span>
                  </div>
                  <div class="amount">
                    {{ entry.amount | money: account.currency }}
                    <div class="row-meta">{{ entry.balanceAfter | money: account.currency }}</div>
                  </div>
                </li>
              }
            </ul>
          </section>
        } @else {
          <div class="card"><app-query-state [query]="historyQuery" /></div>
        }
      } @else {
        <div class="card"><app-query-state [query]="accountQuery" /></div>
      }
    </div>
  `
})
export class AccountDetailComponent {
  private readonly accounts = inject(AccountService);
  private readonly dialogs = inject(DialogsService);
  private readonly notify = inject(NotifyService);
  private readonly formatter = inject(Formatter);
  readonly workspace = inject(WorkspaceService);
  readonly typeLabels = accountTypeLabels;
  readonly entryLabels = accountEntryLabels;
  private readonly accountId = inject(ActivatedRoute).snapshot.paramMap.get('accountId') ?? '';

  readonly accountQuery = injectQuery(() => ({
    queryKey: ['account-detail', this.accountId],
    queryFn: () => this.accounts.getAccount(this.accountId)
  }));
  readonly historyQuery = injectQuery(() => ({
    queryKey: ['account-balance-history', this.accountId],
    queryFn: () => this.accounts.getBalanceHistory(this.accountId)
  }));

  /** The balance at the end of each day with a change. */
  private readonly daily = computed(() => {
    const days = new Map<string, number>();
    for (const entry of this.historyQuery.data() ?? []) {
      days.set(toIsoDate(new Date(entry.createdAt)), Number(entry.balanceAfter));
    }
    return [...days];
  });
  readonly chartLabels = computed(() => this.daily().map(([day]) => this.formatter.date(day, 'day')));
  readonly balances = computed(() => this.daily().map(([, balance]) => balance));
  readonly latest = computed(() => [...(this.historyQuery.data() ?? [])].reverse().slice(0, 20));

  async edit(): Promise<void> {
    if (await this.dialogs.open(AccountFormDialogComponent, { account: this.accountQuery.data() })) {
      this.notify.show('Account saved');
    }
  }

  async transfer(): Promise<void> {
    if (await this.dialogs.open(TransferDialogComponent, { sourceAccountId: this.accountId })) {
      this.notify.show('Money transferred');
    }
  }
}
