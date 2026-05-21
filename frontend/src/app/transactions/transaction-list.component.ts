import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { WorkspaceService } from '../workspaces/workspace.service';
import { Transaction, TransactionFilters, TransactionType } from './transaction.models';
import { TransactionFormDialogComponent } from './transaction-form-dialog.component';
import { TransactionService } from './transaction.service';
import { withHexAlpha } from '../shared/utils/color.utils';
import { toIsoDate } from '../shared/utils/date.utils';

type DateRangePreset = '' | 'LAST_7' | 'LAST_30' | 'LAST_90' | 'THIS_MONTH' | 'LAST_MONTH' | 'CUSTOM';

@Component({
  selector: 'app-transaction-list',
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule
  ],
  template: `
    <section class="page-shell">
      <div class="transactions-layout">
        <header class="transactions-header">
          <div>
            <h1 class="page-title">Transactions</h1>
            <p class="page-subtitle">View and manage your financial activity across all linked accounts.</p>
          </div>
          <div class="header-actions">
            <button mat-stroked-button type="button" (click)="exportCurrent()" [disabled]="!activeWorkspaceId()">
              <mat-icon aria-hidden="true">download</mat-icon>
              Export
            </button>
            <a mat-stroked-button routerLink="/transactions/intake" [class.disabled-link]="!activeWorkspaceId()">
              <mat-icon aria-hidden="true">document_scanner</mat-icon>
              Scan Receipt
            </a>
            <button mat-flat-button type="button" class="primary-action" (click)="openCreate()" [disabled]="!activeWorkspaceId()">
              <mat-icon aria-hidden="true">add</mat-icon>
              New Transaction
            </button>
          </div>
        </header>

        <mat-card appearance="outlined">
          <mat-card-content class="filter-row">
            <mat-form-field appearance="outline">
              <mat-label>Search</mat-label>
              <mat-icon matPrefix aria-hidden="true">search</mat-icon>
              <input matInput placeholder="Merchant..." [ngModel]="search()" (ngModelChange)="search.set($event); resetPage()" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Account</mat-label>
              <mat-select [ngModel]="accountId()" (ngModelChange)="accountId.set($event); resetPage()">
                <mat-option value="">All accounts</mat-option>
                @for (account of accountService.accounts(); track account.id) {
                  <mat-option [value]="account.id">{{ account.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Category</mat-label>
              <mat-select [ngModel]="categoryId()" (ngModelChange)="categoryId.set($event); resetPage()">
                <mat-option value="">All categories</mat-option>
                @for (category of categoryService.categories(); track category.id) {
                  <mat-option [value]="category.id">{{ category.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Date Range</mat-label>
              <mat-select [ngModel]="datePreset()" (ngModelChange)="applyDatePreset($event)">
                <mat-option value="">All dates</mat-option>
                <mat-option value="LAST_7">Last 7 days</mat-option>
                <mat-option value="LAST_30">Last 30 days</mat-option>
                <mat-option value="LAST_90">Last 90 days</mat-option>
                <mat-option value="THIS_MONTH">This month</mat-option>
                <mat-option value="LAST_MONTH">Last month</mat-option>
                <mat-option value="CUSTOM">Custom</mat-option>
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Min</mat-label>
              <input matInput type="number" [ngModel]="amountMin()" (ngModelChange)="amountMin.set($event); resetPage()" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Max</mat-label>
              <input matInput type="number" [ngModel]="amountMax()" (ngModelChange)="amountMax.set($event); resetPage()" />
            </mat-form-field>
            <button mat-flat-button type="button" class="filter-reset" (click)="resetFilters()" [disabled]="!hasActiveFilters()">
              Reset
            </button>
            <button
              mat-stroked-button
              type="button"
              class="filter-more"
              (click)="toggleAdvancedFilters()"
              matTooltip="More filters"
            >
              <mat-icon aria-hidden="true">tune</mat-icon>
            </button>
          </mat-card-content>

          @if (showAdvancedFilters()) {
            <mat-card-content class="filter-advanced">
              <mat-form-field appearance="outline">
                <mat-label>Type</mat-label>
                <mat-select [ngModel]="type()" (ngModelChange)="type.set($event); resetPage()">
                  <mat-option value="">All types</mat-option>
                  <mat-option value="INCOME">Income</mat-option>
                  <mat-option value="EXPENSE">Expense</mat-option>
                  <mat-option value="TRANSFER">Transfer</mat-option>
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline">
                <mat-label>Tag</mat-label>
                <input matInput [ngModel]="tag()" (ngModelChange)="tag.set($event); resetPage()" />
              </mat-form-field>
              @if (datePreset() === 'CUSTOM') {
                <mat-form-field appearance="outline">
                  <mat-label>From</mat-label>
                  <input matInput type="date" [ngModel]="dateFrom()" (ngModelChange)="dateFrom.set($event); resetPage()" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>To</mat-label>
                  <input matInput type="date" [ngModel]="dateTo()" (ngModelChange)="dateTo.set($event); resetPage()" />
                </mat-form-field>
              }
            </mat-card-content>
          }
        </mat-card>

        <mat-card appearance="outlined" class="transactions-table-card">
          <mat-card-content>
            @if (!activeWorkspaceId()) {
              <div class="warning-alert">
                <div>
                  <strong>Select or create a workspace to view transactions.</strong>
                  <span>Transactions are scoped to the active workspace.</span>
                </div>
                <a mat-flat-button routerLink="/workspaces">Go to Workspace</a>
              </div>
            } @else if (transactionsQuery.isLoading()) {
              <p>Loading transactions...</p>
            } @else if (transactionsQuery.isError()) {
              <p class="error-message">Transactions could not be loaded. Check the backend log for the API error.</p>
            } @else {
              <div class="table-like transactions-table">
                <div class="table-row table-header">
                  <div class="checkbox-cell">
                    <mat-checkbox
                      [checked]="allVisibleSelected()"
                      [indeterminate]="someVisibleSelected()"
                      (change)="toggleSelectAllVisible($event.checked)"
                    />
                  </div>
                  <span class="header-cell">Merchant / Entity</span>
                  <span class="header-cell">Account</span>
                  <span class="header-cell">Date</span>
                  <span class="header-cell">Category & Tags</span>
                  <span class="header-cell header-amount">Amount</span>
                  <span class="header-cell header-actions"></span>
                </div>
                @for (transaction of transactionsQuery.data()?.items ?? []; track transaction.id) {
                  <div class="table-row transaction-row" [class.selected]="isSelected(transaction.id)">
                    <div class="checkbox-cell">
                      <mat-checkbox [checked]="isSelected(transaction.id)" (change)="toggleSelected(transaction.id, $event.checked)" />
                    </div>
                    <div class="merchant-cell">
                      <span class="merchant-icon" [style.background]="merchantIconBg(transaction)" [style.color]="merchantIconFg(transaction)">
                        <mat-icon aria-hidden="true">{{ merchantIcon(transaction) }}</mat-icon>
                      </span>
                      <div class="merchant-text">
                        <strong class="merchant-title">{{ transaction.description || label(transaction.type) }}</strong>
                        <span class="merchant-meta">ID: {{ shortId(transaction.id) }}</span>
                      </div>
                    </div>
                    <span class="account-pill">
                      {{ transaction.accountName }}
                      @if (transaction.destinationAccountName) {
                        -> {{ transaction.destinationAccountName }}
                      }
                    </span>
                    <span class="date-cell">{{ transaction.date | date:'MMM d, y' }}</span>
                    <div class="tags-cell">
                      @if (transaction.categoryName) {
                        <span class="pill category-pill" [style.background]="categoryPillBg(transaction)" [style.color]="categoryPillFg(transaction)">
                          {{ transaction.categoryName }}
                        </span>
                      }
                      @for (tag of transaction.tags; track tag) {
                        <span class="pill tag-pill">{{ tag }}</span>
                      }
                      @if (attachmentOpenHref(transaction); as attachHref) {
                        <a
                          mat-stroked-button
                          class="attachment-pill"
                          [href]="attachHref"
                          target="_blank"
                          rel="noreferrer"
                          [attr.aria-label]="'Open attachment for ' + (transaction.description || 'transaction')"
                        >
                          <mat-icon aria-hidden="true">attach_file</mat-icon>
                          Attachment
                        </a>
                      }
                    </div>
                    <span class="amount-cell" [class.credit]="transaction.type === 'INCOME'" [class.debit]="transaction.type === 'EXPENSE'">
                      {{ transaction.type === 'INCOME' ? '+' : transaction.type === 'EXPENSE' ? '-' : '' }}{{ transaction.amount | currency:transaction.currency:'symbol':'1.0-0' }}
                    </span>
                    <div class="actions-cell">
                      <button mat-icon-button type="button" (click)="openEdit(transaction)" matTooltip="Edit">
                        <mat-icon aria-hidden="true">edit</mat-icon>
                      </button>
                      <button mat-icon-button type="button" (click)="delete(transaction)" matTooltip="Delete">
                        <mat-icon aria-hidden="true">delete</mat-icon>
                      </button>
                    </div>
                  </div>
                } @empty {
                  <div class="empty-transactions-state">
                    <p>No transactions match the current filters.</p>
                  </div>
                }
              </div>

              <div class="table-footer">
                <span class="results-caption">
                  Showing {{ pageStart() }}-{{ pageEnd() }} of {{ transactionsQuery.data()?.totalItems ?? 0 }} results
                </span>
                <div class="pager">
                  <button mat-icon-button type="button" (click)="previousPage()" [disabled]="page() === 0" aria-label="Previous page">
                    <mat-icon aria-hidden="true">chevron_left</mat-icon>
                  </button>
                  @for (p of visiblePages(); track p) {
                    @if (p === -1) {
                      <span class="pager-ellipsis">…</span>
                    } @else {
                      <button
                        mat-button
                        type="button"
                        class="pager-page"
                        [class.active]="p === page()"
                        (click)="goToPage(p)"
                      >
                        {{ p + 1 }}
                      </button>
                    }
                  }
                  <button
                    mat-icon-button
                    type="button"
                    (click)="nextPage()"
                    [disabled]="page() + 1 >= (transactionsQuery.data()?.totalPages || 1)"
                    aria-label="Next page"
                  >
                    <mat-icon aria-hidden="true">chevron_right</mat-icon>
                  </button>
                </div>
              </div>
            }
          </mat-card-content>
        </mat-card>
      </div>
    </section>
  `,
  styles: [
    `
      .transactions-layout {
        width: min(1220px, 100%);
        margin: 0 auto;
      }

      .transactions-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
        margin-bottom: 16px;
      }

      .header-actions {
        display: flex;
        gap: 12px;
        align-items: center;
      }

      .header-actions .mat-mdc-button-base mat-icon {
        margin-right: 6px;
      }

      .disabled-link {
        pointer-events: none;
        opacity: 0.55;
      }

      .primary-action {
        --mdc-filled-button-container-color: #003366;
        --mdc-filled-button-label-text-color: #ffffff;
      }

      .filter-row {
        display: grid;
        grid-template-columns: 1.1fr minmax(160px, 0.9fr) minmax(160px, 0.9fr) minmax(160px, 0.9fr) minmax(110px, 0.6fr) minmax(110px, 0.6fr) auto auto;
        gap: 12px;
        align-items: center;
      }

      .filter-row mat-form-field {
        width: 100%;
      }

      .filter-reset {
        height: 44px;
        --mdc-filled-button-container-color: rgba(100,116,139,0.14);
        --mdc-filled-button-label-text-color: #0f172a;
      }

      .filter-more {
        height: 44px;
        min-width: 44px;
        padding: 0 10px;
      }

      .filter-more mat-icon {
        margin: 0;
      }

      .filter-advanced {
        display: grid;
        grid-template-columns: repeat(4, minmax(160px, 1fr));
        gap: 12px;
        padding-top: 0;
      }

      .transactions-table-card {
        margin-top: 16px;
      }

      .transactions-table {
        display: block;
      }

      .table-header {
        background: #f1f5f9;
        border-radius: 12px;
        grid-template-columns: 44px minmax(280px, 2fr) minmax(140px, 1.1fr) minmax(120px, 0.9fr) minmax(200px, 1.4fr) minmax(120px, 0.8fr) auto;
        font-size: 11px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.02em;
        color: #64748b;
      }

      .table-header .header-cell {
        padding: 12px 10px;
      }

      .table-header .header-amount {
        text-align: right;
        justify-self: end;
        white-space: nowrap;
      }

      .transaction-row {
        grid-template-columns: 44px minmax(280px, 2fr) minmax(140px, 1.1fr) minmax(120px, 0.9fr) minmax(200px, 1.4fr) minmax(120px, 0.8fr) auto;
        align-items: center;
        padding: 10px 16px;
        border-bottom: 1px solid rgba(148,163,184,0.25);
      }

      .transaction-row:last-child {
        border-bottom: 0;
      }

      .transaction-row.selected {
        background: rgba(0,122,255,0.06);
      }

      .checkbox-cell {
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .merchant-cell {
        display: flex;
        gap: 12px;
        align-items: center;
        padding: 6px 0;
      }

      .merchant-icon {
        width: 38px;
        height: 38px;
        border-radius: 10px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: 0 0 auto;
      }

      .merchant-icon mat-icon {
        font-size: 20px;
        width: 20px;
        height: 20px;
        line-height: 20px;
        display: block;
      }

      .merchant-text {
        display: grid;
        gap: 2px;
      }

      .merchant-title {
        font-size: 13px;
        font-weight: 800;
        color: #0f172a;
      }

      .merchant-meta {
        font-size: 12px;
        color: #64748b;
      }

      .account-pill {
        justify-self: start;
        margin-left: 10px;
        padding: 4px 10px;
        border-radius: 999px;
        background: rgba(100,116,139,0.12);
        color: #475569;
        font-size: 12px;
        font-weight: 700;
        white-space: nowrap;
      }

      .date-cell {
        color: #475569;
        font-size: 12px;
        font-weight: 700;
        padding: 0 10px;
        white-space: nowrap;
      }

      .tags-cell {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        padding: 0 10px;
      }

      .pill {
        display: inline-flex;
        align-items: center;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.02em;
        white-space: nowrap;
      }

      .tag-pill {
        background: rgba(100,116,139,0.12);
        color: #475569;
      }

      .amount-cell {
        text-align: right;
        justify-self: end;
        padding: 0 10px;
        font-size: 13px;
        font-weight: 900;
        color: #0f172a;
        white-space: nowrap;
      }

      .amount-cell.credit {
        color: #007aff;
      }

      .amount-cell.debit {
        color: #dc2626;
      }

      .actions-cell {
        display: flex;
        justify-content: flex-end;
        padding-right: 6px;
        gap: 6px;
        opacity: 0.6;
      }

      .transaction-row:hover .actions-cell {
        opacity: 1;
      }

      .actions-cell .mat-mdc-icon-button {
        width: 36px;
        height: 36px;
      }

      .attachment-pill {
        height: 26px;
        padding: 0 8px;
        min-width: unset;
        border-radius: 999px;
      }

      a.attachment-pill {
        text-decoration: none;
        display: inline-flex;
        align-items: center;
      }

      .attachment-pill mat-icon {
        margin-right: 4px;
        font-size: 18px;
        width: 18px;
        height: 18px;
      }

      .empty-transactions-state {
        min-height: 220px;
        margin: 12px 0;
        padding: 24px 20px;
        border: 1px dashed rgba(148, 163, 184, 0.4);
        border-radius: 12px;
        background: #f8fafc;
        display: flex;
        align-items: center;
        justify-content: center;
        text-align: center;
      }

      .empty-transactions-state p {
        margin: 0;
        color: #64748b;
        font-size: 14px;
        font-weight: 700;
      }

      .table-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 16px 6px 4px;
      }

      .results-caption {
        color: #64748b;
        font-size: 12px;
        font-weight: 700;
      }

      .pager {
        display: flex;
        align-items: center;
        gap: 6px;
      }

      .pager-ellipsis {
        padding: 0 6px;
        color: #94a3b8;
        font-weight: 800;
      }

      .pager-page {
        min-width: 34px;
        height: 34px;
        padding: 0;
        border-radius: 8px;
        font-weight: 800;
        color: #334155;
      }

      .pager-page.active {
        background: #003366;
        color: #ffffff;
      }

      .error-message {
        color: #b91c1c;
      }

      .warning-alert {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 14px 16px;
        border: 1px solid #fed7aa;
        border-radius: 8px;
        background: #fff7ed;
        color: #92400e;
      }

      .warning-alert strong,
      .warning-alert span {
        display: block;
      }

      .warning-alert strong {
        font-size: 14px;
        font-weight: 800;
      }

      .warning-alert span {
        margin-top: 3px;
        color: #9a3412;
        font-size: 13px;
      }

      .warning-alert .mat-mdc-unelevated-button {
        flex: 0 0 auto;
        --mdc-filled-button-container-color: #f97316;
        --mdc-filled-button-label-text-color: #ffffff;
      }

      @media (max-width: 900px) {
        .transactions-header {
          flex-direction: column;
          align-items: stretch;
        }

        .header-actions {
          justify-content: flex-end;
          flex-wrap: wrap;
        }

        .filter-row {
          grid-template-columns: 1fr;
        }

        .filter-advanced {
          grid-template-columns: 1fr;
        }

        .transaction-row,
        .table-header {
          grid-template-columns: 1fr;
        }

        .account-pill {
          margin-left: 0;
        }

        .actions-cell {
          justify-content: flex-start;
          padding: 0 10px 10px;
        }
      }
    `
  ]
})
export class TransactionListComponent {
  readonly transactionService = inject(TransactionService);
  readonly accountService = inject(AccountService);
  readonly categoryService = inject(CategoryService);
  private readonly workspaceService = inject(WorkspaceService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);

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
  private readonly pageSize = 20;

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

