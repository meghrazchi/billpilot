import { NgTemplateOutlet } from '@angular/common';
import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { filter, map } from 'rxjs';
import { AccountService } from './accounts/account.service';
import { AuthActions } from './auth/auth.actions';
import { AppLanguage, I18nService } from './i18n/i18n.service';
import { TranslatePipe } from './i18n/translate.pipe';
import { NotificationService } from './notifications/notification.service';
import { DialogsService } from './shared/dialogs.service';
import { NotifyService } from './shared/notify.service';
import { AvatarComponent } from './shared/ui/avatar.component';
import { WorkspaceService } from './workspaces/workspace.service';

interface NavItem {
  path: string;
  icon: string;
  label: string;
  /** Other pages that belong to the same entry. */
  also?: string[];
}

const planning: NavItem[] = [
  { path: '/budgets', icon: 'donut_large', label: 'Budgets' },
  { path: '/recurring', icon: 'autorenew', label: 'Recurring' }
];
const settings: NavItem[] = [
  { path: '/workspaces', icon: 'group', label: 'Workspace' },
  { path: '/categories', icon: 'sell', label: 'Categories' },
  { path: '/profile', icon: 'person', label: 'Profile' }
];

@Component({
  selector: 'app-root',
  imports: [
    AvatarComponent, MatButtonModule, MatDividerModule, MatIconModule, MatMenuModule, NgTemplateOutlet, RouterLink, RouterOutlet,
    TranslatePipe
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
  readonly notifications = inject(NotificationService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly accounts = inject(AccountService);
  private readonly dialogs = inject(DialogsService);
  private readonly notify = inject(NotifyService);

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

  readonly mainItems: NavItem[] = [
    { path: '/dashboard', icon: 'space_dashboard', label: 'Overview' },
    { path: '/transactions', icon: 'receipt_long', label: 'Transactions' },
    { path: '/accounts', icon: 'account_balance', label: 'Accounts' },
    { path: '/invoices', icon: 'request_quote', label: 'Invoices' },
    { path: '/budgets', icon: 'donut_large', label: 'Planning', also: ['/recurring'] },
    { path: '/reports', icon: 'bar_chart', label: 'Reports' }
  ];
  /** Phones show the first three and an "add" button; the rest is behind "More". */
  readonly phoneItems = this.mainItems.slice(0, 3);
  readonly moreItems = this.mainItems.slice(3);

  private readonly path = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects.split(/[?#]/)[0])
    ),
    { initialValue: '' }
  );
  /** Pages that belong together are one tab apart. */
  readonly tabs = computed(() => [planning, settings].find((items) => items.some((item) => this.isActive(item))));
  readonly moreActive = computed(() => this.moreItems.some((item) => this.isActive(item)));
  readonly canAdd = computed(() => this.workspaceService.canEdit() && this.accounts.activeAccounts().length > 0);
  readonly languages: { code: AppLanguage; name: string }[] = [
    { code: 'en', name: 'English' },
    { code: 'de', name: 'Deutsch' }
  ];

  constructor() {
    // Someone who was removed from their only workspace cannot stay on a page that needs one.
    effect(() => {
      const none = this.workspaceService.workspacesQuery.isSuccess() && !this.workspaceService.workspaces().length;
      if (none && this.path().length > 1 && !/^\/(workspaces$|invitations|profile)/.test(this.path())) {
        void this.router.navigateByUrl('/workspaces');
      }
    });
  }

  isActive(item: NavItem): boolean {
    return [item.path, ...(item.also ?? [])].some((path) => this.path() === path || this.path().startsWith(`${path}/`));
  }

  async add(): Promise<void> {
    // Loaded on demand, because the start page does not need it.
    const { TransactionDialogComponent } = await import('./transactions/transaction-dialog.component');
    const accountId = /^\/accounts\/([^/]+)/.exec(this.path())?.[1];
    if (await this.dialogs.open(TransactionDialogComponent, { accountId })) this.notify.show('Transaction added');
  }

  switchWorkspace(id: string): void {
    this.workspaceService.setActiveWorkspace(id);
    // The open page may show a record of the previous workspace.
    void this.router.navigateByUrl('/dashboard');
  }
}
