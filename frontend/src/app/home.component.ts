import { AsyncPipe } from '@angular/common';
import { Component, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { AuthActions } from './auth/auth.actions';

@Component({
  selector: 'app-home',
  imports: [AsyncPipe, RouterLink, MatButtonModule, MatCardModule],
  template: `
    <section class="page-shell">
      <mat-card class="panel" appearance="outlined">
        <mat-card-header>
          <mat-card-title>BillPilot</mat-card-title>
          <mat-card-subtitle>Secure SaaS billing workspace</mat-card-subtitle>
        </mat-card-header>

        <mat-card-content>
          <p>
            Sign in with Auth0 to access protected billing tools, role-based pages,
            profile details, and account security actions.
          </p>
        </mat-card-content>

        <mat-card-actions align="end">
          @if (auth.isAuthenticated$ | async) {
            <a mat-flat-button routerLink="/dashboard">Open dashboard</a>
          } @else {
            <button mat-button type="button" (click)="authActions.signUp()">Sign up</button>
            <button mat-flat-button type="button" (click)="authActions.login()">Log in</button>
          }
        </mat-card-actions>
      </mat-card>
    </section>
  `
})
export class HomeComponent {
  readonly auth = inject(AuthService);
  readonly authActions = inject(AuthActions);
  private readonly router = inject(Router);
  private readonly isAuthenticated = toSignal(this.auth.isAuthenticated$, { initialValue: false });

  constructor() {
    effect(() => {
      if (this.isAuthenticated()) {
        this.router.navigateByUrl('/dashboard');
      }
    });
  }
}
