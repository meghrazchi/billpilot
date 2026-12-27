import { Directive, inject, signal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { apiErrorMessage } from './utils/api-error';

/** A dialog that saves before it closes, so nobody loses their input when saving fails. */
@Directive()
export abstract class FormDialog {
  protected readonly dialogRef = inject<MatDialogRef<unknown, boolean>>(MatDialogRef);
  readonly saving = signal(false);
  readonly error = signal('');

  protected async submit(action: () => Promise<unknown>): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await action();
      this.dialogRef.close(true);
    } catch (error) {
      this.error.set(apiErrorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}
