import { CommonModule, CurrencyPipe } from '@angular/common';
import { Component, EventEmitter, Input, Output, computed, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import type { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { MonthlyIncomeExpense, ReportInsights } from '../report.models';

@Component({
  selector: 'app-reports-overview-tab',
  standalone: true,
  imports: [CommonModule, CurrencyPipe, MatCardModule, MatButtonModule, BaseChartDirective],
  template: `
    <div class="kpi-grid">
      <mat-card appearance="outlined" class="kpi-card"><strong>Cash In</strong><span>{{ insights?.overview?.totalIncome ?? 0 | currency:currencyCode:'symbol':'1.0-2' }}</span></mat-card>
      <mat-card appearance="outlined" class="kpi-card"><strong>Cash Out</strong><span>{{ insights?.overview?.totalExpense ?? 0 | currency:currencyCode:'symbol':'1.0-2' }}</span></mat-card>
      <mat-card appearance="outlined" class="kpi-card"><strong>Net</strong><span>{{ insights?.overview?.net ?? 0 | currency:currencyCode:'symbol':'1.0-2' }}</span></mat-card>
      <mat-card appearance="outlined" class="kpi-card"><strong>Savings Rate</strong><span>{{ insights?.overview?.savingsRatePercent ?? 0 | number:'1.0-2' }}%</span></mat-card>
      <mat-card appearance="outlined" class="kpi-card"><strong>Budget Usage</strong><span>{{ budgetUsagePercent() | number:'1.0-2' }}%</span></mat-card>
      <mat-card appearance="outlined" class="kpi-card"><strong>Overdue Total</strong><span>{{ insights?.invoiceAging?.overdueTotal ?? 0 | currency:currencyCode:'symbol':'1.0-2' }}</span></mat-card>
      <mat-card appearance="outlined" class="kpi-card"><strong>Expense Growth MoM</strong><span>{{ insights?.expenseGrowth?.monthOverMonthPercent ?? 0 | number:'1.0-2' }}%</span></mat-card>
      <mat-card appearance="outlined" class="kpi-card"><strong>Expense Growth YoY</strong><span>{{ insights?.expenseGrowth?.yearOverYearPercent ?? 0 | number:'1.0-2' }}%</span></mat-card>
    </div>

    <div class="grid-2">
      <mat-card appearance="outlined" class="report-card">
        <mat-card-content>
          <div class="head">
            <strong>Income vs Expense</strong>
            <button mat-button type="button" (click)="export.emit('income-expense')">Export CSV</button>
          </div>
          <div class="chart-canvas">
            <canvas baseChart [type]="'bar'" [data]="incomeExpenseChartData()" [options]="barChartOptions()"></canvas>
          </div>
        </mat-card-content>
      </mat-card>

      <mat-card appearance="outlined" class="report-card">
        <mat-card-content>
          <div class="head">
            <strong>Savings Rate Trend</strong>
          </div>
          <div class="chart-canvas">
            <canvas baseChart [type]="'line'" [data]="savingsRateChartData()" [options]="lineChartOptions()"></canvas>
          </div>
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: [`
    :host { display:block; padding-top:16px; }
    .kpi-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px; margin-bottom:16px; }
    .kpi-card { padding: 12px; }
    .kpi-card strong { display:block; font-size:12px; color:#475569; font-weight:800; }
    .kpi-card span { display:block; margin-top:6px; font-size:18px; font-weight:900; color:#0f172a; }
    .grid-2 { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; }
    .report-card mat-card-content { padding:16px !important; }
    .head { display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; }
    .head strong { font-size:14px; font-weight:900; color:#0f172a; }
    .chart-canvas { height:260px; }
    .chart-canvas canvas { width:100% !important; height:100% !important; }
    @media (max-width: 980px) {
      .kpi-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
      .grid-2 { grid-template-columns:1fr; }
    }
  `]
})
export class ReportsOverviewTabComponent {
  @Input({ required: true }) incomeExpense: MonthlyIncomeExpense[] = [];
  @Input() insights: ReportInsights | null = null;
  @Input() currencyCode = 'USD';
  @Output() export = new EventEmitter<string>();

  private readonly incomeExpenseSig = signal<MonthlyIncomeExpense[]>([]);
  private readonly insightsSig = signal<ReportInsights | null>(null);

  ngOnChanges(): void {
    this.incomeExpenseSig.set(this.incomeExpense ?? []);
    this.insightsSig.set(this.insights ?? null);
  }

  readonly incomeExpenseChartData = computed<ChartConfiguration<'bar'>['data']>(() => {
    const rows = this.incomeExpenseSig().slice().sort((a, b) => a.month.localeCompare(b.month));
    return {
      labels: rows.map((row) => this.shortMonth(row.month)),
      datasets: [
        { label: 'Income', data: rows.map((row) => Number(row.income)), backgroundColor: '#2563eb', borderRadius: 8 },
        { label: 'Expense', data: rows.map((row) => Number(row.expenses)), backgroundColor: '#fecaca', borderRadius: 8 }
      ]
    };
  });

  readonly savingsRateChartData = computed<ChartConfiguration<'line'>['data']>(() => {
    const rows = (this.insightsSig()?.savingsRateSeries ?? []).slice().sort((a, b) => a.month.localeCompare(b.month));
    return {
      labels: rows.map((row) => this.shortMonth(row.month)),
      datasets: [
        {
          label: 'Savings Rate %',
          data: rows.map((row) => Number(row.savingsRatePercent)),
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

  readonly barChartOptions = computed<ChartOptions<'bar'>>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: {
      legend: { display: true },
      datalabels: {
        display: true,
        color: (ctx) => (ctx.datasetIndex === 0 ? '#1d4ed8' : '#fecaca'),
        backgroundColor: (ctx) => (ctx.datasetIndex === 0 ? '#ffffff' : '#ffffff'),
        borderRadius: 6,
        padding: { top: 3, bottom: 3, left: 7, right: 7 },
        anchor: 'end',
        align: 'end',
        offset: 4,
        clamp: true,
        font: { weight: 800, size: 10 }
      }
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 11, weight: 700 } } },
      y: { grid: { color: 'rgba(203, 213, 225, 0.6)' }, ticks: { color: '#94a3b8', font: { size: 10, weight: 700 } } }
    }
  }));

  readonly lineChartOptions = computed<ChartOptions<'line'>>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 11, weight: 700 } } },
      y: { grid: { color: 'rgba(203, 213, 225, 0.6)' }, ticks: { color: '#94a3b8', font: { size: 10, weight: 700 } } }
    }
  }));

  budgetUsagePercent(): number {
    const rows = this.insights?.budgetVariance ?? [];
    const planned = rows.reduce((sum, row) => sum + Number(row.planned ?? 0), 0);
    const actual = rows.reduce((sum, row) => sum + Number(row.actual ?? 0), 0);
    if (planned <= 0) return 0;
    return (actual / planned) * 100;
  }

  private shortMonth(ym: string): string {
    const [year, month] = ym.split('-').map((x) => Number(x));
    const dt = new Date(year, (month ?? 1) - 1, 1);
    return dt.toLocaleString(undefined, { month: 'short' });
  }
}
