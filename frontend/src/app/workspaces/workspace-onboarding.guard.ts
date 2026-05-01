import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { firstValueFrom, take } from 'rxjs';
import { WorkspaceService } from './workspace.service';

export const workspaceOnboardingGuard: CanActivateFn = async (_route, state) => {
  const workspaceService = inject(WorkspaceService);
  const router = inject(Router);
  const auth = inject(AuthService);

  const isAuthenticated = await firstValueFrom(auth.isAuthenticated$.pipe(take(1)));
  if (!isAuthenticated) {
    return true;
  }

  const workspaces = await workspaceService.loadWorkspacesForGuard();
  if (workspaces.length === 0) {
    workspaceService.setActiveWorkspace(null);
    return router.createUrlTree(['/workspaces'], {
      queryParams: {
        mode: 'onboarding',
        next: state.url
      }
    });
  }

  const activeWorkspaceId = workspaceService.apiWorkspaceId();
  const hasActiveWorkspace = !!activeWorkspaceId && workspaces.some((workspace) => workspace.id === activeWorkspaceId);
  if (!hasActiveWorkspace) {
    workspaceService.setActiveWorkspace(workspaces[0].id);
  }

  return true;
};
