import { NgTemplateOutlet } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { Category, CategoryType } from './category.models';
import { CategoryFormDialogComponent, CategoryFormDialogResult } from './category-form-dialog.component';
import { CategoryService } from './category.service';

@Component({
  selector: 'app-category-settings',
  imports: [NgTemplateOutlet, MatButtonModule, MatCardModule, MatChipsModule, MatDialogModule],
  template: `
    <section class="page-shell">
      <div class="categories-layout">
        <header class="categories-header">
          <div>
            <span class="section-label">Transaction setup</span>
            <h1>Categories</h1>
          </div>
          <div class="actions-list">
            <button mat-stroked-button type="button" (click)="openCreate('INCOME')">Income category</button>
            <button mat-flat-button type="button" (click)="openCreate('EXPENSE')">Expense category</button>
          </div>
        </header>

        <div class="categories-grid">
          <mat-card appearance="outlined">
            <mat-card-header>
              <mat-card-title>Income</mat-card-title>
              <mat-card-subtitle>Used for salary, freelance, and other incoming transactions</mat-card-subtitle>
            </mat-card-header>
            <mat-card-content>
              @for (category of categoryService.incomeCategories(); track category.id) {
                <ng-container [ngTemplateOutlet]="categoryRow" [ngTemplateOutletContext]="{ category: category }" />
              }
            </mat-card-content>
          </mat-card>

          <mat-card appearance="outlined">
            <mat-card-header>
              <mat-card-title>Expense</mat-card-title>
              <mat-card-subtitle>Used for spending, bills, budgets, and reports</mat-card-subtitle>
            </mat-card-header>
            <mat-card-content>
              @for (category of categoryService.expenseCategories(); track category.id) {
                <ng-container [ngTemplateOutlet]="categoryRow" [ngTemplateOutletContext]="{ category: category }" />
              }
            </mat-card-content>
          </mat-card>
        </div>

        <ng-template #categoryRow let-category="category">
          <div class="category-row" [class.archived]="category.isArchived">
            <span class="category-icon" [style.background]="category.color">{{ initials(category.icon) }}</span>
            <div>
              <strong>{{ category.name }}</strong>
              <span>{{ category.isDefault ? 'Default' : 'Custom' }} · {{ category.usageCount }} uses</span>
            </div>
            <mat-chip>{{ category.isArchived ? 'ARCHIVED' : category.type }}</mat-chip>
            <div class="row-actions">
              <button mat-button type="button" (click)="openEdit(category)">Edit</button>
              @if (!category.isArchived) {
                <button mat-button type="button" (click)="archive(category)">Archive</button>
              }
            </div>
          </div>
        </ng-template>
      </div>
    </section>
  `,
  styles: [
    `
      .categories-layout {
        width: min(1120px, 100%);
        margin: 0 auto;
      }

      .categories-header {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        align-items: center;
        margin-bottom: 18px;
      }

      h1 {
        margin: 2px 0 0;
      }

      .categories-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px;
      }

      mat-card-content {
        display: grid;
        gap: 10px;
      }

      .category-row {
        display: grid;
        grid-template-columns: auto minmax(160px, 1fr) auto auto;
        gap: 12px;
        align-items: center;
        padding: 12px 0;
        border-bottom: 1px solid #e2e8f0;
      }

      .category-row:last-child {
        border-bottom: 0;
      }

      .category-row.archived {
        opacity: 0.65;
      }

      .category-row span:not(.category-icon) {
        color: #64748b;
        display: block;
        font-size: 0.82rem;
      }

      .category-icon {
        align-items: center;
        border-radius: 999px;
        color: white;
        display: inline-flex;
        font-size: 0.72rem;
        font-weight: 700;
        height: 34px;
        justify-content: center;
        width: 34px;
      }

      .row-actions {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
      }

      @media (max-width: 860px) {
        .categories-header,
        .row-actions {
          align-items: stretch;
          flex-direction: column;
        }

        .categories-grid,
        .category-row {
          grid-template-columns: 1fr;
        }
      }
    `
  ]
})
export class CategorySettingsComponent {
  readonly categoryService = inject(CategoryService);
  private readonly dialog = inject(MatDialog);

  openCreate(type: CategoryType): void {
    this.dialog.open(CategoryFormDialogComponent, { data: { type } }).afterClosed().subscribe((result?: CategoryFormDialogResult) => {
      if (result) {
        this.categoryService.createCategoryMutation.mutate(result as never);
      }
    });
  }

  openEdit(category: Category): void {
    this.dialog.open(CategoryFormDialogComponent, { data: { category } }).afterClosed().subscribe((result?: CategoryFormDialogResult) => {
      if (result) {
        this.categoryService.updateCategoryMutation.mutate({ categoryId: category.id, request: result as never });
      }
    });
  }

  archive(category: Category): void {
    this.categoryService.archiveCategoryMutation.mutate(category.id);
  }

  initials(icon: string): string {
    return icon
      .split('_')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }
}
