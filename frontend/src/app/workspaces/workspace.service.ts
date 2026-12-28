import { HttpClient } from '@angular/common/http';
import { computed, effect, Injectable, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '@auth0/auth0-angular';
import { injectMutation, injectQuery, QueryClient } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import {
  AcceptInvitationResponse,
  AuditedType,
  CreateWorkspaceRequest,
  HistoryPage,
  InvitationPreview,
  InviteMemberRequest,
  UpdateMemberRoleRequest,
  WorkspaceDetail,
  WorkspaceInvitation,
  WorkspaceMember,
  WorkspaceRole,
  WorkspaceSummary
} from './workspace.models';

const activeWorkspaceStorageKey = 'billpilot.activeWorkspaceId';

@Injectable({ providedIn: 'root' })
export class WorkspaceService {
  private readonly http = inject(HttpClient);
  private readonly queryClient = inject(QueryClient);
  private readonly isAuthenticated = toSignal(inject(AuthService).isAuthenticated$, { initialValue: false });
  private readonly activeWorkspaceId = signal<string | null>(localStorage.getItem(activeWorkspaceStorageKey));

  readonly workspacesQuery = injectQuery(() => ({
    queryKey: ['workspaces'],
    queryFn: () => this.fetchWorkspaces(),
    enabled: this.isAuthenticated()
  }));

  readonly workspaces = computed(() => this.workspacesQuery.data() ?? []);
  readonly activeWorkspace = computed<WorkspaceSummary | null>(() =>
    this.workspaces().find((workspace) => workspace.id === this.activeWorkspaceId()) ?? this.workspaces()[0] ?? null
  );

  /**
   * UUID for X-Workspace-Id (and TanStack keys) before `workspaces` has loaded: uses the persisted
   * selection from localStorage so API calls do not throw while `activeWorkspace()` is still null.
   */
  readonly apiWorkspaceId = computed<string | null>(() => {
    const list = this.workspaces();
    const stored = this.activeWorkspaceId();
    if (list.length === 0) {
      return stored;
    }
    if (stored && list.some((workspace) => workspace.id === stored)) {
      return stored;
    }
    return list[0]?.id ?? null;
  });

  readonly role = computed(() => this.activeWorkspace()?.role ?? null);
  readonly isOwner = computed(() => this.role() === 'OWNER');
  readonly canManageMembers = computed(() => this.isOwner() || this.role() === 'ADMIN');
  /** Only an owner can hand out the owner role. */
  readonly grantableRoles = computed<WorkspaceRole[]>(() =>
    this.isOwner() ? ['OWNER', 'ADMIN', 'MEMBER', 'VIEWER'] : ['ADMIN', 'MEMBER', 'VIEWER']
  );
  /** Viewers only read. The API enforces this; the interface just hides what would fail. */
  readonly canEdit = computed(() => this.role() !== null && this.role() !== 'VIEWER');

  readonly workspaceDetailQuery = injectQuery(() => ({
    queryKey: ['workspace-detail', this.activeWorkspace()?.id ?? 'none'],
    queryFn: () => lastValueFrom(this.http.get<WorkspaceDetail>(`/api/workspaces/${this.activeWorkspace()?.id}`)),
    enabled: !!this.activeWorkspace()
  }));

  readonly createWorkspaceMutation = injectMutation(() => ({
    mutationFn: (request: CreateWorkspaceRequest) =>
      lastValueFrom(this.http.post<WorkspaceSummary>('/api/workspaces', request)),
    onSuccess: (workspace) => {
      // Known at once, so the onboarding guard lets the user continue.
      this.queryClient.setQueryData<WorkspaceSummary[]>(['workspaces'], (known) => [...(known ?? []), workspace]);
      this.setActiveWorkspace(workspace.id);
    }
  }));

  readonly inviteMemberMutation = injectMutation(() => ({
    mutationFn: (request: InviteMemberRequest) => {
      const workspace = this.requireActiveWorkspace();
      return lastValueFrom(this.http.post<WorkspaceInvitation>(`/api/workspaces/${workspace.id}/invitations`, request));
    }
  }));

  readonly updateMemberRoleMutation = injectMutation(() => ({
    mutationFn: ({ memberId, request }: { memberId: string; request: UpdateMemberRoleRequest }) => {
      const workspace = this.requireActiveWorkspace();
      return lastValueFrom(
        this.http.patch<WorkspaceMember>(`/api/workspaces/${workspace.id}/members/${memberId}/role`, request)
      );
    }
  }));

  readonly removeMemberMutation = injectMutation(() => ({
    mutationFn: (memberId: string) => {
      const workspace = this.requireActiveWorkspace();
      return lastValueFrom(this.http.delete<void>(`/api/workspaces/${workspace.id}/members/${memberId}`));
    }
  }));

  readonly leaveWorkspaceMutation = injectMutation(() => ({
    mutationFn: async (memberId: string) => {
      const workspace = this.requireActiveWorkspace();
      await lastValueFrom(this.http.delete<void>(`/api/workspaces/${workspace.id}/members/${memberId}`));
      return workspace.id;
    },
    onSuccess: (left) => {
      // Dropped here instead of waiting for the list to be loaded again, so the app moves on at once.
      const rest = this.workspaces().filter((workspace) => workspace.id !== left);
      this.queryClient.setQueryData<WorkspaceSummary[]>(['workspaces'], rest);
      this.setActiveWorkspace(rest[0]?.id ?? null);
    }
  }));

  readonly transferOwnershipMutation = injectMutation(() => ({
    mutationFn: (memberId: string) => {
      const workspace = this.requireActiveWorkspace();
      return lastValueFrom(
        this.http.post<WorkspaceMember>(`/api/workspaces/${workspace.id}/members/${memberId}/transfer-ownership`, {})
      );
    }
  }));

  readonly revokeInvitationMutation = injectMutation(() => ({
    mutationFn: (invitationId: string) => {
      const workspace = this.requireActiveWorkspace();
      return lastValueFrom(
        this.http.post<WorkspaceInvitation>(`/api/workspaces/${workspace.id}/invitations/${invitationId}/revoke`, {})
      );
    }
  }));

  readonly acceptInvitationMutation = injectMutation(() => ({
    mutationFn: (invitationId: string) =>
      lastValueFrom(
        this.http.post<AcceptInvitationResponse>(`/api/workspaces/invitations/${invitationId}/accept`, {})
      ),
    onSuccess: ({ workspace }: AcceptInvitationResponse) => {
      this.queryClient.setQueryData<WorkspaceSummary[]>(['workspaces'], (known) => [
        ...(known ?? []).filter((item) => item.id !== workspace.id),
        workspace
      ]);
      this.setActiveWorkspace(workspace.id);
    }
  }));

  constructor() {
    effect(() => {
      const activeId = this.activeWorkspaceId();
      if (activeId) {
        localStorage.setItem(activeWorkspaceStorageKey, activeId);
      } else {
        localStorage.removeItem(activeWorkspaceStorageKey);
      }
    });
  }

  setActiveWorkspace(workspaceId: string | null): void {
    this.activeWorkspaceId.set(workspaceId);
  }

  /** Someone may have removed this person or changed their role while the app was open. */
  refreshAccess(): void {
    void this.queryClient.invalidateQueries({ queryKey: ['workspaces'] });
  }

  history(workspaceId: string, type: AuditedType | '', page: number, size: number): Promise<HistoryPage> {
    const params = { ...(type ? { type } : {}), page, size };
    return lastValueFrom(this.http.get<HistoryPage>(`/api/workspaces/${workspaceId}/history`, { params }));
  }

  /** Reads the cache itself: signals follow a moment later, too late right after creating a workspace. */
  loadWorkspacesForGuard(): Promise<WorkspaceSummary[]> {
    return this.queryClient.ensureQueryData({ queryKey: ['workspaces'], queryFn: () => this.fetchWorkspaces() });
  }

  getInvitation(invitationId: string): Promise<InvitationPreview> {
    return lastValueFrom(this.http.get<InvitationPreview>(`/api/workspaces/invitations/${invitationId}`));
  }

  private fetchWorkspaces(): Promise<WorkspaceSummary[]> {
    return lastValueFrom(this.http.get<WorkspaceSummary[]>('/api/workspaces'));
  }

  private requireActiveWorkspace(): WorkspaceSummary {
    const workspace = this.activeWorkspace();
    if (!workspace) {
      throw new Error('Select or create a workspace first');
    }

    return workspace;
  }
}
