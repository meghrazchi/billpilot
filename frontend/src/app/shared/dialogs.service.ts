import { ComponentType } from '@angular/cdk/portal';
import { inject, Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ConfirmDialogComponent, ConfirmDialogData } from './ui/confirm-dialog.component';

@Injectable({ providedIn: 'root' })
export class DialogsService {
  private readonly dialog = inject(MatDialog);

  /** Opens a dialog and resolves with its result, or undefined when it was dismissed. */
  open<R = unknown, D = unknown>(component: ComponentType<unknown>, data?: D): Promise<R | undefined> {
    const ref = this.dialog.open<unknown, D, R>(component, {
      data,
      width: '480px',
      maxWidth: 'calc(100vw - 32px)',
      autoFocus: 'first-tabbable'
    });
    return firstValueFrom(ref.afterClosed());
  }

  async confirm(data: ConfirmDialogData): Promise<boolean> {
    return (await this.open<boolean, ConfirmDialogData>(ConfirmDialogComponent, data)) === true;
  }
}
