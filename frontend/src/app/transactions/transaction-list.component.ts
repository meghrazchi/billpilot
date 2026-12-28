import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { injectQuery, keepPreviousData } from '@tanstack/angular-query-experimental';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { AttachmentsService } from '../shared/attachments.service';
import { DialogsService } from '../shared/dialogs.service';
import { DayPipe } from '../shared/format';
import { transactionTypeLabels } from '../shared/labels';
import { NotifyService } from '../shared/notify.service';
import { EmptyStateComponent } from '../shared/ui/empty-state.component';
import { IconTileComponent } from '../shared/ui/icon-tile.component';
import { PageHeaderComponent } from '../shared/ui/page-header.component';
import { PagerComponent } from '../shared/ui/pager.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { toIsoDate } from '../shared/utils/date.utils';
import { WorkspaceService } from '../workspaces/workspace.service';
import { TransactionAmountComponent } from './transaction-amount.component';
import { TransactionDialogComponent } from './transaction-dialog.component';
import { Transaction, TransactionFilters, TransactionType } from './transaction.models';
import { TransactionService } from './transaction.service';

type Period = 'ALL' | 'THIS_MONTH' | 'LAST_MONTH' | 'LAST_90' | 'CUSTOM';

const pageSize = 25;
const noFilters = {
  type: '' as TransactionType | '',
  accountId: '',
  categoryId: '',
  tag: '',
  amountMin: null as number | null,
  amountMax: null as number | null
};

