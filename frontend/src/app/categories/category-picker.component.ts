import { Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { Category, CategoryType } from './category.models';

@Component({
  selector: 'app-category-picker',
  imports: [FormsModule, MatFormFieldModule, MatSelectModule],
  template: `
    <mat-form-field appearance="outline">
      <mat-label>{{ label() }}</mat-label>
      <mat-select [(ngModel)]="selectedCategoryId">
        @for (category of selectableCategories(); track category.id) {
          <mat-option [value]="category.id">
            <span class="picker-option">
              <i [style.background]="category.color"></i>
              {{ category.name }}
            </span>
          </mat-option>
        }
      </mat-select>
    </mat-form-field>
  `,
  styles: [
    `
      .picker-option {
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }

      .picker-option i {
        width: 10px;
        height: 10px;
        border-radius: 999px;
      }
    `
  ]
})
export class CategoryPickerComponent {
  readonly categories = input.required<Category[]>();
  readonly type = input.required<CategoryType>();
  readonly label = input('Category');
  readonly selectedCategoryId = model<string | null>(null);
  readonly selectableCategories = computed(() =>
    this.categories().filter((category) => category.type === this.type() && !category.isArchived)
  );
}
