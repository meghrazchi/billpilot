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
      <div class="content-grid">
        <mat-card class="panel" appearance="outlined">
          <mat-card-header>
            <mat-card-title>Workspaces</mat-card-title>
            <mat-card-subtitle>Create and switch isolated tenant workspaces</mat-card-subtitle>
          </mat-card-header>

          <mat-card-content>
            <div class="form-row">
              <mat-form-field appearance="outline">
                <mat-label>Workspace name</mat-label>
                <input matInput [(ngModel)]="newWorkspaceName" />
              </mat-form-field>
              <button mat-flat-button type="button" (click)="createWorkspace()" [disabled]="!newWorkspaceName().trim()">
                Create
              </button>
            </div>

            <mat-chip-set aria-label="Workspace switcher">
              @for (workspace of workspaceService.workspaces(); track workspace.id) {
                <mat-chip-option
                  [selected]="workspaceService.activeWorkspace()?.id === workspace.id"
                  (click)="workspaceService.setActiveWorkspace(workspace.id)"
                >
                  {{ workspace.name }} · {{ workspace.role }}
                </mat-chip-option>
              } @empty {
                <mat-chip>No workspaces yet</mat-chip>
              }
            </mat-chip-set>
          </mat-card-content>
        </mat-card>

        <mat-card class="panel" appearance="outlined">
          <mat-card-header>
            <mat-card-title>Invite Team</mat-card-title>
            <mat-card-subtitle>Invitations are scoped to the selected workspace</mat-card-subtitle>
          </mat-card-header>

          <mat-card-content>
            <div class="form-row">
              <mat-form-field appearance="outline">
                <mat-label>Email</mat-label>
                <input matInput type="email" [(ngModel)]="inviteEmail" />
              </mat-form-field>
              <mat-form-field appearance="outline">
                <mat-label>Role</mat-label>
                <mat-select [(ngModel)]="inviteRole">
                  @for (role of roles; track role) {
                    <mat-option [value]="role">{{ role }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <button mat-flat-button type="button" (click)="inviteMember()" [disabled]="!canManage()">
                Invite
              </button>
            </div>

            @if (!canManage() && workspaceService.activeWorkspace()) {
              <p class="error">Only workspace owners and admins can invite members.</p>
            }
          </mat-card-content>
        </mat-card>

        <mat-card class="wide-panel" appearance="outlined">
          <mat-card-header>
            <mat-card-title>Members and Invitations</mat-card-title>
            <mat-card-subtitle>Role management is per workspace</mat-card-subtitle>
          </mat-card-header>

          <mat-card-content>
            @if (workspaceService.workspaceDetailQuery.data(); as detail) {
              @if (detail) {
                <div class="table-like">
                  @for (member of detail.members; track member.id) {
                    <div class="table-row">
                      <div>
                        <strong>{{ member.email }}</strong>
                        <span>{{ member.userSubject }}</span>
                      </div>
                      <mat-form-field appearance="outline">
                        <mat-label>Role</mat-label>
                        <mat-select
                          [ngModel]="member.role"
                          (ngModelChange)="updateMemberRole(member.id, $event)"
                          [disabled]="!canManage()"
                        >
                          @for (role of roles; track role) {
                            <mat-option [value]="role">{{ role }}</mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                    </div>
                  }
                </div>

                <p class="section-label">Pending invitations</p>
                <div class="table-like">
                  @for (invitation of detail.invitations; track invitation.id) {
                    <div class="table-row">
                      <div>
                        <strong>{{ invitation.email }}</strong>
                        <span>{{ invitation.status }}</span>
                      </div>
                      <mat-chip>{{ invitation.role }}</mat-chip>
                    </div>
                  } @empty {
                    <p>No invitations yet.</p>
                  }
                </div>
              } @else {
                <p>Create a workspace to start inviting team members.</p>
              }
            }

            @if (workspaceService.workspaceDetailQuery.isError()) {
              <p class="error">Could not load workspace details.</p>
            }
          </mat-card-content>
        </mat-card>
      </div>
    </section>
  `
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
}
