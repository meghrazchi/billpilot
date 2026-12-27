import { Directive, inject, signal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { apiErrorMessage } from './utils/api-error';

/**
 * A dialog that saves before it closes, so nobody loses their input when saving fails.
 * It closes with `true`, or with what `result` makes of the saved record.
 */
@Directive()
export abstract class FormDialog<R = true> {
  protected readonly dialogRef = inject<MatDialogRef<unknown, R | true>>(MatDialogRef);
  readonly saving = signal(false);
  readonly error = signal('');

  protected async submit<T>(action: () => Promise<T>, result?: (saved: T) => R): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const saved = await action();
      this.dialogRef.close(result ? result(saved) : true);
    } catch (error) {
      this.error.set(apiErrorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}
