import { Injectable, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { AuthService } from '@auth0/auth0-angular';

@Injectable({ providedIn: 'root' })
export class AuthActions {
  private readonly document = inject(DOCUMENT);
  private readonly auth = inject(AuthService);

  login(): void {
    this.auth.loginWithRedirect({
      appState: { target: '/dashboard' }
    });
  }

  signUp(): void {
    this.auth.loginWithRedirect({
      appState: { target: '/dashboard' },
      authorizationParams: {
        screen_hint: 'signup'
      }
    });
  }

  logout(): void {
    this.auth.logout({
      logoutParams: {
        returnTo: this.document.location.origin
      }
    });
  }
}
