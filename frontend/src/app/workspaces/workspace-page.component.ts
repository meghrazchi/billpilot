import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelect, MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { DialogsService } from '../shared/dialogs.service';
import { DayPipe } from '../shared/format';
import { roleLabels } from '../shared/labels';
import { NotifyService } from '../shared/notify.service';
import { AvatarComponent } from '../shared/ui/avatar.component';
import { PageHeaderComponent } from '../shared/ui/page-header.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { InviteDialogComponent } from './invite-dialog.component';
import { WorkspaceInvitation, WorkspaceMember, WorkspaceRole } from './workspace.models';
import { WorkspaceService } from './workspace.service';

@Component({
  selector: 'app-workspace-page',
  imports: [
    AvatarComponent, DayPipe, FormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatMenuModule,
    MatSelectModule, NgTemplateOutlet, PageHeaderComponent, QueryStateComponent, RouterLink, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './workspace-page.component.html',
  styles: `
    .inline { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .inline mat-form-field { flex: 1 1 180px; }
    .role { flex: none; width: 150px; }
    .hint { margin: 4px 0 16px; }
    @media (max-width: 800px) {
      .member { flex-wrap: wrap; }
      .member .role { order: 1; flex: 1 1 calc(100% - 46px); margin-left: 46px; }
    }
  `
})
export class WorkspacePageComponent {
  readonly workspaces = inject(WorkspaceService);
  private readonly dialogs = inject(DialogsService);
  private readonly notify = inject(NotifyService);
  private readonly i18n = inject(I18nService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly query = this.route.snapshot.queryParamMap;
  private readonly params = toSignal(this.route.queryParamMap);
  private readonly user = toSignal(inject(AuthService).user$);
  readonly roleLabels = roleLabels;

  readonly isNew = computed(
    () => this.workspaces.workspacesQuery.isSuccess() && this.workspaces.workspaces().length === 0
  );
  readonly invitations = computed(() =>
    (this.workspaces.workspaceDetailQuery.data()?.invitations ?? []).filter((item) => item.status === 'PENDING')
  );
  /** The last owner first has to hand over, so there is nothing to offer them. */
  readonly canLeave = computed(
    () =>
      !this.workspaces.isOwner() ||
      (this.workspaces.workspaceDetailQuery.data()?.members ?? []).filter((member) => member.role === 'OWNER').length > 1
  );
  readonly busy = signal(false);
  /** The workspace menu links here with `?add=1`. */
  readonly adding = signal(false);
  name = '';
  invitation = '';

  constructor() {
    effect(() => {
      if (this.params()?.has('add')) this.adding.set(true);
    });
    // Invitation emails that were sent earlier link to this page.
    const invitationId = this.query.get('invitation');
    if (invitationId) void this.router.navigate(['/invitations', invitationId], { replaceUrl: true });
  }

  canChange(member: WorkspaceMember): boolean {
    return this.workspaces.canManageMembers() && (member.role !== 'OWNER' || this.workspaces.isOwner());
  }

  isMe(member: WorkspaceMember): boolean {
    return member.userSubject === this.user()?.sub;
  }

  emailOf(member: WorkspaceMember): string {
    return member.email.endsWith('@unknown.local') ? this.i18n.t('Email unavailable') : member.email;
  }

  async create(): Promise<void> {
    const done = await this.whileBusy(() =>
      this.notify.run(
        () => this.workspaces.createWorkspaceMutation.mutateAsync({ name: this.name.trim() }),
        'Workspace created'
      )
    );
    if (!done) return;
    const next = this.query.get('next');
    await this.router.navigateByUrl(next?.startsWith('/') && !next.startsWith('//') ? next : '/dashboard');
  }

  /** Accepts the whole link from the email or only the code at its end. */
  join(): void {
    const code = /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/i.exec(this.invitation)?.[0];
    if (code) void this.router.navigate(['/invitations', code]);
    else this.notify.show('This is not an invitation link. Copy it from the email.');
  }

  async invite(): Promise<void> {
    if (await this.dialogs.open(InviteDialogComponent)) this.notify.show('Invitation sent');
  }

  async changeRole(member: WorkspaceMember, role: WorkspaceRole, select: MatSelect): Promise<void> {
    const done = await this.notify.run(
      () => this.workspaces.updateMemberRoleMutation.mutateAsync({ memberId: member.id, request: { role } }),
      'Role changed'
    );
    // The field already shows the role that was refused.
    if (!done) select.writeValue(member.role);
  }

  async remove(member: WorkspaceMember): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: this.i18n.t('Remove {name}?', { name: this.emailOf(member) }),
      message: this.i18n.t('They lose access at once. Everything they entered stays.'),
      action: this.i18n.t('Remove')
    });
    if (confirmed) await this.notify.run(() => this.workspaces.removeMemberMutation.mutateAsync(member.id), 'Member removed');
  }

  async handOver(member: WorkspaceMember): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: this.i18n.t('Make {name} the owner?', { name: this.emailOf(member) }),
      message: this.i18n.t('You become an administrator. Only the new owner can undo this.'),
      action: this.i18n.t('Hand over')
    });
    if (confirmed) {
      await this.notify.run(() => this.workspaces.transferOwnershipMutation.mutateAsync(member.id), 'Ownership handed over');
    }
  }

  async leave(member: WorkspaceMember, workspace: string): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: this.i18n.t('Leave {name}?', { name: workspace }),
      message: this.i18n.t('You lose access at once and need a new invitation to come back.'),
      action: this.i18n.t('Leave')
    });
    if (!confirmed) return;
    const done = await this.notify.run(() => this.workspaces.leaveWorkspaceMutation.mutateAsync(member.id), 'You left the workspace');
    // Without another workspace, the guard leads on to the welcome page.
    if (done) await this.router.navigateByUrl('/dashboard');
  }

  async revoke(invitation: WorkspaceInvitation): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: this.i18n.t('Withdraw the invitation for {email}?', { email: invitation.email }),
      message: this.i18n.t('The link in the email stops working.'),
      action: this.i18n.t('Withdraw')
    });
    if (confirmed) {
      await this.notify.run(
        () => this.workspaces.revokeInvitationMutation.mutateAsync(invitation.id),
        'Invitation withdrawn'
      );
    }
  }

  private async whileBusy<T>(action: () => Promise<T>): Promise<T> {
    this.busy.set(true);
    try {
      return await action();
    } finally {
      this.busy.set(false);
    }
  }
}
