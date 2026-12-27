import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { AuthActions } from './auth/auth.actions';
import { TranslatePipe } from './i18n/translate.pipe';

@Component({
  selector: 'app-home',
  imports: [MatButtonModule, MatIconModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section>
      <h1>{{ 'Your team’s money, in one clear place' | t }}</h1>
      <p>{{ 'Track accounts, budgets and receipts together, and see where you stand at a glance.' | t }}</p>
      <button mat-flat-button type="button" (click)="authActions.signUp()">{{ 'Create an account' | t }}</button>
      <ul>
        @for (point of points; track point.icon) {
          <li><mat-icon fontSet="material-icons-outlined" aria-hidden="true">{{ point.icon }}</mat-icon>{{ point.text | t }}</li>
        }
      </ul>
    </section>
  `,
  styles: `
    section { display: grid; justify-items: center; gap: 20px; max-width: 640px; margin: 0 auto; padding: 15vh 24px 48px; text-align: center; }
    h1 { font-size: clamp(30px, 6vw, 44px); font-weight: 600; letter-spacing: -0.03em; line-height: 1.15; text-wrap: balance; }
    p { max-width: 46ch; color: var(--muted); font-size: 18px; }
    ul { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px 28px; margin: 24px 0 0; padding: 0; color: var(--muted); font-size: 14px; list-style: none; }
    li { display: inline-flex; align-items: center; gap: 8px; }
  `
})
export class HomeComponent {
  readonly authActions = inject(AuthActions);
  private readonly router = inject(Router);
  private readonly isAuthenticated = toSignal(inject(AuthService).isAuthenticated$, { initialValue: false });
  readonly points = [
    { icon: 'document_scanner', text: 'Scan receipts' },
    { icon: 'donut_large', text: 'Stay on budget' },
    { icon: 'group', text: 'Share with your team' }
  ];

  constructor() {
    effect(() => {
      if (this.isAuthenticated()) void this.router.navigateByUrl('/dashboard');
    });
  }
}
