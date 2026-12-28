import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { WorkspaceService } from './workspace.service';

/** These endpoints belong to the user, not to a workspace. */
const outsideWorkspace = /^\/api\/(workspaces|profile)\b/;

/**
 * Tells the API which workspace a request is about. The API checks that the user is a member.
 * When it refuses, the person may have been removed or have a new role, so that is looked up again.
 */
export const workspaceInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) return next(request);
  const workspaces = inject(WorkspaceService);
  const workspaceId = outsideWorkspace.test(request.url) ? null : workspaces.apiWorkspaceId();
  return next(workspaceId ? request.clone({ setHeaders: { 'X-Workspace-Id': workspaceId } }) : request).pipe(
    tap({
      error: (error) => {
        if (error instanceof HttpErrorResponse && error.status === 403) workspaces.refreshAccess();
      }
    })
  );
};
