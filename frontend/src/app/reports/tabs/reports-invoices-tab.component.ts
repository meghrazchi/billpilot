import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { Component, Input, computed, signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import type { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { ReportInsights, UnpaidInvoice } from '../report.models';

@Component({
  selector: 'app-reports-invoices-tab',
  standalone: true,
  imports: [CommonModule, CurrencyPipe, DatePipe, MatCardModule, BaseChartDirective],
  template: `
    <div class="grid-2">
      <mat-card appearance="outlined" class="report-card">
        <mat-card-content>
          <div class="head"><strong>Unpaid Invoices</strong></div>
          <div class="invoice-table">
            <div class="invoice-head"><span>Client</span><span>Due</span><span class="right">Amount</span></div>
            @for (inv of unpaidInvoicesSig().slice(0, 10); track inv.invoiceId) {
              <div class="invoice-row">
                <span>{{ inv.customerName }}</span>
                <span>{{ inv.dueDate | date:'MMM d' }}</span>
                <span class="right">{{ inv.amount | currency:currencyCode:'symbol':'1.0-2' }}</span>
              </div>
            } @empty {
              <div class="invoice-empty">No unpaid invoices yet.</div>
            }
          </div>
        </mat-card-content>
      </mat-card>

      <mat-card appearance="outlined" class="report-card">
        <mat-card-content>
          <div class="head"><strong>Invoice Aging Buckets</strong></div>
          <div class="chart-canvas">
            <canvas baseChart [type]="'bar'" [data]="agingChartData()" [options]="barOptions()"></canvas>
          </div>
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: [`
    :host { display:block; padding-top:16px; }
    .grid-2 { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; }
    .report-card mat-card-content { padding:16px !important; }
    .head { margin-bottom:10px; }
    .head strong { font-size:14px; font-weight:900; color:#0f172a; }
    .invoice-table { border:1px solid #eef2f7; border-radius:10px; overflow:hidden; background:#fff; }
    .invoice-head,.invoice-row{ display:grid; grid-template-columns:minmax(0,1fr) 80px 110px; gap:8px; padding:10px 12px; align-items:center; }
    .invoice-head { background:#f8fafc; color:#64748b; font-size:11px; font-weight:800; }
    .invoice-row { border-top:1px solid #eef2f7; font-size:12px; color:#0f172a; }
    .invoice-empty { padding:12px; color:#94a3b8; font-weight:800; }
    .right { text-align:right; }
    .chart-canvas { height:280px; }
    .chart-canvas canvas { width:100% !important; height:100% !important; }
    @media (max-width:980px){ .grid-2{ grid-template-columns:1fr; } }
  `]
})
export class ReportsInvoicesTabComponent {
  @Input() unpaidInvoices: UnpaidInvoice[] = [];
  @Input() insights: ReportInsights | null = null;
  @Input() currencyCode = 'USD';

  readonly unpaidInvoicesSig = signal<UnpaidInvoice[]>([]);
  private readonly insightsSig = signal<ReportInsights | null>(null);

  ngOnChanges(): void {
    this.unpaidInvoicesSig.set(this.unpaidInvoices ?? []);
    this.insightsSig.set(this.insights ?? null);
  }

  readonly agingChartData = computed<ChartConfiguration<'bar'>['data']>(() => {
    const buckets = this.insightsSig()?.invoiceAging?.buckets ?? [];
    return {
      labels: buckets.map((bucket) => bucket.bucket),
      datasets: [{ label: 'Amount', data: buckets.map((bucket) => Number(bucket.amount)), backgroundColor: '#f97316', borderRadius: 8 }]
    };
  });

  readonly barOptions = computed<ChartOptions<'bar'>>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 11, weight: 700 } } },
      y: { grid: { color: 'rgba(203, 213, 225, 0.6)' }, ticks: { color: '#94a3b8', font: { size: 10, weight: 700 } } }
    }
  }));
}
