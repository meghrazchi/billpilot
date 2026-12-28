import { Routes } from '@angular/router';
import { authGuardFn } from '@auth0/auth0-angular';
import { workspaceOnboardingGuard } from './workspaces/workspace-onboarding.guard';

const inWorkspace = [authGuardFn, workspaceOnboardingGuard];

/** Every page is loaded on demand, which keeps the first download small. */
export const routes: Routes = [
  { path: '', loadComponent: () => import('./home.component').then((m) => m.HomeComponent) },
  {
    path: 'dashboard',
    canActivate: inWorkspace,
    loadComponent: () => import('./dashboard/dashboard.component').then((m) => m.DashboardComponent)
  },
  {
    path: 'transactions',
    canActivate: inWorkspace,
    loadComponent: () => import('./transactions/transaction-list.component').then((m) => m.TransactionListComponent)
  },
  {
    path: 'transactions/intake',
    canActivate: inWorkspace,
    loadComponent: () => import('./receipts/receipt-intake.component').then((m) => m.ReceiptIntakeComponent)
  },
  // Transactions are now edited in a dialog; old links still lead somewhere useful.
  { path: 'transactions/:transactionId/edit', redirectTo: 'transactions' },
  {
    path: 'accounts',
    canActivate: inWorkspace,
    loadComponent: () => import('./accounts/account-list.component').then((m) => m.AccountListComponent)
  },
  {
    path: 'accounts/:accountId',
    canActivate: inWorkspace,
    loadComponent: () => import('./accounts/account-detail.component').then((m) => m.AccountDetailComponent)
  },
  {
    path: 'invoices',
    canActivate: inWorkspace,
    loadComponent: () => import('./invoices/invoice-list.component').then((m) => m.InvoiceListComponent)
  },
  {
    path: 'invoices/:invoiceId',
    canActivate: inWorkspace,
    loadComponent: () => import('./invoices/invoice-detail.component').then((m) => m.InvoiceDetailComponent)
  },
  {
    path: 'budgets',
    canActivate: inWorkspace,
    loadComponent: () => import('./budgets/budget-page.component').then((m) => m.BudgetPageComponent)
  },
  {
    path: 'recurring',
    canActivate: inWorkspace,
    loadComponent: () => import('./recurring/recurring-rules-page.component').then((m) => m.RecurringRulesPageComponent)
  },
  {
    path: 'reports',
    canActivate: inWorkspace,
    loadComponent: () => import('./reports/reports-page.component').then((m) => m.ReportsPageComponent)
  },
  {
    path: 'notifications',
    canActivate: inWorkspace,
    loadComponent: () => import('./notifications/notifications-page.component').then((m) => m.NotificationsPageComponent)
  },
  {
    path: 'categories',
    canActivate: inWorkspace,
    loadComponent: () => import('./categories/category-settings.component').then((m) => m.CategorySettingsComponent)
  },
  {
    path: 'workspaces',
    canActivate: [authGuardFn],
    loadComponent: () => import('./workspaces/workspace-page.component').then((m) => m.WorkspacePageComponent)
  },
  {
    path: 'workspaces/history',
    canActivate: inWorkspace,
    loadComponent: () => import('./workspaces/history-page.component').then((m) => m.HistoryPageComponent)
  },
  {
    path: 'invitations/:invitationId',
    canActivate: [authGuardFn],
    loadComponent: () => import('./workspaces/invitation-accept.component').then((m) => m.InvitationAcceptComponent)
  },
  {
    path: 'profile',
    canActivate: [authGuardFn],
    loadComponent: () => import('./profile.component').then((m) => m.ProfileComponent)
  },
  { path: '**', redirectTo: '' }
];
