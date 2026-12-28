import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { Formatter, MoneyPipe, PercentagePipe } from '../shared/format';
import { chartColors, ChartComponent, ChartSeries } from '../shared/ui/chart.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { ReportFilters } from './report.models';
import { injectReport } from './report-queries';

@Component({
  selector: 'app-reports-overview',
  imports: [ChartComponent, MoneyPipe, PercentagePipe, QueryStateComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (insights.data(); as data) {
      <div class="stats">
        <div class="stat"><span>{{ 'Left over' | t }}</span><strong [class.bad]="data.overview.net < 0">{{ data.overview.net | money: currency() }}</strong></div>
        <div class="stat"><span>{{ 'Income' | t }}</span><strong>{{ data.overview.totalIncome | money: currency() }}</strong></div>
        <div class="stat"><span>{{ 'Spending' | t }}</span><strong>{{ data.overview.totalExpense | money: currency() }}</strong></div>
        @if (data.overview.totalIncome > 0) {
          <div class="stat"><span>{{ 'Savings rate' | t }}</span><strong>{{ data.overview.savingsRatePercent | percentage }}</strong></div>
        }
      </div>
    } @else {
      <div class="card"><app-query-state [query]="insights" /></div>
    }
    <section class="card">
      <div class="card-head"><h2>{{ 'Income and spending by month' | t }}</h2></div>
      @if (monthly.isSuccess()) {
        <app-chart [name]="'Income and spending by month' | t" [labels]="labels()" [series]="series()" [currency]="currency()" [height]="300" />
      } @else {
        <app-query-state [query]="monthly" />
      }
    </section>
  `,
  styles: `:host { display: grid; gap: 24px; min-width: 0; }`
})
export class ReportsOverviewComponent {
  private readonly formatter = inject(Formatter);
  private readonly i18n = inject(I18nService);
  readonly filters = input.required<ReportFilters>();
  readonly currency = input.required<string>();
  readonly insights = injectReport('insights', this.filters);
  readonly monthly = injectReport('incomeExpense', this.filters);

  private readonly rows = computed(() =>
    [...(this.monthly.data() ?? [])].sort((a, b) => a.month.localeCompare(b.month))
  );
  readonly labels = computed(() => this.rows().map((row) => this.formatter.date(row.month, 'month')));
  readonly series = computed<ChartSeries[]>(() => [
    { label: this.i18n.t('Income'), data: this.rows().map((row) => Number(row.income)), color: chartColors.income },
    { label: this.i18n.t('Spending'), data: this.rows().map((row) => Number(row.expenses)), color: chartColors.expense }
  ]);
}
