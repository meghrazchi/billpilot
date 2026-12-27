import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { AccountService } from '../accounts/account.service';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { Formatter, MoneyPipe } from '../shared/format';
import { ChartComponent, ChartSeries } from '../shared/ui/chart.component';
import { EmptyStateComponent } from '../shared/ui/empty-state.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { ReportFilters } from './report.models';
import { injectReport } from './report-queries';

@Component({
  selector: 'app-reports-cash-flow',
  imports: [ChartComponent, EmptyStateComponent, MoneyPipe, QueryStateComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (insights.data(); as data) {
      <div class="stats">
        <div class="stat">
          <span>{{ 'Current balance' | t }}</span>
          <strong>{{ balance() | money: currency() }}</strong>
        </div>
        <div class="stat">
          <span>{{ 'Average spending per month' | t }}</span>
          <strong>{{ data.burnRate.monthlyBurnRate | money: currency() }}</strong>
        </div>
        @if (monthsLeft(); as months) {
          <div class="stat">
            <span>{{ 'Balance lasts for' | t }}</span>
            <strong>{{ '{count} months' | t: { count: months } }}</strong>
            <small>{{ 'At this spending, without new income' | t }}</small>
          </div>
        }
      </div>
    }
    <section class="card">
      <div class="card-head">
        <div>
          <h2>{{ 'Income minus spending, added up' | t }}</h2>
          <p class="muted">{{ 'Above zero means more came in than went out since the start of the period.' | t }}</p>
        </div>
      </div>
      @if (!flow.isSuccess()) {
        <app-query-state [query]="flow" />
      } @else if (points().length) {
        <app-chart type="line" [name]="'Income minus spending, added up' | t" [labels]="labels()" [series]="series()" [currency]="currency()" [height]="300" />
      } @else {
        <app-empty-state [heading]="'No transactions in this period' | t" />
      }
    </section>
    @if (insights.data()?.transferVolume?.length) {
      <section class="card flush">
        <div class="card-head"><h2>{{ 'Transfers between accounts' | t }}</h2></div>
        <ul class="rows">
          @for (row of insights.data()?.transferVolume; track row.sourceAccount + row.destinationAccount) {
            <li class="row">
              <span class="row-main"><span class="row-title">{{ row.sourceAccount }} → {{ row.destinationAccount }}</span></span>
              <span class="amount">{{ row.amount | money: currency() }}</span>
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: `:host { display: grid; gap: 24px; min-width: 0; }`
})
export class ReportsCashFlowComponent {
  private readonly formatter = inject(Formatter);
  private readonly i18n = inject(I18nService);
  private readonly accounts = inject(AccountService);
  readonly filters = input.required<ReportFilters>();
  readonly currency = input.required<string>();
  readonly flow = injectReport('cashFlow', this.filters);
  readonly insights = injectReport('insights', this.filters);

  /** Taken from the accounts, because the report adds up every currency. */
  readonly balance = computed(() => {
    const accountId = this.filters().accountId;
    return this.accounts
      .activeAccounts()
      .filter((item) => (accountId ? item.id === accountId : item.currency === this.currency()))
      .reduce((sum, item) => sum + Number(item.currentBalance), 0);
  });
  readonly monthsLeft = computed(() => {
    const spending = Number(this.insights.data()?.burnRate.monthlyBurnRate ?? 0);
    return spending > 0 && this.balance() > 0 ? Math.floor(this.balance() / spending) : 0;
  });

  readonly points = computed(() => {
    let total = 0;
    return [...(this.flow.data() ?? [])]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((point) => ({ date: point.date, total: (total += Number(point.net)) }));
  });
  readonly labels = computed(() => this.points().map((point) => this.formatter.date(point.date, 'day')));
  readonly series = computed<ChartSeries[]>(() => [
    { label: this.i18n.t('Total so far'), data: this.points().map((point) => point.total) }
  ]);
}
