export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';

export interface WorkspaceSummary {
  id: string;
  name: string;
  role: WorkspaceRole;
  createdAt: string;
}

export interface WorkspaceMember {
  id: string;
  userSubject: string;
  email: string;
  role: WorkspaceRole;
  createdAt: string;
}

export interface WorkspaceInvitation {
  id: string;
  email: string;
  role: WorkspaceRole;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED';
  createdAt: string;
  expiresAt: string;
  expired: boolean;
}

export interface InvitationPreview {
  id: string;
  workspaceId: string;
  workspaceName: string;
  email: string;
  role: WorkspaceRole;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED';
  createdAt: string;
  expiresAt: string;
  expired: boolean;
}

export interface AcceptInvitationResponse {
  workspace: WorkspaceSummary;
  invitation: WorkspaceInvitation;
}

export interface WorkspaceDetail {
  id: string;
  name: string;
  role: WorkspaceRole;
  members: WorkspaceMember[];
  invitations: WorkspaceInvitation[];
}

export interface CreateWorkspaceRequest {
  name: string;
}

export interface InviteMemberRequest {
  email: string;
  role: WorkspaceRole;
}

export interface UpdateMemberRoleRequest {
  role: WorkspaceRole;
}

export type AuditedType =
  | 'ACCOUNT'
  | 'BUDGET'
  | 'CATEGORY'
  | 'INVITATION'
  | 'INVOICE'
  | 'MEMBER'
  | 'PAYMENT'
  | 'RECURRING_RULE'
  | 'TRANSACTION';

export interface HistoryChange {
  field: string;
  from: string | null;
  to: string | null;
}

export interface HistoryEntry {
  id: string;
  occurredAt: string;
  /** Made by the scheduler, not by a person. */
  automatic: boolean;
  actorEmail: string | null;
  action: 'CREATED' | 'UPDATED' | 'DELETED';
  entityType: AuditedType;
  label: string;
  changes: HistoryChange[];
}

export interface HistoryPage {
  items: HistoryEntry[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}
