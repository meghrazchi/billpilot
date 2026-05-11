import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { Budget } from './budget.models';
import { BudgetEditorDialogComponent } from './budget-editor-dialog.component';
import { BudgetService } from './budget.service';

const months = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' }
];

@Component({
  selector: 'app-budget-page',
  imports: [
    CurrencyPipe,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule
  ],
  template: `
    <section class="page-shell">
      <div class="budget-layout">
        <header class="page-header budget-header">
          <div>
            <span class="section-label">Main ecosystem > Budgets</span>
            <h1 class="page-title">Budget Planning</h1>
            <p class="page-subtitle">Detailed comparison of planned and actual spending.</p>
          </div>
          <div class="actions-list">
            <mat-form-field appearance="outline">
              <mat-label>Month</mat-label>
              <mat-select [ngModel]="month()" (ngModelChange)="month.set($event)">
                @for (monthOption of months; track monthOption.value) {
                  <mat-option [value]="monthOption.value">{{ monthOption.label }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Year</mat-label>
              <input matInput type="number" [ngModel]="year()" (ngModelChange)="year.set($event)" />
            </mat-form-field>
            <button mat-stroked-button type="button" (click)="copyPreviousMonth()">Copy previous month</button>
            <button mat-flat-button type="button" (click)="openCreate()">Set budget</button>
          </div>
        </header>

        @if ((summaryQuery.data()?.overBudgetCount ?? 0) > 0) {
          <p class="error">{{ summaryQuery.data()?.overBudgetCount }} categories are over budget.</p>
        }

        <div class="summary-grid">
          <mat-card class="summary-card" appearance="outlined">
            <mat-card-content>
              <span>Planned</span>
              <strong>{{ summaryQuery.data()?.plannedAmount ?? 0 | currency:currencyCode():currencyDisplay():'1.0-0' }}</strong>
            </mat-card-content>
          </mat-card>
          <mat-card class="summary-card" appearance="outlined">
            <mat-card-content>
              <span>Spent</span>
              <strong>{{ summaryQuery.data()?.spentAmount ?? 0 | currency:currencyCode():currencyDisplay():'1.0-0' }}</strong>
            </mat-card-content>
          </mat-card>
          <mat-card class="summary-card" appearance="outlined">
            <mat-card-content>
              <span>Remaining</span>
              <strong>{{ summaryQuery.data()?.remainingAmount ?? 0 | currency:currencyCode():currencyDisplay():'1.0-0' }}</strong>
            </mat-card-content>
          </mat-card>
        </div>

        <div class="budget-grid">
          @for (budget of budgetsQuery.data() ?? []; track budget.id) {
            <mat-card class="budget-card" appearance="outlined" [class.over-budget]="budget.isOverBudget">
              <mat-card-header>
                <mat-card-title>
                  <span>{{ budget.categoryName }}</span>
                  @if (budget.isThresholdExceeded && !budget.isOverBudget) {
                    <span class="threshold-tag">Threshold reached</span>
                  }
                  @if (budget.isOverBudget) {
                    <span class="threshold-tag over">Over budget</span>
                  }
                </mat-card-title>
                <mat-card-subtitle>
                  {{ budget.spentAmount | currency:currencyCode():currencyDisplay():'1.0-0' }} of
                  {{ budget.plannedAmount | currency:currencyCode():currencyDisplay():'1.0-0' }}
                </mat-card-subtitle>
              </mat-card-header>
              <mat-card-content>
                <mat-progress-bar
                  mode="determinate"
                  [value]="progressValue(budget)"
                  [color]="budget.isOverBudget ? 'warn' : budget.isThresholdExceeded ? 'accent' : 'primary'"
                />
                <div class="budget-meta">
                  <span>{{ budget.percentUsed }}% used</span>
                  <strong>{{ budget.remainingAmount | currency:currencyCode():currencyDisplay():'1.0-0' }} remaining</strong>
                </div>
                <span class="threshold">Alert at {{ budget.alertThresholdPercent }}%</span>
              </mat-card-content>
              <mat-card-actions align="end">
                <button mat-button type="button" (click)="openEdit(budget)">Edit</button>
              </mat-card-actions>
            </mat-card>
          } @empty {
            <mat-card appearance="outlined">
              <mat-card-content>
                <p>No category budgets for this month yet.</p>
              </mat-card-content>
            </mat-card>
          }
        </div>

        <mat-card class="wide-panel" appearance="outlined">
          <mat-card-header>
            <mat-card-title>Monthly budget table</mat-card-title>
            <mat-card-subtitle>Actual spend is derived from expense transactions in the selected month</mat-card-subtitle>
          </mat-card-header>
          <mat-card-content>
            <div class="table-like">
              @for (budget of budgetsQuery.data() ?? []; track budget.id) {
                <div class="table-row budget-row">
                  <div>
                    <strong>{{ budget.categoryName }}</strong>
                    <span>
                      Threshold {{ budget.alertThresholdPercent }}%
                      @if (budget.isThresholdExceeded && !budget.isOverBudget) {
                        <em class="threshold-inline">Threshold reached</em>
                      }
                      @if (budget.isOverBudget) {
                        <em class="threshold-inline over">Over budget</em>
                      }
                    </span>
                  </div>
                  <span>{{ budget.plannedAmount | currency:currencyCode():currencyDisplay():'1.0-0' }} planned</span>
                  <span>{{ budget.spentAmount | currency:currencyCode():currencyDisplay():'1.0-0' }} actual</span>
                  <strong>{{ budget.remainingAmount | currency:currencyCode():currencyDisplay():'1.0-0' }}</strong>
                </div>
              }
            </div>
          </mat-card-content>
        </mat-card>
      </div>
    </section>
  `,
  styles: [
    `
      .budget-layout {
        width: min(1120px, 100%);
        margin: 0 auto;
      }

      .budget-header {
        align-items: flex-start;
      }

      .budget-header mat-form-field {
        width: 150px;
      }

      .summary-grid,
      .budget-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 14px;
        margin-bottom: 14px;
      }

      .summary-card mat-card-content {
        display: grid;
        gap: 12px;
        min-height: 120px;
      }

      .summary-grid span,
      .threshold,
      .budget-meta span,
      .budget-row span {
        color: #64748b;
      }

      .summary-grid strong {
        font-size: 1.8rem;
        font-weight: 800;
      }

      .budget-card.over-budget {
        border-color: #fca5a5;
      }

      .budget-card mat-card-title {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }

      .threshold-tag,
      .threshold-inline {
        display: inline-flex;
        align-items: center;
        border-radius: 999px;
        background: #fff7ed;
        color: #c2410c;
        font-size: 0.68rem;
        font-style: normal;
        font-weight: 900;
        letter-spacing: 0.02em;
        text-transform: uppercase;
      }

      .threshold-tag {
        padding: 4px 8px;
      }

      .threshold-inline {
        margin-left: 8px;
        padding: 3px 7px;
      }

      .threshold-tag.over,
      .threshold-inline.over {
        background: #fef2f2;
        color: #b91c1c;
      }

      .budget-meta {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        margin-top: 12px;
      }

      .threshold {
        display: block;
        font-size: 0.82rem;
        margin-top: 6px;
      }

      .budget-row {
        grid-template-columns: minmax(180px, 1fr) auto auto auto;
      }

      @media (max-width: 860px) {
        .actions-list {
          align-items: stretch;
          flex-direction: column;
        }

        .summary-grid,
        .budget-grid,
        .budget-row {
          grid-template-columns: 1fr;
        }
      }
    `
  ]
})
export class BudgetPageComponent {
  readonly budgetService = inject(BudgetService);
  readonly categoryService = inject(CategoryService);
  readonly accountService = inject(AccountService);
  private readonly dialog = inject(MatDialog);
  readonly months = months;
  readonly today = new Date();
  readonly month = signal(this.today.getMonth() + 1);
  readonly year = signal(this.today.getFullYear());

