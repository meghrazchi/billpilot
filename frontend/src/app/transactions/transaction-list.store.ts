import { computed, inject, Injectable, signal } from '@angular/core';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { withHexAlpha } from '../shared/utils/color.utils';
import { toIsoDate } from '../shared/utils/date.utils';
import { WorkspaceService } from '../workspaces/workspace.service';
import { Transaction, TransactionFilters, TransactionType } from './transaction.models';
import { TransactionService } from './transaction.service';

export type DateRangePreset = '' | 'LAST_7' | 'LAST_30' | 'LAST_90' | 'THIS_MONTH' | 'LAST_MONTH' | 'CUSTOM';

@Injectable()
export class TransactionListStore {
  readonly transactionService = inject(TransactionService);
  readonly accountService = inject(AccountService);
  readonly categoryService = inject(CategoryService);
  private readonly workspaceService = inject(WorkspaceService);

  readonly search = signal('');
  readonly accountId = signal('');
  readonly categoryId = signal('');
  readonly type = signal<TransactionType | ''>('');
  readonly tag = signal('');
  readonly dateFrom = signal('');
  readonly dateTo = signal('');
  readonly amountMin = signal<number | null>(null);
  readonly amountMax = signal<number | null>(null);
  readonly datePreset = signal<DateRangePreset>('THIS_MONTH');
  readonly showAdvancedFilters = signal(false);
  readonly page = signal(0);
  readonly selected = signal<Set<string>>(new Set());
  readonly activeWorkspaceId = computed(() => this.workspaceService.activeWorkspace()?.id ?? null);
  readonly pageSize = 20;

  readonly pageStart = computed(() => {
    const totalItems = this.transactionsQuery.data()?.totalItems ?? 0;
    if (totalItems === 0) return 0;
    return this.page() * this.pageSize + 1;
  });

  readonly pageEnd = computed(() => {
    const totalItems = this.transactionsQuery.data()?.totalItems ?? 0;
    if (totalItems === 0) return 0;
    return Math.min(totalItems, (this.page() + 1) * this.pageSize);
  });

  readonly visiblePages = computed(() => {
    const totalPages = this.transactionsQuery.data()?.totalPages ?? 1;
    const current = this.page();
    const pages: number[] = [];

    if (totalPages <= 7) {
      for (let i = 0; i < totalPages; i += 1) pages.push(i);
      return pages;
    }

    pages.push(0);
    if (current > 3) pages.push(-1);

    const start = Math.max(1, current - 1);
    const end = Math.min(totalPages - 2, current + 1);
    for (let i = start; i <= end; i += 1) pages.push(i);

    if (current < totalPages - 4) pages.push(-1);
    pages.push(totalPages - 1);
    return pages;
  });

  readonly filters = computed<TransactionFilters>(() => ({
    search: this.search(),
    accountId: this.accountId(),
    categoryId: this.categoryId(),
    type: this.type() || undefined,
    tag: this.tag(),
    dateFrom: this.dateFrom(),
    dateTo: this.dateTo(),
    amountMin: this.amountMin(),
    amountMax: this.amountMax(),
    page: this.page(),
    size: this.pageSize
  }));

