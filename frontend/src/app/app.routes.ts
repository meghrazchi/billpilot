import { Routes } from '@angular/router';
import { authGuardFn } from '@auth0/auth0-angular';
import { DashboardComponent } from './dashboard.component';
import { HomeComponent } from './home.component';
import { ProfileComponent } from './profile.component';
import { RolePageComponent } from './role-page.component';
import { roleGuard } from './auth/role.guard';
import { UnauthorizedComponent } from './unauthorized.component';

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
