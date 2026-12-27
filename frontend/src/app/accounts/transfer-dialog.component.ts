import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '../i18n/translate.pipe';
import { MoneyPipe } from '../shared/format';
import { FormDialog } from '../shared/form-dialog';
import { DialogActionsComponent } from '../shared/ui/dialog-actions.component';
import { Account } from './account.models';
import { AccountService } from './account.service';

export interface TransferDialogData {
  sourceAccountId?: string;
}

@Component({
  selector: 'app-transfer-dialog',
  imports: [
    DialogActionsComponent, FormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, MoneyPipe,
    TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form #form="ngForm" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ 'Transfer money' | t }}</h2>
      <mat-dialog-content>
        <div class="form">
          <mat-form-field appearance="outline">
            <mat-label>{{ 'From' | t }}</mat-label>
            <mat-select name="source" [(ngModel)]="sourceId" (ngModelChange)="pickTarget()" required>
              @for (account of accounts.activeAccounts(); track account.id) {
                <mat-option [value]="account.id">
                  {{ account.name }} · {{ account.currentBalance | money: account.currency }}
                </mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'To' | t }}</mat-label>
            <mat-select name="target" [(ngModel)]="targetId" required>
              @for (account of targets(); track account.id) {
                <mat-option [value]="account.id">
                  {{ account.name }} · {{ account.currentBalance | money: account.currency }}
                </mat-option>
              }
            </mat-select>
            <mat-hint>{{ 'Only accounts with the same currency are listed.' | t }}</mat-hint>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'Amount' | t }}</mat-label>
            <input matInput name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" [(ngModel)]="amount" required />
            <span matTextSuffix>{{ source()?.currency }}</span>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'Description (optional)' | t }}</mat-label>
            <input matInput name="description" [(ngModel)]="description" />
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <app-dialog-actions [saving]="saving()" [error]="error()" [invalid]="form.invalid" action="Transfer" />
    </form>
  `
})
export class TransferDialogComponent extends FormDialog {
  readonly accounts = inject(AccountService);
  sourceId = inject<TransferDialogData>(MAT_DIALOG_DATA).sourceAccountId ?? this.accounts.activeAccounts()[0]?.id ?? '';
  targetId = '';
  amount: number | null = null;
  description = '';

  constructor() {
    super();
    this.pickTarget();
  }

  source(): Account | undefined {
    return this.accounts.activeAccounts().find((account) => account.id === this.sourceId);
  }

  targets(): Account[] {
    const source = this.source();
    return this.accounts
      .activeAccounts()
      .filter((account) => account.id !== source?.id && account.currency === source?.currency);
  }

  pickTarget(): void {
    const targets = this.targets();
    if (!targets.some((account) => account.id === this.targetId)) this.targetId = targets[0]?.id ?? '';
  }

  save(): Promise<void> {
    return this.submit(() =>
      this.accounts.transferMutation.mutateAsync({
        sourceAccountId: this.sourceId,
        destinationAccountId: this.targetId,
        amount: Number(this.amount),
        description: this.description.trim() || null
      })
    );
  }
}
