import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-empty-state',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (icon()) {
      <mat-icon fontSet="material-icons-outlined" aria-hidden="true">{{ icon() }}</mat-icon>
    }
    <strong>{{ heading() }}</strong>
    @if (text()) {
      <p class="muted">{{ text() }}</p>
    }
    <div class="actions"><ng-content /></div>
  `,
  styles: `
    :host { display: grid; justify-items: center; gap: 4px; padding: 40px 20px; text-align: center; }
    mat-icon { margin-bottom: 8px; color: var(--muted); }
    strong { font-weight: 600; }
    p { max-width: 44ch; }
    .actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 12px; }
    .actions:empty { display: none; }
  `
})
export class EmptyStateComponent {
  readonly heading = input.required<string>();
  readonly text = input<string>();
  readonly icon = input<string>();
}
