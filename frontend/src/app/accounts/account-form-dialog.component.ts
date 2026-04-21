import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Account, AccountType, CreateAccountRequest, UpdateAccountRequest } from './account.models';

export interface AccountFormDialogData {
  account?: Account;
}

export type AccountFormDialogResult = CreateAccountRequest | UpdateAccountRequest;

const accountTypes: AccountType[] = ['BANK_ACCOUNT', 'CASH_WALLET', 'CREDIT_CARD', 'SAVINGS_ACCOUNT'];
const currencies = ['USD', 'EUR', 'GBP', 'CAD'];

@Component({
  selector: 'app-account-form-dialog',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule
  ],
  template: `
    <h2 mat-dialog-title>{{ data.account ? 'Edit account' : 'Create account' }}</h2>
    <mat-dialog-content class="dialog-content">
      <mat-form-field appearance="outline">
        <mat-label>Name</mat-label>
        <input matInput [(ngModel)]="name" />
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Type</mat-label>
        <mat-select [(ngModel)]="type">
          @for (accountType of accountTypes; track accountType) {
            <mat-option [value]="accountType">{{ label(accountType) }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Currency</mat-label>
        <mat-select [(ngModel)]="currency">
          @for (currencyCode of currencies; track currencyCode) {
            <mat-option [value]="currencyCode">{{ currencyCode }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      @if (!data.account) {
        <mat-form-field appearance="outline">
          <mat-label>Opening balance</mat-label>
          <input matInput type="number" step="0.01" [(ngModel)]="openingBalance" />
        </mat-form-field>
      }

      @if (type === 'CREDIT_CARD') {
        <mat-form-field appearance="outline">
          <mat-label>Credit limit</mat-label>
          <input matInput type="number" step="0.01" [(ngModel)]="creditLimit" />
        </mat-form-field>
      }

      @if (data.account) {
        <mat-checkbox [(ngModel)]="isArchived">Archived</mat-checkbox>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Cancel</button>
      <button mat-flat-button type="button" (click)="save()" [disabled]="!name.trim()">Save</button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .dialog-content {
        display: grid;
        gap: 12px;
        min-width: min(440px, 80vw);
        padding-top: 8px;
      }
    `
  ]
})
export class AccountFormDialogComponent {
  readonly data = inject<AccountFormDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<AccountFormDialogComponent, AccountFormDialogResult>);

  readonly accountTypes = accountTypes;
  readonly currencies = currencies;
  name = this.data.account?.name ?? '';
  type: AccountType = this.data.account?.type ?? 'BANK_ACCOUNT';
  currency = this.data.account?.currency ?? 'USD';
  openingBalance = this.data.account?.openingBalance ?? 0;
  creditLimit = this.data.account?.creditLimit ?? null;
  isArchived = this.data.account?.isArchived ?? false;

  save(): void {
    const result: AccountFormDialogResult = this.data.account
      ? {
          name: this.name.trim(),
          type: this.type,
          currency: this.currency,
          creditLimit: this.type === 'CREDIT_CARD' ? this.creditLimit : null,
          isArchived: this.isArchived
        }
      : {
          name: this.name.trim(),
          type: this.type,
          currency: this.currency,
          openingBalance: Number(this.openingBalance) || 0,
          creditLimit: this.type === 'CREDIT_CARD' ? this.creditLimit : null
        };

    this.dialogRef.close(result);
  }

  label(type: AccountType): string {
    return type.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
  }
}
