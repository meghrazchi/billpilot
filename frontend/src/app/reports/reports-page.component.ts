import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { AccountService } from '../accounts/account.service';
import { WorkspaceService } from '../workspaces/workspace.service';
import { ReportFilters } from './report.models';
import { ReportService } from './report.service';
import { ReportsBudgetsTabComponent } from './tabs/reports-budgets-tab.component';
import { ReportsCashflowTabComponent } from './tabs/reports-cashflow-tab.component';
import { ReportsForecastTabComponent } from './tabs/reports-forecast-tab.component';
import { ReportsInvoicesTabComponent } from './tabs/reports-invoices-tab.component';
import { ReportsOperationsTabComponent } from './tabs/reports-operations-tab.component';
import { ReportsOverviewTabComponent } from './tabs/reports-overview-tab.component';
import { ReportsRiskTabComponent } from './tabs/reports-risk-tab.component';

type RangePreset = 'LAST_6_MONTHS' | 'LAST_30_DAYS' | 'THIS_MONTH' | 'CUSTOM';
const reportsTabStorageBaseKey = 'billpilot.reports.activeTab';
const reportTabKeys = ['overview', 'cashflow', 'budgets', 'invoices', 'risk', 'forecast', 'operations'] as const;

@Component({
  selector: 'app-reports-page',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTabsModule,
    ReportsOverviewTabComponent,
    ReportsCashflowTabComponent,
    ReportsBudgetsTabComponent,
    ReportsInvoicesTabComponent,
    ReportsRiskTabComponent,
    ReportsForecastTabComponent,
    ReportsOperationsTabComponent
  ],
  template: `
    <section class="page-shell">
      <div class="reports-layout">
        <header class="reports-header">
          <div class="reports-title">
            <span class="section-label">Analysis > Financial Reports</span>
            <h1 class="page-title">Performance Reports</h1>
            <p class="page-subtitle">Scalable report workspace with domain drill-down tabs.</p>
          </div>

          <div class="header-actions">
            <button mat-flat-button type="button" class="full-export" (click)="exportCsv('full')" [disabled]="!activeWorkspaceId()">
              <mat-icon aria-hidden="true">download</mat-icon>
              Full Export
            </button>
          </div>
        </header>

        <mat-card appearance="outlined" class="filters-card">
          <mat-card-content>
            <div class="filters-row">
              <mat-form-field appearance="outline">
                <mat-label>Date Range</mat-label>
                <mat-select [ngModel]="rangePreset()" (ngModelChange)="setPreset($event)">
                  <mat-option value="LAST_6_MONTHS">Last 6 Months</mat-option>
                  <mat-option value="LAST_30_DAYS">Last 30 Days</mat-option>
                  <mat-option value="THIS_MONTH">This Month</mat-option>
                  <mat-option value="CUSTOM">Custom</mat-option>
                </mat-select>
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Account</mat-label>
                <mat-select [ngModel]="accountId()" (ngModelChange)="accountId.set($event)">
                  <mat-option value="">All Accounts</mat-option>
                  @for (account of accountService.accounts(); track account.id) {
                    <mat-option [value]="account.id">{{ account.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Category</mat-label>
                <mat-select [ngModel]="categoryId()" (ngModelChange)="categoryId.set($event)">
                  <mat-option value="">All Categories</mat-option>
                  @for (row of spendingQuery.data() ?? []; track row.categoryId) {
                    <mat-option [value]="row.categoryId">{{ row.categoryName }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Currency</mat-label>
                <mat-select [ngModel]="currency()" (ngModelChange)="currency.set($event)">
                  <mat-option value="">All Currencies</mat-option>
                  @for (ccy of currencyOptions(); track ccy) {
                    <mat-option [value]="ccy">{{ ccy }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Member</mat-label>
                <mat-select [ngModel]="memberSubject()" (ngModelChange)="memberSubject.set($event)">
                  <mat-option value="">All Members</mat-option>
                  @for (member of memberOptions(); track member.userSubject) {
                    <mat-option [value]="member.userSubject">{{ member.email }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            </div>

            @if (rangePreset() === 'CUSTOM') {
              <div class="custom-row">
                <mat-form-field appearance="outline">
                  <mat-label>From</mat-label>
                  <input matInput type="date" [ngModel]="from()" (ngModelChange)="from.set($event)" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>To</mat-label>
                  <input matInput type="date" [ngModel]="to()" (ngModelChange)="to.set($event)" />
                </mat-form-field>
              </div>
            }
          </mat-card-content>
        </mat-card>

        @if (!activeWorkspaceId()) {
          <div class="warning-alert">
            <div>
              <strong>Select or create a workspace to view reports.</strong>
              <span>Report data is scoped to the active workspace.</span>
            </div>
            <a mat-flat-button routerLink="/workspaces">Go to Workspace</a>
          </div>
        } @else {
          <mat-card appearance="outlined" class="tabs-card">
            <mat-card-content>
              <mat-tab-group [selectedIndex]="activeTabIndex()" (selectedIndexChange)="onTabChange($event)" animationDuration="0ms">
                <mat-tab label="Overview">
                  <app-reports-overview-tab
                    [incomeExpense]="incomeExpenseQuery.data() ?? []"
                    [insights]="insightsQuery.data() ?? null"
                    [currencyCode]="currencyCode()"
                    (export)="exportCsv($event)"
                  />
                </mat-tab>
                <mat-tab label="Cashflow">
                  <app-reports-cashflow-tab
                    [cashFlow]="cashFlowQuery.data() ?? []"
                    [insights]="insightsQuery.data() ?? null"
                    [currencyCode]="currencyCode()"
                  />
                </mat-tab>
                <mat-tab label="Budgets">
                  <app-reports-budgets-tab
                    [spending]="spendingQuery.data() ?? []"
                    [insights]="insightsQuery.data() ?? null"
                    [currencyCode]="currencyCode()"
                  />
                </mat-tab>
                <mat-tab label="Invoices">
                  <app-reports-invoices-tab
                    [unpaidInvoices]="unpaidInvoicesQuery.data() ?? []"
                    [insights]="insightsQuery.data() ?? null"
                    [currencyCode]="currencyCode()"
                  />
                </mat-tab>
                <mat-tab label="Risk">
                  <app-reports-risk-tab
                    [insights]="insightsQuery.data() ?? null"
                    [currencyCode]="currencyCode()"
                    [from]="from()"
                    [to]="to()"
                  />
                </mat-tab>
                <mat-tab label="Forecast">
                  <app-reports-forecast-tab [insights]="insightsQuery.data() ?? null" [currencyCode]="currencyCode()" />
                </mat-tab>
                <mat-tab label="Operations">
                  <app-reports-operations-tab
                    [insights]="insightsQuery.data() ?? null"
                    [topCustomers]="topCustomersQuery.data() ?? []"
                    [currencyCode]="currencyCode()"
                  />
                </mat-tab>
              </mat-tab-group>
            </mat-card-content>
          </mat-card>
        }
      </div>
    </section>
  `,
  styles: [`
    .reports-layout { width:min(1240px,100%); margin:0 auto; display:grid; gap:16px; }
    .reports-header { display:flex; justify-content:space-between; align-items:flex-start; gap:16px; }
    .header-actions { display:flex; align-items:center; }
    .full-export { height:40px; border-radius:10px; font-weight:900; text-transform:none; }
    .filters-card mat-card-content, .tabs-card mat-card-content { padding:16px !important; }
    .filters-row { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:12px; }
    .custom-row { margin-top:8px; display:flex; gap:12px; }
    .warning-alert {
      display:flex; align-items:center; justify-content:space-between; gap:16px;
      padding:14px 16px; border:1px solid #fed7aa; border-radius:8px; background:#fff7ed; color:#92400e;
    }
    .warning-alert strong,.warning-alert span { display:block; }
    .warning-alert span { margin-top:3px; color:#9a3412; font-size:13px; }
    @media (max-width:1100px){
      .filters-row { grid-template-columns:repeat(3,minmax(0,1fr)); }
    }
    @media (max-width:980px){
      .reports-header { flex-direction:column; }
      .filters-row { grid-template-columns:1fr 1fr; }
      .custom-row { flex-direction:column; }
    }
    @media (max-width:640px){
      .filters-row { grid-template-columns:1fr; }
    }
  `]
})
export class ReportsPageComponent {
  readonly reportService = inject(ReportService);
  readonly accountService = inject(AccountService);
  readonly workspaceService = inject(WorkspaceService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly today = new Date();
  readonly rangePreset = signal<RangePreset>('LAST_6_MONTHS');
  readonly from = signal(this.startOfMonthOffset(-5).toISOString().slice(0, 10));
  readonly to = signal(this.today.toISOString().slice(0, 10));
  readonly accountId = signal('');
  readonly categoryId = signal('');
  readonly currency = signal('');
  readonly memberSubject = signal('');
  readonly activeTabIndex = signal(0);

  readonly activeWorkspaceId = computed(() => this.workspaceService.activeWorkspace()?.id ?? null);
  readonly memberOptions = computed(() => this.workspaceService.workspaceDetailQuery.data()?.members ?? []);
  readonly currencyOptions = computed(() =>
    Array.from(new Set(this.accountService.accounts().map((account) => account.currency))).sort((a, b) => a.localeCompare(b))
  );
  readonly currencyCode = computed(() => this.currency() || this.accountService.accounts()[0]?.currency || 'USD');

  readonly filters = computed<ReportFilters>(() => ({
    from: this.from(),
    to: this.to(),
    accountId: this.accountId() || undefined,
    categoryId: this.categoryId() || undefined,
    currency: this.currency() || undefined,
    member: this.memberSubject() || undefined
  }));

  readonly incomeExpenseQuery = injectQuery(() => ({
    queryKey: ['report-income-expense', this.activeWorkspaceId(), this.filters()],
    queryFn: () => this.reportService.incomeExpense(this.filters()),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly spendingQuery = injectQuery(() => ({
    queryKey: ['report-spending-category', this.activeWorkspaceId(), this.filters()],
    queryFn: () => this.reportService.spendingByCategory(this.filters()),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly cashFlowQuery = injectQuery(() => ({
    queryKey: ['report-cash-flow', this.activeWorkspaceId(), this.filters()],
    queryFn: () => this.reportService.cashFlow(this.filters()),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly unpaidInvoicesQuery = injectQuery(() => ({
    queryKey: ['report-unpaid-invoices', this.activeWorkspaceId(), this.filters()],
    queryFn: () => this.reportService.unpaidInvoices(this.filters()),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly topCustomersQuery = injectQuery(() => ({
    queryKey: ['report-top-customers', this.activeWorkspaceId(), this.filters()],
    queryFn: () => this.reportService.topCustomers(this.filters()),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly insightsQuery = injectQuery(() => ({
    queryKey: ['report-insights', this.activeWorkspaceId(), this.filters()],
    queryFn: () => this.reportService.insights(this.filters()),
    enabled: !!this.activeWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  constructor() {
    effect(() => {
      const workspaceId = this.activeWorkspaceId();
      const tabFromUrl = this.route.snapshot.queryParamMap.get('tab');
      const indexFromUrl = this.tabKeyToIndex(tabFromUrl);
      if (indexFromUrl !== null) {
        if (this.activeTabIndex() !== indexFromUrl) {
          this.activeTabIndex.set(indexFromUrl);
        }
        return;
      }

      const scopedKey = this.tabStorageKey(workspaceId);
      const stored = localStorage.getItem(scopedKey) ?? localStorage.getItem(reportsTabStorageBaseKey);
      if (stored == null) {
        return;
      }
      const parsed = Number(stored);
      if (Number.isInteger(parsed) && parsed >= 0 && parsed <= reportTabKeys.length - 1 && parsed !== this.activeTabIndex()) {
        this.activeTabIndex.set(parsed);
        this.syncTabToUrl(parsed);
      }
    });

    effect(() => {
      const workspaceId = this.activeWorkspaceId();
      const scopedKey = this.tabStorageKey(workspaceId);
      localStorage.setItem(scopedKey, String(this.activeTabIndex()));
      localStorage.setItem(reportsTabStorageBaseKey, String(this.activeTabIndex()));
    });
  }

  exportCsv(report: string): void {
    void this.reportService.downloadCsv(report, this.filters());
  }

  onTabChange(index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= reportTabKeys.length) {
      return;
    }
    this.activeTabIndex.set(index);
    this.syncTabToUrl(index);
  }

  setPreset(value: RangePreset): void {
    this.rangePreset.set(value);
    if (value === 'CUSTOM') return;
    const today = new Date();
    if (value === 'LAST_30_DAYS') {
      const from = new Date(today);
      from.setDate(from.getDate() - 29);
      this.from.set(from.toISOString().slice(0, 10));
      this.to.set(today.toISOString().slice(0, 10));
      return;
    }
    if (value === 'THIS_MONTH') {
      this.from.set(new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10));
      this.to.set(today.toISOString().slice(0, 10));
      return;
    }
    this.from.set(this.startOfMonthOffset(-5).toISOString().slice(0, 10));
    this.to.set(today.toISOString().slice(0, 10));
  }

  private startOfMonthOffset(monthOffset: number): Date {
    return new Date(this.today.getFullYear(), this.today.getMonth() + monthOffset, 1);
  }

  private tabStorageKey(workspaceId: string | null): string {
    return workspaceId ? `${reportsTabStorageBaseKey}.${workspaceId}` : reportsTabStorageBaseKey;
  }

  private syncTabToUrl(index: number): void {
    const key = reportTabKeys[index] ?? reportTabKeys[0];
    if (this.route.snapshot.queryParamMap.get('tab') === key) {
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: key },
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
  }

  private tabKeyToIndex(tabKey: string | null): number | null {
    if (!tabKey) return null;
    const index = reportTabKeys.indexOf(tabKey as (typeof reportTabKeys)[number]);
    return index >= 0 ? index : null;
  }
}
