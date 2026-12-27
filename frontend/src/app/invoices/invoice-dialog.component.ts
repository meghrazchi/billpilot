import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { AccountService } from '../accounts/account.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { FormDialog } from '../shared/form-dialog';
import { currencies } from '../shared/labels';
import { DialogActionsComponent } from '../shared/ui/dialog-actions.component';
import { toIsoDate } from '../shared/utils/date.utils';
import { Invoice, InvoiceRequest } from './invoice.models';
import { InvoiceService } from './invoice.service';

const paymentDays = 14;

/** Creates or edits an invoice. Closes with the id of the invoice. */
@Component({
  selector: 'app-invoice-dialog',
  imports: [
    DialogActionsComponent, FormsModule, MatCheckboxModule, MatDialogModule, MatFormFieldModule, MatInputModule,
    MatSelectModule, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form #form="ngForm" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ (invoice ? 'Edit invoice' : 'New invoice') | t }}</h2>
      <mat-dialog-content>
        <div class="form">
          <mat-form-field appearance="outline">
            <mat-label>{{ 'Customer' | t }}</mat-label>
            <input matInput name="customer" [(ngModel)]="customerName" required maxlength="200" autocomplete="off" />
          </mat-form-field>
          <mat-form-field appearance="outline" class="half">
            <mat-label>{{ 'Amount' | t }}</mat-label>
            <input matInput name="amount" type="number" [min]="smallestAmount" step="0.01" inputmode="decimal" [(ngModel)]="amount" required />
          </mat-form-field>
          <mat-form-field appearance="outline" class="half">
            <mat-label>{{ 'Currency' | t }}</mat-label>
            <mat-select name="currency" [ngModel]="currency()" (ngModelChange)="currency.set($event)" [disabled]="hasPayments">
              @for (option of currencies(); track option) {
                <mat-option [value]="option">{{ option }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline" class="half">
            <mat-label>{{ 'Invoice date' | t }}</mat-label>
            <input matInput name="issueDate" type="date" [(ngModel)]="issueDate" required />
          </mat-form-field>
          <mat-form-field appearance="outline" class="half">
            <mat-label>{{ 'Due date' | t }}</mat-label>
            <input matInput name="dueDate" type="date" [min]="issueDate" [(ngModel)]="dueDate" required />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'Description (optional)' | t }}</mat-label>
            <input matInput name="description" [(ngModel)]="description" maxlength="500" autocomplete="off" />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'Notes (optional)' | t }}</mat-label>
            <textarea matInput name="notes" rows="2" [(ngModel)]="notes"></textarea>
          </mat-form-field>
          @if (!invoice) {
            <mat-checkbox name="draft" [(ngModel)]="draft">{{ 'Keep as a draft, not sent yet' | t }}</mat-checkbox>
          }
        </div>
      </mat-dialog-content>
      <app-dialog-actions [saving]="saving()" [error]="error()" [invalid]="form.invalid" />
    </form>
  `
})
export class InvoiceDialogComponent extends FormDialog<string> {
  private readonly invoices = inject(InvoiceService);
  private readonly accounts = inject(AccountService);
  readonly invoice = inject<{ invoice?: Invoice }>(MAT_DIALOG_DATA).invoice;
  readonly hasPayments = (this.invoice?.paidAmount ?? 0) > 0;
  readonly smallestAmount = Math.max(0.01, this.invoice?.paidAmount ?? 0);
  private readonly requestId = crypto.randomUUID();

  customerName = this.invoice?.customerName ?? '';
  amount: number | null = this.invoice?.amount ?? null;
  readonly currency = linkedSignal(() => this.invoice?.currency ?? this.accounts.mainCurrency());
  issueDate = this.invoice?.issueDate ?? toIsoDate(new Date());
  dueDate = this.invoice?.dueDate ?? toIsoDate(new Date(Date.now() + paymentDays * 86_400_000));
  description = this.invoice?.description ?? '';
  notes = this.invoice?.notes ?? '';
  draft = false;
  readonly currencies = computed(() => [...new Set([this.currency(), ...currencies])]);

  save(): Promise<void> {
    if (this.dueDate < this.issueDate) {
      this.error.set('Due date cannot be before issue date');
      return Promise.resolve();
    }
    const request: InvoiceRequest = {
      customerName: this.customerName.trim(),
      description: this.description.trim() || null,
      notes: this.notes.trim() || null,
      amount: Number(this.amount),
      currency: this.currency(),
      issueDate: this.issueDate,
      dueDate: this.dueDate
    };
    const invoice = this.invoice;
    return this.submit(
      () =>
        invoice
          ? this.invoices.updateMutation.mutateAsync({ invoiceId: invoice.id, request })
          : this.invoices.createMutation.mutateAsync({
              ...request,
              status: this.draft ? 'DRAFT' : 'SENT',
              requestId: this.requestId
            }),
      (saved) => saved.id
    );
  }
}
