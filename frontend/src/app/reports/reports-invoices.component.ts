import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { DayPipe, MoneyPipe } from '../shared/format';
import { ChartComponent, ChartSeries } from '../shared/ui/chart.component';
import { EmptyStateComponent } from '../shared/ui/empty-state.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { parseDate } from '../shared/utils/date.utils';
import { ReportFilters } from './report.models';
import { injectReport } from './report-queries';

/** Every open invoice counts, no matter which period the rest of the report shows. */
export const anyDueDate = { from: '2000-01-01', to: '2100-01-01' };

const day = 86_400_000;
const agingLimits = [30, 60, 90];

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
            <div class="card-head"><h2>{{ 'Overdue by' | t }}</h2></div>
            <app-chart [name]="'Overdue by' | t" [labels]="agingLabels()" [series]="aging()" [currency]="currency()" />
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
  readonly unpaid = injectReport('unpaidInvoices', () => ({ ...this.filters(), ...anyDueDate }));
  readonly customers = injectReport('topCustomers', this.filters);

  readonly total = computed(() => (this.unpaid.data() ?? []).reduce((sum, invoice) => sum + Number(invoice.amount), 0));
  private readonly late = computed(() => (this.unpaid.data() ?? []).filter((invoice) => invoice.status === 'OVERDUE'));
  readonly overdue = computed(() => this.late().reduce((sum, invoice) => sum + Number(invoice.amount), 0));
  readonly agingLabels = computed(() => [
    this.i18n.t('{from}–{to} days', { from: 1, to: 30 }),
    this.i18n.t('{from}–{to} days', { from: 31, to: 60 }),
    this.i18n.t('{from}–{to} days', { from: 61, to: 90 }),
    this.i18n.t('Over {count} days', { count: 90 })
  ]);
  readonly aging = computed<ChartSeries[]>(() => {
    const data = [0, 0, 0, 0];
    for (const invoice of this.late()) {
      const days = Math.floor((Date.now() - parseDate(invoice.dueDate).getTime()) / day);
      const bucket = agingLimits.findIndex((limit) => days <= limit);
      data[bucket < 0 ? agingLimits.length : bucket] += Number(invoice.amount);
    }
    return [{ label: this.i18n.t('Overdue'), data }];
  });
}
