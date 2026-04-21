import { AsyncPipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { firstValueFrom, lastValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { auth0Config, BillPilotRole, roleRank } from './auth/auth0.config';
import { WorkspaceService } from './workspaces/workspace.service';

interface ApiMessage {
  message: string;
}

function apiErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'API is not reachable. Start the Kotlin backend on port 8080 and restart Angular if proxy config changed.';
    }

    const backendMessage = typeof error.error === 'object' && error.error !== null && 'message' in error.error
      ? String(error.error.message)
      : error.message;

    return `API request failed with HTTP ${error.status}: ${backendMessage}`;
  }

  return 'API request failed.';
}

@Component({
  selector: 'app-dashboard',
  imports: [AsyncPipe, RouterLink, MatButtonModule, MatCardModule, MatChipsModule],
  template: `
    <section class="page-shell">
      <div class="content-grid">
        <mat-card class="panel" appearance="outlined">
          <mat-card-header>
            <mat-card-title>Dashboard</mat-card-title>
            <mat-card-subtitle>Protected route backed by an Auth0 access token</mat-card-subtitle>
          </mat-card-header>

          <mat-card-content>
            @if (auth.user$ | async; as user) {
              <p class="identity">{{ user.name || user.email }}</p>
            }

            @if (protectedQuery.data(); as response) {
              <p>{{ response.message }}</p>
            }

            @if (protectedQuery.isError()) {
              <p class="error">{{ protectedError() }}</p>
            }
          </mat-card-content>

          <mat-card-actions align="end">
            <button mat-stroked-button type="button" (click)="protectedQuery.refetch()">Refresh API</button>
            <a mat-flat-button routerLink="/profile">Profile</a>
          </mat-card-actions>
        </mat-card>

        <mat-card class="panel" appearance="outlined">
          <mat-card-header>
            <mat-card-title>Active Workspace</mat-card-title>
            <mat-card-subtitle>Tenant-scoped data is loaded for this workspace</mat-card-subtitle>
          </mat-card-header>

          <mat-card-content>
            @if (workspaceService.activeWorkspace(); as workspace) {
              <p class="identity">{{ workspace.name }}</p>
              <p>Your role: {{ workspace.role }}</p>
            } @else {
              <p>No workspace yet. Create one to isolate tenant data and invite teammates.</p>
            }
          </mat-card-content>

          <mat-card-actions align="end">
            <a mat-flat-button routerLink="/workspaces">Manage workspaces</a>
          </mat-card-actions>
        </mat-card>

        <mat-card class="panel" appearance="outlined">
          <mat-card-header>
            <mat-card-title>Role Access</mat-card-title>
            <mat-card-subtitle>Routes unlock according to Auth0 roles</mat-card-subtitle>
          </mat-card-header>

          <mat-card-content>
            <mat-chip-set aria-label="Current roles">
              @for (role of roles(); track role) {
                <mat-chip>{{ role }}</mat-chip>
              } @empty {
                <mat-chip>no role claim</mat-chip>
              }
            </mat-chip-set>

            <div class="actions-list">
              <a mat-stroked-button routerLink="/viewer" [class.disabled-link]="!canAccess('Viewer')">Viewer</a>
              <a mat-stroked-button routerLink="/member" [class.disabled-link]="!canAccess('Member')">Member</a>
              <a mat-stroked-button routerLink="/admin" [class.disabled-link]="!canAccess('Admin')">Admin</a>
              <a mat-stroked-button routerLink="/owner" [class.disabled-link]="!canAccess('Owner')">Owner</a>
            </div>
          </mat-card-content>
        </mat-card>
      </div>
    </section>
  `
})
export class DashboardComponent {
  private readonly http = inject(HttpClient);
  readonly auth = inject(AuthService);
  readonly workspaceService = inject(WorkspaceService);

  readonly protectedQuery = injectQuery(() => ({
    queryKey: ['protected-api'],
    queryFn: () => lastValueFrom(this.http.get<ApiMessage>('/api/protected')),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly claimsQuery = injectQuery(() => ({
    queryKey: ['id-token-claims'],
    queryFn: () => firstValueFrom(this.auth.idTokenClaims$),
    staleTime: Infinity
  }));

  readonly roles = computed(() =>
    ((this.claimsQuery.data()?.[auth0Config.rolesClaim] as string[] | undefined) ?? []) as BillPilotRole[]
  );
  readonly protectedError = computed(() => apiErrorMessage(this.protectedQuery.error()));

  canAccess(role: BillPilotRole): boolean {
    return this.roles().some((currentRole) => roleRank[currentRole] >= roleRank[role]);
  }
}
