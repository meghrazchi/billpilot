import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { CategoryService } from '../categories/category.service';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { DayPipe, MoneyPipe, PercentagePipe } from '../shared/format';
import { chartColors, ChartComponent, ChartSeries } from '../shared/ui/chart.component';
import { EmptyStateComponent } from '../shared/ui/empty-state.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { TransactionAmountComponent } from '../transactions/transaction-amount.component';
import { TransactionType } from '../transactions/transaction.models';
import { ReportFilters } from './report.models';
import { injectReport } from './report-queries';

const shownCategories = 8;

@Component({
  selector: 'app-reports-spending',
  imports: [
    ChartComponent, DayPipe, EmptyStateComponent, MoneyPipe, PercentagePipe, QueryStateComponent,
    TransactionAmountComponent, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <div class="card-head"><h2>{{ 'Spending by category' | t }}</h2></div>
      @if (!spending.isSuccess()) {
        <app-query-state [query]="spending" />
      } @else if (bars().length) {
        <app-chart
          [horizontal]="true"
          [name]="'Spending by category' | t"
          [labels]="labels()"
          [series]="series()"
          [currency]="currency()"
          [height]="60 + bars().length * 36"
        />
      } @else {
        <app-empty-state [heading]="'No spending in this period' | t" />
      }
    </section>

    @if (insights.data(); as data) {
      <div class="halves">
        <section class="card flush">
          <div class="card-head"><h2>{{ 'Where most was spent' | t }}</h2></div>
          <ul class="rows">
            @for (row of data.topMerchants.slice(0, 6); track row.merchant) {
              <li class="row">
                <div class="row-main">
                  <span class="row-title">{{ row.merchant }}</span>
                  <span class="row-meta">{{ '{percent} of spending' | t: { percent: (row.percentOfExpense | percentage) } }}</span>
                </div>
                <span class="amount">{{ row.amount | money: currency() }}</span>
              </li>
            } @empty {
              <li><app-empty-state [heading]="'No spending in this period' | t" /></li>
            }
          </ul>
        </section>
        <section class="card flush">
          <div class="card-head"><h2>{{ 'Largest transactions' | t }}</h2></div>
          <ul class="rows">
            @for (row of data.largeTransactions.slice(0, 6); track row.id) {
              <li class="row">
                <div class="row-main">
                  <span class="row-title">{{ row.description || row.accountName }}</span>
                  <span class="row-meta">{{ row.date | day }} · {{ row.accountName }}</span>
                </div>
                <app-transaction-amount [type]="asType(row.type)" [amount]="row.amount" [currency]="row.currency" />
              </li>
            } @empty {
              <li><app-empty-state [heading]="'No transactions in this period' | t" /></li>
            }
          </ul>
        </section>
      </div>
      <div class="stats">
        <div class="stat">
          <span>{{ 'Recurring spending' | t }}</span>
          <strong>{{ data.recurringVsOneTime.recurringExpense | money: currency() }}</strong>
          <small>{{ '{percent} of spending' | t: { percent: (data.recurringVsOneTime.recurringPercent | percentage) } }}</small>
        </div>
        <div class="stat">
          <span>{{ 'With a receipt' | t }}</span>
          <strong>{{ data.attachmentCoverage.coveragePercent | percentage }}</strong>
          <small>{{ '{count} of {total} transactions' | t: { count: data.attachmentCoverage.attachedCount, total: data.attachmentCoverage.transactionCount } }}</small>
        </div>
      </div>
    }
  `,
  styles: `:host { display: grid; gap: 24px; min-width: 0; }`
})
export class ReportsSpendingComponent {
  private readonly categories = inject(CategoryService);
  private readonly i18n = inject(I18nService);
  readonly filters = input.required<ReportFilters>();
  readonly currency = input.required<string>();
  readonly spending = injectReport('spendingByCategory', this.filters);
  readonly insights = injectReport('insights', this.filters);

  /** The largest categories, with the rest added up so that nothing is left out. */
  readonly bars = computed(() => {
    const rows = [...(this.spending.data() ?? [])]
      .sort((a, b) => b.amount - a.amount)
      .map((row) => ({ label: this.categories.labelOf(row.categoryId, row.categoryName), amount: Number(row.amount) }));
    if (rows.length <= shownCategories) return rows;
    const rest = rows.slice(shownCategories - 1).reduce((sum, row) => sum + row.amount, 0);
    return [...rows.slice(0, shownCategories - 1), { label: this.i18n.t('Other'), amount: rest }];
  });
  readonly labels = computed(() => this.bars().map((bar) => bar.label));
  readonly series = computed<ChartSeries[]>(() => [
    { label: this.i18n.t('Spending'), data: this.bars().map((bar) => bar.amount), color: chartColors.expense }
  ]);

  asType(type: string): TransactionType {
    return type as TransactionType;
  }
}
