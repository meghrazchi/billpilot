import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Initials of a person. The name itself is always written next to it or in a label. */
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `{{ initials() }}`,
  styles: `
    :host { display: inline-grid; flex: none; place-items: center; width: 34px; height: 34px; border-radius: 50%;
      background: var(--soft); color: var(--ink); font-size: 13px; font-weight: 600; }
  `
})
export class AvatarComponent {
  readonly name = input.required<string>();
  readonly initials = computed(() => {
    const words = this.name().split('@')[0].split(/[\s._-]+/).filter(Boolean);
    const last = words.length > 1 ? (words.at(-1) ?? '') : '';
    return ((words[0]?.[0] ?? '?') + (last[0] ?? '')).toUpperCase();
  });
}
