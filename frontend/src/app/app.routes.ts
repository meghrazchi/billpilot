import { Routes } from '@angular/router';
import { authGuardFn } from '@auth0/auth0-angular';
import { DashboardComponent } from './dashboard.component';
import { HomeComponent } from './home.component';
import { ProfileComponent } from './profile.component';
import { RolePageComponent } from './role-page.component';
import { roleGuard } from './auth/role.guard';
import { UnauthorizedComponent } from './unauthorized.component';
import { AccountDetailComponent } from './accounts/account-detail.component';
import { AccountListComponent } from './accounts/account-list.component';
import { CategorySettingsComponent } from './categories/category-settings.component';
import { TransactionListComponent } from './transactions/transaction-list.component';
import { TransactionEditPageComponent } from './transactions/transaction-edit-page.component';
import { BudgetPageComponent } from './budgets/budget-page.component';
import { RecurringRulesPageComponent } from './recurring/recurring-rules-page.component';
import { ReportsPageComponent } from './reports/reports-page.component';
import { InvitationAcceptComponent } from './workspaces/invitation-accept.component';
import { WorkspacePageComponent } from './workspaces/workspace-page.component';
import { ReceiptTransactionReviewComponent } from './receipts/receipt-transaction-review.component';

export const routes: Routes = [
  { path: '', component: HomeComponent },
  {
    path: 'dashboard',
    component: DashboardComponent,
    canActivate: [authGuardFn]
  },
  {
    path: 'profile',
    component: ProfileComponent,
    canActivate: [authGuardFn]
  },
  {
    path: 'workspaces',
    component: WorkspacePageComponent,
    canActivate: [authGuardFn]
  },
  {
    path: 'accounts',
    component: AccountListComponent,
    canActivate: [authGuardFn]
  },
  {
    path: 'accounts/:accountId',
    component: AccountDetailComponent,
    canActivate: [authGuardFn]
  },
  {
    path: 'categories',
    component: CategorySettingsComponent,
    canActivate: [authGuardFn]
  },
  {
    path: 'transactions',
    component: TransactionListComponent,
    canActivate: [authGuardFn]
  },
  {
    path: 'transactions/:transactionId/edit',
    component: TransactionEditPageComponent,
    canActivate: [authGuardFn]
  },
  {
    path: 'transactions/intake',
    component: ReceiptTransactionReviewComponent,
    canActivate: [authGuardFn]
  },
  {
    path: 'budgets',
    component: BudgetPageComponent,
    canActivate: [authGuardFn]
  },
  {
    path: 'recurring',
    component: RecurringRulesPageComponent,
    canActivate: [authGuardFn]
  },
  {
    path: 'reports',
    component: ReportsPageComponent,
    canActivate: [authGuardFn]
  },
  {
    path: 'invitations/:invitationId',
    component: InvitationAcceptComponent,
    canActivate: [authGuardFn]
  },
  {
    path: 'viewer',
    component: RolePageComponent,
    canActivate: [authGuardFn, roleGuard],
    data: { role: 'Viewer' }
  },
  {
    path: 'member',
    component: RolePageComponent,
    canActivate: [authGuardFn, roleGuard],
    data: { role: 'Member' }
  },
  {
    path: 'admin',
    component: RolePageComponent,
    canActivate: [authGuardFn, roleGuard],
    data: { role: 'Admin' }
  },
  {
    path: 'owner',
    component: RolePageComponent,
    canActivate: [authGuardFn, roleGuard],
    data: { role: 'Owner' }
  },
  {
    path: 'unauthorized',
    component: UnauthorizedComponent,
    canActivate: [authGuardFn]
  },
  { path: '**', redirectTo: '' }
];
