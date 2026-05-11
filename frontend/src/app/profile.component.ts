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
      <div class="profile-layout">
        <header class="page-header">
          <div>
            <h1 class="page-title">Account Settings</h1>
            <p class="page-subtitle">Manage your identity information and security preferences.</p>
          </div>
          <div class="header-actions">
            <button mat-stroked-button type="button" (click)="profileQuery.refetch()">Refresh profile</button>
            <button mat-flat-button type="button" (click)="passwordChange.mutate()" [disabled]="passwordChange.isPending()">Change password</button>
          </div>
        </header>

        @if (profileQuery.data(); as profile) {
          <div class="profile-grid">
            <mat-card class="identity-card" appearance="outlined">
              <mat-card-content>
                @if (auth.user$ | async; as user) {
                  @if (user.picture) {
                    <img class="avatar" [src]="user.picture" alt="" />
                  } @else {
                    <div class="avatar initials">{{ initials(profile.name || profile.email || profile.subject) }}</div>
                  }
                }
                <dl class="identity-grid">
                  <div>
                    <dt>Name</dt>
                    <dd>{{ profile.name || 'Not provided' }}</dd>
                  </div>
                  <div>
                    <dt>Email address</dt>
                    <dd>{{ profile.email || 'Not provided' }}</dd>
                  </div>
                  <div>
                    <dt>Subject identifier</dt>
                    <dd>{{ profile.subject }}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd><span class="status-pill">Active user</span></dd>
                  </div>
                </dl>
              </mat-card-content>
            </mat-card>

            <mat-card class="security-card" appearance="outlined">
              <mat-card-content>
                <span class="shield"></span>
                <h2>Security posture</h2>
                <p>Authorization is enforced server-side using your assigned roles and permissions.</p>
                <div class="security-row"><span>Assigned roles</span><strong>{{ profile.roles.length }}</strong></div>
                <div class="security-row"><span>Granted permissions</span><strong>{{ profile.permissions.length }}</strong></div>
              </mat-card-content>
            </mat-card>

            <mat-card appearance="outlined">
              <mat-card-header>
                <mat-card-title>Assigned Roles</mat-card-title>
              </mat-card-header>
              <mat-card-content class="role-list">
                @for (role of profile.roles; track role) {
                  <div class="role-card">
                    <strong>{{ role }}</strong>
                    <span>Workspace access role</span>
                  </div>
                } @empty {
                  <div class="role-card muted"><strong>No roles</strong><span>Auth0 roles are not present.</span></div>
                }
              </mat-card-content>
            </mat-card>

            <mat-card appearance="outlined">
              <mat-card-header>
                <mat-card-title>Granular Permissions</mat-card-title>
                <mat-card-subtitle>{{ profile.permissions.length }} total</mat-card-subtitle>
              </mat-card-header>
              <mat-card-content>
                <div class="permission-grid">
                  @for (permission of profile.permissions; track permission) {
                    <span>{{ permission }}</span>
                  } @empty {
                    <span>No permissions</span>
                  }
                </div>
                <p class="admin-note">Some permissions are inherited from your organization role and cannot be modified individually.</p>
              </mat-card-content>
            </mat-card>
          </div>
        }

        @if (passwordChange.data(); as response) {
          <p class="success">{{ response.message }}</p>
        }

        @if (passwordChange.isError()) {
          <p class="error">Could not request a password reset email from Auth0.</p>
        }
      </div>
    </section>
  `,
  styles: [`
    .profile-layout {
      width: min(1060px, 100%);
      margin: 0 auto;
    }

    .header-actions {
      display: flex;
      gap: 12px;
    }

    .profile-grid {
      display: grid;
      grid-template-columns: 1.35fr 0.65fr;
      gap: 22px;
    }

    .identity-card mat-card-content {
      display: grid;
      grid-template-columns: 132px 1fr;
      gap: 28px;
      align-items: center;
      min-height: 220px;
    }

    .avatar {
      width: 118px;
      height: 118px;
      border-radius: 12px;
      object-fit: cover;
      background: #102033;
      box-shadow: 0 12px 24px rgba(15, 23, 42, 0.14);
    }

    .avatar.initials {
      display: grid;
      place-items: center;
      color: #fff;
      font-size: 2rem;
      font-weight: 800;
    }

    .identity-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 22px 30px;
      margin: 0;
    }

    dt {
      color: #64748b;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    dd {
      margin: 6px 0 0;
      color: #111827;
      font-size: 18px;
      font-weight: 700;
      overflow-wrap: anywhere;
    }

    .status-pill {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 999px;
      background: #e6f0ff;
      color: #003366;
      font-size: 12px;
      text-transform: uppercase;
    }

    .security-card {
      background: #003366;
      color: #fff;
    }

    .security-card h2,
    .security-card p,
    .security-card span,
    .security-card strong {
      color: inherit;
    }

    .shield {
      width: 30px;
      height: 34px;
      display: block;
      margin-bottom: 20px;
      border-radius: 16px 16px 18px 18px;
      background: #9ec5ff;
    }

    .security-card h2 {
      margin: 0 0 8px;
      font-size: 24px;
    }

    .security-card p {
      margin: 0 0 26px;
      color: #bfdbfe;
      line-height: 1.4;
    }

    .security-row {
      display: flex;
      justify-content: space-between;
      padding-top: 16px;
    }

    .role-list {
      display: grid;
      gap: 14px;
    }

    .role-card {
      padding: 16px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
    }

    .role-card span {
      display: block;
      margin-top: 6px;
      color: #64748b;
    }

    .permission-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }

    .permission-grid span {
      padding: 14px;
      border-radius: 6px;
      background: #eef4ff;
      color: #22324a;
      font-weight: 700;
    }

    .admin-note {
      margin: 22px 0 0;
      padding: 16px;
      border-radius: 8px;
      background: #ffe0d2;
      color: #592300;
    }

    @media (max-width: 900px) {
      .profile-grid,
      .identity-card mat-card-content,
      .identity-grid {
        grid-template-columns: 1fr;
      }
    }
  `]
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

  initials(value: string): string {
    return value
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }
}
