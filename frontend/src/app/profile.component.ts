import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { AuthService } from '@auth0/auth0-angular';
import { lastValueFrom } from 'rxjs';
import { AuthActions } from './auth/auth.actions';
import { I18nService } from './i18n/i18n.service';
import { TranslatePipe } from './i18n/translate.pipe';
import { NotifyService } from './shared/notify.service';
import { NotificationSettingsComponent } from './notifications/notification-settings.component';
import { PageHeaderComponent } from './shared/ui/page-header.component';

@Component({
  selector: 'app-profile',
  imports: [FormsModule, MatButtonModule, MatButtonToggleModule, NotificationSettingsComponent, PageHeaderComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header [heading]="'Profile' | t" />
      <section class="card flush">
        <ul class="rows">
          <li class="row">
            <span class="row-main">{{ 'Name' | t }}</span>
            <span class="truncate">{{ user()?.name || user()?.nickname || '–' }}</span>
          </li>
          <li class="row">
            <span class="row-main">{{ 'Email' | t }}</span>
            <span class="truncate">{{ user()?.email || '–' }}</span>
          </li>
          <li class="row">
            <span class="row-main" id="language">{{ 'Language' | t }}</span>
            <mat-button-toggle-group aria-labelledby="language" hideSingleSelectionIndicator [ngModel]="i18n.language()" (ngModelChange)="i18n.setLanguage($event)">
              <mat-button-toggle value="en">English</mat-button-toggle>
              <mat-button-toggle value="de">Deutsch</mat-button-toggle>
            </mat-button-toggle-group>
          </li>
          @if (hasPassword()) {
            <li class="row">
              <div class="row-main">
                <span>{{ 'Password' | t }}</span>
                <span class="row-meta">{{ 'We email you a link to set a new one.' | t }}</span>
              </div>
              <button mat-stroked-button type="button" [disabled]="sending()" (click)="changePassword()">{{ 'Change' | t }}</button>
            </li>
          }
        </ul>
      </section>
      <app-notification-settings id="notifications" />
      <div><button mat-stroked-button type="button" (click)="actions.logout()">{{ 'Log out' | t }}</button></div>
    </div>
  `,
  styles: `.page > * { max-width: 600px; }`
})
export class ProfileComponent {
  private readonly http = inject(HttpClient);
  private readonly notify = inject(NotifyService);
  readonly actions = inject(AuthActions);
  readonly i18n = inject(I18nService);
  readonly user = toSignal(inject(AuthService).user$);
  readonly sending = signal(false);

  /** People who sign in with Google or similar have no password here. */
  hasPassword(): boolean {
    return this.user()?.sub?.startsWith('auth0|') ?? false;
  }

  async changePassword(): Promise<void> {
    this.sending.set(true);
    await this.notify.run(
      () => lastValueFrom(this.http.post('/api/profile/password-change', {})),
      'Email sent. Open the link in it to set a new password.'
    );
    this.sending.set(false);
  }
}
