import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { WorkspaceService } from './workspace.service';

/** These endpoints belong to the user, not to a workspace. */
const outsideWorkspace = /^\/api\/(workspaces|profile)\b/;

/** Tells the API which workspace a request is about. The API checks that the user is a member. */
export const workspaceInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/') || outsideWorkspace.test(request.url)) {
    return next(request);
  }
  const workspaceId = inject(WorkspaceService).apiWorkspaceId();
  return next(workspaceId ? request.clone({ setHeaders: { 'X-Workspace-Id': workspaceId } }) : request);
};
