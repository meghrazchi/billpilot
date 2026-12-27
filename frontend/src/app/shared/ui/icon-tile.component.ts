import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/** Small tinted icon that helps people scan a list. */
@Component({
  selector: 'app-icon-tile',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[style.--tile]': 'color() || "#5b6472"' },
  template: `<mat-icon fontSet="material-icons-outlined">{{ icon() }}</mat-icon>`,
  styles: `
    :host { display: inline-grid; flex: none; place-items: center; width: 36px; height: 36px; border-radius: 10px;
      background: color-mix(in srgb, var(--tile) 11%, white); color: var(--tile); }
  `
})
export class IconTileComponent {
  readonly icon = input.required<string>();
  readonly color = input<string | null>();
}
