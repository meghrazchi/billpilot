import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { MoneyPipe } from '../shared/format';
import { FormDialog } from '../shared/form-dialog';
import { DialogActionsComponent } from '../shared/ui/dialog-actions.component';
import { toIsoDate } from '../shared/utils/date.utils';
import { Invoice } from './invoice.models';
import { InvoiceService } from './invoice.service';

/** Records a payment and, unless the money is already booked, adds it to an account as income. */
@Component({
  selector: 'app-payment-dialog',
  imports: [
    DialogActionsComponent, FormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, MoneyPipe,
    TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form #form="ngForm" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ 'Record payment' | t }}</h2>
      <mat-dialog-content>
        <div class="form">
          <mat-form-field appearance="outline" class="half">
            <mat-label>{{ 'Amount' | t }}</mat-label>
            <input matInput name="amount" type="number" min="0.01" [max]="invoice.outstandingAmount" step="0.01" inputmode="decimal" [(ngModel)]="amount" required />
            <span matTextSuffix>{{ invoice.currency }}</span>
            <mat-hint>{{ '{amount} open' | t: { amount: (invoice.outstandingAmount | money: invoice.currency) } }}</mat-hint>
          </mat-form-field>
          <mat-form-field appearance="outline" class="half">
            <mat-label>{{ 'Date' | t }}</mat-label>
            <input matInput name="date" type="date" [(ngModel)]="paidAt" required />
          </mat-form-field>
          <mat-form-field appearance="outline" class="account" subscriptSizing="dynamic">
            <mat-label>{{ 'Received in' | t }}</mat-label>
            <mat-select name="account" [ngModel]="accountId()" (ngModelChange)="accountId.set($event)">
              @for (account of accountOptions(); track account.id) {
                <mat-option [value]="account.id">{{ account.name }}</mat-option>
              }
              <mat-option value="">{{ 'Do not change an account' | t }}</mat-option>
            </mat-select>
            <mat-hint>{{ (accountId() ? 'The amount is added to this account as income.' : 'For money that is already in your transactions.') | t }}</mat-hint>
          </mat-form-field>
          @if (accountId()) {
            <mat-form-field appearance="outline">
              <mat-label>{{ 'Category' | t }}</mat-label>
              <mat-select name="category" [(ngModel)]="categoryId" required>
                @for (category of categoryOptions(); track category.id) {
                  <mat-option [value]="category.id">{{ categories.label(category.name, category.isDefault) }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }
          <mat-form-field appearance="outline">
            <mat-label>{{ 'Reference (optional)' | t }}</mat-label>
            <input matInput name="reference" [(ngModel)]="reference" maxlength="255" autocomplete="off" />
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <app-dialog-actions [saving]="saving()" [error]="error()" [invalid]="form.invalid || !accounts.accountsQuery.isSuccess()" />
    </form>
  `,
  styles: `.account { margin-block: 4px 12px; }`
})
export class PaymentDialogComponent extends FormDialog {
  private readonly invoices = inject(InvoiceService);
  readonly accounts = inject(AccountService);
  readonly categories = inject(CategoryService);
  readonly invoice = inject<{ invoice: Invoice }>(MAT_DIALOG_DATA).invoice;
  private readonly requestId = crypto.randomUUID();

  readonly accountOptions = computed(() =>
    this.accounts.activeAccounts().filter((account) => account.currency === this.invoice.currency)
  );
  readonly categoryOptions = computed(() =>
    this.categories.categories().filter((category) => category.type === 'INCOME' && !category.isArchived)
  );
  /** Follows the accounts, which may still be loading when the dialog opens. */
  readonly accountId = linkedSignal(() => this.accountOptions()[0]?.id ?? '');
  amount: number | null = this.invoice.outstandingAmount;
  paidAt = toIsoDate(new Date());
  categoryId = '';
  reference = '';

  save(): Promise<void> {
    const accountId = this.accountId() || null;
    return this.submit(() =>
      this.invoices.payMutation.mutateAsync({
        invoiceId: this.invoice.id,
        request: {
          amount: Number(this.amount),
          paidAt: this.paidAt,
          reference: this.reference.trim() || null,
          accountId,
          categoryId: accountId ? this.categoryId : null,
          requestId: this.requestId
        }
      })
    );
  }
}
