import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import introJs from 'intro.js';
import 'intro.js/minified/introjs.min.css';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { WorkspaceRole } from './workspace.models';
import { WorkspaceCreateDialogComponent } from './workspace-create-dialog.component';
import { WorkspaceJoinDialogComponent } from './workspace-join-dialog.component';
import { WorkspaceService } from './workspace.service';

const workspaceRoles: WorkspaceRole[] = ['OWNER', 'ADMIN', 'MEMBER', 'VIEWER'];

@Component({
  selector: 'app-workspace-page',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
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
          <div class="header-actions">
            <button id="join-namespace-button" class="namespace-action-button join-namespace-button" mat-stroked-button type="button" (click)="openJoinNamespaceDialog()">
              <mat-icon>group_add</mat-icon>
              <span>Join Namespace</span>
            </button>
            <button id="create-namespace-button" class="namespace-action-button create-workspace-button" mat-flat-button type="button" (click)="openCreateWorkspace()">
              <mat-icon>add</mat-icon>
              <span>Create Namespace</span>
            </button>
          </div>
        </header>

        @if (onboardingMode || hasNoWorkspace()) {
          <div class="warning-alert onboarding-alert">
            <div>
              <strong>First-time setup:</strong>
              <span>Use the two header action buttons: Join Namespace or Create Namespace.</span>
            </div>
          </div>
        }

        <div class="workspace-grid">
          <main>
            <h2 class="section-title">
              <mat-icon>apps</mat-icon>
              <span>Active Environments</span>
            </h2>
            <div class="environment-grid">
              @for (workspace of workspaceService.workspaces(); track workspace.id) {
                <mat-card class="environment-card" appearance="outlined" [class.active]="workspaceService.activeWorkspace()?.id === workspace.id">
                  <mat-card-content>
                    <span class="env-icon">
                      <mat-icon>{{ workspaceService.activeWorkspace()?.id === workspace.id ? 'rocket_launch' : 'architecture' }}</mat-icon>
                    </span>
                    <mat-chip class="status-chip">{{ workspaceService.activeWorkspace()?.id === workspace.id ? 'ACTIVE' : workspace.role }}</mat-chip>
                    <h3>{{ workspace.name }}</h3>
                    <p>{{ workspace.role }} access</p>
                    <div class="environment-footer">
                      <div class="avatar-stack">
                        <span>{{ initials(workspace.name) }}</span>
                        @if (workspaceService.activeWorkspace()?.id === workspace.id && workspaceService.workspaceDetailQuery.data(); as detail) {
                          <span>{{ detail.members.length }}</span>
                        } @else {
                          <span>{{ workspace.role.slice(0, 1) }}</span>
                        }
                      </div>
                      <button mat-button type="button" (click)="workspaceService.setActiveWorkspace(workspace.id)">
                        {{ workspaceService.activeWorkspace()?.id === workspace.id ? 'Manage' : 'Switch' }}
                        <mat-icon>{{ workspaceActionIcon(workspace.id) }}</mat-icon>
                      </button>
                    </div>
                  </mat-card-content>
                </mat-card>
              }
            </div>

            <mat-card id="invite-namespace-card" class="invite-card" appearance="outlined">
              <mat-card-header>
                <mat-card-title>
                  <mat-icon>person_add</mat-icon>
                  <span>Invite Team Members</span>
                </mat-card-title>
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
                <div class="invite-note">
                  <mat-icon>info</mat-icon>
                  <span>Invited members receive an email to join</span>
                  <strong>{{ workspaceService.activeWorkspace()?.name ?? 'this workspace' }}</strong>
                  <span>They will have access to public categories and accounts within this workspace.</span>
                </div>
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
                <mat-card class="pending-card" appearance="outlined">
                  <mat-card-header>
                    <mat-card-title>Workspace Members ({{ detail.members.length }})</mat-card-title>
                    <button mat-button type="button">See All</button>
                  </mat-card-header>
                  <mat-card-content class="side-list">
                    @for (member of detail.members; track member.id) {
                      <div class="person-row">
                        <span>{{ initials(memberEmail(member)) }}</span>
                        <div><strong>{{ memberEmail(member) }}</strong><small>{{ member.userSubject }}</small></div>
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
                        <button mat-button type="button" (click)="revokeInvitation(invitation.id)" [disabled]="!canManage()">Revoke</button>
                      </div>
                    } @empty {
                      <p class="empty-invitations">No invitations yet.</p>
                    }
                  </mat-card-content>
                </mat-card>
              }
            }

            <mat-card class="plan-card" appearance="outlined">
              <mat-card-content>
                <h3>Workspace Plan</h3>
                <p>You are currently using the Pro Plan.</p>
                <div><span>Team Members</span><small>{{ workspaceService.workspaceDetailQuery.data()?.members?.length ?? 0 }}</small><b></b></div>
                <div><span>Shared Folders</span><small>12 / 50</small><b></b></div>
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

    .page-header {
      margin-bottom: 30px;
    }

    .page-title {
      font-size: 36px;
      letter-spacing: 0;
    }

    .page-subtitle {
      margin-top: 12px;
      color: #6b7280;
      font-size: 16px;
    }

    .namespace-action-button {
      min-height: 44px;
      padding: 0 20px;
      border-radius: 8px;
      font-weight: 800;
    }

    .create-workspace-button {
      --mdc-filled-button-container-color: #0057c8;
      --mdc-filled-button-label-text-color: #ffffff;
      box-shadow: 0 10px 22px rgba(0, 87, 200, 0.22);
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .join-namespace-button {
      color: #0057c8;
      border-color: #9ec0e6;
      background: #eef4ff;
    }

    .namespace-action-button mat-icon {
      width: 20px;
      height: 20px;
      margin-right: 8px;
      font-size: 20px;
      line-height: 20px;
    }

    .onboarding-alert {
      margin-bottom: 16px;
    }

    .workspace-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 360px;
      gap: 28px;
    }

    .section-title {
      margin: 0 0 18px;
      display: flex;
      align-items: center;
      gap: 10px;
      color: #1f2937;
      font-size: 21px;
      font-weight: 800;
    }

    .section-title mat-icon {
      width: 20px;
      height: 20px;
      color: #0057c8;
      font-size: 20px;
      line-height: 20px;
    }

    .environment-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 18px;
      margin-bottom: 24px;
    }

    .environment-card {
      border: 1px solid #e8edf6 !important;
      border-radius: 8px !important;
      background: #fff;
    }

    .environment-card mat-card-content {
      position: relative;
      min-height: 154px;
      padding: 22px !important;
    }

    .environment-card mat-chip {
      position: absolute;
      top: 18px;
      right: 18px;
      min-height: 20px;
      border-radius: 999px;
      background: #eef4ff;
      color: #0057c8;
      font-size: 11px;
      font-weight: 900;
      letter-spacing: 0.02em;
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

    .env-icon mat-icon {
      width: 21px;
      height: 21px;
      font-size: 21px;
      line-height: 21px;
    }

    .environment-card.active .env-icon {
      background: #003366;
      color: #fff;
    }

    .environment-card h3 {
      margin: 18px 0 8px;
      color: #1f2937;
      font-size: 18px;
      font-weight: 500;
      letter-spacing: 0;
    }

    .environment-card p {
      margin: 0;
      color: #64748b;
      font-size: 14px;
    }

    .environment-footer {
      position: absolute;
      left: 22px;
      right: 18px;
      bottom: 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .avatar-stack {
      display: flex;
      align-items: center;
    }

    .avatar-stack span {
      width: 24px;
      height: 24px;
      display: grid;
      place-items: center;
      margin-left: -5px;
      border: 2px solid #fff;
      border-radius: 999px;
      background: #007aff;
      color: #fff;
      font-size: 10px;
      font-weight: 900;
    }

    .avatar-stack span:first-child {
      margin-left: 0;
      background: #0891b2;
    }

    .avatar-stack span:last-child {
      background: #eef2f7;
      color: #64748b;
    }

    .environment-footer .mat-mdc-button {
      min-width: 0;
      padding: 0 4px;
      color: #003366;
      font-size: 13px;
      font-weight: 800;
    }

    .environment-footer mat-icon {
      width: 16px;
      height: 16px;
      margin-left: 4px;
      font-size: 16px;
      line-height: 16px;
    }

    .invite-card {
      border: 1px solid #e8edf6 !important;
      border-radius: 8px !important;
      background: #fff;
    }

    .invite-card mat-card-title {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      color: #1f2937;
      font-size: 22px !important;
      font-weight: 700 !important;
    }

    .invite-card mat-card-title mat-icon {
      width: 20px;
      height: 20px;
      color: #0057c8;
      font-size: 20px;
      line-height: 20px;
    }

    .invite-card mat-card-content {
      display: grid;
      gap: 16px;
      padding: 18px 28px 28px !important;
    }

    .invite-form {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
    }

    .invite-note {
      margin: 0;
      display: grid;
      grid-template-columns: auto 1fr 1fr 1.7fr;
      gap: 14px;
      align-items: start;
      padding: 16px;
      border-radius: 8px;
      background: #eef4ff;
      color: #334155;
      font-size: 13px;
      line-height: 1.35;
    }

    .invite-note mat-icon {
      width: 18px;
      height: 18px;
      color: #007aff;
      font-size: 18px;
      line-height: 18px;
    }

    .invite-note strong {
      color: #1f2937;
    }

    .invite-card .mat-mdc-unelevated-button {
      justify-self: start;
      min-width: 154px;
      min-height: 44px;
      border-radius: 6px;
      --mdc-filled-button-container-color: #003366;
      --mdc-filled-button-label-text-color: #ffffff;
      font-weight: 800;
    }

    aside {
      display: grid;
      gap: 22px;
      align-content: start;
    }

    aside .mat-mdc-card {
      border: 1px solid #e8edf6 !important;
      border-radius: 8px !important;
      background: #fff;
    }

    aside mat-card-header {
      align-items: center;
      justify-content: space-between;
      padding-bottom: 18px !important;
      border-bottom: 1px solid #eef2f7;
    }

    aside mat-card-title {
      font-size: 17px !important;
      font-weight: 800 !important;
    }

    aside mat-card-header button {
      color: #0057c8;
      font-size: 12px;
      font-weight: 900;
    }

    .side-list {
      display: grid;
      gap: 0;
      padding: 0 !important;
    }

    .pending-card .side-list {
      padding: 18px !important;
    }

    .person-row {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 12px;
      align-items: center;
      padding: 16px 20px;
      border-bottom: 1px solid #f1f5f9;
    }

    .person-row:last-child {
      border-bottom: 0;
    }

    .invite-row {
      margin: 0 0 12px;
      padding: 12px;
      border: 1px dashed #dbe3ef;
      border-radius: 8px;
    }

    .invite-row:first-child {
      margin-top: 0;
    }

    .invite-row:last-child {
      margin-bottom: 0;
    }

    .empty-invitations {
      min-height: 112px;
      display: grid;
      place-items: center;
      margin: 0;
      border-radius: 8px;
      background: #f8fafc;
      color: #94a3b8;
      font-size: 13px;
      font-weight: 800;
      text-align: center;
    }

    .person-row strong,
    .person-row small {
      display: block;
      overflow-wrap: anywhere;
    }

    .person-row small {
      color: #64748b;
      font-size: 11px;
    }

    .person-row mat-chip {
      min-height: 22px;
      border-radius: 999px;
      background: #eef2f7;
      color: #475569;
      font-size: 10px;
      font-weight: 900;
      letter-spacing: 0.02em;
    }

    .invite-row button {
      color: #b91c1c;
      font-size: 11px;
      font-weight: 900;
    }

    .plan-card {
      background: #003366 !important;
      color: #fff;
    }

    .plan-card mat-card-content {
      padding: 24px !important;
    }

    .plan-card h3,
    .plan-card p,
    .plan-card span {
      color: inherit;
    }

    .plan-card h3 {
      margin: 0 0 10px;
      font-size: 19px;
      font-weight: 800;
    }

    .plan-card p {
      margin: 0 0 18px;
      color: #dbeafe;
    }

    .plan-card div {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 6px;
      margin-top: 14px;
    }

    .plan-card div span,
    .plan-card div small {
      font-size: 12px;
      font-weight: 800;
    }

    .plan-card b {
      grid-column: 1 / -1;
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

      .header-actions {
        width: 100%;
        justify-content: flex-start;
        flex-wrap: wrap;
      }

      .create-workspace-button {
        align-self: flex-start;
      }
    }
  `]
})
export class WorkspacePageComponent {
  readonly workspaceService = inject(WorkspaceService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly user = toSignal(this.auth.user$, { initialValue: null });
  readonly onboardingMode = this.route.snapshot.queryParamMap.get('mode') === 'onboarding';
  private readonly nextUrl = this.route.snapshot.queryParamMap.get('next');
  readonly roles = workspaceRoles;
  readonly inviteEmail = signal('');
  readonly inviteRole = signal<WorkspaceRole>('MEMBER');
  readonly hasNoWorkspace = computed(() => this.workspaceService.workspaces().length === 0);
  private readonly introTriggered = signal(false);
  readonly canManage = computed(() => {
    const role = this.workspaceService.activeWorkspace()?.role;
    return role === 'OWNER' || role === 'ADMIN';
  });

  constructor() {
    const invitationId = this.route.snapshot.queryParamMap.get('invitation');
    if (invitationId) {
      this.router.navigate(['/invitations', invitationId], { replaceUrl: true });
    }

    effect(() => {
      const subject = this.user()?.sub;
      if (!subject || !this.hasNoWorkspace() || this.introTriggered()) {
        return;
      }

      const seenKey = `billpilot.namespaceIntroSeen.${subject}`;
      if (localStorage.getItem(seenKey) === '1') {
        return;
      }

      this.introTriggered.set(true);
      queueMicrotask(() => this.startNamespaceIntro(seenKey));
    });
  }

  openCreateWorkspace(): void {
    this.dialog.open(WorkspaceCreateDialogComponent).afterClosed().subscribe((name?: string) => {
      const value = name?.trim();
      if (value) {
        this.workspaceService.createWorkspaceMutation.mutate({ name: value });
      }
    });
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

  openJoinNamespaceDialog(): void {
    this.dialog.open(WorkspaceJoinDialogComponent).afterClosed().subscribe((value?: string) => {
      const invitationInput = value?.trim();
      if (!invitationInput) {
        return;
      }

      const invitationId = this.extractInvitationId(invitationInput);
      if (!invitationId) {
        return;
      }

      const queryParams = this.nextUrl && this.nextUrl.startsWith('/')
        ? { next: this.nextUrl }
        : undefined;
      this.router.navigate(['/invitations', invitationId], { queryParams });
    });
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

  revokeInvitation(invitationId: string): void {
    if (!this.canManage()) {
      return;
    }

    this.workspaceService.revokeInvitationMutation.mutate(invitationId);
  }

  workspaceActionIcon(workspaceId: string): string {
    const changeCircle = 'change_circle';
    return this.workspaceService.activeWorkspace()?.id === workspaceId ? 'arrow_forward' : changeCircle;
  }

  memberEmail(member: { email: string; userSubject: string }): string {
    return member.email.endsWith('@unknown.local') ? 'Email unavailable' : member.email;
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

  private extractInvitationId(value: string): string | null {
    if (!value.includes('/')) {
      return value;
    }
    const normalized = value.replace(/\/+$/, '');
    const lastSegment = normalized.substring(normalized.lastIndexOf('/') + 1);
    return lastSegment || null;
  }

  private startNamespaceIntro(seenKey: string): void {
    const joinButton = document.getElementById('join-namespace-button');
    const createButton = document.getElementById('create-namespace-button');
    const inviteCard = document.getElementById('invite-namespace-card');
    if (!joinButton || !createButton) {
      this.introTriggered.set(false);
      return;
    }

    const steps: Array<{ element: HTMLElement; title: string; intro: string }> = [
      {
        element: joinButton,
        title: 'Join Namespace',
        intro: 'Use this header button to join with an invitation link or ID.'
      },
      {
        element: createButton,
        title: 'Create Namespace',
        intro: 'Use this header button to create your first namespace.'
      }
    ];

    if (inviteCard) {
      steps.push({
        element: inviteCard,
        title: 'Invite Team Members to Namespace',
        intro: 'After creating or joining, use this section to invite team members to your namespace.'
      });
    }

    const intro = introJs();
    intro.setOptions({
      showProgress: true,
      showBullets: false,
      showStepNumbers: false,
      keyboardNavigation: false,
      exitOnOverlayClick: false,
      exitOnEsc: false,
      skipLabel: 'Skip',
      nextLabel: 'Next',
      prevLabel: 'Back',
      doneLabel: 'Done',
      steps
    });

    const markSeen = () => localStorage.setItem(seenKey, '1');
    intro.oncomplete(markSeen);
    intro.onexit(markSeen);
    intro.start();
  }
}
