import { Component, computed, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { CashFlowPoint } from './dashboard.models';

@Component({
  selector: 'app-cash-flow-chart',
  imports: [MatCardModule],
  template: `
    <mat-card class="chart-panel" appearance="outlined">
      <mat-card-header>
        <mat-card-title>Cash flow</mat-card-title>
        <mat-card-subtitle>Income and expenses by month</mat-card-subtitle>
      </mat-card-header>
      <mat-card-content>
        <svg class="line-chart" viewBox="0 0 520 220" role="img" aria-label="Cash flow chart">
          <line x1="36" y1="184" x2="500" y2="184" class="axis" />
          <line x1="36" y1="32" x2="36" y2="184" class="axis" />
          <polyline [attr.points]="incomePoints()" class="income-line" />
          <polyline [attr.points]="expensePoints()" class="expense-line" />
          @for (point of points(); track point.month; let index = $index) {
            <text [attr.x]="36 + index * 92" y="208">{{ point.month }}</text>
          }
        </svg>
        <div class="legend">
          <span><i class="legend-income"></i>Income</span>
          <span><i class="legend-expense"></i>Expenses</span>
        </div>
      </mat-card-content>
    </mat-card>
  `,
  styles: [
    `
      .line-chart {
        width: 100%;
        height: 260px;
      }

      .axis {
        stroke: #cbd5e1;
        stroke-width: 1;
      }

      .income-line,
      .expense-line {
        fill: none;
        stroke-width: 4;
        stroke-linecap: round;
        stroke-linejoin: round;
      }

      .income-line {
        stroke: #047857;
      }

      .expense-line {
        stroke: #dc2626;
      }

      svg text {
        fill: #64748b;
        font-size: 12px;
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
        .line-chart {
          height: 220px;
        }
      }
    `
  ]
})
export class CashFlowChartComponent {
  readonly points = input.required<CashFlowPoint[]>();

  readonly incomePoints = computed(() => this.chartPoints(this.points().map((point) => point.income)));
  readonly expensePoints = computed(() => this.chartPoints(this.points().map((point) => point.expenses)));

  private chartPoints(values: number[]): string {
    if (values.length === 0) {
      return '';
    }
    if (values.length === 1) {
      return `36,184 500,184`;
    }
    const allValues = this.points().flatMap((point) => [point.income, point.expenses]);
    const min = Math.min(...allValues) * 0.9;
    const max = Math.max(...allValues) * 1.05;
    const range = max - min || 1;
    const width = 464;
    const height = 152;

    return values
      .map((value, index) => {
        const x = 36 + (index * width) / (values.length - 1);
        const y = 184 - ((value - min) / range) * height;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }
}
