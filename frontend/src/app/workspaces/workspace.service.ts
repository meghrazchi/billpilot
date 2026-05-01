import { HttpClient } from '@angular/common/http';
import { computed, effect, Injectable, inject, signal } from '@angular/core';
import { injectMutation, injectQuery, QueryClient } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import {
  AcceptInvitationRequest,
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
  private readonly activeWorkspaceId = signal<string | null>(localStorage.getItem(activeWorkspaceStorageKey));
  private guardWorkspacesRequest: Promise<WorkspaceSummary[]> | null = null;

  readonly workspacesQuery = injectQuery(() => ({
    queryKey: ['workspaces'],
    queryFn: () => lastValueFrom(this.http.get<WorkspaceSummary[]>('/api/workspaces')),
    retry: false,
    refetchOnWindowFocus: false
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

  readonly workspaceDetailQuery = injectQuery(() => ({
    queryKey: ['workspace-detail', this.activeWorkspace()?.id ?? 'none'],
    queryFn: () => {
      const workspace = this.activeWorkspace();
      if (!workspace) {
        return Promise.resolve(null);
      }

      return lastValueFrom(this.http.get<WorkspaceDetail>(`/api/workspaces/${workspace.id}`));
    },
    retry: false,
    refetchOnWindowFocus: false
  }));

  readonly createWorkspaceMutation = injectMutation(() => ({
    mutationFn: (request: CreateWorkspaceRequest) =>
      lastValueFrom(this.http.post<WorkspaceSummary>('/api/workspaces', request)),
    onSuccess: (workspace) => {
      this.setActiveWorkspace(workspace.id);
      this.invalidateWorkspaceQueries();
    }
  }));

  readonly inviteMemberMutation = injectMutation(() => ({
    mutationFn: (request: InviteMemberRequest) => {
      const workspace = this.requireActiveWorkspace();
      return lastValueFrom(this.http.post<WorkspaceInvitation>(`/api/workspaces/${workspace.id}/invitations`, request));
    },
    onSuccess: () => this.invalidateWorkspaceQueries()
  }));

  readonly updateMemberRoleMutation = injectMutation(() => ({
    mutationFn: ({ memberId, request }: { memberId: string; request: UpdateMemberRoleRequest }) => {
      const workspace = this.requireActiveWorkspace();
      return lastValueFrom(
        this.http.patch<WorkspaceMember>(`/api/workspaces/${workspace.id}/members/${memberId}/role`, request)
      );
    },
    onSuccess: () => this.invalidateWorkspaceQueries()
  }));

  readonly revokeInvitationMutation = injectMutation(() => ({
    mutationFn: (invitationId: string) => {
      const workspace = this.requireActiveWorkspace();
      return lastValueFrom(
        this.http.post<WorkspaceInvitation>(`/api/workspaces/${workspace.id}/invitations/${invitationId}/revoke`, {})
      );
    },
    onSuccess: () => this.invalidateWorkspaceQueries()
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

  getInvitation(invitationId: string): Promise<InvitationPreview> {
    return lastValueFrom(this.http.get<InvitationPreview>(`/api/workspaces/invitations/${invitationId}`));
  }

  acceptInvitation(invitationId: string, request: AcceptInvitationRequest = {}): Promise<AcceptInvitationResponse> {
    return lastValueFrom(
      this.http.post<AcceptInvitationResponse>(`/api/workspaces/invitations/${invitationId}/accept`, request)
    );
  }

  invalidateWorkspaceQueries(): void {
    this.queryClient.invalidateQueries({ queryKey: ['workspaces'] });
    this.queryClient.invalidateQueries({ queryKey: ['workspace-detail'] });
  }

  private requireActiveWorkspace(): WorkspaceSummary {
    const workspace = this.activeWorkspace();
    if (!workspace) {
      throw new Error('Select or create a workspace first');
    }

    return workspace;
  }
}
