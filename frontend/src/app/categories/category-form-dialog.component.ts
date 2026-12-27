import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '../i18n/translate.pipe';
import { FormDialog } from '../shared/form-dialog';
import { DialogActionsComponent } from '../shared/ui/dialog-actions.component';
import { Category, CategoryType } from './category.models';
import { CategoryService } from './category.service';

export interface CategoryFormDialogData {
  category?: Category;
  type?: CategoryType;
}

const icons = [
  'sell', 'payments', 'work', 'home', 'shopping_cart', 'restaurant', 'directions_car', 'flight', 'bolt', 'wifi',
  'medical_services', 'school', 'movie', 'fitness_center', 'pets', 'redeem', 'savings', 'receipt_long'
];
const colors = ['#1d5fd1', '#0891b2', '#047857', '#65a30d', '#ca8a04', '#dc2626', '#db2777', '#7c3aed', '#475569'];

@Component({
  selector: 'app-category-form-dialog',
  imports: [
    DialogActionsComponent, FormsModule, MatButtonToggleModule, MatDialogModule, MatFormFieldModule, MatIconModule,
    MatInputModule, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form #form="ngForm" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ (category ? 'Edit category' : 'Add category') | t }}</h2>
      <mat-dialog-content>
        @if (!category) {
          <mat-button-toggle-group class="toggle" name="type" hideSingleSelectionIndicator [(ngModel)]="type" [attr.aria-label]="'Type' | t">
            <mat-button-toggle value="EXPENSE">{{ 'Expense' | t }}</mat-button-toggle>
            <mat-button-toggle value="INCOME">{{ 'Income' | t }}</mat-button-toggle>
          </mat-button-toggle-group>
        }
        <div class="form">
          <mat-form-field appearance="outline">
            <mat-label>{{ 'Name' | t }}</mat-label>
            <input matInput name="name" [(ngModel)]="name" required maxlength="120" autocomplete="off" />
          </mat-form-field>
          <fieldset>
            <legend>{{ 'Color' | t }}</legend>
            @for (option of colors; track option) {
              <label class="swatch" [style.background]="option">
                <input type="radio" name="color" [value]="option" [checked]="color() === option" (change)="color.set(option)" [attr.aria-label]="'Color {number}' | t: { number: $index + 1 }" />
              </label>
            }
          </fieldset>
          <fieldset>
            <legend>{{ 'Icon' | t }}</legend>
            @for (option of icons; track option) {
              <label class="glyph" [style.color]="icon() === option ? color() : null">
                <input type="radio" name="icon" [value]="option" [checked]="icon() === option" (change)="icon.set(option)" [attr.aria-label]="'Icon {number}' | t: { number: $index + 1 }" />
                <mat-icon fontSet="material-icons-outlined">{{ option }}</mat-icon>
              </label>
            }
          </fieldset>
        </div>
      </mat-dialog-content>
      <app-dialog-actions [saving]="saving()" [error]="error()" [invalid]="form.invalid" />
    </form>
  `,
  styles: `
    fieldset { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 16px; padding: 0; border: 0; }
    legend { margin-bottom: 8px; padding: 0; color: var(--muted); font-size: 13px; }
    label { position: relative; display: grid; place-items: center; cursor: pointer; }
    input[type='radio'] { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
    .swatch { width: 28px; height: 28px; border-radius: 50%; }
    .glyph { width: 40px; height: 40px; border: 1px solid var(--line); border-radius: 8px; color: var(--muted); }
    .glyph:has(:checked) { border-color: currentColor; }
    .swatch:has(:checked) { box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--ink); }
    label:has(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 3px; }
  `
})
export class CategoryFormDialogComponent extends FormDialog {
  private readonly data = inject<CategoryFormDialogData>(MAT_DIALOG_DATA);
  private readonly categories = inject(CategoryService);
  readonly category = this.data.category;
  name = this.category?.name ?? '';
  type: CategoryType = this.category?.type ?? this.data.type ?? 'EXPENSE';
  readonly icon = signal(this.category?.icon ?? 'sell');
  readonly color = signal(this.category?.color ?? '#1d5fd1');
  // A category keeps its current look, even when it is not one of the choices.
  readonly icons = [...new Set([this.icon(), ...icons])];
  readonly colors = [...new Set([this.color(), ...colors])];

  save(): Promise<void> {
    const category = this.category;
    const request = {
      name: this.name.trim(),
      description: category?.description ?? null,
      type: this.type,
      icon: this.icon(),
      color: this.color()
    };
    return this.submit(() =>
      category
        ? this.categories.updateCategoryMutation.mutateAsync({
            categoryId: category.id,
            request: { ...request, isArchived: category.isArchived }
          })
        : this.categories.createCategoryMutation.mutateAsync(request)
    );
  }
}
