import { HttpClient } from '@angular/common/http';
import { computed, effect, Injectable, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '@auth0/auth0-angular';
import { injectMutation, injectQuery, QueryClient } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import {
  AcceptInvitationResponse,
  CreateWorkspaceRequest,
  InvitationPreview,
  InviteMemberRequest,
  UpdateMemberRoleRequest,
  WorkspaceDetail,
  WorkspaceInvitation,
  WorkspaceMember,
  WorkspaceSummary
} from './workspace.models';

const activeWorkspaceStorageKey = 'billpilot.activeWorkspaceId';

@Injectable({ providedIn: 'root' })
export class WorkspaceService {
  private readonly http = inject(HttpClient);
  private readonly queryClient = inject(QueryClient);
  private readonly isAuthenticated = toSignal(inject(AuthService).isAuthenticated$, { initialValue: false });
  private readonly activeWorkspaceId = signal<string | null>(localStorage.getItem(activeWorkspaceStorageKey));
  private guardWorkspacesRequest: Promise<WorkspaceSummary[]> | null = null;

  readonly workspacesQuery = injectQuery(() => ({
    queryKey: ['workspaces'],
    queryFn: () => lastValueFrom(this.http.get<WorkspaceSummary[]>('/api/workspaces')),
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

  readonly revokeInvitationMutation = injectMutation(() => ({
    mutationFn: (invitationId: string) => {
      const workspace = this.requireActiveWorkspace();
      return lastValueFrom(
        this.http.post<WorkspaceInvitation>(`/api/workspaces/${workspace.id}/invitations/${invitationId}/revoke`, {})
      );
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

    effect(() => {
      const workspaces = this.workspaces();
      const activeId = this.activeWorkspaceId();
      if (workspaces.length > 0 && !workspaces.some((workspace) => workspace.id === activeId)) {
        this.setActiveWorkspace(workspaces[0].id);
      }
    });
  }

  setActiveWorkspace(workspaceId: string | null): void {
    this.activeWorkspaceId.set(workspaceId);
  }

  async loadWorkspacesForGuard(): Promise<WorkspaceSummary[]> {
    const cached = this.workspacesQuery.data();
    if (cached) {
      return cached;
    }

    if (!this.guardWorkspacesRequest) {
      this.guardWorkspacesRequest = lastValueFrom(this.http.get<WorkspaceSummary[]>('/api/workspaces'))
        .then((workspaces) => {
          this.queryClient.setQueryData(['workspaces'], workspaces);
          return workspaces;
        })
        .finally(() => {
          this.guardWorkspacesRequest = null;
        });
    }

    return this.guardWorkspacesRequest;
  }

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

  getInvitation(invitationId: string): Promise<InvitationPreview> {
    return lastValueFrom(this.http.get<InvitationPreview>(`/api/workspaces/invitations/${invitationId}`));
  }

  private requireActiveWorkspace(): WorkspaceSummary {
    const workspace = this.activeWorkspace();
    if (!workspace) {
      throw new Error('Select or create a workspace first');
    }

    return workspace;
  }
}
