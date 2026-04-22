import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Category } from '../categories/category.models';
import { Budget, BudgetRequest } from './budget.models';

export interface BudgetEditorDialogData {
  budget?: Budget;
  categories: Category[];
  month: number;
  year: number;
}

@Component({
  selector: 'app-budget-editor-dialog',
  imports: [FormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <h2 mat-dialog-title>{{ data.budget ? 'Edit budget' : 'Set category budget' }}</h2>
    <mat-dialog-content class="dialog-content">
      <mat-form-field appearance="outline">
        <mat-label>Expense category</mat-label>
        <mat-select [(ngModel)]="categoryId">
          @for (category of data.categories; track category.id) {
            <mat-option [value]="category.id">{{ category.name }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Planned amount</mat-label>
        <input matInput type="number" min="0.01" step="0.01" [(ngModel)]="plannedAmount" />
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Alert threshold</mat-label>
        <mat-select [(ngModel)]="alertThresholdPercent">
          <mat-option [value]="80">80%</mat-option>
          <mat-option [value]="90">90%</mat-option>
          <mat-option [value]="100">100%</mat-option>
        </mat-select>
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Cancel</button>
      <button mat-flat-button type="button" (click)="save()" [disabled]="!categoryId || plannedAmount <= 0">Save</button>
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
export class BudgetEditorDialogComponent {
  readonly data = inject<BudgetEditorDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<BudgetEditorDialogComponent, BudgetRequest>);

  categoryId = this.data.budget?.categoryId ?? '';
  plannedAmount = this.data.budget?.plannedAmount ?? 0;
  alertThresholdPercent = this.data.budget?.alertThresholdPercent ?? 80;

  save(): void {
    this.dialogRef.close({
      categoryId: this.categoryId,
      month: this.data.month,
      year: this.data.year,
      plannedAmount: Number(this.plannedAmount),
      alertThresholdPercent: Number(this.alertThresholdPercent)
    });
  }
}
