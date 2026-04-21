import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { AuthActions } from './auth/auth.actions';

@Component({
  selector: 'app-unauthorized',
  imports: [RouterLink, MatButtonModule, MatCardModule],
  template: `
    <section class="page-shell">
      <mat-card class="panel" appearance="outlined">
        <mat-card-header>
          <mat-card-title>Access required</mat-card-title>
          <mat-card-subtitle>Your account is authenticated but does not have access to this area.</mat-card-subtitle>
        </mat-card-header>

        <mat-card-content>
          <p>Ask an owner or admin to assign one of the BillPilot roles in Auth0.</p>
        </mat-card-content>

        <mat-card-actions align="end">
          <button mat-stroked-button type="button" (click)="authActions.logout()">Log out</button>
          <a mat-flat-button routerLink="/">Home</a>
        </mat-card-actions>
      </mat-card>
    </section>
  `
})
export class UnauthorizedComponent {
  readonly authActions = inject(AuthActions);
}
