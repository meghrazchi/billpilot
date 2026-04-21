import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { map, take } from 'rxjs';
import { auth0Config, BillPilotRole, roleRank } from './auth0.config';

export const roleGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const requiredRole = route.data['role'] as BillPilotRole | undefined;

  if (!requiredRole) {
    return true;
  }

  return auth.idTokenClaims$.pipe(
    take(1),
    map((claims) => {
      const roles = ((claims?.[auth0Config.rolesClaim] as string[] | undefined) ?? []) as BillPilotRole[];
      const hasRole = roles.some((role) => roleRank[role] >= roleRank[requiredRole]);
      return hasRole || router.createUrlTree(['/unauthorized']);
    })
  );
};
