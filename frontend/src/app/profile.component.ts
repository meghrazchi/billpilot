import { AsyncPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { injectMutation, injectQuery } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';

interface ProfileResponse {
  subject: string;
  name?: string;
  email?: string;
  picture?: string;
  roles: string[];
  permissions: string[];
}

interface ApiMessage {
  message: string;
}

@Component({
  selector: 'app-profile',
  imports: [AsyncPipe, MatButtonModule, MatCardModule, MatChipsModule],
  template: `
    <section class="page-shell">
      <mat-card class="panel" appearance="outlined">
        <mat-card-header>
          @if (auth.user$ | async; as user) {
            @if (user.picture) {
              <img mat-card-avatar [src]="user.picture" alt="" />
            }
          }
          <mat-card-title>Profile</mat-card-title>
          <mat-card-subtitle>Auth0 identity and API claims</mat-card-subtitle>
        </mat-card-header>

        <mat-card-content>
          @if (profileQuery.data(); as profile) {
            <dl class="profile-list">
              <div>
                <dt>Name</dt>
                <dd>{{ profile.name || 'Not provided' }}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{{ profile.email || 'Not provided' }}</dd>
              </div>
              <div>
                <dt>Subject</dt>
                <dd>{{ profile.subject }}</dd>
              </div>
            </dl>

            <p class="section-label">Roles</p>
            <mat-chip-set>
              @for (role of profile.roles; track role) {
                <mat-chip>{{ role }}</mat-chip>
              } @empty {
                <mat-chip>none</mat-chip>
              }
            </mat-chip-set>

            <p class="section-label">Permissions</p>
            <mat-chip-set>
              @for (permission of profile.permissions; track permission) {
                <mat-chip>{{ permission }}</mat-chip>
              } @empty {
                <mat-chip>none</mat-chip>
              }
            </mat-chip-set>
          }

          @if (passwordChange.data(); as response) {
            <p class="success">{{ response.message }}</p>
          }

          @if (passwordChange.isError()) {
            <p class="error">Could not request a password reset email from Auth0.</p>
          }
        </mat-card-content>

        <mat-card-actions align="end">
          <button mat-stroked-button type="button" (click)="profileQuery.refetch()">Refresh profile</button>
          <button mat-flat-button type="button" (click)="passwordChange.mutate()" [disabled]="passwordChange.isPending()">
            Change password
          </button>
        </mat-card-actions>
      </mat-card>
    </section>
  `
})
export class ProfileComponent {
  private readonly http = inject(HttpClient);
  readonly auth = inject(AuthService);

  readonly profileQuery = injectQuery(() => ({
    queryKey: ['profile'],
    queryFn: () => lastValueFrom(this.http.get<ProfileResponse>('/api/profile')),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly passwordChange = injectMutation(() => ({
    mutationFn: () => lastValueFrom(this.http.post<ApiMessage>('/api/profile/password-change', {}))
  }));
}
