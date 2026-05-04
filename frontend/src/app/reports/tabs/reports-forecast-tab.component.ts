import { CommonModule, CurrencyPipe } from '@angular/common';
import { Component, Input, computed, signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import type { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { ReportInsights } from '../report.models';

@Component({
  selector: 'app-reports-forecast-tab',
  standalone: true,
  imports: [CommonModule, CurrencyPipe, MatCardModule, BaseChartDirective],
  template: `
    <div class="grid-2">
      <mat-card appearance="outlined" class="report-card">
        <mat-card-content>
          <div class="head"><strong>Recurring vs One-time Expense</strong></div>
          <div class="chart-canvas">
            <canvas baseChart [type]="'doughnut'" [data]="splitChartData()" [options]="doughnutOptions()"></canvas>
          </div>
        </mat-card-content>
      </mat-card>
      <mat-card appearance="outlined" class="report-card">
        <mat-card-content>
          <div class="head"><strong>Forecast Context</strong></div>
          <ul class="stat-list">
            <li>Monthly burn rate: <strong>{{ insights?.burnRate?.monthlyBurnRate ?? 0 | currency:currencyCode:'symbol':'1.0-2' }}</strong></li>
            <li>Current balance: <strong>{{ insights?.burnRate?.currentBalance ?? 0 | currency:currencyCode:'symbol':'1.0-2' }}</strong></li>
            <li>Estimated runway: <strong>{{ insights?.burnRate?.estimatedRunwayMonths ?? 0 | number:'1.0-2' }} months</strong></li>
            <li>Forecast accuracy (MAPE):
              <strong>
                @if (insights?.forecastAccuracy?.available) {
                  {{ insights?.forecastAccuracy?.meanAbsolutePercentError ?? 0 | number:'1.0-2' }}%
                } @else {
                  N/A
                }
              </strong>
            </li>
          </ul>
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: [`
    :host { display:block; padding-top:16px; }
    .grid-2 { display:grid; grid-template-columns:1fr 1fr; gap:16px; }
    .report-card mat-card-content { padding:16px !important; }
    .head { margin-bottom:10px; }
    .head strong { font-size:14px; font-weight:900; color:#0f172a; }
    .chart-canvas { height:280px; }
    .chart-canvas canvas { width:100% !important; height:100% !important; }
    .stat-list { margin:0; padding-left:16px; display:grid; gap:8px; color:#334155; }
    .stat-list li { font-size:13px; }
    @media (max-width:980px){ .grid-2{ grid-template-columns:1fr; } }
  `]
})
export class ReportsForecastTabComponent {
  @Input() insights: ReportInsights | null = null;
  @Input() currencyCode = 'USD';

  private readonly insightsSig = signal<ReportInsights | null>(null);

  ngOnChanges(): void {
    this.insightsSig.set(this.insights ?? null);
  }

  readonly splitChartData = computed<ChartConfiguration<'doughnut'>['data']>(() => {
    const recurring = Number(this.insightsSig()?.recurringVsOneTime?.recurringExpense ?? 0);
    const oneTime = Number(this.insightsSig()?.recurringVsOneTime?.oneTimeExpense ?? 0);
    return {
      labels: ['Recurring', 'One-time'],
      datasets: [{ data: [recurring, oneTime], backgroundColor: ['#2563eb', '#f97316'], borderWidth: 0 }]
    };
  });

  readonly doughnutOptions = computed<ChartOptions<'doughnut'>>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: { legend: { display: true, position: 'bottom' } }
  }));
}
