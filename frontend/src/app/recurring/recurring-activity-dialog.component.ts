import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { WorkspaceRecurringRun } from './recurring.models';
import { TranslatePipe } from '../i18n/translate.pipe';
import { I18nService } from '../i18n/i18n.service';

export interface RecurringActivityDialogData {
  runs: WorkspaceRecurringRun[];
}

@Component({
  selector: 'app-recurring-activity-dialog',
  imports: [DatePipe, MatButtonModule, MatDialogModule, MatIconModule, TranslatePipe],
  template: `
    <h2 mat-dialog-title>{{ 'recurring.activityLog' | t }}</h2>
    <mat-dialog-content class="dialog-content">
      @for (item of data.runs; track item.id) {
        <div class="row">
          <span
            class="icon"
            [class.success]="item.status === 'SUCCESS'"
            [class.failed]="item.status === 'FAILED'"
            [class.skipped]="item.status === 'SKIPPED'"
          >
            <mat-icon aria-hidden="true">{{ icon(item.status) }}</mat-icon>
          </span>
          <div class="text">
            <strong>{{ item.ruleName }} Run</strong>
            <span [class.error-text]="item.status === 'FAILED'">{{ message(item) }}</span>
          </div>
          <small>{{ item.runAt | date:'MMM d, y · h:mm a' }}</small>
        </div>
      } @empty {
        <div class="empty">
          <strong>{{ 'recurring.noActivityYet' | t }}</strong>
          <span>{{ 'recurring.runsAppearAfterExecute' | t }}</span>
        </div>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>{{ 'common.close' | t }}</button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .dialog-content {
        display: grid;
        gap: 10px;
        min-width: min(640px, 90vw);
        padding-top: 8px;
      }

      .row {
        display: grid;
        grid-template-columns: 34px minmax(0, 1fr) auto;
        gap: 12px;
        align-items: start;
        padding: 12px 12px;
        border: 1px solid #eef2f7;
        border-radius: 12px;
        background: #ffffff;
      }

      .icon {
        width: 28px;
        height: 28px;
        border-radius: 999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        margin-top: 0;
        justify-self: start;
      }

      .icon mat-icon {
        width: 14px;
        height: 14px;
        font-size: 14px;
        line-height: 14px;
      }

      .icon.success {
        background: #dcfce7;
        color: #16a34a;
      }

      .icon.failed {
        background: #fee2e2;
        color: #dc2626;
      }

      .icon.skipped {
        background: #dbeafe;
        color: #2563eb;
      }

      .text strong {
        display: block;
        color: #0f172a;
        font-size: 13px;
        font-weight: 900;
        line-height: 1.15;
      }

      .text {
        min-width: 0;
      }

      .text span {
        display: block;
        margin-top: 4px;
        color: #64748b;
        font-size: 12.5px;
        line-height: 1.35;
      }

      .text span.error-text {
        color: #dc2626;
      }

      small {
        color: #94a3b8;
        font-size: 11px;
        font-weight: 800;
        align-self: start;
        margin-top: 1px;
      }

      .empty {
        display: grid;
        gap: 6px;
        padding: 10px 4px;
      }

      .empty strong {
        font-weight: 900;
        color: #0f172a;
      }

      .empty span {
        color: #94a3b8;
        font-size: 12.5px;
      }
    `
  ]
})
export class RecurringActivityDialogComponent {
  readonly data = inject<RecurringActivityDialogData>(MAT_DIALOG_DATA);
  private readonly i18n = inject(I18nService);

  tone(status: WorkspaceRecurringRun['status']): string {
    if (status === 'SUCCESS') return 'success';
    if (status === 'FAILED') return 'failed';
    return 'skipped';
  }

  icon(status: WorkspaceRecurringRun['status']): string {
    if (status === 'SUCCESS') return 'done_all';
    if (status === 'FAILED') return 'error';
    return 'cached';
  }

  message(item: WorkspaceRecurringRun): string {
    if (item.status === 'FAILED') return item.message || this.i18n.t('recurring.executionFailed');
    if (item.status === 'SKIPPED') return item.message || this.i18n.t('recurring.skipped');
    return item.message || this.i18n.t('recurring.executedSuccessfully');
  }
}
