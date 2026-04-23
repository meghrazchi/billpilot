import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { AccountService } from '../accounts/account.service';
import { WorkspaceService } from '../workspaces/workspace.service';
import { Category, CategoryType } from './category.models';
import { CategoryFormDialogComponent, CategoryFormDialogResult } from './category-form-dialog.component';
import { CategoryService } from './category.service';

@Component({
  selector: 'app-category-settings',
  imports: [
    CurrencyPipe,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule
  ],
  template: `
    <section class="page-shell">
      <div class="categories-layout">
        <header class="categories-header">
          <div>
            <span class="section-label">Dashboard > Categories</span>
            <h1 class="page-title">Categories</h1>
            <p class="page-subtitle">Manage your budgeting segments for precise financial tracking.</p>
          </div>
          <button mat-flat-button type="button" class="primary-action" (click)="openCreate()">
            <mat-icon aria-hidden="true">add</mat-icon>
            Create category
          </button>
        </header>

        <div class="toolbar-row">
          <mat-form-field appearance="outline" class="search-field">
            <mat-icon matPrefix aria-hidden="true">search</mat-icon>
            <mat-label>Search categories</mat-label>
            <input matInput placeholder="Search categories..." [ngModel]="search()" (ngModelChange)="search.set($event)" />
          </mat-form-field>
        </div>

        <div class="categories-grid">
          <section class="category-column income-column">
            <div class="column-header">
              <span class="column-accent income"></span>
              <h2>Income</h2>
              <span class="count-chip income">{{ filteredIncome().length }} categories</span>
            </div>
            <div class="column-list">
              @for (category of filteredIncome(); track category.id) {
                <mat-card appearance="outlined" class="category-card">
                  <mat-card-content>
                    <div class="card-head">
                      <span class="icon-tile" [style.background]="iconBg(category)" [style.color]="iconFg(category)">
                        <mat-icon aria-hidden="true">{{ displayIcon(category) }}</mat-icon>
                      </span>
                      <div class="head-text">
                        <strong>{{ category.name }}</strong>
                        <span>{{ category.description || defaultDescription(category) }}</span>
                      </div>
                      <button mat-icon-button type="button" (click)="openEdit(category)" aria-label="Edit category">
                        <mat-icon aria-hidden="true">edit</mat-icon>
                      </button>
                    </div>

                    <div class="card-foot">
                      <span class="foot-label">Monthly average</span>
                      <strong class="foot-value positive">{{ insight(category.id)?.monthlyAverage ?? 0 | currency:insightsCurrency():'symbol':'1.0-0' }}</strong>
                    </div>
                  </mat-card-content>
                </mat-card>
              } @empty {
                <mat-card appearance="outlined">
                  <mat-card-content class="empty">No income categories found.</mat-card-content>
                </mat-card>
              }
            </div>
          </section>

          <section class="category-column expense-column">
            <div class="column-header">
              <span class="column-accent expense"></span>
              <h2>Expenses</h2>
              <span class="count-chip expense">{{ filteredExpenses().length }} categories</span>
            </div>
            <div class="expense-grid">
              @for (category of filteredExpenses(); track category.id) {
                <mat-card appearance="outlined" class="category-card expense-card" [class.wide]="hasBudget(category.id)">
                  <mat-card-content>
                    <div class="card-head">
                      <span class="icon-tile" [style.background]="iconBg(category)" [style.color]="iconFg(category)">
                        <mat-icon aria-hidden="true">{{ displayIcon(category) }}</mat-icon>
                      </span>
                      <div class="head-text">
                        <strong>{{ category.name }}</strong>
                        <span>{{ category.description || defaultDescription(category) }}</span>
                      </div>
                      <button mat-icon-button type="button" (click)="openEdit(category)" aria-label="Edit category">
                        <mat-icon aria-hidden="true">edit</mat-icon>
                      </button>
                    </div>

                    @if (hasBudget(category.id)) {
                      <div class="budget-row">
                        <span class="budget-label">Monthly Budget Limit</span>
                        <span class="budget-value">
                          {{ insight(category.id)?.monthTotal ?? 0 | currency:insightsCurrency():'symbol':'1.0-0' }}
                          /
                          {{ insight(category.id)?.budgetPlanned ?? 0 | currency:insightsCurrency():'symbol':'1.0-0' }}
                        </span>
                      </div>
                      <mat-progress-bar
                        mode="determinate"
                        [value]="budgetPercent(category.id)"
                        [class.over]="budgetIsOverThreshold(category.id)"
                      ></mat-progress-bar>
                    } @else {
                      <div class="card-foot">
                        <span class="foot-label">Monthly average</span>
                        <strong class="foot-value negative">
                          {{ insight(category.id)?.monthlyAverage ?? 0 | currency:insightsCurrency():'symbol':'1.0-0' }}
                        </strong>
                      </div>
                    }
                  </mat-card-content>
                </mat-card>
              } @empty {
                <mat-card appearance="outlined">
                  <mat-card-content class="empty">No expense categories found.</mat-card-content>
                </mat-card>
              }
            </div>
          </section>
        </div>

        <section class="recommendation">
          <div>
            <h3>Optimize your spending</h3>
            <p>Category insights are ready. Recommendations will appear here as more historical data is collected.</p>
          </div>
          <button mat-stroked-button type="button">View Recommendations</button>
        </section>
      </div>
    </section>
  `,
  styles: [
    `
      .categories-layout {
        width: min(1120px, 100%);
        margin: 0 auto;
      }

      .categories-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
        margin-bottom: 18px;
      }

      .primary-action {
        --mdc-filled-button-container-color: #003366;
        --mdc-filled-button-label-text-color: #ffffff;
      }

      .primary-action mat-icon {
        margin-right: 6px;
      }

      .toolbar-row {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-bottom: 14px;
      }

      .search-field {
        width: min(460px, 100%);
      }

      .categories-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        grid-template-areas: 'income expenses';
        gap: 18px;
        align-items: start;
      }

      .category-column {
        display: grid;
        gap: 12px;
      }

      .income-column {
        grid-area: income;
      }

      .expense-column {
        grid-area: expenses;
      }

      .column-header {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 6px 2px;
      }

      .column-accent {
        width: 4px;
        height: 22px;
        border-radius: 999px;
      }

      .column-accent.income {
        background: #22c55e;
      }

      .column-accent.expense {
        background: #ef4444;
      }

      .column-header h2 {
        margin: 0;
        font-size: 16px;
        font-weight: 900;
        color: #0f172a;
      }

      .count-chip {
        margin-left: auto;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.02em;
      }

      .count-chip.income {
        background: rgba(34,197,94,0.14);
        color: #15803d;
      }

      .count-chip.expense {
        background: rgba(239,68,68,0.14);
        color: #b91c1c;
      }

      .column-list {
        display: grid;
        gap: 12px;
      }

      .expense-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }

      .expense-card.wide {
        grid-column: 1 / -1;
      }

      .category-card mat-card-content {
        display: grid;
        gap: 14px;
      }

      .card-head {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        gap: 12px;
        align-items: center;
      }

      .icon-tile {
        width: 44px;
        height: 44px;
        border-radius: 14px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }

      .icon-tile mat-icon {
        font-size: 22px;
        width: 22px;
        height: 22px;
      }

      .head-text {
        display: grid;
        gap: 2px;
        min-width: 0;
      }

      .head-text strong {
        font-size: 13px;
        font-weight: 900;
        color: #0f172a;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .head-text span {
        font-size: 12px;
        color: #64748b;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .card-foot {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
        padding-top: 6px;
        border-top: 1px solid rgba(226,232,240,0.9);
      }

      .foot-label {
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: #94a3b8;
      }

      .foot-value {
        font-size: 13px;
        font-weight: 900;
      }

      .foot-value.positive {
        color: #16a34a;
      }

      .foot-value.negative {
        color: #ef4444;
      }

      .budget-row {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        color: #475569;
        font-size: 11px;
        font-weight: 700;
      }

      mat-progress-bar {
        height: 8px;
        border-radius: 999px;
        overflow: hidden;
      }

      mat-progress-bar.over {
        --mdc-linear-progress-active-indicator-color: #ef4444;
      }

      .recommendation {
        margin-top: 18px;
        background: #003366;
        color: #ffffff;
        border-radius: 14px;
        padding: 18px 18px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
      }

      .recommendation h3 {
        margin: 0;
        font-size: 16px;
        font-weight: 900;
      }

      .recommendation p {
        margin: 6px 0 0;
        color: rgba(255,255,255,0.75);
        max-width: 60ch;
      }

      .recommendation .mat-mdc-outlined-button {
        --mdc-outlined-button-outline-color: rgba(255,255,255,0.45);
        --mdc-outlined-button-label-text-color: #ffffff;
        --mdc-outlined-button-hover-label-text-color: #ffffff;
      }

      .empty {
        color: #94a3b8;
        text-align: center;
        padding: 18px 12px;
        font-weight: 700;
      }

      @media (max-width: 860px) {
        .categories-header {
          flex-direction: column;
          align-items: stretch;
        }

        .categories-grid {
          grid-template-columns: 1fr;
        }

        .expense-grid {
          grid-template-columns: 1fr;
        }

        .recommendation {
          flex-direction: column;
          align-items: stretch;
        }
      }
    `
  ]
})
export class CategorySettingsComponent {
  readonly categoryService = inject(CategoryService);
  readonly accountService = inject(AccountService);
  private readonly workspaceService = inject(WorkspaceService);
  private readonly dialog = inject(MatDialog);
  readonly activeWorkspaceId = computed(() => this.workspaceService.activeWorkspace()?.id ?? null);
  readonly search = signal('');
  readonly month = signal(this.currentMonth());

