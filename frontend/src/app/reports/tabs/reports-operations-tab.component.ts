import { CommonModule } from '@angular/common';
import { Component, Input, computed, signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import type { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { ReportInsights, TopCustomer } from '../report.models';

@Component({
  selector: 'app-reports-operations-tab',
  standalone: true,
  imports: [CommonModule, MatCardModule, BaseChartDirective],
  template: `
    <div class="grid-2">
      <mat-card appearance="outlined" class="report-card">
        <mat-card-content>
          <div class="head"><strong>Top Customers by Revenue</strong></div>
          <div class="chart-canvas">
            <canvas baseChart [type]="'bar'" [data]="merchantChartData()" [options]="merchantChartOptions()"></canvas>
          </div>
        </mat-card-content>
      </mat-card>

      <mat-card appearance="outlined" class="report-card">
        <mat-card-content>
          <div class="head"><strong>Workspace Operations</strong></div>
          <ul class="stat-list">
            <li>Members: <strong>{{ insights?.workspaceActivity?.memberships ?? 0 }}</strong></li>
            <li>Pending invitations: <strong>{{ insights?.workspaceActivity?.pendingInvitations ?? 0 }}</strong></li>
            <li>Created transactions: <strong>{{ insights?.workspaceActivity?.createdTransactions ?? 0 }}</strong></li>
            <li>Edited transactions: <strong>{{ insights?.workspaceActivity?.editedTransactions ?? 0 }}</strong></li>
            <li>Attachment coverage: <strong>{{ insights?.attachmentCoverage?.coveragePercent ?? 0 | number:'1.0-2' }}%</strong></li>
          </ul>
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: [`
    :host { display:block; padding-top:16px; }
    .grid-2 { display:grid; grid-template-columns:1.3fr 1fr; gap:16px; }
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
export class ReportsOperationsTabComponent {
  @Input() insights: ReportInsights | null = null;
  @Input() topCustomers: TopCustomer[] = [];
  @Input() currencyCode = 'USD';

  private readonly insightsSig = signal<ReportInsights | null>(null);
  private readonly topCustomersSig = signal<TopCustomer[]>([]);

  ngOnChanges(): void {
    this.insightsSig.set(this.insights ?? null);
    this.topCustomersSig.set(this.topCustomers ?? []);
  }

  readonly merchantChartData = computed<ChartConfiguration<'bar'>['data']>(() => {
    const rows = this.topCustomersSig().slice(0, 8);
    return {
      labels: rows.map((row) => row.customerName),
      datasets: [{ label: 'Revenue', data: rows.map((row) => Number(row.revenue)), backgroundColor: '#2563eb', borderRadius: 8 }]
    };
  });

  readonly merchantChartOptions = computed<ChartOptions<'bar'>>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    indexAxis: 'y',
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { color: 'rgba(203, 213, 225, 0.6)' }, ticks: { color: '#94a3b8', font: { size: 10, weight: 700 } } },
      y: { grid: { display: false }, ticks: { color: '#475569', font: { size: 10, weight: 700 } } }
    }
  }));
}
