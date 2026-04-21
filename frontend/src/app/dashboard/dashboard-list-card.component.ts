import { CurrencyPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

export interface DashboardListItem {
  title: string;
  subtitle: string;
  amount: number;
  amountPrefix?: string;
  positive?: boolean;
}

@Component({
  selector: 'app-dashboard-list-card',
  imports: [CurrencyPipe, MatCardModule],
  template: `
    <mat-card class="list-panel" appearance="outlined">
      <mat-card-header>
        <mat-card-title>{{ title() }}</mat-card-title>
        <mat-card-subtitle>{{ subtitle() }}</mat-card-subtitle>
      </mat-card-header>
      <mat-card-content>
        <div class="item-list">
          @for (item of items(); track item.title + item.subtitle) {
            <div class="item-row">
              <div>
                <strong>{{ item.title }}</strong>
                <span>{{ item.subtitle }}</span>
              </div>
              <strong [class.credit]="item.positive">
                {{ item.amountPrefix ?? '' }}{{ item.amount | currency:'USD':'symbol':'1.0-0' }}
              </strong>
            </div>
          }
        </div>
      </mat-card-content>
    </mat-card>
  `,
  styles: [
    `
      .item-list {
        display: grid;
        gap: 12px;
      }

      .item-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 14px;
        min-height: 52px;
        padding: 10px 0;
        border-bottom: 1px solid #e2e8f0;
      }

      .item-row:last-child {
        border-bottom: 0;
      }

      .item-row strong {
        color: #0f172a;
      }

      .item-row span {
        display: block;
        color: #64748b;
        font-size: 0.82rem;
      }

      .credit {
        color: #047857 !important;
      }
    `
  ]
})
export class DashboardListCardComponent {
  readonly title = input.required<string>();
  readonly subtitle = input.required<string>();
  readonly items = input.required<DashboardListItem[]>();
}
