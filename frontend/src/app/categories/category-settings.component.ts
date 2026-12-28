import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { DialogsService } from '../shared/dialogs.service';
import { NotifyService } from '../shared/notify.service';
import { EmptyStateComponent } from '../shared/ui/empty-state.component';
import { IconTileComponent } from '../shared/ui/icon-tile.component';
import { PageHeaderComponent } from '../shared/ui/page-header.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { WorkspaceService } from '../workspaces/workspace.service';
import { CategoryFormDialogComponent } from './category-form-dialog.component';
import { Category, CategoryType } from './category.models';
import { CategoryService } from './category.service';

@Component({
  selector: 'app-category-settings',
  imports: [
    EmptyStateComponent, IconTileComponent, MatButtonModule, MatIconModule, MatMenuModule, PageHeaderComponent,
    QueryStateComponent, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header [heading]="'Categories' | t" [subheading]="'Group your income and spending to see where money goes.' | t">
        @if (workspace.canEdit()) {
          <button mat-stroked-button type="button" (click)="edit()">{{ 'Add category' | t }}</button>
        }
      </app-page-header>

      @if (categories.categoriesQuery.isSuccess()) {
        <div class="halves">
          @for (group of groups(); track group.type) {
            <section class="card flush">
              <div class="card-head">
                <h2>{{ group.label | t }}</h2>
              </div>
              <ul class="rows">
                @for (category of group.items; track category.id) {
                  <li class="row">
                    <app-icon-tile [icon]="category.icon" [color]="category.isArchived ? null : category.color" />
                    <div class="row-main">
                      <span class="row-title" [class.muted]="category.isArchived">{{ categories.label(category.name, category.isDefault) }}</span>
                      <span class="row-meta">{{ (category.usageCount === 1 ? '1 transaction' : '{count} transactions') | t: { count: category.usageCount } }}</span>
                    </div>
                    @if (category.isArchived) {
                      <span class="badge">{{ 'Archived' | t }}</span>
                    }
                    @if (workspace.canEdit()) {
                      <button mat-icon-button type="button" [matMenuTriggerFor]="menu" [attr.aria-label]="'Actions for {name}' | t: { name: category.name }">
                        <mat-icon fontSet="material-icons-outlined">more_vert</mat-icon>
                      </button>
                      <mat-menu #menu="matMenu">
                        <button mat-menu-item type="button" (click)="edit(category)">{{ 'Edit' | t }}</button>
                        @if (category.isArchived) {
                          <button mat-menu-item type="button" (click)="restore(category)">{{ 'Restore' | t }}</button>
                        } @else {
                          <button mat-menu-item type="button" (click)="archive(category)">{{ 'Archive' | t }}</button>
                        }
                      </mat-menu>
                    }
                  </li>
                } @empty {
                  <li><app-empty-state [heading]="'No categories yet' | t" /></li>
                }
              </ul>
            </section>
          }
        </div>
        @if (archivedCount()) {
          <div>
            <button mat-button type="button" [attr.aria-expanded]="showArchived()" (click)="showArchived.set(!showArchived())">
              {{ (showArchived() ? 'Hide archived ({count})' : 'Show archived ({count})') | t: { count: archivedCount() } }}
            </button>
          </div>
        }
      } @else {
        <div class="card"><app-query-state [query]="categories.categoriesQuery" /></div>
      }
    </div>
  `
})
export class CategorySettingsComponent {
  readonly categories = inject(CategoryService);
  readonly workspace = inject(WorkspaceService);
  private readonly dialogs = inject(DialogsService);
  private readonly notify = inject(NotifyService);
  private readonly i18n = inject(I18nService);
  readonly showArchived = signal(false);
  readonly archivedCount = computed(() => this.categories.categories().filter((item) => item.isArchived).length);
  readonly groups = computed(() =>
    [
      { type: 'EXPENSE' as CategoryType, label: 'Spending' },
      { type: 'INCOME' as CategoryType, label: 'Income' }
    ].map((group) => ({
      ...group,
      items: this.categories
        .categories()
        .filter((item) => item.type === group.type && (this.showArchived() || !item.isArchived))
        .sort((a, b) => Number(a.isArchived) - Number(b.isArchived))
    }))
  );

  async edit(category?: Category): Promise<void> {
    if (await this.dialogs.open(CategoryFormDialogComponent, { category })) this.notify.show('Category saved');
  }

  async archive(category: Category): Promise<void> {
    const name = this.categories.label(category.name, category.isDefault);
    const confirmed = await this.dialogs.confirm({
      title: this.i18n.t('Archive {name}?', { name }),
      message: this.i18n.t('Existing transactions keep it, but it can no longer be chosen. You can restore it later.'),
      action: this.i18n.t('Archive')
    });
    if (confirmed) {
      await this.notify.run(() => this.categories.archiveCategoryMutation.mutateAsync(category.id), 'Category archived');
    }
  }

  async restore(category: Category): Promise<void> {
    const { id, name, description, type, icon, color } = category;
    await this.notify.run(
      () =>
        this.categories.updateCategoryMutation.mutateAsync({
          categoryId: id,
          request: { name, description, type, icon, color, isArchived: false }
        }),
      'Category restored'
    );
  }
}
