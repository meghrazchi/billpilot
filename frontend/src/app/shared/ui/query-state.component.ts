import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { apiErrorMessage } from '../utils/api-error';

interface QueryLike {
  isPending(): boolean;
  isError(): boolean;
  error(): unknown;
  refetch(): unknown;
}

/** Placeholder while a query loads, and an explanation with a retry when it fails. */
@Component({
  selector: 'app-query-state',
  imports: [MatButtonModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (query().isError()) {
      <div class="failed" role="alert">
        <p>{{ message() | t }}</p>
        <button mat-stroked-button type="button" (click)="query().refetch()">{{ 'Try again' | t }}</button>
      </div>
    } @else if (query().isPending()) {
      <div class="loading" role="status">
        <span class="sr-only">{{ 'Loading' | t }}</span>
        @for (line of [1, 2, 3]; track line) {
          <i></i>
        }
      </div>
    }
  `,
  styles: `
    :host { display: block; }
    .failed { display: grid; justify-items: center; gap: 12px; padding: 32px 20px; text-align: center; }
    .loading { display: grid; gap: 14px; padding: 20px; }
    i { height: 18px; border-radius: 6px; background: var(--line); animation: pulse 1.2s ease-in-out infinite alternate; }
    i:nth-of-type(2) { width: 80%; }
    i:nth-of-type(3) { width: 60%; }
    @keyframes pulse { to { opacity: 0.45; } }
  `
})
export class QueryStateComponent {
  readonly query = input.required<QueryLike>();
  message(): string {
    return apiErrorMessage(this.query().error());
  }
}