  readonly insightsQuery = injectQuery(() => ({
    queryKey: ['category-insights', this.activeWorkspaceId() ?? 'none', this.month()],
    queryFn: () => this.categoryService.getInsights(this.month(), 6),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly activeCategories = computed(() => this.categoryService.categories().filter((category) => !category.isArchived));
  readonly filteredIncome = computed(() =>
    this.filterBySearch(this.activeCategories().filter((category) => category.type === 'INCOME'))
  );
  readonly filteredExpenses = computed(() =>
    this.filterBySearch(this.activeCategories().filter((category) => category.type === 'EXPENSE'))
  );

  openCreate(): void {
    this.dialog.open(CategoryFormDialogComponent, { data: {} }).afterClosed().subscribe((result?: CategoryFormDialogResult) => {
      if (result) {
        this.categoryService.createCategoryMutation.mutate(result as never);
      }
    });
  }

  openEdit(category: Category): void {
    this.dialog.open(CategoryFormDialogComponent, { data: { category } }).afterClosed().subscribe((result?: CategoryFormDialogResult) => {
      if (result) {
        this.categoryService.updateCategoryMutation.mutate({ categoryId: category.id, request: result as never });
      }
    });
  }

  archive(category: Category): void {
    this.categoryService.archiveCategoryMutation.mutate(category.id);
  }

  insightsCurrency(): string {
    return this.insightsQuery.data()?.currency ?? this.displayCurrency();
  }

  insight(categoryId: string) {
    const items = this.insightsQuery.data()?.items ?? [];
    return items.find((item) => item.categoryId === categoryId) ?? null;
  }

  hasBudget(categoryId: string): boolean {
    const item = this.insight(categoryId);
    return Boolean(item && item.budgetPlanned != null && Number(item.budgetPlanned) > 0);
  }

  budgetPercent(categoryId: string): number {
    const item = this.insight(categoryId);
    if (!item) return 0;
    const planned = Number(item.budgetPlanned ?? 0);
    const spent = Number(item.monthTotal ?? 0);
    if (!planned || planned <= 0) return 0;
    return Math.max(0, Math.min(100, (spent / planned) * 100));
  }

  budgetIsOverThreshold(categoryId: string): boolean {
    const item = this.insight(categoryId);
    if (!item) return false;
    const planned = Number(item.budgetPlanned ?? 0);
    const spent = Number(item.monthTotal ?? 0);
    const threshold = Number(item.alertThresholdPercent ?? 100);
    if (!planned || planned <= 0) return false;
    return (spent / planned) * 100 >= threshold;
  }

  displayCurrency(): string {
    const active = this.accountService.activeAccounts();
    const currencies = new Set(active.map((account) => account.currency));
    return currencies.size === 1 ? (active[0]?.currency ?? 'USD') : (active[0]?.currency ?? 'USD');
  }

  displayIcon(category: Category): string {
    return category.isDefault ? (category.icon || 'account_balance_wallet') : 'account_balance_wallet';
  }

  iconBg(category: Category): string {
    const base = category.color ?? '#003366';
    return `${base}1f`;
  }

  iconFg(category: Category): string {
    return category.color ?? '#003366';
  }

  defaultDescription(category: Category): string {
    if (!category.isDefault) return 'Custom category';
    const name = category.name.toLowerCase();
    if (name.includes('salary')) return 'Primary employment income';
    if (name.includes('freelance')) return 'Side projects and consultations';
    if (name.includes('investment')) return 'Stocks, dividends, and interest';
    if (name.includes('rent') || name.includes('utilit')) return 'Housing, electricity, water, internet';
    if (name.includes('grocery')) return 'Daily food and supplies';
    if (name.includes('transport')) return 'Fuel, maintenance, public';
    if (name.includes('health')) return 'Insurance, meds, gym';
    if (name.includes('entertain')) return 'Movies, hobbies, events';
    return 'Default category';
  }

  private filterBySearch(categories: Category[]): Category[] {
    const query = this.search().trim().toLowerCase();
    if (!query) return categories;
    return categories.filter((category) => category.name.toLowerCase().includes(query));
  }

  private currentMonth(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  }
}
