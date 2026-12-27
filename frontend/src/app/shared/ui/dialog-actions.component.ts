import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { TranslatePipe } from '../../i18n/translate.pipe';

/** The bottom of a form dialog: why saving failed, cancel, and submit. */
@Component({
  selector: 'app-dialog-actions',
  imports: [MatButtonModule, MatDialogModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (error()) {
      <p class="notice bad" role="alert">{{ error() | t }}</p>
    }
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>{{ 'Cancel' | t }}</button>
      <button mat-flat-button type="submit" [disabled]="invalid() || saving()">
        {{ (saving() ? 'Saving…' : action()) | t }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `.notice { margin: 0 24px; }`
})
export class DialogActionsComponent {
  readonly saving = input(false);
  readonly invalid = input<boolean | null>(false);
  readonly error = input('');
  readonly action = input('Save');
}
