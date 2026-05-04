import { CommonModule, CurrencyPipe } from '@angular/common';
import { Component, Input, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import type { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { ReportInsights, SpendingByCategory } from '../report.models';

@Component({
  selector: 'app-reports-budgets-tab',
  standalone: true,
  imports: [CommonModule, CurrencyPipe, RouterLink, MatButtonModule, MatCardModule, BaseChartDirective],
  template: `
    <div class="grid-2">
      <mat-card appearance="outlined" class="report-card">
        <mat-card-content>
          <div class="head">
            <strong>Budget Variance by Category</strong>
            @if (sourceMonthLabel()) {
              <span class="subhead">Source month: {{ sourceMonthLabel() }}</span>
            }
          </div>
          @if (hasCategoryBudgetData()) {
            <div class="chart-canvas">
              <canvas baseChart [type]="'bar'" [data]="budgetVarianceChartData()" [options]="barOptions()"></canvas>
            </div>
          } @else {
            <div class="empty-budget-state">
              <strong>No budgets found for this workspace.</strong>
              <span>Create at least one budget to see variance analytics.</span>
              <a mat-flat-button routerLink="/budgets">Create Budget</a>
            </div>
          }
        </mat-card-content>
      </mat-card>

      <mat-card appearance="outlined" class="report-card">
        <mat-card-content>
          <div class="head"><strong>Budget Variance by Month</strong></div>
          @if (hasMonthlyBudgetData()) {
            <div class="chart-canvas">
              <canvas baseChart [type]="'bar'" [data]="budgetVarianceMonthlyChartData()" [options]="barOptions()"></canvas>
            </div>
          } @else {
            <div class="empty">No monthly budget data in selected range.</div>
          }
        </mat-card-content>
      </mat-card>

      <mat-card appearance="outlined" class="report-card report-card-wide">
        <mat-card-content>
          <div class="head"><strong>Top Spending Categories</strong></div>
          <div class="category-list">
            @for (row of topSpending(); track row.categoryId) {
              <div class="category-row">
                <div class="category-meta">
                  <strong>{{ row.categoryName }}</strong>
                  <strong class="amount">{{ row.amount | currency:currencyCode:'symbol':'1.0-2' }}</strong>
                </div>
                <div class="track"><i [style.width.%]="row.percent"></i></div>
              </div>
            } @empty {
              <div class="empty">No expense data yet.</div>
            }
          </div>
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: [`
    :host { display:block; padding-top:16px; }
    .grid-2 { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; }
    .report-card-wide { grid-column: 1 / -1; }
    .report-card mat-card-content { padding:16px !important; }
    .head { margin-bottom:10px; display:flex; flex-direction:column; gap:4px; }
    .head strong { font-size:14px; font-weight:900; color:#0f172a; }
    .subhead { color:#64748b; font-size:12px; font-weight:700; }
    .chart-canvas { height:280px; }
    .chart-canvas canvas { width:100% !important; height:100% !important; }
    .empty-budget-state {
      height: 280px;
      border: 1px dashed #e2e8f0;
      border-radius: 12px;
      background: #f8fafc;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      text-align: center;
      padding: 16px;
    }
    .empty-budget-state strong { color:#0f172a; font-size:14px; font-weight:900; }
    .empty-budget-state span { color:#64748b; font-size:12.5px; font-weight:700; }
    .empty-budget-state .mat-mdc-unelevated-button {
      --mdc-filled-button-container-color:#003366;
      --mdc-filled-button-label-text-color:#ffffff;
      border-radius:10px;
      font-weight:800;
      text-transform:none;
      margin-top:4px;
    }
    .category-list { display:grid; gap:12px; margin-top:8px; }
    .category-meta { display:flex; justify-content:space-between; gap:8px; }
    .category-meta strong { font-size:12.5px; font-weight:900; color:#0f172a; }
    .track { height:6px; border-radius:999px; background:#e2e8f0; overflow:hidden; }
    .track i { display:block; height:100%; border-radius:999px; background:#2563eb; }
    .empty { color:#94a3b8; font-weight:800; }
    @media (max-width:980px){ .grid-2{ grid-template-columns:1fr; } }
  `]
})
export class ReportsBudgetsTabComponent {
  @Input() spending: SpendingByCategory[] = [];
  @Input() insights: ReportInsights | null = null;
  @Input() currencyCode = 'USD';

  private readonly spendingSig = signal<SpendingByCategory[]>([]);
  private readonly insightsSig = signal<ReportInsights | null>(null);

  ngOnChanges(): void {
    this.spendingSig.set(this.spending ?? []);
    this.insightsSig.set(this.insights ?? null);
  }

  readonly topSpending = computed(() => this.spendingSig().slice(0, 6));
  readonly sourceMonthLabel = computed(() => this.insightsSig()?.budgetVarianceSourceMonth ?? '');
  readonly hasCategoryBudgetData = computed(() => (this.insightsSig()?.budgetVariance?.length ?? 0) > 0);
  readonly hasMonthlyBudgetData = computed(() =>
    (this.insightsSig()?.budgetVarianceMonthly ?? []).some((row) => Number(row.planned) > 0 || Number(row.actual) > 0)
  );

  readonly budgetVarianceChartData = computed<ChartConfiguration<'bar'>['data']>(() => {
    const rows = (this.insightsSig()?.budgetVariance ?? []).slice(0, 8);
    return {
      labels: rows.map((row) => row.categoryName),
      datasets: [
        { label: 'Planned', data: rows.map((row) => Number(row.planned)), backgroundColor: '#cbd5e1', borderRadius: 8 },
        { label: 'Actual', data: rows.map((row) => Number(row.actual)), backgroundColor: '#f97316', borderRadius: 8 }
      ]
    };
  });

  readonly budgetVarianceMonthlyChartData = computed<ChartConfiguration<'bar'>['data']>(() => {
    const rows = (this.insightsSig()?.budgetVarianceMonthly ?? []).slice();
    return {
      labels: rows.map((row) => this.shortMonth(row.month)),
      datasets: [
        { label: 'Planned', data: rows.map((row) => Number(row.planned)), backgroundColor: '#cbd5e1', borderRadius: 8 },
        { label: 'Actual', data: rows.map((row) => Number(row.actual)), backgroundColor: '#f97316', borderRadius: 8 }
      ]
    };
  });

  readonly barOptions = computed<ChartOptions<'bar'>>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: { legend: { display: true, labels: { boxWidth: 10, usePointStyle: true, pointStyle: 'circle' } } },
    scales: {
      x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 10, weight: 700 } } },
      y: { grid: { color: 'rgba(203, 213, 225, 0.6)' }, ticks: { color: '#94a3b8', font: { size: 10, weight: 700 } } }
    }
  }));

  private shortMonth(ym: string): string {
    const [year, month] = ym.split('-').map((x) => Number(x));
    const dt = new Date(year, (month ?? 1) - 1, 1);
    return dt.toLocaleString(undefined, { month: 'short' });
  }
}
