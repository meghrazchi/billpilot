import { ChangeDetectionStrategy, Component, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { injectQuery, keepPreviousData } from '@tanstack/angular-query-experimental';
import { TranslatePipe } from '../i18n/translate.pipe';
import { DialogsService } from '../shared/dialogs.service';
import { DayPipe, MoneyPipe } from '../shared/format';
import { NotifyService } from '../shared/notify.service';
import { EmptyStateComponent } from '../shared/ui/empty-state.component';
import { PageHeaderComponent } from '../shared/ui/page-header.component';
import { PagerComponent } from '../shared/ui/pager.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { WorkspaceService } from '../workspaces/workspace.service';
import { InvoiceDialogComponent } from './invoice-dialog.component';
import { InvoiceStatusComponent } from './invoice-status.component';
import { InvoiceStatus } from './invoice.models';
import { InvoiceService } from './invoice.service';

interface View {
  label: string;
  status: InvoiceStatus[];
  empty: string;
}

const views: View[] = [
  { label: 'Unpaid', status: ['SENT', 'PARTIALLY_PAID', 'OVERDUE'], empty: 'No unpaid invoices' },
  { label: 'Drafts', status: ['DRAFT'], empty: 'No drafts' },
  { label: 'Paid', status: ['PAID'], empty: 'No paid invoices' },
  { label: 'All', status: [], empty: 'No invoices yet' }
];

@Component({
  selector: 'app-invoice-list',
  imports: [
    DayPipe, EmptyStateComponent, FormsModule, InvoiceStatusComponent, MatButtonModule, MatButtonToggleModule,
    MatFormFieldModule, MatIconModule, MatInputModule, MoneyPipe, PageHeaderComponent, PagerComponent,
    QueryStateComponent, RouterLink, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header [heading]="'Invoices' | t">
        @if (workspace.canEdit()) {
          <button mat-flat-button type="button" (click)="add()">{{ 'New invoice' | t }}</button>
        }
      </app-page-header>

      @if (summary.data()?.length) {
        <div class="stats">
          @for (total of summary.data(); track total.currency) {
            <div class="stat">
              <span>{{ 'Unpaid' | t }}</span>
              <strong>{{ total.openTotal | money: total.currency }}</strong>
            </div>
            <div class="stat">
              <span>{{ 'Overdue' | t }}</span>
              <strong [class.bad]="total.overdueCount > 0">{{ total.overdueTotal | money: total.currency }}</strong>
            </div>
          }
        </div>
      }

      <div class="toolbar">
        <mat-button-toggle-group class="toggle" hideSingleSelectionIndicator [attr.aria-label]="'Status' | t" [ngModel]="view()" (ngModelChange)="show($event)">
          @for (option of views; track option.label) {
            <mat-button-toggle [value]="option">{{ option.label | t }}</mat-button-toggle>
          }
        </mat-button-toggle-group>
        <mat-form-field appearance="outline" class="search" subscriptSizing="dynamic">
          <mat-icon matPrefix fontSet="material-icons-outlined">search</mat-icon>
          <input matInput type="search" [placeholder]="'Search' | t" [attr.aria-label]="'Search invoices' | t" [ngModel]="search()" (ngModelChange)="search.set($event)" />
        </mat-form-field>
      </div>

      <section class="card flush">
        @if (query.data(); as result) {
          <ul class="rows">
            @for (invoice of result.items; track invoice.id) {
              <li class="row">
                <div class="row-main">
                  <a class="row-title" [routerLink]="['/invoices', invoice.id]">{{ invoice.customerName }}</a>
                  <span class="row-meta">
                    @if (invoice.status === 'PAID' && invoice.settledAt) {
                      {{ 'Paid on {date}' | t: { date: (invoice.settledAt | day) } }}
                    } @else {
                      {{ 'Due {date}' | t: { date: (invoice.dueDate | day) } }}
                    }
                    @if (invoice.description) { · {{ invoice.description }} }
                  </span>
                </div>
                <app-invoice-status [status]="invoice.status" />
                <div class="amount">
                  {{ invoice.amount | money: invoice.currency }}
                  @if (invoice.paidAmount > 0 && invoice.outstandingAmount > 0) {
                    <div class="row-meta">{{ '{amount} open' | t: { amount: (invoice.outstandingAmount | money: invoice.currency) } }}</div>
                  }
                </div>
              </li>
            } @empty {
              <li>
                @if (appliedSearch()) {
                  <app-empty-state icon="search" [heading]="'Nothing found' | t" [text]="'Try another name, or search all invoices.' | t" />
                } @else {
                  <app-empty-state icon="request_quote" [heading]="view().empty | t" [text]="'Write down what customers owe you, and record each payment as it arrives.' | t" />
                }
              </li>
            }
          </ul>
          <app-pager [(page)]="page" [size]="pageSize" [total]="result.totalItems" />
        } @else {
          <app-query-state [query]="query" />
        }
      </section>
    </div>
  `,
  styles: `
    .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
    .toolbar .toggle { margin: 0; background: var(--surface); }
    .search { flex: 1 1 220px; }
    @media (max-width: 800px) { .toolbar .toggle { flex: 1 1 100%; } }
  `
})
export class InvoiceListComponent {
  private readonly invoices = inject(InvoiceService);
  private readonly dialogs = inject(DialogsService);
  private readonly notify = inject(NotifyService);
  private readonly router = inject(Router);
  readonly workspace = inject(WorkspaceService);
  readonly views = views;
  readonly pageSize = 25;

  readonly view = signal(views[0]);
  readonly search = signal('');
  readonly appliedSearch = signal('');
  readonly page = signal(0);

  readonly query = injectQuery(() => {
    const filters = { status: this.view().status, search: this.appliedSearch(), page: this.page(), size: this.pageSize };
    return {
      queryKey: ['invoices', this.workspace.apiWorkspaceId(), filters],
      queryFn: () => this.invoices.list(filters),
      enabled: !!this.workspace.apiWorkspaceId(),
      placeholderData: keepPreviousData
    };
  });
  readonly summary = injectQuery(() => ({
    queryKey: ['invoice-summary', this.workspace.apiWorkspaceId()],
    queryFn: () => this.invoices.summary(),
    enabled: !!this.workspace.apiWorkspaceId()
  }));

  constructor() {
    effect((onCleanup) => {
      const text = this.search().trim();
      const timer = setTimeout(() => {
        if (text !== untracked(this.appliedSearch)) {
          this.appliedSearch.set(text);
          this.page.set(0);
        }
      }, 300);
      onCleanup(() => clearTimeout(timer));
    });
  }

  show(view: View): void {
    this.view.set(view);
    this.page.set(0);
  }

  async add(): Promise<void> {
    const id = await this.dialogs.open<string>(InvoiceDialogComponent, {});
    if (!id) return;
    this.notify.show('Invoice created');
    void this.router.navigate(['/invoices', id]);
  }
}
