import { inject, Injectable } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { I18nService } from '../i18n/i18n.service';
import { apiErrorMessage } from './utils/api-error';

@Injectable({ providedIn: 'root' })
export class NotifyService {
  private readonly snackBar = inject(MatSnackBar);
  private readonly i18n = inject(I18nService);

  show(message: string): void {
    this.snackBar.open(this.i18n.t(message), undefined, { duration: 4000 });
  }

  /** Runs an action and tells the user how it went. Returns whether it succeeded. */
  async run(action: () => Promise<unknown>, success: string): Promise<boolean> {
    try {
      await action();
      this.show(success);
      return true;
    } catch (error) {
      this.failed(error);
      return false;
    }
  }

  failed(error: unknown): void {
    this.snackBar.open(this.i18n.t(apiErrorMessage(error)), this.i18n.t('Close'), { duration: 10000 });
  }
}
