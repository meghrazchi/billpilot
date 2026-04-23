import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Category, CategoryType, CreateCategoryRequest, UpdateCategoryRequest } from './category.models';

export interface CategoryFormDialogData {
  category?: Category;
  type?: CategoryType;
}

export type CategoryFormDialogResult = CreateCategoryRequest | UpdateCategoryRequest;

const icons = ['payments', 'work', 'home', 'shopping_cart', 'directions_car', 'bolt', 'movie', 'medical_services', 'tag'];
const colors = ['#047857', '#0891b2', '#dc2626', '#65a30d', '#2563eb', '#ca8a04', '#db2777', '#7c3aed', '#475569'];

@Component({
  selector: 'app-category-form-dialog',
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
    <h2 mat-dialog-title>{{ data.category ? 'Edit category' : 'Create category' }}</h2>
    <mat-dialog-content class="dialog-content">
      <mat-form-field appearance="outline">
        <mat-label>Name</mat-label>
        <input matInput [(ngModel)]="name" />
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Description</mat-label>
        <input matInput [(ngModel)]="description" />
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Type</mat-label>
        <mat-select [(ngModel)]="type">
          <mat-option value="INCOME">Income</mat-option>
          <mat-option value="EXPENSE">Expense</mat-option>
        </mat-select>
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Icon</mat-label>
        <mat-select [(ngModel)]="icon">
          @for (iconName of icons; track iconName) {
            <mat-option [value]="iconName">{{ iconName }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <div class="swatches" aria-label="Category color">
        @for (colorValue of colors; track colorValue) {
          <button
            type="button"
            class="swatch"
            [class.selected]="color === colorValue"
            [style.background]="colorValue"
            (click)="color = colorValue"
            [attr.aria-label]="colorValue"
          ></button>
        }
      </div>

      @if (data.category) {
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

      .swatches {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }

      .swatch {
        width: 32px;
        height: 32px;
        border: 2px solid transparent;
        border-radius: 999px;
        cursor: pointer;
      }

      .swatch.selected {
        border-color: #111827;
      }
    `
  ]
})
export class CategoryFormDialogComponent {
  readonly data = inject<CategoryFormDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<CategoryFormDialogComponent, CategoryFormDialogResult>);

  readonly icons = icons;
  readonly colors = colors;
  name = this.data.category?.name ?? '';
  description = this.data.category?.description ?? '';
  type: CategoryType = this.data.category?.type ?? this.data.type ?? 'EXPENSE';
  icon = this.data.category?.icon ?? 'tag';
  color = this.data.category?.color ?? '#2563eb';
  isArchived = this.data.category?.isArchived ?? false;

  save(): void {
    const description = this.description.trim() || null;
    const result: CategoryFormDialogResult = this.data.category
      ? { name: this.name.trim(), description, type: this.type, icon: this.icon, color: this.color, isArchived: this.isArchived }
      : { name: this.name.trim(), description, type: this.type, icon: this.icon, color: this.color };
    this.dialogRef.close(result);
  }
}
