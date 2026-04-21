import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Account, TransferRequest } from './account.models';

export interface TransferDialogData {
  accounts: Account[];
  sourceAccountId?: string;
}

@Component({
  selector: 'app-transfer-dialog',
  imports: [FormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <h2 mat-dialog-title>Transfer money</h2>
    <mat-dialog-content class="dialog-content">
      <mat-form-field appearance="outline">
        <mat-label>From</mat-label>
        <mat-select [(ngModel)]="sourceAccountId">
          @for (account of data.accounts; track account.id) {
            <mat-option [value]="account.id">{{ account.name }} · {{ account.currency }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>To</mat-label>
        <mat-select [(ngModel)]="destinationAccountId">
          @for (account of data.accounts; track account.id) {
            <mat-option [value]="account.id" [disabled]="account.id === sourceAccountId">
              {{ account.name }} · {{ account.currency }}
            </mat-option>
          }
        </mat-select>
      </mat-form-field>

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
      <button mat-flat-button type="button" (click)="save()" [disabled]="!canSubmit()">Transfer</button>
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
export class TransferDialogComponent {
  readonly data = inject<TransferDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<TransferDialogComponent, TransferRequest>);

  sourceAccountId = this.data.sourceAccountId ?? this.data.accounts[0]?.id ?? '';
  destinationAccountId = this.data.accounts.find((account) => account.id !== this.sourceAccountId)?.id ?? '';
  amount = 0;
  description = '';

  canSubmit(): boolean {
    return Boolean(this.sourceAccountId && this.destinationAccountId && this.sourceAccountId !== this.destinationAccountId && this.amount > 0);
  }

  save(): void {
    if (!this.canSubmit()) {
      return;
    }
    this.dialogRef.close({
      sourceAccountId: this.sourceAccountId,
      destinationAccountId: this.destinationAccountId,
      amount: Number(this.amount),
      description: this.description.trim() || null
    });
  }
}
