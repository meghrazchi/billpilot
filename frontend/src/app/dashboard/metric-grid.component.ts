import { CurrencyPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { DashboardMetric } from './dashboard.models';

@Component({
  selector: 'app-metric-grid',
  imports: [CurrencyPipe, MatCardModule],
  template: `
    <div class="metric-grid">
      @for (metric of metrics(); track metric.label) {
        <mat-card class="metric-card" appearance="outlined">
          <mat-card-content>
            <span>{{ metric.label }}</span>
            <strong>{{ metric.value | currency:'USD':'symbol':'1.0-0' }}</strong>
            <small [class]="metric.tone">{{ metric.delta }}</small>
          </mat-card-content>
        </mat-card>
      }
    </div>
  `,
  styles: [
    `
      .metric-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 14px;
        margin-bottom: 14px;
      }

      .metric-card mat-card-content {
        display: grid;
        gap: 8px;
        min-height: 110px;
      }

      .metric-card span,
      .metric-card small {
        color: #64748b;
        font-size: 0.82rem;
      }

      .metric-card strong {
        color: #0f172a;
        font-size: 1.65rem;
        line-height: 1;
      }

      .metric-card small.positive {
        color: #047857;
      }

      .metric-card small.warning {
        color: #b45309;
      }

      @media (max-width: 980px) {
        .metric-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }

      @media (max-width: 700px) {
        .metric-grid {
          grid-template-columns: 1fr;
        }
      }
    `
  ]
})
export class MetricGridComponent {
  readonly metrics = input.required<DashboardMetric[]>();
}
