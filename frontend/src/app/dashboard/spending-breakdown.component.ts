import { CurrencyPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { SpendingCategory } from './dashboard.models';

@Component({
  selector: 'app-spending-breakdown',
  imports: [CurrencyPipe, MatCardModule],
  template: `
    <mat-card class="chart-panel" appearance="outlined">
      <mat-card-header>
        <mat-card-title>Spending breakdown</mat-card-title>
        <mat-card-subtitle>Current month categories</mat-card-subtitle>
      </mat-card-header>
      <mat-card-content>
        <div class="category-list">
          @for (category of categories(); track category.label) {
            <div class="category-row">
              <div>
                <span>{{ category.label }}</span>
                <strong>{{ category.value | currency:'USD':'symbol':'1.0-0' }}</strong>
              </div>
              <div class="bar-track">
                <span
                  class="bar-fill"
                  [style.width.%]="(category.value / largestCategory()) * 100"
                  [style.background]="category.color"
                ></span>
              </div>
            </div>
          }
        </div>
      </mat-card-content>
    </mat-card>
  `,
  styles: [
    `
      .category-list {
        display: grid;
        gap: 12px;
      }

      .category-row {
        display: grid;
        gap: 8px;
      }

      .category-row > div:first-child {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 14px;
      }

      .category-row span {
        display: block;
        color: #64748b;
        font-size: 0.82rem;
      }

      .bar-track {
        height: 8px;
        border-radius: 999px;
        background: #e2e8f0;
        overflow: hidden;
      }

      .bar-fill {
        display: block;
        height: 100%;
        border-radius: inherit;
      }
    `
  ]
})
export class SpendingBreakdownComponent {
  readonly categories = input.required<SpendingCategory[]>();
  readonly largestCategory = computed(() => Math.max(...this.categories().map((category) => category.value), 1));
}
