import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { injectQuery, keepPreviousData } from '@tanstack/angular-query-experimental';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { DayPipe, Formatter } from '../shared/format';
import { NotifyService } from '../shared/notify.service';
import { EmptyStateComponent } from '../shared/ui/empty-state.component';
import { IconTileComponent } from '../shared/ui/icon-tile.component';
import { PageHeaderComponent } from '../shared/ui/page-header.component';
import { PagerComponent } from '../shared/ui/pager.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { WorkspaceService } from '../workspaces/workspace.service';
import { describeNotification } from './notification-text';
import { AppNotification } from './notification.models';
import { NotificationService } from './notification.service';

@Component({
  selector: 'app-notifications-page',
  imports: [
    DayPipe, EmptyStateComponent, IconTileComponent, MatButtonModule, PageHeaderComponent, PagerComponent, QueryStateComponent,
    RouterLink, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header [heading]="'Notifications' | t">
        @if (query.data()?.unread) {
          <button mat-stroked-button type="button" [disabled]="notifications.readAllMutation.isPending()" (click)="readAll()">{{ 'Mark all as read' | t }}</button>
        }
        <a mat-button routerLink="/profile" fragment="notifications">{{ 'Settings' | t }}</a>
      </app-page-header>

      <section class="card flush">
        @if (query.isSuccess()) {
          <ul class="rows">
            @for (row of rows(); track row.item.id) {
              <li class="row" [class.unread]="!row.item.read">
                <app-icon-tile [icon]="row.view.icon" [color]="row.view.color" />
                <div class="row-main">
                  <a class="row-title" [routerLink]="row.view.link" (click)="read(row.item)">{{ row.view.title }}</a>
                  <span class="row-meta">{{ row.view.detail }}</span>
                  <span class="row-meta">{{ row.item.createdAt | day: 'dateTime' }}</span>
                </div>
                @if (!row.item.read) {
                  <i class="dot"><span class="sr-only">{{ 'New' | t }}</span></i>
                }
              </li>
            } @empty {
              <li>
                <app-empty-state icon="notifications_none" [heading]="'Nothing new' | t"
                  [text]="'You will hear about budget limits, overdue invoices, upcoming bills and failed bookings here.' | t" />
              </li>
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
    .row-title { font-weight: 400; }
    .unread .row-title { font-weight: 600; }
    .row-main > * { white-space: normal; overflow-wrap: anywhere; }
    .dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
  `
})
export class NotificationsPageComponent {
  readonly notifications = inject(NotificationService);
  private readonly workspace = inject(WorkspaceService);
  private readonly i18n = inject(I18nService);
  private readonly formatter = inject(Formatter);
  private readonly notify = inject(NotifyService);
  readonly pageSize = 25;
  readonly page = signal(0);

  readonly query = injectQuery(() => {
    const [id, page] = [this.workspace.apiWorkspaceId(), this.page()];
    return {
      queryKey: ['notifications', id, 'list', page],
      queryFn: () => this.notifications.list(page, this.pageSize),
      enabled: !!id,
      placeholderData: keepPreviousData,
      refetchInterval: 60_000
    };
  });

  readonly rows = computed(() =>
    (this.query.data()?.items ?? []).map((item) => ({ item, view: describeNotification(item, this.i18n, this.formatter) }))
  );

  constructor() {
    const wanted = inject(ActivatedRoute).snapshot.queryParamMap.get('workspace');
    if (wanted) void this.openWorkspace(wanted, inject(Router));
  }

  read(item: AppNotification): void {
    // The page behind the link matters more, so a failure here stays silent.
    if (!item.read) this.notifications.readMutation.mutate(item.id);
  }

  async readAll(): Promise<void> {
    await this.notify.run(() => this.notifications.readAllMutation.mutateAsync(), 'All marked as read');
  }

  /** Links in emails name the workspace, which may not be the one that was open last. */
  private async openWorkspace(id: string, router: Router): Promise<void> {
    const known = await this.workspace.loadWorkspacesForGuard();
    if (known.some((workspace) => workspace.id === id)) this.workspace.setActiveWorkspace(id);
    await router.navigate(['/notifications'], { replaceUrl: true });
  }
}
