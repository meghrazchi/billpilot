import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { injectMutation, injectQuery } from '@tanstack/angular-query-experimental';
import { firstValueFrom } from 'rxjs';
import { WorkspaceService } from './workspace.service';

@Component({
  selector: 'app-invitation-accept',
  imports: [RouterLink, MatButtonModule, MatCardModule, MatChipsModule],
  template: `
    <section class="page-shell">
      <mat-card class="panel invitation-panel" appearance="outlined">
        <mat-card-header>
          <mat-card-title>Workspace Invitation</mat-card-title>
          <mat-card-subtitle>Accept the invitation with the email address it was sent to</mat-card-subtitle>
        </mat-card-header>

        <mat-card-content>
          @if (invitationQuery.data(); as invitation) {
            <div class="invitation-details">
              <div>
                <span class="label">Workspace</span>
                <strong>{{ invitation.workspaceName }}</strong>
              </div>
              <div>
                <span class="label">Email</span>
                <strong>{{ invitation.email }}</strong>
              </div>
              <div class="chip-row">
                <mat-chip>{{ invitation.role }}</mat-chip>
                <mat-chip>{{ invitation.status }}</mat-chip>
              </div>
            </div>

            @if (invitation.status === 'ACCEPTED') {
              <p>This invitation has already been accepted.</p>
              <a mat-flat-button routerLink="/dashboard">Go to dashboard</a>
            } @else if (invitation.status === 'REVOKED') {
              <p class="error">This invitation has been revoked.</p>
            } @else {
              <button mat-flat-button type="button" (click)="accept()" [disabled]="acceptMutation.isPending()">
                Accept invitation
              </button>
            }
          } @else if (invitationQuery.isPending()) {
            <p>Loading invitation...</p>
          }

          @if (invitationQuery.isError()) {
            <p class="error">{{ invitationError() }}</p>
          }

          @if (acceptMutation.isError()) {
            <p class="error">{{ acceptError() }}</p>
          }
        </mat-card-content>
      </mat-card>
    </section>
  `,
  styles: [
    `
      .invitation-panel {
        max-width: 640px;
      }

      .invitation-details {
        display: grid;
        gap: 16px;
        margin-bottom: 24px;
      }

      .label {
        color: rgba(0, 0, 0, 0.62);
        display: block;
        font-size: 0.8rem;
        margin-bottom: 4px;
      }

      .chip-row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
    `
  ]
})
export class InvitationAcceptComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly workspaceService = inject(WorkspaceService);
  private readonly invitationId = this.route.snapshot.paramMap.get('invitationId') ?? '';

  readonly invitationQuery = injectQuery(() => ({
    queryKey: ['workspace-invitation', this.invitationId],
    queryFn: () => this.workspaceService.getInvitation(this.invitationId),
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly acceptMutation = injectMutation(() => ({
    mutationFn: async () => {
      const user = await firstValueFrom(this.auth.user$);
      return this.workspaceService.acceptInvitation(this.invitationId, { email: user?.email });
    },
    onSuccess: (response) => {
      this.workspaceService.setActiveWorkspace(response.workspace.id);
      this.workspaceService.invalidateWorkspaceQueries();
      this.router.navigateByUrl('/dashboard');
    }
  }));

  readonly invitationError = computed(() => this.readError(this.invitationQuery.error()));
  readonly acceptError = computed(() => this.readError(this.acceptMutation.error()));

  accept(): void {
    if (!this.invitationId || this.acceptMutation.isPending()) {
      return;
    }

    this.acceptMutation.mutate();
  }

  private readError(error: unknown): string {
    if (typeof error === 'object' && error && 'error' in error) {
      const body = (error as { error?: { message?: string } }).error;
      return body?.message ?? 'Invitation request failed.';
    }

    return 'Invitation request failed.';
  }
}
