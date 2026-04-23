import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { CategoryIconComponent } from '../shared/category-icon.component';
import { WorkspaceService } from '../workspaces/workspace.service';
import { Transaction, TransactionFilters, TransactionType } from './transaction.models';
import { TransactionFormDialogComponent } from './transaction-form-dialog.component';
import { TransactionService } from './transaction.service';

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
    MatChipsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    CategoryIconComponent
  ],
  template: `
    <section class="page-shell">
      <div class="transactions-layout">
        <header class="page-header transactions-header">
          <div>
            <span class="section-label">Money movement</span>
            <h1 class="page-title">Transactions</h1>
            <p class="page-subtitle">View and manage financial activity across all linked accounts.</p>
          </div>
          <button mat-flat-button type="button" (click)="openCreate()">New Transaction</button>
        </header>

        <mat-card appearance="outlined">
          <mat-card-content class="filter-grid">
            <mat-form-field appearance="outline">
              <mat-label>Search</mat-label>
              <input matInput [ngModel]="search()" (ngModelChange)="search.set($event); resetPage()" />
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
            <mat-form-field appearance="outline">
              <mat-label>From</mat-label>
              <input matInput type="date" [ngModel]="dateFrom()" (ngModelChange)="dateFrom.set($event); resetPage()" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>To</mat-label>
              <input matInput type="date" [ngModel]="dateTo()" (ngModelChange)="dateTo.set($event); resetPage()" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Min amount</mat-label>
              <input matInput type="number" [ngModel]="amountMin()" (ngModelChange)="amountMin.set($event); resetPage()" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Max amount</mat-label>
              <input matInput type="number" [ngModel]="amountMax()" (ngModelChange)="amountMax.set($event); resetPage()" />
            </mat-form-field>
          </mat-card-content>
        </mat-card>

        @if (selectedIds().length > 0) {
          <mat-card class="bulk-toolbar" appearance="outlined">
            <mat-card-content>
              <strong>{{ selectedIds().length }} selected</strong>
              <mat-form-field appearance="outline">
                <mat-label>Change category</mat-label>
                <mat-select [(ngModel)]="bulkCategoryId">
                  @for (category of categoryService.categories(); track category.id) {
                    <mat-option [value]="category.id">{{ category.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline">
                <mat-label>Add tag</mat-label>
                <input matInput [(ngModel)]="bulkTag" />
              </mat-form-field>
              <button mat-stroked-button type="button" (click)="bulkUpdate()">Apply</button>
              <button mat-stroked-button type="button" (click)="exportSelected()">Export selected</button>
              <button mat-flat-button type="button" (click)="bulkDelete()">Delete selected</button>
            </mat-card-content>
          </mat-card>
        }

        <mat-card appearance="outlined">
          <mat-card-header>
            <mat-card-title>Transaction list</mat-card-title>
            <mat-card-subtitle>{{ transactionsQuery.data()?.totalItems ?? 0 }} matching transactions</mat-card-subtitle>
          </mat-card-header>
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
              <div class="table-like">
                @for (transaction of transactionsQuery.data()?.items ?? []; track transaction.id) {
                  <div class="table-row transaction-row">
                    <mat-checkbox [checked]="isSelected(transaction.id)" (change)="toggleSelected(transaction.id, $event.checked)" />
                    <app-category-icon
                      [icon]="transaction.categoryIcon"
                      [color]="transaction.categoryColor"
                      [isDefault]="transaction.categoryIsDefault"
                    />
                    <div>
                      <strong>{{ transaction.description || label(transaction.type) }}</strong>
                      <span>
                        {{ transaction.accountName }}
                        @if (transaction.destinationAccountName) {
                          -> {{ transaction.destinationAccountName }}
                        }
                        · {{ transaction.date | date:'MMM d, y' }}
                      </span>
                      <mat-chip-set>
                        @if (transaction.categoryName) {
                          <mat-chip>{{ transaction.categoryName }}</mat-chip>
                        }
                        @for (tag of transaction.tags; track tag) {
                          <mat-chip>{{ tag }}</mat-chip>
                        }
                        @if (transaction.attachmentUrl) {
                          <mat-chip (click)="previewAttachment.set(transaction)">Attachment</mat-chip>
                        }
                      </mat-chip-set>
                    </div>
                    <strong [class.credit]="transaction.type === 'INCOME'">
                      {{ transaction.type === 'INCOME' ? '+' : transaction.type === 'EXPENSE' ? '-' : '' }}{{ transaction.amount | currency:transaction.currency:'symbol':'1.0-0' }}
                    </strong>
                    <div class="row-actions">
                      <button mat-button type="button" (click)="openEdit(transaction)">Edit</button>
                      <button mat-button type="button" (click)="delete(transaction)">Delete</button>
                    </div>
                  </div>
                } @empty {
                  <p>No transactions match the current filters.</p>
                }
              </div>
            }
          </mat-card-content>
        </mat-card>

        <div class="pagination">
          <button mat-stroked-button type="button" (click)="previousPage()" [disabled]="page() === 0">Previous</button>
          <span>Page {{ page() + 1 }} of {{ transactionsQuery.data()?.totalPages || 1 }}</span>
          <button mat-stroked-button type="button" (click)="nextPage()" [disabled]="page() + 1 >= (transactionsQuery.data()?.totalPages || 1)">Next</button>
        </div>

        @if (previewAttachment(); as transaction) {
          <aside class="attachment-drawer">
            <button mat-button type="button" (click)="previewAttachment.set(null)">Close</button>
            <h2>Attachment</h2>
            <p>{{ transaction.description || transaction.id }}</p>
            <a mat-flat-button [href]="transaction.attachmentUrl" target="_blank" rel="noreferrer">Open receipt</a>
          </aside>
        }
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
        align-items: flex-start;
      }

      .filter-grid {
        display: grid;
        grid-template-columns: repeat(5, minmax(150px, 1fr));
        gap: 12px;
      }

      .bulk-toolbar {
        margin: 14px 0;
      }

      .bulk-toolbar mat-card-content {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: center;
      }

      .bulk-toolbar mat-form-field {
        width: 180px;
      }

      .transaction-row {
        grid-template-columns: auto auto minmax(220px, 1fr) minmax(120px, auto) auto;
      }

      .transaction-row mat-chip-set {
        display: block;
        margin-top: 8px;
      }

      .transaction-row .credit {
        color: #047857;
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

      .row-actions,
      .pagination {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
      }

      .pagination {
        align-items: center;
        margin-top: 14px;
      }

      .attachment-drawer {
        position: fixed;
        right: 0;
        top: 64px;
        bottom: 0;
        width: min(360px, 90vw);
        background: white;
        border-left: 1px solid #d8dee9;
        box-shadow: -8px 0 24px rgba(15, 23, 42, 0.12);
        padding: 20px;
        z-index: 20;
      }

      @media (max-width: 900px) {
        .filter-grid,
        .transaction-row {
          grid-template-columns: 1fr;
        }

        .row-actions {
          align-items: stretch;
          flex-direction: column;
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

  readonly search = signal('');
  readonly accountId = signal('');
  readonly categoryId = signal('');
  readonly type = signal<TransactionType | ''>('');
  readonly tag = signal('');
  readonly dateFrom = signal('');
  readonly dateTo = signal('');
  readonly amountMin = signal<number | null>(null);
  readonly amountMax = signal<number | null>(null);
  readonly page = signal(0);
  readonly selected = signal<Set<string>>(new Set());
  readonly selectedIds = computed(() => [...this.selected()]);
  readonly activeWorkspaceId = computed(() => this.workspaceService.activeWorkspace()?.id ?? null);
  readonly previewAttachment = signal<Transaction | null>(null);
  bulkCategoryId = '';
  bulkTag = '';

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
    size: 20
  }));

  readonly transactionsQuery = injectQuery(() => ({
    queryKey: ['transactions', this.activeWorkspaceId(), this.filters()],
    queryFn: () => this.transactionService.list(this.filters()),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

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
    this.dialog.open(TransactionFormDialogComponent, {
      data: { transaction, accounts: this.accountService.accounts(), categories: this.categoryService.categories() }
    }).afterClosed().subscribe((result) => {
      if (result) {
        this.transactionService.updateTransactionMutation.mutate({ transactionId: transaction.id, request: result });
      }
    });
  }

  delete(transaction: Transaction): void {
    this.transactionService.deleteTransactionMutation.mutate(transaction.id);
  }

  bulkUpdate(): void {
    this.transactionService.bulkUpdateMutation.mutate({
      transactionIds: this.selectedIds(),
      categoryId: this.bulkCategoryId || null,
      addTags: this.bulkTag.trim() ? [this.bulkTag.trim()] : []
    });
    this.selected.set(new Set());
  }

  bulkDelete(): void {
    this.transactionService.bulkDeleteMutation.mutate({ transactionIds: this.selectedIds() });
    this.selected.set(new Set());
  }

  exportSelected(): void {
    const rows = (this.transactionsQuery.data()?.items ?? []).filter((transaction) => this.selected().has(transaction.id));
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

  resetPage(): void {
    this.page.set(0);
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
}
