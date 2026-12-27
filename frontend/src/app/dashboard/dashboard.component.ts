import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { DialogsService } from '../shared/dialogs.service';
import { DayPipe, Formatter, MoneyPipe } from '../shared/format';
import { NotifyService } from '../shared/notify.service';
import { chartColors, ChartComponent, ChartSeries } from '../shared/ui/chart.component';
import { EmptyStateComponent } from '../shared/ui/empty-state.component';
import { IconTileComponent } from '../shared/ui/icon-tile.component';
import { PageHeaderComponent } from '../shared/ui/page-header.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { currentMonth } from '../shared/utils/date.utils';
import { I18nService } from '../i18n/i18n.service';
import { TransactionAmountComponent } from '../transactions/transaction-amount.component';
import { TransactionDialogComponent } from '../transactions/transaction-dialog.component';
import { WorkspaceService } from '../workspaces/workspace.service';
import { DashboardTransaction } from './dashboard.models';
import { DashboardService } from './dashboard.service';

@Component({
  selector: 'app-dashboard',
  imports: [
    ChartComponent, DayPipe, EmptyStateComponent, IconTileComponent, MatButtonModule, MatIconModule, MoneyPipe,
    PageHeaderComponent, QueryStateComponent, RouterLink, TransactionAmountComponent, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard.component.html',
  styles: `
    .steps a { font-weight: 500; }
    .done { color: var(--good); }
    .todo { color: var(--mat-sys-outline); }
    .split { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 6px; font-size: 14px; }
    .spending { display: grid; gap: 16px; }
  `
})
export class DashboardComponent {
  private readonly dashboard = inject(DashboardService);
  private readonly dialogs = inject(DialogsService);
  private readonly notify = inject(NotifyService);
  private readonly formatter = inject(Formatter);
  private readonly i18n = inject(I18nService);
  readonly accounts = inject(AccountService);
  readonly categories = inject(CategoryService);
  readonly workspace = inject(WorkspaceService);
  readonly month = currentMonth();

  readonly summaryQuery = injectQuery(() => ({
    queryKey: ['dashboard-summary', this.workspace.apiWorkspaceId(), this.month],
    queryFn: () => this.dashboard.summary(this.month),
    enabled: !!this.workspace.apiWorkspaceId()
  }));

  readonly steps = computed(() => {
    const hasAccount = this.accounts.accounts().length > 0;
    const hasTransaction = (this.summaryQuery.data()?.recentTransactions.length ?? 0) > 0;
    return [
      { label: 'Add an account', path: '/accounts', done: hasAccount },
      { label: 'Add your first transaction', path: '/transactions', done: hasTransaction },
      { label: 'Set a monthly budget', path: '/budgets', done: false }
    ];
  });
  readonly isNew = computed(() => this.steps().some((step, index) => index < 2 && !step.done));

  readonly chartLabels = computed(() =>
    (this.summaryQuery.data()?.cashFlowSeries ?? []).map((point) => this.formatter.date(point.month, 'month'))
  );
  readonly chartSeries = computed<ChartSeries[]>(() => {
    const points = this.summaryQuery.data()?.cashFlowSeries ?? [];
    return [
      { label: this.i18n.t('Income'), data: points.map((point) => Number(point.income)), color: chartColors.income },
      { label: this.i18n.t('Spending'), data: points.map((point) => Number(point.expenses)), color: chartColors.expense }
    ];
  });

  title(item: DashboardTransaction): string {
    return item.description || (item.categoryName ? this.categories.label(item.categoryName, item.categoryIsDefault) : item.accountName);
  }

  async add(): Promise<void> {
    if (await this.dialogs.open(TransactionDialogComponent, {})) this.notify.show('Transaction added');
  }
}
