import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { AccountService } from '../accounts/account.service';
import { Category } from '../categories/category.models';
import { CategoryService } from '../categories/category.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { FormDialog } from '../shared/form-dialog';
import { DialogActionsComponent } from '../shared/ui/dialog-actions.component';
import { Budget } from './budget.models';
import { BudgetService } from './budget.service';

export interface BudgetEditorDialogData {
  budget?: Budget;
  /** Categories that can still get a budget this month. */
  categories: Category[];
  month: number;
  year: number;
}

@Component({
  selector: 'app-budget-editor-dialog',
  imports: [
    DialogActionsComponent, FormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form #form="ngForm" (ngSubmit)="save()">
      <h2 mat-dialog-title>
        {{ data.budget ? categories.labelOf(data.budget.categoryId, data.budget.categoryName) : ('Add budget' | t) }}
      </h2>
      <mat-dialog-content>
        <div class="form">
          @if (!data.budget) {
            <mat-form-field appearance="outline">
              <mat-label>{{ 'Category' | t }}</mat-label>
              <mat-select name="category" [(ngModel)]="categoryId" required>
                @for (category of data.categories; track category.id) {
                  <mat-option [value]="category.id">{{ categories.label(category.name, category.isDefault) }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }
          <mat-form-field appearance="outline">
            <mat-label>{{ 'Limit for this month' | t }}</mat-label>
            <input matInput name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" [(ngModel)]="plannedAmount" required />
            <span matTextSuffix>{{ currency }}</span>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'Warn me at' | t }}</mat-label>
            <mat-select name="threshold" [(ngModel)]="threshold">
              @for (percent of thresholds; track percent) {
                <mat-option [value]="percent">{{ percent }} %</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <app-dialog-actions [saving]="saving()" [error]="error()" [invalid]="form.invalid" />
    </form>
  `
})
export class BudgetEditorDialogComponent extends FormDialog {
  private readonly budgets = inject(BudgetService);
  readonly categories = inject(CategoryService);
  readonly data = inject<BudgetEditorDialogData>(MAT_DIALOG_DATA);
  readonly currency = inject(AccountService).mainCurrency();
  categoryId = this.data.budget?.categoryId ?? '';
  plannedAmount: number | null = this.data.budget?.plannedAmount ?? null;
  threshold = this.data.budget?.alertThresholdPercent ?? 80;
  readonly thresholds = [...new Set([this.threshold, 80, 90, 100])].sort((a, b) => a - b);

  save(): Promise<void> {
    const { budget, month, year } = this.data;
    const request = {
      categoryId: this.categoryId,
      month,
      year,
      plannedAmount: Number(this.plannedAmount),
      alertThresholdPercent: this.threshold
    };
    return this.submit(() =>
      budget
        ? this.budgets.updateBudgetMutation.mutateAsync({ budgetId: budget.id, request })
        : this.budgets.createBudgetMutation.mutateAsync(request)
    );
  }
}
