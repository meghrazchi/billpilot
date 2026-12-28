import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { injectQuery, keepPreviousData } from '@tanstack/angular-query-experimental';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { DayPipe, Formatter } from '../shared/format';
import { historyActionLabels, historyFieldLabels, historyTypeLabels } from '../shared/labels';
import { AvatarComponent } from '../shared/ui/avatar.component';
import { EmptyStateComponent } from '../shared/ui/empty-state.component';
import { IconTileComponent } from '../shared/ui/icon-tile.component';
import { PageHeaderComponent } from '../shared/ui/page-header.component';
import { PagerComponent } from '../shared/ui/pager.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { historyValue } from './history-values';
import { AuditedType, HistoryEntry } from './workspace.models';
import { WorkspaceService } from './workspace.service';

/** Who changed what and when. Only admins and owners can open it. */
@Component({
  selector: 'app-history-page',
  imports: [
    AvatarComponent, DayPipe, EmptyStateComponent, IconTileComponent, MatFormFieldModule, MatSelectModule, PageHeaderComponent,
    PagerComponent, QueryStateComponent, RouterLink, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <a class="back" routerLink="/workspaces">← {{ 'Workspace' | t }}</a>
      <app-page-header [heading]="'History' | t" [subheading]="'Every change to money and members. Entries cannot be edited or deleted.' | t">
        @if (workspace.canManageMembers()) {
          <mat-form-field class="toolbar" appearance="outline" subscriptSizing="dynamic">
            <mat-select [aria-label]="'Type' | t" [value]="type()" (valueChange)="show($event)">
              <mat-option value="">{{ 'All changes' | t }}</mat-option>
              @for (option of types; track option) {
                <mat-option [value]="option">{{ typeLabels[option] | t }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        }
      </app-page-header>

      <section class="card flush">
        @if (!workspace.canManageMembers()) {
          <app-empty-state icon="lock" [heading]="'Only owners and administrators can see the history' | t" />
        } @else if (query.isSuccess()) {
          <ul class="rows">
            @for (row of rows(); track row.entry.id) {
              <li class="row">
                @if (row.entry.automatic) {
                  <app-icon-tile icon="autorenew" />
                } @else {
                  <app-avatar [name]="row.actor" />
                }
                <div class="entry">
                  <div class="line">
                    <strong>{{ typeLabels[row.entry.entityType] | t }} · {{ row.entry.label }}</strong>
                    <span class="badge" [class.good]="row.entry.action === 'CREATED'" [class.bad]="row.entry.action === 'DELETED'">{{ actionLabels[row.entry.action] | t }}</span>
                  </div>
                  <span class="row-meta">{{ row.actor }} · {{ row.entry.occurredAt | day: 'dateTime' }}</span>
                  @if (row.changes.length) {
                    <ul>
                      @for (change of row.changes; track change.field) {
                        <li>
                          <span class="muted">{{ change.field }}:</span>
                          @if (change.from !== null) { <del>{{ change.from }}</del> → }
                          {{ change.to ?? ('empty' | t) }}
                        </li>
                      }
                    </ul>
                  }
                </div>
              </li>
            } @empty {
              <li><app-empty-state icon="history" [heading]="'No changes yet' | t" /></li>
            }
          </ul>
          <app-pager [(page)]="page" [size]="pageSize" [total]="query.data().totalItems" />
        } @else {
          <app-query-state [query]="query" />
        }
      </section>
    </div>
  `,
  styles: `
    mat-form-field { width: 190px; }
    .row { align-items: flex-start; padding-block: 14px; }
    app-avatar, app-icon-tile { width: 34px; height: 34px; }
    .entry { display: grid; flex: 1; gap: 2px; min-width: 0; }
    .line { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    strong { min-width: 0; font-weight: 500; overflow-wrap: anywhere; }
    .entry ul { margin: 6px 0 0; padding: 0; font-size: 14px; list-style: none; overflow-wrap: anywhere; }
    .entry li .muted { margin-right: 4px; }
    del { color: var(--muted); }
  `
})
export class HistoryPageComponent {
  readonly workspace = inject(WorkspaceService);
  private readonly i18n = inject(I18nService);
  private readonly formatter = inject(Formatter);
  readonly typeLabels = historyTypeLabels;
  readonly actionLabels = historyActionLabels;
  readonly types = Object.keys(historyTypeLabels) as AuditedType[];
  readonly pageSize = 25;
  readonly type = signal<AuditedType | ''>('');
  readonly page = signal(0);

  readonly query = injectQuery(() => {
    const [id, type, page] = [this.workspace.apiWorkspaceId() ?? '', this.type(), this.page()];
    return {
      queryKey: ['history', id, type, page],
      queryFn: () => this.workspace.history(id, type, page, this.pageSize),
      enabled: !!id && this.workspace.canManageMembers(),
      placeholderData: keepPreviousData
    };
  });

  readonly rows = computed(() =>
    (this.query.data()?.items ?? []).map((entry) => ({
      entry,
      actor: entry.automatic ? this.i18n.t('Automatic') : (entry.actorEmail ?? this.i18n.t('Email unavailable')),
      changes: this.changesOf(entry)
    }))
  );

  show(type: AuditedType | ''): void {
    this.type.set(type);
    this.page.set(0);
  }

  /** New and deleted records are named in the title. Their details would only repeat what the record shows. */
  private changesOf(entry: HistoryEntry): { field: string; from: string | null; to: string | null }[] {
    const shown = entry.action === 'UPDATED' ? entry.changes : entry.changes.filter((change) => summary.has(change.field));
    const read = (value: string | null, field: string) =>
      value === null ? null : historyValue(value, field, entry.entityType, this.i18n, this.formatter);
    return shown.map(({ field, from, to }) => ({
      field: this.i18n.t(historyFieldLabels[field] ?? field),
      from: entry.action === 'DELETED' ? null : read(from, field),
      to: read(entry.action === 'DELETED' ? from : to, field)
    }));
  }
}

const summary = new Set(['amount', 'totalAmount', 'plannedAmount', 'role']);
