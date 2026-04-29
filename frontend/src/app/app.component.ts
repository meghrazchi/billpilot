import { Component, inject } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { MatToolbarModule } from '@angular/material/toolbar';
import { AuthActions } from './auth/auth.actions';
import { WorkspaceService } from './workspaces/workspace.service';
import { I18nService } from './i18n/i18n.service';
import { AppLanguage } from './i18n/translations';
import { TranslatePipe } from './i18n/translate.pipe';
import { AutoTranslateDirective } from './i18n/auto-translate.directive';

@Component({
  selector: 'app-root',
  imports: [
    AsyncPipe,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatMenuModule,
    MatSelectModule,
    MatToolbarModule,
    TranslatePipe,
    AutoTranslateDirective
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  readonly appName = 'BillPilot';
  readonly auth = inject(AuthService);
  readonly authActions = inject(AuthActions);
  readonly workspaceService = inject(WorkspaceService);
  readonly i18n = inject(I18nService);
  readonly user = toSignal(this.auth.user$);
  readonly languages: AppLanguage[] = ['en', 'de'];

  displayName(): string {
    const user = this.user();
    return user?.name || user?.nickname || user?.email || this.i18n.t('profile.fallback');
  }
}
