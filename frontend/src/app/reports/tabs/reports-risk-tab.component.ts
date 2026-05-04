import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { Component, Input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { ReportInsights } from '../report.models';

@Component({
  selector: 'app-reports-risk-tab',
  standalone: true,
  imports: [CommonModule, CurrencyPipe, DatePipe, MatCardModule],
  template: `
    <div class="grid-2">
      <mat-card appearance="outlined" class="report-card">
        <mat-card-content>
          <div class="head"><strong>Risk Summary</strong></div>
          <ul class="stat-list">
            <li>Report range: <strong>{{ from || '-' }} to {{ to || '-' }}</strong></li>
            <li>Anomalies flagged: <strong>{{ insights?.anomalies?.flaggedCount ?? 0 }}</strong></li>
            <li>Anomalies unresolved: <strong>{{ insights?.anomalies?.unresolvedCount ?? 0 }}</strong></li>
            <li>Refund/chargeback rate: <strong>{{ insights?.refundChargeback?.ratePercent ?? 0 | number:'1.0-2' }}%</strong></li>
            <li>Attachment coverage: <strong>{{ insights?.attachmentCoverage?.coveragePercent ?? 0 | number:'1.0-2' }}%</strong></li>
            <li>Large threshold: <strong>{{ insights?.largeTransactionRange?.thresholdAmount ?? 0 | currency:currencyCode:'symbol':'1.0-2' }}</strong></li>
            <li>Large amount range: <strong>{{ insights?.largeTransactionRange?.minAmount ?? 0 | currency:currencyCode:'symbol':'1.0-2' }} to {{ insights?.largeTransactionRange?.maxAmount ?? 0 | currency:currencyCode:'symbol':'1.0-2' }}</strong></li>
            <li>Transactions considered: <strong>{{ insights?.largeTransactionRange?.consideredCount ?? 0 }}</strong></li>
          </ul>
        </mat-card-content>
      </mat-card>

      <mat-card appearance="outlined" class="report-card">
        <mat-card-content>
          <div class="head"><strong>Large Transactions</strong></div>
          <div class="table">
            <div class="thead"><span>Date</span><span>Description</span><span class="right">Amount</span></div>
            @for (row of (insights?.largeTransactions ?? []).slice(0, 12); track row.id) {
              <div class="tr">
                <span>{{ row.date | date:'MMM d, y' }}</span>
                <span>{{ row.description || row.type }}</span>
                <span class="right">{{ row.amount | currency:row.currency:'symbol':'1.0-2' }}</span>
              </div>
            } @empty {
              <div class="empty">
                No large transactions matched threshold
                ({{ insights?.largeTransactionRange?.thresholdAmount ?? 0 | currency:currencyCode:'symbol':'1.0-2' }})
                in {{ from || '-' }} to {{ to || '-' }}.
              </div>
            }
          </div>
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: [`
    :host { display:block; padding-top:16px; }
    .grid-2 { display:grid; grid-template-columns:1fr 1.3fr; gap:16px; }
    .report-card mat-card-content { padding:16px !important; }
    .head { margin-bottom:10px; }
    .head strong { font-size:14px; font-weight:900; color:#0f172a; }
    .stat-list { margin:0; padding-left:16px; display:grid; gap:8px; color:#334155; }
    .stat-list li { font-size:13px; }
    .table { border:1px solid #eef2f7; border-radius:10px; overflow:hidden; background:#fff; }
    .thead,.tr { display:grid; grid-template-columns:110px minmax(0,1fr) 130px; gap:8px; padding:10px 12px; }
    .thead { background:#f8fafc; color:#64748b; font-size:11px; font-weight:800; }
    .tr { border-top:1px solid #eef2f7; font-size:12px; color:#0f172a; }
    .right { text-align:right; }
    .empty { padding:12px; color:#94a3b8; font-weight:800; }
    @media (max-width:980px){ .grid-2{ grid-template-columns:1fr; } }
  `]
})
export class ReportsRiskTabComponent {
  @Input() insights: ReportInsights | null = null;
  @Input() currencyCode = 'USD';
  @Input() from = '';
  @Input() to = '';
}
