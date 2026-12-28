import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Page title on the left, actions on the right. Titles are translated by the caller. */
@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="text">
      <h1>{{ heading() }}</h1>
      @if (subheading()) {
        <p class="muted">{{ subheading() }}</p>
      }
    </div>
    <div class="actions"><ng-content /></div>
  `,
  styles: `
    :host { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 24px; }
    h1 { font-size: 28px; font-weight: 600; letter-spacing: -0.03em; line-height: 1.25; overflow-wrap: anywhere; }
    .text { min-width: 0; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .actions:empty { display: none; }
    @media (max-width: 800px) { h1 { font-size: 24px; } }
  `
})
export class PageHeaderComponent {
  readonly heading = input.required<string>();
  readonly subheading = input<string>();
}
