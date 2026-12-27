import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { DayPipe, MoneyPipe } from '../shared/format';
import { ChartComponent, ChartSeries } from '../shared/ui/chart.component';
import { EmptyStateComponent } from '../shared/ui/empty-state.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { ReportFilters } from './report.models';
import { injectReport } from './report-queries';

@Component({
  selector: 'app-reports-invoices',
  imports: [ChartComponent, DayPipe, EmptyStateComponent, MoneyPipe, QueryStateComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (unpaid.data(); as invoices) {
      @if (invoices.length) {
        <div class="stats">
          <div class="stat"><span>{{ 'Unpaid' | t }}</span><strong>{{ total() | money: currency() }}</strong></div>
          <div class="stat">
            <span>{{ 'Overdue' | t }}</span>
            <strong [class.bad]="overdue() > 0">{{ overdue() | money: currency() }}</strong>
          </div>
        </div>
      }
      <div [class.halves]="overdue() > 0">
        <section class="card flush">
          <div class="card-head"><h2>{{ 'Unpaid invoices' | t }}</h2></div>
          <ul class="rows">
            @for (invoice of invoices; track invoice.invoiceId) {
              <li class="row">
                <div class="row-main">
                  <span class="row-title">{{ invoice.customerName }}</span>
                  <span class="row-meta">{{ 'Due {date}' | t: { date: (invoice.dueDate | day) } }}</span>
                </div>
                @if (invoice.status === 'OVERDUE') {
                  <span class="badge bad">{{ 'Overdue' | t }}</span>
                } @else if (invoice.status === 'PARTIALLY_PAID') {
                  <span class="badge warn">{{ 'Partly paid' | t }}</span>
                }
                <span class="amount">{{ invoice.amount | money: currency() }}</span>
              </li>
            } @empty {
              <li><app-empty-state icon="task_alt" [heading]="'No unpaid invoices' | t" [text]="'Invoices created by recurring entries appear here until they are paid.' | t" /></li>
            }
          </ul>
        </section>
        @if (overdue() > 0) {
          <section class="card">
            <div class="card-head"><h2>{{ 'Overdue by days' | t }}</h2></div>
            <app-chart [name]="'Overdue by days' | t" [labels]="buckets()" [series]="aging()" [currency]="currency()" />
          </section>
        }
      </div>
    } @else {
      <div class="card"><app-query-state [query]="unpaid" /></div>
    }
    @if (customers.data()?.length) {
      <section class="card flush">
        <div class="card-head"><h2>{{ 'Top customers' | t }}</h2></div>
        <ul class="rows">
          @for (customer of customers.data(); track customer.customerId) {
            <li class="row">
              <div class="row-main">
                <span class="row-title">{{ customer.customerName }}</span>
                <span class="row-meta">{{ '{amount} paid' | t: { amount: (customer.paidAmount | money: currency()) } }}</span>
              </div>
              <span class="amount">{{ customer.revenue | money: currency() }}</span>
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: `:host { display: grid; gap: 24px; min-width: 0; }`
})
export class ReportsInvoicesComponent {
  private readonly i18n = inject(I18nService);
  readonly filters = input.required<ReportFilters>();
  readonly currency = input.required<string>();
  readonly unpaid = injectReport('unpaidInvoices', this.filters);
  readonly customers = injectReport('topCustomers', this.filters);
  readonly insights = injectReport('insights', this.filters);

  readonly total = computed(() => (this.unpaid.data() ?? []).reduce((sum, invoice) => sum + Number(invoice.amount), 0));
  readonly overdue = computed(() => Number(this.insights.data()?.invoiceAging.overdueTotal ?? 0));
  readonly buckets = computed(() => (this.insights.data()?.invoiceAging.buckets ?? []).map((bucket) => bucket.bucket));
  readonly aging = computed<ChartSeries[]>(() => [
    {
      label: this.i18n.t('Overdue'),
      data: (this.insights.data()?.invoiceAging.buckets ?? []).map((bucket) => Number(bucket.amount))
    }
  ]);
}
