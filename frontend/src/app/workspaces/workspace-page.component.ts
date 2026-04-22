import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { WorkspaceRole } from './workspace.models';
import { WorkspaceService } from './workspace.service';

const workspaceRoles: WorkspaceRole[] = ['OWNER', 'ADMIN', 'MEMBER', 'VIEWER'];

@Component({
  selector: 'app-workspace-page',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule
  ],
  template: `
    <section class="page-shell">
      <div class="workspace-layout">
        <header class="page-header">
          <div>
            <h1 class="page-title">Workspaces</h1>
            <p class="page-subtitle">Manage your business units and team collaboration environments.</p>
          </div>
          <div class="create-inline">
            <mat-form-field appearance="outline">
              <mat-label>Workspace name</mat-label>
              <input matInput [(ngModel)]="newWorkspaceName" />
            </mat-form-field>
            <button mat-flat-button type="button" (click)="createWorkspace()" [disabled]="!newWorkspaceName().trim()">Create New Workspace</button>
          </div>
        </header>

        <div class="workspace-grid">
          <main>
            <h2 class="section-title">Active Environments</h2>
            <div class="environment-grid">
              @for (workspace of workspaceService.workspaces(); track workspace.id) {
                <mat-card class="environment-card" appearance="outlined" [class.active]="workspaceService.activeWorkspace()?.id === workspace.id">
                  <mat-card-content>
                    <span class="env-icon">{{ workspace.name.slice(0, 1).toUpperCase() }}</span>
                    <mat-chip>{{ workspaceService.activeWorkspace()?.id === workspace.id ? 'ACTIVE' : workspace.role }}</mat-chip>
                    <h3>{{ workspace.name }}</h3>
                    <p>{{ workspace.role }} access</p>
                    <button mat-button type="button" (click)="workspaceService.setActiveWorkspace(workspace.id)">
                      {{ workspaceService.activeWorkspace()?.id === workspace.id ? 'Manage' : 'Switch' }} ->
                    </button>
                  </mat-card-content>
                </mat-card>
              }
            </div>

            <mat-card class="invite-card" appearance="outlined">
              <mat-card-header>
                <mat-card-title>Invite Team Members</mat-card-title>
              </mat-card-header>
              <mat-card-content>
                <div class="invite-form">
                  <mat-form-field appearance="outline">
                    <mat-label>Email Address</mat-label>
                    <input matInput type="email" [(ngModel)]="inviteEmail" />
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Assign Role</mat-label>
                    <mat-select [(ngModel)]="inviteRole">
                      @for (role of roles; track role) {
                        <mat-option [value]="role">{{ role }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                </div>
                <p class="invite-note">Invited members receive an email and access only this workspace.</p>
                <button mat-flat-button type="button" (click)="inviteMember()" [disabled]="!canManage()">Send Invitation</button>
                @if (!canManage() && workspaceService.activeWorkspace()) {
                  <p class="error">Only workspace owners and admins can invite members.</p>
                }
              </mat-card-content>
            </mat-card>
          </main>

          <aside>
            @if (workspaceService.workspaceDetailQuery.data(); as detail) {
              @if (detail) {
                <mat-card appearance="outlined">
                  <mat-card-header>
                    <mat-card-title>Workspace Members ({{ detail.members.length }})</mat-card-title>
                  </mat-card-header>
                  <mat-card-content class="side-list">
                    @for (member of detail.members; track member.id) {
                      <div class="person-row">
                        <span>{{ initials(member.email) }}</span>
                        <div><strong>{{ member.email }}</strong><small>{{ member.userSubject }}</small></div>
                        <mat-chip>{{ member.role }}</mat-chip>
                      </div>
                    }
                  </mat-card-content>
                </mat-card>

                <mat-card appearance="outlined">
                  <mat-card-header>
                    <mat-card-title>Pending Invitations</mat-card-title>
                  </mat-card-header>
                  <mat-card-content class="side-list">
                    @for (invitation of detail.invitations; track invitation.id) {
                      <div class="person-row invite-row">
                        <span>{{ initials(invitation.email) }}</span>
                        <div><strong>{{ invitation.email }}</strong><small>{{ invitation.status }}</small></div>
                        <button mat-button type="button">Revoke</button>
                      </div>
                    } @empty {
                      <p>No invitations yet.</p>
                    }
                  </mat-card-content>
                </mat-card>
              }
            }

            <mat-card class="plan-card" appearance="outlined">
              <mat-card-content>
                <h3>Workspace Plan</h3>
                <p>You are currently using the Pro Plan.</p>
                <div><span>Team Members</span><b></b></div>
                <div><span>Shared Folders</span><b></b></div>
                <button mat-flat-button type="button">Upgrade Plan</button>
              </mat-card-content>
            </mat-card>
          </aside>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .workspace-layout {
      width: min(1120px, 100%);
      margin: 0 auto;
    }

    .create-inline {
      display: flex;
      align-items: flex-start;
      gap: 12px;
    }

    .create-inline mat-form-field {
      width: 230px;
    }

    .workspace-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 360px;
      gap: 28px;
    }

    .section-title {
      margin: 0 0 18px;
      color: #1f2937;
      font-size: 22px;
      font-weight: 800;
    }

    .environment-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 18px;
      margin-bottom: 24px;
    }

    .environment-card mat-card-content {
      position: relative;
      min-height: 160px;
    }

    .environment-card mat-chip {
      position: absolute;
      top: 18px;
      right: 18px;
      font-size: 11px;
    }

    .env-icon,
    .person-row > span {
      width: 42px;
      height: 42px;
      display: grid;
      place-items: center;
      border-radius: 8px;
      background: #eef4ff;
      color: #003366;
      font-weight: 800;
    }

    .environment-card.active .env-icon {
      background: #003366;
      color: #fff;
    }

    .environment-card h3 {
      margin: 18px 0 8px;
      font-size: 20px;
    }

    .environment-card p {
      margin: 0 0 18px;
      color: #64748b;
    }

    .invite-card mat-card-content {
      display: grid;
      gap: 16px;
    }

    .invite-form {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
    }

    .invite-note {
      margin: 0;
      padding: 14px;
      border-radius: 8px;
      background: #eef4ff;
      color: #334155;
    }

    aside {
      display: grid;
      gap: 22px;
      align-content: start;
    }

    .side-list {
      display: grid;
      gap: 16px;
    }

    .person-row {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 12px;
      align-items: center;
    }

    .person-row strong,
    .person-row small {
      display: block;
      overflow-wrap: anywhere;
    }

    .person-row small {
      color: #64748b;
    }

    .plan-card {
      background: #003366;
      color: #fff;
    }

    .plan-card h3,
    .plan-card p,
    .plan-card span {
      color: inherit;
    }

    .plan-card div {
      display: grid;
      gap: 6px;
      margin-top: 14px;
    }

    .plan-card b {
      height: 6px;
      border-radius: 999px;
      background: #37699b;
    }

    .plan-card button {
      width: 100%;
      margin-top: 18px;
      --mdc-filled-button-container-color: #ffffff;
      --mdc-filled-button-label-text-color: #003366;
    }

    @media (max-width: 980px) {
      .workspace-grid,
      .environment-grid,
      .invite-form {
        grid-template-columns: 1fr;
      }

      .create-inline {
        flex-direction: column;
      }
    }
  `]
})
export class WorkspacePageComponent {
  readonly workspaceService = inject(WorkspaceService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly roles = workspaceRoles;
  readonly newWorkspaceName = signal('');
  readonly inviteEmail = signal('');
  readonly inviteRole = signal<WorkspaceRole>('MEMBER');
  readonly canManage = computed(() => {
    const role = this.workspaceService.activeWorkspace()?.role;
    return role === 'OWNER' || role === 'ADMIN';
  });

  constructor() {
    const invitationId = this.route.snapshot.queryParamMap.get('invitation');
    if (invitationId) {
      this.router.navigate(['/invitations', invitationId], { replaceUrl: true });
    }
  }

  createWorkspace(): void {
    const name = this.newWorkspaceName().trim();
    if (!name) {
      return;
    }

    this.workspaceService.createWorkspaceMutation.mutate({ name });
    this.newWorkspaceName.set('');
  }

  inviteMember(): void {
    const email = this.inviteEmail().trim();
    if (!email || !this.canManage()) {
      return;
    }

    this.workspaceService.inviteMemberMutation.mutate({
      email,
      role: this.inviteRole()
    });
    this.inviteEmail.set('');
  }

  updateMemberRole(memberId: string, role: WorkspaceRole): void {
    if (!this.canManage()) {
      return;
    }

    this.workspaceService.updateMemberRoleMutation.mutate({
      memberId,
      request: { role }
    });
  }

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
