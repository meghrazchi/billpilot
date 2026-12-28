import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatCheckboxChange, MatCheckboxModule } from '@angular/material/checkbox';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { TranslatePipe } from '../i18n/translate.pipe';
import { notificationKindLabels, notificationKindTexts } from '../shared/labels';
import { NotifyService } from '../shared/notify.service';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { NotificationPreference } from './notification.models';
import { NotificationService } from './notification.service';

/** What a person hears about, and how. Every click is saved at once. */
@Component({
  selector: 'app-notification-settings',
  imports: [MatCheckboxModule, QueryStateComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card-head">
      <h2>{{ 'Notifications' | t }}</h2>
      <div class="heads muted" aria-hidden="true"><span>{{ 'In the app' | t }}</span><span>{{ 'Email' | t }}</span></div>
    </div>
    @if (query.data(); as settings) {
      <ul class="rows">
        @for (item of settings.preferences; track item.kind) {
          <li class="row">
            <div class="row-main">
              <span>{{ labels[item.kind] | t }}</span>
              <span class="row-meta">{{ texts[item.kind] | t }}</span>
            </div>
            <mat-checkbox [checked]="item.inApp" [disabled]="saving()" [aria-label]="(labels[item.kind] | t) + ': ' + ('In the app' | t)"
              (change)="save({ kind: item.kind, inApp: $event.checked, email: item.email }, $event)" />
            <mat-checkbox [checked]="item.email" [disabled]="saving() || (!item.email && (!settings.emailAvailable || !settings.verifiedEmail))"
              [aria-label]="(labels[item.kind] | t) + ': ' + ('Email' | t)"
              (change)="save({ kind: item.kind, inApp: item.inApp, email: $event.checked }, $event)" />
          </li>
        }
      </ul>
      <p class="muted">
        @if (!settings.emailAvailable) {
          {{ 'Email is not set up on this server.' | t }}
        } @else if (!settings.verifiedEmail) {
          {{ 'To receive emails, verify your email address and sign in again.' | t }}
        } @else {
          {{ 'Emails go to {email}. These settings apply to all your workspaces.' | t: { email: settings.verifiedEmail } }}
        }
      </p>
    } @else {
      <app-query-state [query]="query" />
    }
  `,
  styles: `
    :host { display: block; }
    .card-head { margin: 0; padding-bottom: 10px; border-bottom: 1px solid var(--line); }
    .heads { display: flex; gap: 14px; }
    .heads span, mat-checkbox { display: flex; flex: none; justify-content: center; width: 76px; text-align: center; }
    .row-main > * { white-space: normal; }
    p { padding-top: 12px; }
    @media (max-width: 800px) { .heads, .row { gap: 4px; } .heads span, mat-checkbox { width: 64px; } }
  `
})
export class NotificationSettingsComponent {
  private readonly notifications = inject(NotificationService);
  private readonly notify = inject(NotifyService);
  readonly labels = notificationKindLabels;
  readonly texts = notificationKindTexts;
  readonly saving = this.notifications.preferenceMutation.isPending;
  readonly query = injectQuery(() => ({
    queryKey: ['notification-preferences'],
    queryFn: () => this.notifications.preferences()
  }));

  async save(preference: NotificationPreference, { source, checked }: MatCheckboxChange): Promise<void> {
    const saved = await this.notify.run(() => this.notifications.preferenceMutation.mutateAsync(preference), 'Saved');
    if (!saved) source.checked = !checked;
  }
}
