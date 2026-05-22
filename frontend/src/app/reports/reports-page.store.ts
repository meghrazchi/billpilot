import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { AccountService } from '../accounts/account.service';
import { WorkspaceService } from '../workspaces/workspace.service';
import { toIsoDate } from '../shared/utils/date.utils';
import { ReportFilters } from './report.models';
import { ReportService } from './report.service';

type RangePreset = 'LAST_6_MONTHS' | 'LAST_30_DAYS' | 'THIS_MONTH' | 'CUSTOM';
const reportsTabStorageBaseKey = 'billpilot.reports.activeTab';
const reportTabKeys = ['overview', 'cashflow', 'budgets', 'invoices', 'risk', 'forecast', 'operations'] as const;

@Injectable()
export class ReportsPageStore {
  readonly reportService = inject(ReportService);
  readonly accountService = inject(AccountService);
  readonly workspaceService = inject(WorkspaceService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly today = new Date();
  readonly rangePreset = signal<RangePreset>('LAST_6_MONTHS');
  readonly from = signal(toIsoDate(this.startOfMonthOffset(-5)));
  readonly to = signal(toIsoDate(this.today));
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
      this.from.set(toIsoDate(from));
      this.to.set(toIsoDate(today));
      return;
    }
    if (value === 'THIS_MONTH') {
      this.from.set(toIsoDate(new Date(today.getFullYear(), today.getMonth(), 1)));
      this.to.set(toIsoDate(today));
      return;
    }
    this.from.set(toIsoDate(this.startOfMonthOffset(-5)));
    this.to.set(toIsoDate(today));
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
