import { NgTemplateOutlet } from '@angular/common';
import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenavModule } from '@angular/material/sidenav';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { map } from 'rxjs';
import { AuthActions } from './auth/auth.actions';
import { AppLanguage, I18nService } from './i18n/i18n.service';
import { TranslatePipe } from './i18n/translate.pipe';
import { WorkspaceService } from './workspaces/workspace.service';

interface NavItem {
  path: string;
  icon: string;
  label: string;
}

@Component({
  selector: 'app-root',
  imports: [
    MatButtonModule, MatIconModule, MatMenuModule, MatSidenavModule, NgTemplateOutlet, RouterLink, RouterLinkActive, RouterOutlet, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  readonly appName = 'BillPilot';
  readonly authActions = inject(AuthActions);
  readonly workspaceService = inject(WorkspaceService);
  readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly isAuthenticated = toSignal(this.auth.isAuthenticated$, { initialValue: false });
  private readonly user = toSignal(this.auth.user$);
  readonly displayName = computed(() => {
    const user = this.user();
    return user?.name || user?.nickname || user?.email || '';
  });
  readonly compact = toSignal(
    inject(BreakpointObserver).observe('(max-width: 960px)').pipe(map((state) => state.matches)),
    { initialValue: false }
  );
  readonly menuOpen = signal(false);

  readonly mainItems: NavItem[] = [
    { path: '/dashboard', icon: 'space_dashboard', label: 'Overview' },
    { path: '/transactions', icon: 'receipt_long', label: 'Transactions' },
    { path: '/invoices', icon: 'request_quote', label: 'Invoices' },
    { path: '/accounts', icon: 'account_balance', label: 'Accounts' },
    { path: '/budgets', icon: 'donut_large', label: 'Budgets' },
    { path: '/recurring', icon: 'autorenew', label: 'Recurring' },
    { path: '/reports', icon: 'bar_chart', label: 'Reports' }
  ];
  readonly setupItems: NavItem[] = [
    { path: '/categories', icon: 'sell', label: 'Categories' },
    { path: '/workspaces', icon: 'group', label: 'Workspace' }
  ];
  readonly languages: { code: AppLanguage; name: string }[] = [
    { code: 'en', name: 'English' },
    { code: 'de', name: 'Deutsch' }
  ];

  switchWorkspace(id: string): void {
    this.workspaceService.setActiveWorkspace(id);
    this.menuOpen.set(false);
    // The open page may show a record of the previous workspace.
    void this.router.navigateByUrl('/dashboard');
  }
}