  /** Primary attachment URL, or first prior URL if there is no current attachment. */
  attachmentOpenHref(transaction: Transaction): string | null {
    const primary = transaction.attachmentUrl?.trim();
    if (primary) {
      return primary;
    }
    const priors = transaction.priorAttachmentUrls ?? [];
    const first = priors.map((u) => u.trim()).find((u) => u.length > 0);
    return first ?? null;
  }

  openCreate(): void {
    this.dialog.open(TransactionFormDialogComponent, {
      data: { accounts: this.accountService.accounts(), categories: this.categoryService.categories() }
    }).afterClosed().subscribe((result) => {
      if (result) {
        this.transactionService.createTransactionMutation.mutate(result);
      }
    });
  }

  openEdit(transaction: Transaction): void {
    this.router.navigate(['/transactions', transaction.id, 'edit']);
  }

  delete(transaction: Transaction): void {
    this.transactionService.deleteTransactionMutation.mutate(transaction.id);
  }

  exportCurrent(): void {
    const selected = this.selected();
    const allRows = this.transactionsQuery.data()?.items ?? [];
    const rows = selected.size > 0 ? allRows.filter((transaction) => selected.has(transaction.id)) : allRows;
    const csv = ['date,type,account,category,amount,currency,description', ...rows.map((transaction) =>
      [transaction.date, transaction.type, transaction.accountName, transaction.categoryName ?? '', transaction.amount, transaction.currency, transaction.description ?? '']
        .map((value) => `"${String(value).replaceAll('"', '""')}"`)
        .join(',')
    )].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'transactions.csv';
    anchor.click();
    URL.revokeObjectURL(url);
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