  readonly transactionsQuery = injectQuery(() => ({
    queryKey: ['transactions', this.activeWorkspaceId(), this.filters()],
    queryFn: () => this.transactionService.list(this.filters()),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  constructor() {
    this.applyDatePreset('THIS_MONTH');
  }

  attachmentOpenHref(transaction: Transaction): string | null {
    const primary = transaction.attachmentUrl?.trim();
    if (primary) {
      return primary;
    }
    const priors = transaction.priorAttachmentUrls ?? [];
    const first = priors.map((u) => u.trim()).find((u) => u.length > 0);
    return first ?? null;
  }

  toggleSelected(transactionId: string, checked: boolean): void {
    const next = new Set(this.selected());
    checked ? next.add(transactionId) : next.delete(transactionId);
    this.selected.set(next);
  }

  isSelected(transactionId: string): boolean {
    return this.selected().has(transactionId);
  }

  allVisibleSelected(): boolean {
    const rows = this.transactionsQuery.data()?.items ?? [];
    return rows.length > 0 && rows.every((row) => this.selected().has(row.id));
  }

  someVisibleSelected(): boolean {
    const rows = this.transactionsQuery.data()?.items ?? [];
    if (rows.length === 0) return false;
    const selectedCount = rows.filter((row) => this.selected().has(row.id)).length;
    return selectedCount > 0 && selectedCount < rows.length;
  }

  toggleSelectAllVisible(checked: boolean): void {
    const rows = this.transactionsQuery.data()?.items ?? [];
    const next = new Set(this.selected());
    for (const row of rows) {
      checked ? next.add(row.id) : next.delete(row.id);
    }
    this.selected.set(next);
  }

  toggleAdvancedFilters(): void {
    this.showAdvancedFilters.update((value) => !value);
  }

  resetPage(): void {
    this.page.set(0);
  }

  goToPage(target: number): void {
    this.page.set(Math.max(0, target));
  }

  previousPage(): void {
    this.page.update((page) => Math.max(0, page - 1));
  }

  nextPage(): void {
    this.page.update((page) => page + 1);
  }

  label(value: string): string {
    return value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  hasActiveFilters(): boolean {
    return !!(
      this.search().trim() ||
      this.accountId() ||
      this.categoryId() ||
      this.type() ||
      this.tag().trim() ||
      this.amountMin() != null ||
      this.amountMax() != null ||
      this.datePreset() !== 'THIS_MONTH'
    );
  }

  resetFilters(): void {
    this.search.set('');
    this.accountId.set('');
    this.categoryId.set('');
    this.type.set('');
    this.tag.set('');
    this.amountMin.set(null);
    this.amountMax.set(null);
    this.showAdvancedFilters.set(false);
    this.applyDatePreset('THIS_MONTH');
    this.resetPage();
  }

  applyDatePreset(preset: DateRangePreset): void {
    this.datePreset.set(preset);
    if (!preset) {
      this.dateFrom.set('');
      this.dateTo.set('');
      this.resetPage();
      return;
    }

    const today = new Date();
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const endOfLastMonth = new Date(today.getFullYear(), today.getMonth(), 0);
    const startOfLastMonth = new Date(endOfLastMonth.getFullYear(), endOfLastMonth.getMonth(), 1);

    const daysAgo = (days: number) => {
      const value = new Date(today);
      value.setDate(value.getDate() - days);
      return value;
    };

    if (preset === 'CUSTOM') {
      if (!this.dateFrom() && !this.dateTo()) {
        this.dateFrom.set(toIsoDate(daysAgo(30)));
        this.dateTo.set(toIsoDate(today));
      }
      this.resetPage();
      return;
    }

    if (preset === 'THIS_MONTH') {
      this.dateFrom.set(toIsoDate(startOfMonth));
      this.dateTo.set(toIsoDate(today));
      this.resetPage();
      return;
    }

    if (preset === 'LAST_MONTH') {
      this.dateFrom.set(toIsoDate(startOfLastMonth));
      this.dateTo.set(toIsoDate(endOfLastMonth));
      this.resetPage();
      return;
    }

    const presetDays = preset === 'LAST_7' ? 7 : preset === 'LAST_90' ? 90 : 30;
    this.dateFrom.set(toIsoDate(daysAgo(presetDays)));
    this.dateTo.set(toIsoDate(today));
    this.resetPage();
  }

  shortId(value: string): string {
    if (!value) return '';
    return value.replaceAll('-', '').slice(0, 8).toUpperCase();
  }

  merchantIcon(transaction: Transaction): string {
    return transaction.categoryIcon ?? (transaction.type === 'TRANSFER' ? 'swap_horiz' : 'account_balance_wallet');
  }

  merchantIconBg(transaction: Transaction): string {
    return withHexAlpha(transaction.categoryColor);
  }

  merchantIconFg(transaction: Transaction): string {
    return transaction.categoryColor ?? '#003366';
  }

  categoryPillBg(transaction: Transaction): string {
    return withHexAlpha(transaction.categoryColor);
  }

  categoryPillFg(transaction: Transaction): string {
    return transaction.categoryColor ?? '#003366';
  }
}
