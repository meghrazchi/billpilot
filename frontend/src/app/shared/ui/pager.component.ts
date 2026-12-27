import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '../../i18n/translate.pipe';

/** Moves through the pages of a list. Hidden while everything fits on one page. */
@Component({
  selector: 'app-pager',
  imports: [MatButtonModule, MatIconModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (total() > size()) {
      <footer>
        <span class="muted">{{ '{from}–{to} of {total}' | t: { from: page() * size() + 1, to: end(), total: total() } }}</span>
        <button mat-icon-button type="button" [disabled]="page() === 0" (click)="page.set(page() - 1)" [attr.aria-label]="'Previous page' | t">
          <mat-icon fontSet="material-icons-outlined">chevron_left</mat-icon>
        </button>
        <button mat-icon-button type="button" [disabled]="end() >= total()" (click)="page.set(page() + 1)" [attr.aria-label]="'Next page' | t">
          <mat-icon fontSet="material-icons-outlined">chevron_right</mat-icon>
        </button>
      </footer>
    }
  `,
  styles: `
    footer { display: flex; align-items: center; justify-content: flex-end; gap: 4px; padding: 8px 12px; border-top: 1px solid var(--line); }
  `
})
export class PagerComponent {
  readonly page = model.required<number>();
  readonly size = input.required<number>();
  readonly total = input.required<number>();
  readonly end = computed(() => Math.min(this.total(), (this.page() + 1) * this.size()));
}
