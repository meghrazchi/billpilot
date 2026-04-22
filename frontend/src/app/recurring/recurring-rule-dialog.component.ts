import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Account } from '../accounts/account.models';
import { Category } from '../categories/category.models';
import { RecurringFrequency, RecurringRule, RecurringRuleRequest, RecurringTargetType } from './recurring.models';
import { TransactionType } from '../transactions/transaction.models';

export interface RecurringRuleDialogData {
  rule?: RecurringRule;
  accounts: Account[];
  categories: Category[];
}

@Component({
  selector: 'app-recurring-rule-dialog',
  imports: [FormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <h2 mat-dialog-title>{{ data.rule ? 'Edit recurring rule' : 'Create recurring rule' }}</h2>
    <mat-dialog-content class="dialog-content">
      <mat-form-field appearance="outline">
        <mat-label>Name</mat-label>
        <input matInput [(ngModel)]="name" />
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Target</mat-label>
        <mat-select [(ngModel)]="targetType">
          <mat-option value="TRANSACTION">Transaction</mat-option>
          <mat-option value="INVOICE">Invoice</mat-option>
        </mat-select>
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Frequency</mat-label>
        <mat-select [(ngModel)]="frequency">
          <mat-option value="WEEKLY">Weekly</mat-option>
          <mat-option value="MONTHLY">Monthly</mat-option>
          <mat-option value="YEARLY">Yearly</mat-option>
        </mat-select>
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Start date</mat-label>
        <input matInput type="date" [(ngModel)]="startDate" />
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>End date</mat-label>
        <input matInput type="date" [(ngModel)]="endDate" />
      </mat-form-field>

      @if (targetType === 'TRANSACTION') {
        <mat-form-field appearance="outline">
          <mat-label>Transaction type</mat-label>
          <mat-select [(ngModel)]="transactionType">
            <mat-option value="EXPENSE">Expense</mat-option>
            <mat-option value="INCOME">Income</mat-option>
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Account</mat-label>
          <mat-select [(ngModel)]="accountId">
            @for (account of activeAccounts; track account.id) {
              <mat-option [value]="account.id">{{ account.name }} · {{ account.currency }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Category</mat-label>
          <mat-select [(ngModel)]="categoryId">
            @for (category of selectableCategories(); track category.id) {
              <mat-option [value]="category.id">{{ category.name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      } @else {
        <mat-form-field appearance="outline">
          <mat-label>Customer</mat-label>
          <input matInput [(ngModel)]="customerName" />
        </mat-form-field>
      }

      <mat-form-field appearance="outline">
        <mat-label>Amount</mat-label>
        <input matInput type="number" min="0.01" step="0.01" [(ngModel)]="amount" />
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Description</mat-label>
        <input matInput [(ngModel)]="description" />
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Cancel</button>
      <button mat-flat-button type="button" (click)="save()" [disabled]="!canSubmit()">Save</button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .dialog-content {
        display: grid;
        gap: 12px;
        min-width: min(560px, 82vw);
        padding-top: 8px;
      }
    `
  ]
})
export class RecurringRuleDialogComponent {
  readonly data = inject<RecurringRuleDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<RecurringRuleDialogComponent, RecurringRuleRequest>);

  readonly activeAccounts = this.data.accounts.filter((account) => !account.isArchived);
  name = this.data.rule?.name ?? '';
  targetType: RecurringTargetType = this.data.rule?.targetType ?? 'TRANSACTION';
  frequency: RecurringFrequency = this.data.rule?.frequency ?? 'MONTHLY';
  startDate = this.data.rule?.startDate ?? new Date().toISOString().slice(0, 10);
  endDate = this.data.rule?.endDate ?? '';
  transactionType: TransactionType = 'EXPENSE';
  accountId = this.activeAccounts[0]?.id ?? '';
  categoryId = '';
  amount = 0;
  description = '';
  customerName = '';

  readonly selectableCategories = computed(() =>
    this.data.categories.filter((category) => category.type === this.transactionType && !category.isArchived)
  );

  canSubmit(): boolean {
    if (!this.name.trim() || !this.startDate || this.amount <= 0) {
      return false;
    }
    if (this.targetType === 'TRANSACTION') {
      return Boolean(this.accountId && this.categoryId);
    }
    return Boolean(this.customerName.trim());
  }

  save(): void {
    const account = this.activeAccounts.find((candidate) => candidate.id === this.accountId);
    this.dialogRef.close({
      name: this.name.trim(),
      targetType: this.targetType,
      frequency: this.frequency,
      startDate: this.startDate,
      endDate: this.endDate || null,
      nextRunAt: this.startDate,
      transactionTemplate: this.targetType === 'TRANSACTION'
        ? {
            accountId: this.accountId,
            type: this.transactionType,
            categoryId: this.categoryId,
            amount: Number(this.amount),
            currency: account?.currency,
            date: this.startDate,
            description: this.description.trim() || this.name.trim(),
            notes: null,
            tags: ['recurring'],
            attachmentUrl: null
          }
        : null,
      invoiceTemplate: this.targetType === 'INVOICE'
        ? {
            customerName: this.customerName.trim(),
            description: this.description.trim() || this.name.trim(),
            amount: String(this.amount),
            currency: 'USD'
          }
        : null
    });
  }
}
