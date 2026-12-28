import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterLink } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { DialogsService } from '../shared/dialogs.service';
import { DayPipe, MoneyPipe } from '../shared/format';
import { NotifyService } from '../shared/notify.service';
import { EmptyStateComponent } from '../shared/ui/empty-state.component';
import { IconTileComponent } from '../shared/ui/icon-tile.component';
import { PageHeaderComponent } from '../shared/ui/page-header.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { toIsoDate } from '../shared/utils/date.utils';
import { WorkspaceService } from '../workspaces/workspace.service';
import { BudgetEditorDialogComponent } from './budget-editor-dialog.component';
import { Budget } from './budget.models';
import { BudgetService } from './budget.service';

@Component({
  selector: 'app-budget-page',
  imports: [
    DayPipe, EmptyStateComponent, IconTileComponent, MatButtonModule, MatIconModule, MatMenuModule, MoneyPipe,
    PageHeaderComponent, QueryStateComponent, RouterLink, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header [heading]="'Budgets' | t">
        <div class="month">
          <button mat-icon-button type="button" (click)="step(-1)" [attr.aria-label]="'Previous month' | t">
            <mat-icon fontSet="material-icons-outlined">chevron_left</mat-icon>
          </button>
          <span aria-live="polite">{{ firstDay() | day: 'monthYear' }}</span>
          <button mat-icon-button type="button" (click)="step(1)" [attr.aria-label]="'Next month' | t">
            <mat-icon fontSet="material-icons-outlined">chevron_right</mat-icon>
          </button>
        </div>
        @if (workspace.canEdit() && query.data()?.budgets?.length && available().length) {
          <button mat-stroked-button type="button" (click)="edit()">{{ 'Add budget' | t }}</button>
        }
      </app-page-header>

      @if (query.data(); as summary) {
        @if (summary.budgets.length) {
          <div class="stats">
            <div class="stat">
              <span>{{ (summary.remainingAmount < 0 ? 'Over budget' : 'Left') | t }}</span>
              <strong [class.bad]="summary.remainingAmount < 0">{{ abs(summary.remainingAmount) | money: currency() }}</strong>
            </div>
            <div class="stat">
              <span>{{ 'Planned' | t }}</span>
              <strong>{{ summary.plannedAmount | money: currency() }}</strong>
            </div>
            <div class="stat">
              <span>{{ 'Spent' | t }}</span>
              <strong>{{ summary.spentAmount | money: currency() }}</strong>
            </div>
          </div>
        }

        <section class="card flush">
          <ul class="rows">
            @for (budget of sorted(); track budget.id) {
              <li class="row">
                <app-icon-tile [icon]="categories.find(budget.categoryId)?.icon ?? 'sell'" [color]="categories.find(budget.categoryId)?.color" />
                <div class="budget">
                  <div class="line">
                    <a class="row-title truncate" routerLink="/transactions" [queryParams]="{ categoryId: budget.categoryId, from: firstDay(), to: lastDay() }">
                      {{ categories.labelOf(budget.categoryId, budget.categoryName) }}
                    </a>
                    <span class="amount" [class.bad]="budget.isOverBudget">
                      {{ (budget.isOverBudget ? '{amount} over' : '{amount} left') | t: { amount: (abs(budget.remainingAmount) | money: currency()) } }}
                    </span>
                  </div>
                  <div class="meter" [class.warn]="budget.isThresholdExceeded && !budget.isOverBudget" [class.bad]="budget.isOverBudget">
                    <i [style.width.%]="min(budget.percentUsed, 100)"></i>
                  </div>
                  <span class="row-meta">
                    {{ '{spent} of {planned}' | t: { spent: (budget.spentAmount | money: currency()), planned: (budget.plannedAmount | money: currency()) } }}
                  </span>
                </div>
                @if (workspace.canEdit()) {
                  <button mat-icon-button type="button" [matMenuTriggerFor]="menu" [attr.aria-label]="'Actions for {name}' | t: { name: budget.categoryName }">
                    <mat-icon fontSet="material-icons-outlined">more_vert</mat-icon>
                  </button>
                  <mat-menu #menu="matMenu">
                    <button mat-menu-item type="button" (click)="edit(budget)">{{ 'Edit' | t }}</button>
                    <button mat-menu-item type="button" (click)="remove(budget)">{{ 'Delete' | t }}</button>
                  </mat-menu>
                }
              </li>
            } @empty {
              <li>
                <app-empty-state icon="donut_large" [heading]="'No budgets this month' | t" [text]="'Set a limit for a category and see how much is left.' | t">
                  @if (workspace.canEdit()) {
                    <button mat-flat-button type="button" (click)="edit()">{{ 'Add budget' | t }}</button>
                    <button mat-stroked-button type="button" (click)="copyLastMonth()">{{ 'Copy last month' | t }}</button>
                  }
                </app-empty-state>
              </li>
            }
          </ul>
        </section>
      } @else {
        <div class="card"><app-query-state [query]="query" /></div>
      }
    </div>
  `,
  styles: `
    .month { display: flex; align-items: center; }
    .month span { min-width: 130px; font-weight: 500; text-align: center; }
    .budget { display: grid; grid-template-columns: minmax(0, 1fr); flex: 1; gap: 6px; min-width: 0; padding: 6px 0; }
    .line { display: flex; justify-content: space-between; gap: 12px; }
  `
})
export class BudgetPageComponent {
  private readonly budgets = inject(BudgetService);
  private readonly dialogs = inject(DialogsService);
  private readonly notify = inject(NotifyService);
  private readonly i18n = inject(I18nService);
  readonly categories = inject(CategoryService);
  readonly workspace = inject(WorkspaceService);
  readonly currency = inject(AccountService).mainCurrency;
  readonly abs = Math.abs;
  readonly min = Math.min;

  private readonly start = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  private readonly month = computed(() => this.start().getMonth() + 1);
  private readonly year = computed(() => this.start().getFullYear());
  readonly firstDay = computed(() => toIsoDate(this.start()));
  readonly lastDay = computed(() => toIsoDate(new Date(this.year(), this.month(), 0)));

  readonly query = injectQuery(() => ({
    queryKey: ['budget-summary', this.workspace.apiWorkspaceId(), this.year(), this.month()],
    queryFn: () => this.budgets.summary(this.month(), this.year()),
    enabled: !!this.workspace.apiWorkspaceId()
  }));
  /** The ones that need attention come first. */
  readonly sorted = computed(() =>
    [...(this.query.data()?.budgets ?? [])].sort((a, b) => b.percentUsed - a.percentUsed)
  );
  readonly available = computed(() => {
    const used = new Set(this.query.data()?.budgets.map((budget) => budget.categoryId));
    return this.categories.selectableExpenseCategories().filter((category) => !used.has(category.id));
  });

  step(months: number): void {
    this.start.update((start) => new Date(start.getFullYear(), start.getMonth() + months, 1));
  }

  async edit(budget?: Budget): Promise<void> {
    const data = { budget, categories: this.available(), month: this.month(), year: this.year() };
    if (await this.dialogs.open(BudgetEditorDialogComponent, data)) this.notify.show('Budget saved');
  }

  async remove(budget: Budget): Promise<void> {
    const name = this.categories.labelOf(budget.categoryId, budget.categoryName);
    const confirmed = await this.dialogs.confirm({
      title: this.i18n.t('Delete “{name}”?', { name }),
      message: this.i18n.t('Only the limit for this month is removed. Transactions stay.'),
      action: this.i18n.t('Delete')
    });
    if (confirmed) {
      await this.notify.run(() => this.budgets.deleteBudgetMutation.mutateAsync(budget.id), 'Budget deleted');
    }
  }

  async copyLastMonth(): Promise<void> {
    const source = new Date(this.year(), this.month() - 2, 1);
    try {
      const budgets = await this.budgets.copyTemplateMutation.mutateAsync({
        sourceMonth: source.getMonth() + 1,
        sourceYear: source.getFullYear(),
        targetMonth: this.month(),
        targetYear: this.year(),
        overwrite: false
      });
      this.notify.show(budgets.length ? 'Budgets copied' : 'Last month has no budgets to copy');
    } catch (error) {
      this.notify.failed(error);
    }
  }
}
