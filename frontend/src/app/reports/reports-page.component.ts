import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';
import { ActivatedRoute, Router } from '@angular/router';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { NotifyService } from '../shared/notify.service';
import { PageHeaderComponent } from '../shared/ui/page-header.component';
import { toIsoDate } from '../shared/utils/date.utils';
import { WorkspaceService } from '../workspaces/workspace.service';
import { ReportFilters } from './report.models';
import { ReportService } from './report.service';
import { ReportsCashFlowComponent } from './reports-cash-flow.component';
import { anyDueDate, ReportsInvoicesComponent } from './reports-invoices.component';
import { ReportsOverviewComponent } from './reports-overview.component';
import { ReportsSpendingComponent } from './reports-spending.component';

type Period = 'THIS_MONTH' | 'LAST_6' | 'LAST_12' | 'THIS_YEAR' | 'CUSTOM';
type Tab = 'overview' | 'spending' | 'cashflow' | 'invoices';

@Component({
  selector: 'app-reports-page',
  imports: [
    FormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatMenuModule, MatSelectModule,
    MatTabsModule, PageHeaderComponent, ReportsCashFlowComponent, ReportsInvoicesComponent, ReportsOverviewComponent,
    ReportsSpendingComponent, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header [heading]="'Reports' | t">
        <button mat-stroked-button type="button" [matMenuTriggerFor]="exportMenu">
          <mat-icon fontSet="material-icons-outlined">download</mat-icon>{{ 'Export CSV' | t }}
        </button>
        <mat-menu #exportMenu="matMenu">
          @for (item of exports; track item.report) {
            <button mat-menu-item type="button" (click)="download(item.report)">{{ item.label | t }}</button>
          }
        </mat-menu>
      </app-page-header>

      <div class="toolbar">
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'Period' | t }}</mat-label>
          <mat-select [ngModel]="period()" (ngModelChange)="setPeriod($event)">
            @for (option of periods; track option.value) {
              <mat-option [value]="option.value">{{ option.label | t }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        @if (period() === 'CUSTOM') {
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'From' | t }}</mat-label>
            <input matInput type="date" [max]="to()" [ngModel]="from()" (ngModelChange)="$event && from.set($event)" />
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'To' | t }}</mat-label>
            <input matInput type="date" [min]="from()" [ngModel]="to()" (ngModelChange)="$event && to.set($event)" />
          </mat-form-field>
        }
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'Account' | t }}</mat-label>
          <mat-select [ngModel]="accountId()" (ngModelChange)="accountId.set($event)">
            <mat-option value="">{{ 'All' | t }}</mat-option>
            @for (account of accounts.accounts(); track account.id) {
              <mat-option [value]="account.id">{{ account.name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ 'Category' | t }}</mat-label>
          <mat-select [ngModel]="categoryId()" (ngModelChange)="categoryId.set($event)">
            <mat-option value="">{{ 'All' | t }}</mat-option>
            @for (category of categories.categories(); track category.id) {
              <mat-option [value]="category.id">{{ categories.label(category.name, category.isDefault) }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        @if (members().length > 1) {
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'Member' | t }}</mat-label>
            <mat-select [ngModel]="member()" (ngModelChange)="member.set($event)">
              <mat-option value="">{{ 'All' | t }}</mat-option>
              @for (person of members(); track person.id) {
                <mat-option [value]="person.userSubject">{{ person.email }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        }
        @if (currencies().length > 1) {
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ 'Currency' | t }}</mat-label>
            <mat-select [ngModel]="currency()" (ngModelChange)="chosenCurrency.set($event)">
              @for (option of currencies(); track option) {
                <mat-option [value]="option">{{ option }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        }
      </div>

      <nav mat-tab-nav-bar mat-stretch-tabs="false" [tabPanel]="panel" [attr.aria-label]="'Reports' | t">
        @for (item of tabs; track item.value) {
          <button mat-tab-link type="button" [active]="tab() === item.value" (click)="show(item.value)">{{ item.label | t }}</button>
        }
      </nav>
      <mat-tab-nav-panel #panel>
        @if (workspace.apiWorkspaceId() && accounts.accountsQuery.isSuccess()) {
          @switch (tab()) {
            @case ('overview') { <app-reports-overview [filters]="filters()" [currency]="currency()" /> }
            @case ('spending') { <app-reports-spending [filters]="filters()" [currency]="currency()" /> }
            @case ('cashflow') { <app-reports-cash-flow [filters]="filters()" [currency]="currency()" /> }
            @case ('invoices') { <app-reports-invoices [filters]="filters()" [currency]="currency()" /> }
          }
        }
      </mat-tab-nav-panel>
    </div>
  `,
  styles: `
    .toolbar { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 8px; }
    @media (max-width: 800px) { .toolbar { grid-template-columns: repeat(2, minmax(0, 1fr)); } button[mat-tab-link] { min-width: 0; padding: 0 8px; letter-spacing: -0.01em; } }
    mat-tab-nav-panel { display: block; min-width: 0; }
  `
})
export class ReportsPageComponent {
  private readonly reports = inject(ReportService);
  private readonly notify = inject(NotifyService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly accounts = inject(AccountService);
  readonly categories = inject(CategoryService);
  readonly workspace = inject(WorkspaceService);

  readonly tabs: { value: Tab; label: string }[] = [
    { value: 'overview', label: 'Overview' },
    { value: 'spending', label: 'Spending' },
    { value: 'cashflow', label: 'Cash flow' },
    { value: 'invoices', label: 'Invoices' }
  ];
  readonly periods: { value: Period; label: string }[] = [
    { value: 'THIS_MONTH', label: 'This month' },
    { value: 'LAST_6', label: 'Last 6 months' },
    { value: 'LAST_12', label: 'Last 12 months' },
    { value: 'THIS_YEAR', label: 'This year' },
    { value: 'CUSTOM', label: 'Custom dates' }
  ];
  readonly exports = [
    { report: 'full', label: 'Full report' },
    { report: 'income-expense', label: 'Income and spending' },
    { report: 'spending-by-category', label: 'Spending by category' },
    { report: 'cash-flow', label: 'Cash flow' },
    { report: 'unpaid-invoices', label: 'Unpaid invoices' }
  ];

  readonly tab = signal<Tab>(
    this.tabs.find((item) => item.value === this.route.snapshot.queryParamMap.get('tab'))?.value ?? 'overview'
  );
  readonly period = signal<Period>('LAST_6');
  readonly from = signal('');
  readonly to = signal('');
  readonly accountId = signal('');
  readonly categoryId = signal('');
  readonly member = signal('');
  readonly chosenCurrency = signal('');

  readonly members = computed(() => this.workspace.workspaceDetailQuery.data()?.members ?? []);
  readonly currencies = computed(() => [...new Set(this.accounts.accounts().map((account) => account.currency))].sort());
  /** One currency at a time, because sums across currencies would be meaningless. */
  readonly currency = computed(() => {
    const account = this.accounts.accounts().find((item) => item.id === this.accountId());
    return account?.currency ?? (this.chosenCurrency() || this.accounts.mainCurrency());
  });
  readonly filters = computed<ReportFilters>(() => ({
    from: this.from(),
    to: this.to(),
    accountId: this.accountId() || undefined,
    categoryId: this.categoryId() || undefined,
    member: this.member() || undefined,
    currency: this.currency()
  }));

  constructor() {
    this.setPeriod('LAST_6');
  }

  setPeriod(period: Period): void {
    this.period.set(period);
    if (period === 'CUSTOM') return;
    const today = new Date();
    const firstMonth = {
      THIS_MONTH: today.getMonth(),
      LAST_6: today.getMonth() - 5,
      LAST_12: today.getMonth() - 11,
      THIS_YEAR: 0
    }[period];
    this.from.set(toIsoDate(new Date(today.getFullYear(), firstMonth, 1)));
    this.to.set(toIsoDate(today));
  }

  show(tab: Tab): void {
    this.tab.set(tab);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tab }, replaceUrl: true });
  }

  async download(report: string): Promise<void> {
    await this.notify.run(() => this.reports.downloadCsv(report, report === 'unpaid-invoices' ? { ...this.filters(), ...anyDueDate } : this.filters()), 'Report downloaded');
  }
}
