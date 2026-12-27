import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { TranslatePipe } from '../i18n/translate.pipe';
import { roleDescriptions, roleLabels } from '../shared/labels';
import { apiErrorMessage } from '../shared/utils/api-error';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { WorkspaceService } from './workspace.service';

@Component({
  selector: 'app-invitation-accept',
  imports: [MatButtonModule, QueryStateComponent, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <section class="card">
        @if (query.data(); as invitation) {
          <h1>{{ 'Join {workspace}' | t: { workspace: invitation.workspaceName } }}</h1>
          @if (invitation.status === 'ACCEPTED') {
            <p>{{ 'This invitation has already been used.' | t }}</p>
            <a mat-flat-button routerLink="/dashboard">{{ 'Go to overview' | t }}</a>
          } @else if (invitation.status === 'REVOKED') {
            <p>{{ 'This invitation was withdrawn. Ask for a new one.' | t }}</p>
          } @else if (invitation.expired) {
            <p>{{ 'This invitation has expired. Ask for a new one.' | t }}</p>
          } @else {
            <p>{{ 'You were invited as {email}.' | t: { email: invitation.email } }}</p>
            <p class="muted">{{ roleLabels[invitation.role] | t }}: {{ roleDescriptions[invitation.role] | t }}</p>
            @if (accept.isError()) {
              <p class="notice bad" role="alert">{{ error() | t }}</p>
            }
            <button mat-flat-button type="button" [disabled]="accept.isPending()" (click)="join()">{{ 'Accept invitation' | t }}</button>
          }
        } @else {
          <app-query-state [query]="query" />
        }
      </section>
    </div>
  `,
  styles: `
    .page { max-width: 520px; padding-top: 10vh; }
    .card { display: grid; justify-items: start; gap: 12px; padding: 28px; }
    app-query-state, .notice { width: 100%; }
    h1 { font-size: 22px; font-weight: 600; letter-spacing: -0.02em; }
  `
})
export class InvitationAcceptComponent {
  private readonly workspaces = inject(WorkspaceService);
  private readonly router = inject(Router);
  private readonly invitationId = inject(ActivatedRoute).snapshot.paramMap.get('invitationId') ?? '';
  readonly roleLabels = roleLabels;
  readonly roleDescriptions = roleDescriptions;
  readonly accept = this.workspaces.acceptInvitationMutation;
  readonly query = injectQuery(() => ({
    queryKey: ['workspace-invitation', this.invitationId],
    queryFn: () => this.workspaces.getInvitation(this.invitationId)
  }));

  error(): string {
    return apiErrorMessage(this.accept.error());
  }

  join(): void {
    this.accept.mutate(this.invitationId, { onSuccess: () => void this.router.navigateByUrl('/dashboard') });
  }
}