  readonly budgetsQuery = injectQuery(() => ({
    queryKey: ['budgets', this.month(), this.year()],
    queryFn: () => this.budgetService.list(this.month(), this.year()),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly summaryQuery = injectQuery(() => ({
    queryKey: ['budget-summary', this.month(), this.year()],
    queryFn: () => this.budgetService.summary(this.month(), this.year()),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly expenseCategories = computed(() => this.categoryService.expenseCategories().filter((category) => !category.isArchived));
  readonly currencyCode = computed(() => this.resolveCurrencyCode());
  readonly currencyDisplay = computed<'symbol' | 'code'>(() => this.hasMixedCurrencies() ? 'code' : 'symbol');

  openCreate(): void {
    this.dialog.open(BudgetEditorDialogComponent, {
      data: { categories: this.expenseCategories(), month: this.month(), year: this.year() }
    }).afterClosed().subscribe((result) => {
      if (result) {
        this.budgetService.createBudgetMutation.mutate(result);
      }
    });
  }

  openEdit(budget: Budget): void {
    this.dialog.open(BudgetEditorDialogComponent, {
      data: { budget, categories: this.expenseCategories(), month: this.month(), year: this.year() }
    }).afterClosed().subscribe((result) => {
      if (result) {
        this.budgetService.updateBudgetMutation.mutate({ budgetId: budget.id, request: result });
      }
    });
  }

  copyPreviousMonth(): void {
    const source = new Date(this.year(), this.month() - 2, 1);
    this.budgetService.copyTemplateMutation.mutate({
      sourceMonth: source.getMonth() + 1,
      sourceYear: source.getFullYear(),
      targetMonth: this.month(),
      targetYear: this.year(),
      overwrite: false
    });
  }

  progressValue(budget: Budget): number {
    return Math.min(budget.percentUsed, 100);
  }

  private resolveCurrencyCode(): string {
    const accounts = this.accountService.activeAccounts();
    if (accounts.length === 0) return 'USD';
    return accounts[0]?.currency ?? 'USD';
  }

  private hasMixedCurrencies(): boolean {
    const currencies = new Set(this.accountService.activeAccounts().map((account) => account.currency));
    return currencies.size > 1;
  }
}
