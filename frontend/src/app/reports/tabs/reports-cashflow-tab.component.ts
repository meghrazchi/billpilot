import { CommonModule } from '@angular/common';
import { Component, Input, computed, signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import type { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { CashFlowPoint, ReportInsights } from '../report.models';

@Component({
  selector: 'app-reports-cashflow-tab',
  standalone: true,
  imports: [CommonModule, MatCardModule, BaseChartDirective],
  template: `
    <div class="grid-2">
      <mat-card appearance="outlined" class="report-card">
        <mat-card-content>
          <div class="head"><strong>Cash Flow Trend</strong></div>
          <div class="chart-canvas">
            <canvas baseChart [type]="'line'" [data]="cashFlowChartData()" [options]="lineOptions()"></canvas>
          </div>
        </mat-card-content>
      </mat-card>

      <mat-card appearance="outlined" class="report-card">
        <mat-card-content>
          <div class="head"><strong>Transfer Volume</strong></div>
          <div class="chart-canvas">
            <canvas baseChart [type]="'bar'" [data]="transferVolumeChartData()" [options]="barOptions()"></canvas>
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
    .chart-canvas { height:280px; }
    .chart-canvas canvas { width:100% !important; height:100% !important; }
    @media (max-width:980px){ .grid-2{ grid-template-columns:1fr; } }
  `]
})
export class ReportsCashflowTabComponent {
  @Input() cashFlow: CashFlowPoint[] = [];
  @Input() insights: ReportInsights | null = null;
  @Input() currencyCode = 'USD';

  private readonly cashFlowSig = signal<CashFlowPoint[]>([]);
  private readonly insightsSig = signal<ReportInsights | null>(null);

  ngOnChanges(): void {
    this.cashFlowSig.set(this.cashFlow ?? []);
    this.insightsSig.set(this.insights ?? null);
  }

  readonly cashFlowChartData = computed<ChartConfiguration<'line'>['data']>(() => {
    const rows = this.cashFlowSig().slice().sort((a, b) => a.date.localeCompare(b.date));
    return {
      labels: rows.map((row) => this.shortDate(row.date)),
      datasets: [
        {
          label: 'Net',
          data: rows.map((row) => Number(row.net)),
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37, 99, 235, 0.12)',
          tension: 0.35,
          pointRadius: 4,
          pointHoverRadius: 5,
          pointBackgroundColor: '#ffffff',
          pointBorderColor: '#2563eb',
          pointBorderWidth: 2,
          fill: true
        }
      ]
    };
  });

  readonly transferVolumeChartData = computed<ChartConfiguration<'bar'>['data']>(() => {
    const rows = (this.insightsSig()?.transferVolume ?? []).slice(0, 8);
    return {
      labels: rows.map((row) => `${row.sourceAccount} -> ${row.destinationAccount}`),
      datasets: [
        { label: 'Volume', data: rows.map((row) => Number(row.amount)), backgroundColor: '#0ea5e9', borderRadius: 8 }
      ]
    };
  });

  readonly lineOptions = computed<ChartOptions<'line'>>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    layout: {
      padding: { top: 20, right: 10, bottom: 8, left: 8 }
    },
    plugins: {
      legend: { display: false },
      datalabels: {
        display: true,
        color: '#ffffff',
        backgroundColor: 'rgba(15, 23, 42, 0.92)',
        borderRadius: 6,
        padding: { top: 4, bottom: 4, left: 8, right: 8 },
        anchor: 'end',
        align: (ctx) => {
          const value = Number(ctx.dataset.data?.[ctx.dataIndex] ?? 0);
          return value >= 0 ? 'top' : 'bottom';
        },
        offset: 8,
        clamp: true,
        clip: false,
        font: { weight: 800, size: 11 },
        formatter: (value) => this.formatMoney(Number(value ?? 0))
      }
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 11, weight: 700 } } },
      y: { grid: { color: 'rgba(203, 213, 225, 0.6)' }, ticks: { color: '#94a3b8', font: { size: 10, weight: 700 } } }
    }
  }));

  readonly barOptions = computed<ChartOptions<'bar'>>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 10, weight: 700 } } },
      y: { grid: { color: 'rgba(203, 213, 225, 0.6)' }, ticks: { color: '#94a3b8', font: { size: 10, weight: 700 } } }
    }
  }));

  private shortDate(dateIso: string): string {
    const dt = new Date(`${dateIso}T00:00:00`);
    return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  private formatMoney(value: number): string {
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency: this.currencyCode, maximumFractionDigits: 0 }).format(value);
    } catch {
      return `${this.currencyCode} ${Math.round(value)}`;
    }
  }
}
