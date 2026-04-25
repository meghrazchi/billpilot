import { Component, computed, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import type { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { CashFlowPoint } from './dashboard.models';

@Component({
  selector: 'app-cash-flow-chart',
  imports: [MatCardModule, BaseChartDirective],
  template: `
    <mat-card class="chart-panel" appearance="outlined">
      <mat-card-header>
        <mat-card-title>Cash flow</mat-card-title>
        <mat-card-subtitle>Income and expenses by month</mat-card-subtitle>
      </mat-card-header>
      <mat-card-content>
        <div class="chart-canvas" aria-label="Cash flow chart">
          <canvas baseChart [type]="'line'" [data]="chartData()" [options]="chartOptions()"></canvas>
        </div>
        <div class="legend">
          <span><i class="legend-income"></i>Income</span>
          <span><i class="legend-expense"></i>Expenses</span>
        </div>
      </mat-card-content>
    </mat-card>
  `,
  styles: [
    `
      .chart-canvas {
        width: 100%;
        height: 260px;
      }

      .chart-canvas canvas {
        width: 100% !important;
        height: 100% !important;
      }

      .legend {
        display: flex;
        gap: 16px;
        color: #475569;
        font-size: 0.85rem;
      }

      .legend span {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }

      .legend i {
        width: 10px;
        height: 10px;
        border-radius: 999px;
      }

      .legend-income {
        background: #047857;
      }

      .legend-expense {
        background: #dc2626;
      }

      @media (max-width: 700px) {
        .chart-canvas {
          height: 220px;
        }
      }
    `
  ]
})
export class CashFlowChartComponent {
  readonly points = input.required<CashFlowPoint[]>();

  readonly chartData = computed<ChartConfiguration<'line'>['data']>(() => ({
    labels: this.points().map((point) => point.month),
    datasets: [
      {
        label: 'Income',
        data: this.points().map((point) => Number(point.income)),
        borderColor: '#047857',
        backgroundColor: 'rgba(4, 120, 87, 0.12)',
        tension: 0.35,
        pointRadius: 3,
        fill: true
      },
      {
        label: 'Expenses',
        data: this.points().map((point) => Number(point.expenses)),
        borderColor: '#dc2626',
        backgroundColor: 'rgba(220, 38, 38, 0.12)',
        tension: 0.35,
        pointRadius: 3,
        fill: true
      }
    ]
  }));

  readonly chartOptions = computed<ChartOptions<'line'>>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { display: false }, ticks: { color: '#64748b', font: { size: 12, weight: 700 } } },
      y: { grid: { color: 'rgba(203, 213, 225, 0.6)' }, ticks: { color: '#64748b', font: { size: 11, weight: 700 } } }
    }
  }));
}
