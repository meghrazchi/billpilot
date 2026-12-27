import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelect, MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { DialogsService } from '../shared/dialogs.service';
import { DayPipe } from '../shared/format';
import { roleDescriptions, roleLabels } from '../shared/labels';
import { NotifyService } from '../shared/notify.service';
import { PageHeaderComponent } from '../shared/ui/page-header.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { WorkspaceInvitation, WorkspaceMember, WorkspaceRole } from './workspace.models';
import { WorkspaceService } from './workspace.service';

@Component({
  selector: 'app-workspace-page',
  imports: [
    DayPipe, FormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, NgTemplateOutlet, PageHeaderComponent,
    QueryStateComponent, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './workspace-page.component.html',
  styles: `
    .inline { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .inline mat-form-field { flex: 1 1 180px; }
    .role, .inline mat-form-field.role { flex: none; width: 160px; }
    .hint { margin: 4px 0 16px; }
    .invite { padding: 16px 20px; border-bottom: 1px solid var(--line); }
  `
})
export class WorkspacePageComponent {
  readonly workspaces = inject(WorkspaceService);
  private readonly dialogs = inject(DialogsService);
  private readonly notify = inject(NotifyService);
  private readonly i18n = inject(I18nService);
  private readonly router = inject(Router);
  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly roleLabels = roleLabels;
  readonly roleDescriptions = roleDescriptions;

  readonly isNew = computed(
    () => this.workspaces.workspacesQuery.isSuccess() && this.workspaces.workspaces().length === 0
  );
  readonly invitations = computed(() =>
    (this.workspaces.workspaceDetailQuery.data()?.invitations ?? []).filter((item) => item.status === 'PENDING')
  );
  /** Only an owner can hand out the owner role. */
  readonly grantable = computed<WorkspaceRole[]>(() =>
    this.workspaces.isOwner() ? ['OWNER', 'ADMIN', 'MEMBER', 'VIEWER'] : ['ADMIN', 'MEMBER', 'VIEWER']
  );
  readonly busy = signal(false);
  name = '';
  invitation = '';
  email = '';
  role: WorkspaceRole = 'MEMBER';

  constructor() {
    // Invitation emails that were sent earlier link to this page.
    const invitationId = this.query.get('invitation');
    if (invitationId) void this.router.navigate(['/invitations', invitationId], { replaceUrl: true });
  }

  canChange(member: WorkspaceMember): boolean {
    return this.workspaces.canManageMembers() && (member.role !== 'OWNER' || this.workspaces.isOwner());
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

  async invite(form: NgForm): Promise<void> {
    const request = { email: this.email.trim(), role: this.role };
    const done = await this.whileBusy(() =>
      this.notify.run(() => this.workspaces.inviteMemberMutation.mutateAsync(request), 'Invitation sent')
    );
    if (done) form.resetForm({ role: 'MEMBER' });
  }

  async changeRole(member: WorkspaceMember, role: WorkspaceRole, select: MatSelect): Promise<void> {
    const done = await this.notify.run(
      () => this.workspaces.updateMemberRoleMutation.mutateAsync({ memberId: member.id, request: { role } }),
      'Role changed'
    );
    // The field already shows the role that was refused.
    if (!done) select.writeValue(member.role);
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
