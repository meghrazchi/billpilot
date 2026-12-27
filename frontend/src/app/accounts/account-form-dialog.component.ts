import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '../i18n/translate.pipe';
import { FormDialog } from '../shared/form-dialog';
import { accountTypeLabels, currencies } from '../shared/labels';
import { DialogActionsComponent } from '../shared/ui/dialog-actions.component';
import { Account, AccountType } from './account.models';
import { AccountService } from './account.service';

export interface AccountFormDialogData {
  account?: Account;
}

@Component({
  selector: 'app-account-form-dialog',
  imports: [
    DialogActionsComponent, FormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form #form="ngForm" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ (account ? 'Edit account' : 'Add account') | t }}</h2>
      <mat-dialog-content>
        <div class="form">
          <mat-form-field appearance="outline">
            <mat-label>{{ 'Name' | t }}</mat-label>
            <input matInput name="name" [(ngModel)]="name" required maxlength="160" autocomplete="off" />
          </mat-form-field>
          <mat-form-field appearance="outline" class="half">
            <mat-label>{{ 'Type' | t }}</mat-label>
            <mat-select name="type" [(ngModel)]="type">
              @for (option of types; track option) {
                <mat-option [value]="option">{{ typeLabels[option] | t }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline" class="half">
            <mat-label>{{ 'Currency' | t }}</mat-label>
            <mat-select name="currency" [(ngModel)]="currency">
              @for (option of currencies; track option) {
                <mat-option [value]="option">{{ option }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          @if (!account) {
            <mat-form-field appearance="outline">
              <mat-label>{{ 'Current balance' | t }}</mat-label>
              <input matInput name="balance" type="number" step="0.01" inputmode="decimal" [(ngModel)]="balance" required />
              <span matTextSuffix>{{ currency }}</span>
            </mat-form-field>
          }
          @if (type === 'CREDIT_CARD') {
            <mat-form-field appearance="outline">
              <mat-label>{{ 'Credit limit (optional)' | t }}</mat-label>
              <input matInput name="limit" type="number" min="0" step="0.01" inputmode="decimal" [(ngModel)]="creditLimit" />
              <span matTextSuffix>{{ currency }}</span>
            </mat-form-field>
          }
        </div>
      </mat-dialog-content>
      <app-dialog-actions [saving]="saving()" [error]="error()" [invalid]="form.invalid" />
    </form>
  `
})
export class AccountFormDialogComponent extends FormDialog {
  private readonly accounts = inject(AccountService);
  readonly account = inject<AccountFormDialogData>(MAT_DIALOG_DATA).account;
  readonly typeLabels = accountTypeLabels;
  readonly types = Object.keys(accountTypeLabels) as AccountType[];

  name = this.account?.name ?? '';
  type: AccountType = this.account?.type ?? 'BANK_ACCOUNT';
  currency = this.account?.currency ?? this.accounts.mainCurrency();
  balance: number | null = 0;
  creditLimit = this.account?.creditLimit ?? null;
  readonly currencies = [...new Set([this.currency, ...currencies])];

  save(): Promise<void> {
    const details = {
      name: this.name.trim(),
      type: this.type,
      currency: this.currency,
      creditLimit: this.type === 'CREDIT_CARD' ? this.creditLimit : null
    };
    const account = this.account;
    return this.submit(() =>
      account
        ? this.accounts.updateAccountMutation.mutateAsync({
            accountId: account.id,
            request: { ...details, isArchived: account.isArchived }
          })
        : this.accounts.createAccountMutation.mutateAsync({ ...details, openingBalance: Number(this.balance) || 0 })
    );
  }
}
