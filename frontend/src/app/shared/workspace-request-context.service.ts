import { HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { WorkspaceService } from '../workspaces/workspace.service';

@Injectable({ providedIn: 'root' })
export class WorkspaceRequestContext {
  private readonly workspaceService = inject(WorkspaceService);

  headers(): HttpHeaders {
    const workspaceId = this.workspaceService.apiWorkspaceId();
    if (!workspaceId) {
      throw new Error('Select or create a workspace first');
    }
    return new HttpHeaders({ 'X-Workspace-Id': workspaceId });
  }
}
