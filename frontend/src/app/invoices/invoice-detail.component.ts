import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { DialogsService } from '../shared/dialogs.service';
import { DayPipe, Formatter, MoneyPipe } from '../shared/format';
import { NotifyService } from '../shared/notify.service';
import { EmptyStateComponent } from '../shared/ui/empty-state.component';
import { PageHeaderComponent } from '../shared/ui/page-header.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { WorkspaceService } from '../workspaces/workspace.service';
import { InvoiceDialogComponent } from './invoice-dialog.component';
import { InvoiceStatusComponent } from './invoice-status.component';
import { Invoice, InvoicePayment } from './invoice.models';
import { InvoiceService } from './invoice.service';
import { PaymentDialogComponent } from './payment-dialog.component';

@Component({
  selector: 'app-invoice-detail',
  imports: [
    DayPipe, EmptyStateComponent, InvoiceStatusComponent, MatButtonModule, MatIconModule, MatMenuModule, MoneyPipe,
    PageHeaderComponent, QueryStateComponent, RouterLink, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="top">
        <a class="back" routerLink="/invoices">← {{ 'Invoices' | t }}</a>
        @if (invoice(); as invoice) {
          <app-invoice-status [status]="invoice.status" />
        }
      </div>
      @if (invoice(); as invoice) {
        <app-page-header [heading]="invoice.customerName" [subheading]="invoice.description ?? ''">
          @if (workspace.canEdit()) {
            <button mat-stroked-button type="button" (click)="edit(invoice)">{{ 'Edit' | t }}</button>
            @if (invoice.status === 'DRAFT') {
              <button mat-flat-button type="button" (click)="send(invoice)">{{ 'Mark as sent' | t }}</button>
            } @else if (isOpen()) {
              <button mat-flat-button type="button" (click)="pay(invoice)">{{ 'Record payment' | t }}</button>
            }
            <button mat-icon-button type="button" [matMenuTriggerFor]="menu" [attr.aria-label]="'More actions' | t">
              <mat-icon fontSet="material-icons-outlined">more_vert</mat-icon>
            </button>
            <mat-menu #menu="matMenu">
              @if (isOpen()) {
                <button mat-menu-item type="button" (click)="noteReminder(invoice)">{{ 'Note a reminder' | t }}</button>
              }
              @if (invoice.status === 'CANCELLED') {
                <button mat-menu-item type="button" (click)="reopen(invoice)">{{ 'Reopen' | t }}</button>
              } @else if (invoice.status !== 'PAID') {
                <button mat-menu-item type="button" (click)="cancel(invoice)">{{ 'Cancel invoice' | t }}</button>
              }
              <button mat-menu-item type="button" [disabled]="payments().length > 0" (click)="remove(invoice)">{{ 'Delete' | t }}</button>
            </mat-menu>
          }
        </app-page-header>

        <div class="stats">
          <div class="stat">
            <span>{{ 'Amount' | t }}</span>
            <strong>{{ invoice.amount | money: invoice.currency }}</strong>
            <small>{{ 'Issued {date}' | t: { date: (invoice.issueDate | day) } }}</small>
          </div>
          <div class="stat">
            <span>{{ 'Paid' | t }}</span>
            <strong>{{ invoice.paidAmount | money: invoice.currency }}</strong>
            @if (invoice.settledAt) {
              <small>{{ 'Paid on {date}' | t: { date: (invoice.settledAt | day) } }}</small>
            }
          </div>
          @if (invoice.status !== 'PAID' && invoice.status !== 'CANCELLED') {
            <div class="stat">
              <span>{{ 'Still open' | t }}</span>
              <strong [class.bad]="invoice.status === 'OVERDUE'">{{ invoice.outstandingAmount | money: invoice.currency }}</strong>
              <small>{{ 'Due {date}' | t: { date: (invoice.dueDate | day) } }}</small>
            </div>
          }
        </div>

        @if (invoice.reminderCount && isOpen()) {
          <p class="notice">
            {{ 'Last reminder on {date}, {count} in total.' | t: { date: (invoice.lastReminderAt! | day), count: invoice.reminderCount } }}
          </p>
        }

        <section class="card flush">
          <div class="card-head"><h2>{{ 'Payments' | t }}</h2></div>
          <ul class="rows">
            @for (payment of payments(); track payment.id) {
              <li class="row">
                <div class="row-main">
                  <span class="row-title">{{ payment.paidAt | day }}</span>
                  <span class="row-meta">{{ details(payment) }}</span>
                </div>
                <span class="amount">{{ payment.amount | money: invoice.currency }}</span>
                @if (workspace.canEdit()) {
                  <button mat-icon-button type="button" (click)="removePayment(invoice, payment)" [attr.aria-label]="'Remove payment of {amount}' | t: { amount: (payment.amount | money: invoice.currency) }">
                    <mat-icon fontSet="material-icons-outlined">delete</mat-icon>
                  </button>
                }
              </li>
            } @empty {
              <li><app-empty-state icon="payments" [heading]="'No payments yet' | t" /></li>
            }
          </ul>
        </section>

        @if (invoice.notes) {
          <section class="card">
            <div class="card-head"><h2>{{ 'Notes' | t }}</h2></div>
            <p class="notes">{{ invoice.notes }}</p>
          </section>
        }
      } @else {
        <div class="card"><app-query-state [query]="query" /></div>
      }
    </div>
  `,
  styles: `
    .top { display: flex; align-items: center; gap: 12px; margin-bottom: -28px; font-size: 14px; }
    .top .back { margin: 0; }
    .notes { white-space: pre-line; overflow-wrap: anywhere; }
  `
})
export class InvoiceDetailComponent {
  private readonly invoices = inject(InvoiceService);
  private readonly dialogs = inject(DialogsService);
  private readonly notify = inject(NotifyService);
  private readonly i18n = inject(I18nService);
  private readonly formatter = inject(Formatter);
  private readonly router = inject(Router);
  readonly workspace = inject(WorkspaceService);
  private readonly invoiceId = inject(ActivatedRoute).snapshot.paramMap.get('invoiceId') ?? '';

  readonly query = injectQuery(() => ({
    queryKey: ['invoice', this.invoiceId],
    queryFn: () => this.invoices.detail(this.invoiceId)
  }));
  readonly invoice = computed(() => this.query.data()?.invoice);
  readonly payments = computed(() => this.query.data()?.payments ?? []);
  readonly isOpen = computed(() => ['SENT', 'PARTIALLY_PAID', 'OVERDUE'].includes(this.invoice()?.status ?? ''));

  details(payment: InvoicePayment): string {
    return [payment.accountName ?? this.i18n.t('No account changed'), payment.reference].filter(Boolean).join(' · ');
  }

  async edit(invoice: Invoice): Promise<void> {
    if (await this.dialogs.open(InvoiceDialogComponent, { invoice })) this.notify.show('Invoice saved');
  }

  async pay(invoice: Invoice): Promise<void> {
    if (await this.dialogs.open(PaymentDialogComponent, { invoice })) this.notify.show('Payment recorded');
  }

  send(invoice: Invoice): Promise<boolean> {
    return this.notify.run(() => this.invoices.setStatus(invoice, 'SENT'), 'Marked as sent');
  }

  reopen(invoice: Invoice): Promise<boolean> {
    return this.notify.run(() => this.invoices.setStatus(invoice, 'SENT'), 'Invoice reopened');
  }

  noteReminder(invoice: Invoice): Promise<boolean> {
    return this.notify.run(() => this.invoices.noteReminderMutation.mutateAsync(invoice.id), 'Reminder noted');
  }

  async cancel(invoice: Invoice): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: this.i18n.t('Cancel this invoice?'),
      message: this.i18n.t('It no longer counts as unpaid. You can reopen it later.'),
      action: this.i18n.t('Cancel invoice')
    });
    if (confirmed) await this.notify.run(() => this.invoices.cancelMutation.mutateAsync(invoice.id), 'Invoice cancelled');
  }

  async remove(invoice: Invoice): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: this.i18n.t('Delete this invoice?'),
      message: this.i18n.t('This cannot be undone.'),
      action: this.i18n.t('Delete')
    });
    if (!confirmed) return;
    if (await this.notify.run(() => this.invoices.deleteMutation.mutateAsync(invoice.id), 'Invoice deleted')) {
      void this.router.navigateByUrl('/invoices');
    }
  }

  async removePayment(invoice: Invoice, payment: InvoicePayment): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: this.i18n.t('Remove payment of {amount}?', { amount: this.formatter.money(payment.amount, invoice.currency) }),
      message: this.i18n.t('The invoice is open again. If the payment was added to an account, it is taken off there too.'),
      action: this.i18n.t('Remove')
    });
    if (!confirmed) return;
    await this.notify.run(
      () => this.invoices.removePaymentMutation.mutateAsync({ invoiceId: invoice.id, paymentId: payment.id }),
      'Payment removed'
    );
  }
}