@Component({
  selector: 'app-transaction-list',
  imports: [
    DayPipe, EmptyStateComponent, FormsModule, IconTileComponent, MatButtonModule, MatButtonToggleModule, MatCheckboxModule,
    MatFormFieldModule, MatIconModule, MatInputModule, MatMenuModule, MatSelectModule, PageHeaderComponent, PagerComponent, QueryStateComponent,
    RouterLink, TransactionAmountComponent, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './transaction-list.component.html',
  styleUrl: './transaction-list.component.scss'
})
export class TransactionListComponent {
  private readonly transactions = inject(TransactionService);
  private readonly dialogs = inject(DialogsService);
  private readonly notify = inject(NotifyService);
  private readonly i18n = inject(I18nService);
  readonly accounts = inject(AccountService);
  readonly categories = inject(CategoryService);
  readonly workspace = inject(WorkspaceService);
  readonly attachments = inject(AttachmentsService);
  readonly typeLabels = transactionTypeLabels;
  readonly types = Object.keys(transactionTypeLabels) as TransactionType[];
  readonly periods: { value: Period; label: string }[] = [
    { value: 'THIS_MONTH', label: 'This month' },
    { value: 'LAST_MONTH', label: 'Last month' },
    { value: 'LAST_90', label: 'Last 90 days' },
    { value: 'ALL', label: 'All time' },
    { value: 'CUSTOM', label: 'Custom dates' }
  ];

  readonly search = signal('');
  private readonly appliedSearch = signal('');
  readonly period = signal<Period>('LAST_90');
  readonly from = signal('');
  readonly to = signal('');
  readonly filters = signal({ ...noFilters });
  readonly showFilters = signal(false);
  readonly page = signal(0);
  readonly pageSize = pageSize;
  readonly emptySelection: ReadonlyMap<string, Transaction> = new Map();
  readonly selected = signal(this.emptySelection);
  /** Checkboxes only appear while someone wants to change several entries. */
  readonly selecting = signal(false);

  readonly filterCount = computed(
    () => Object.entries(this.filters()).filter(([name, value]) => name !== 'type' && value !== '' && value !== null).length
  );
  readonly isFiltered = computed(() => !!this.appliedSearch() || !!this.filters().type || this.filterCount() > 0 || this.period() !== 'ALL');

  private readonly request = computed<TransactionFilters>(() => {
    const { type, ...rest } = this.filters();
    return {
      ...rest,
      ...this.range(),
      type: type || undefined,
      search: this.appliedSearch(),
      page: this.page(),
      size: pageSize
    };
  });

  readonly query = injectQuery(() => ({
    queryKey: ['transactions', this.workspace.apiWorkspaceId(), this.request()],
    queryFn: () => this.transactions.list(this.request()),
    enabled: !!this.workspace.apiWorkspaceId(),
    placeholderData: keepPreviousData
  }));

  readonly months = computed(() => {
    const months: { month: string; items: Transaction[] }[] = [];
    for (const item of this.query.data()?.items ?? []) {
      const month = item.date.slice(0, 7);
      if (months.at(-1)?.month !== month) months.push({ month, items: [] });
      months.at(-1)?.items.push(item);
    }
    return months;
  });

  /** Categories that fit every selected transaction. Empty when the selection mixes types. */
  readonly bulkCategories = computed(() => {
    const types = new Set([...this.selected().values()].map((item) => item.type));
    if (types.size !== 1) return [];
    return this.categories.categories().filter((item) => types.has(item.type) && !item.isArchived);
  });

  constructor() {
    const params = inject(ActivatedRoute).snapshot.queryParamMap;
    this.filters.update((filters) => ({
      ...filters,
      accountId: params.get('accountId') ?? '',
      categoryId: params.get('categoryId') ?? ''
    }));
    const [from, to] = [params.get('from'), params.get('to')];
    if (from && to) {
      this.from.set(from);
      this.to.set(to);
      this.period.set('CUSTOM');
    }

    effect((onCleanup) => {
      const text = this.search().trim();
      const timer = setTimeout(() => {
        if (text !== untracked(this.appliedSearch)) {
          this.appliedSearch.set(text);
          this.resetView();
        }
      }, 300);
      onCleanup(() => clearTimeout(timer));
    });

    // Deleting the last rows of the last page would otherwise leave an empty page behind.
    effect(() => {
      const data = this.query.data();
      if (data && !this.query.isPlaceholderData() && data.items.length === 0 && this.page() > 0) {
        this.page.set(Math.max(0, data.totalPages - 1));
      }
    });
  }

  setPeriod(period: Period): void {
    if (period === 'CUSTOM' && !this.from()) {
      const today = new Date();
      this.from.set(toIsoDate(new Date(today.getFullYear(), today.getMonth(), 1)));
      this.to.set(toIsoDate(today));
    }
    this.period.set(period);
    this.resetView();
  }

  setFilter<K extends keyof typeof noFilters>(name: K, value: (typeof noFilters)[K]): void {
    this.filters.update((filters) => ({ ...filters, [name]: value }));
    this.resetView();
  }

  clearFilters(): void {
    this.search.set('');
    this.appliedSearch.set('');
    this.filters.set({ ...noFilters });
    this.period.set('ALL');
    this.resetView();
  }

  resetView(): void {
    this.page.set(0);
    this.selected.set(this.emptySelection);
  }

  toggleSelecting(): void {
    this.selecting.set(!this.selecting());
    this.selected.set(this.emptySelection);
  }

  toggle(transaction: Transaction, checked: boolean): void {
    const selected = new Map(this.selected());
    if (checked) selected.set(transaction.id, transaction);
    else selected.delete(transaction.id);
    this.selected.set(selected);
  }

  title(item: Transaction): string {
    return item.description || this.categoryName(item) || this.i18n.t(this.typeLabels[item.type]);
  }

  details(item: Transaction): string {
    const account = item.type === 'TRANSFER' ? `${item.accountName} → ${item.destinationAccountName}` : item.accountName;
    return [this.categoryName(item), account, ...item.tags.map((tag) => `#${tag}`)].filter(Boolean).join(' · ');
  }

  async edit(transaction: Transaction): Promise<void> {
    if (await this.dialogs.open(TransactionDialogComponent, { transaction })) this.notify.show('Transaction saved');
  }

  async remove(transaction: Transaction): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: this.i18n.t('Delete “{name}”?', { name: this.title(transaction) }),
      message: this.i18n.t('The account balance is corrected. This cannot be undone.'),
      action: this.i18n.t('Delete')
    });
    if (!confirmed) return;
    await this.notify.run(
      () => this.transactions.deleteTransactionMutation.mutateAsync(transaction.id),
      'Transaction deleted'
    );
    this.toggle(transaction, false);
  }

  async removeSelected(): Promise<void> {
    const transactionIds = [...this.selected().keys()];
    const confirmed = await this.dialogs.confirm({
      title: this.i18n.t('Delete {count} transactions?', { count: transactionIds.length }),
      message: this.i18n.t('The account balances are corrected. This cannot be undone.'),
      action: this.i18n.t('Delete')
    });
    if (!confirmed) return;
    const done = await this.notify.run(
      () => this.transactions.bulkDeleteMutation.mutateAsync({ transactionIds }),
      'Transactions deleted'
    );
    if (done) this.toggleSelecting();
  }

  async moveSelected(categoryId: string): Promise<void> {
    const done = await this.notify.run(
      () =>
        this.transactions.bulkUpdateMutation.mutateAsync({ transactionIds: [...this.selected().keys()], categoryId }),
      'Category changed'
    );
    if (done) this.toggleSelecting();
  }

  private categoryName(item: Transaction): string {
    return item.categoryName ? this.categories.label(item.categoryName, item.categoryIsDefault) : '';
  }

  private range(): { dateFrom: string; dateTo: string } {
    const today = new Date();
    const day = (monthOffset: number, date: number) =>
      toIsoDate(new Date(today.getFullYear(), today.getMonth() + monthOffset, date));
    switch (this.period()) {
      case 'THIS_MONTH':
        return { dateFrom: day(0, 1), dateTo: day(1, 0) };
      case 'LAST_MONTH':
        return { dateFrom: day(-1, 1), dateTo: day(0, 0) };
      case 'LAST_90':
        return { dateFrom: day(0, today.getDate() - 90), dateTo: '' };
      case 'CUSTOM':
        return { dateFrom: this.from(), dateTo: this.to() };
      default:
        return { dateFrom: '', dateTo: '' };
    }
  }
}
