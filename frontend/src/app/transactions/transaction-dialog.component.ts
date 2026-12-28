import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { receiptAccept, receiptFileProblem } from '../receipts/receipt-files';
import { ReceiptService } from '../receipts/receipt.service';
import { AttachmentsService } from '../shared/attachments.service';
import { FormDialog } from '../shared/form-dialog';
import { transactionTypeLabels } from '../shared/labels';
import { DialogActionsComponent } from '../shared/ui/dialog-actions.component';
import { apiErrorMessage } from '../shared/utils/api-error';
import { toIsoDate } from '../shared/utils/date.utils';
import { Transaction, TransactionRequest, TransactionType } from './transaction.models';
import { TransactionService } from './transaction.service';

export interface TransactionDialogData {
  transaction?: Transaction;
  accountId?: string;
}

/** Adds or edits a transaction. Only what is always needed is shown at first. */
@Component({
  selector: 'app-transaction-dialog',
  imports: [
    DialogActionsComponent, FormsModule, MatButtonModule, MatButtonToggleModule, MatDialogModule, MatFormFieldModule,
    MatInputModule, MatSelectModule, RouterLink, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form #form="ngForm" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ (transaction ? 'Edit transaction' : 'Add transaction') | t }}</h2>
      <mat-dialog-content>
        <mat-button-toggle-group
          class="toggle"
          name="type"
          hideSingleSelectionIndicator
          [attr.aria-label]="'Type' | t"
          [ngModel]="type()"
          (ngModelChange)="setType($event)"
        >
          @for (option of types; track option) {
            <mat-button-toggle [value]="option">{{ typeLabels[option] | t }}</mat-button-toggle>
          }
        </mat-button-toggle-group>

        <div class="form">
          <mat-form-field appearance="outline" class="half">
            <mat-label>{{ 'Amount' | t }}</mat-label>
            <input matInput name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" [(ngModel)]="amount" required />
            <span matTextSuffix>{{ currency() }}</span>
          </mat-form-field>
          <mat-form-field appearance="outline" class="half">
            <mat-label>{{ 'Date' | t }}</mat-label>
            <input matInput name="date" type="date" [(ngModel)]="date" required />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'Description (optional)' | t }}</mat-label>
            <input matInput name="description" [(ngModel)]="description" autocomplete="off" />
          </mat-form-field>
          <mat-form-field appearance="outline" class="half">
            <mat-label>{{ (type() === 'TRANSFER' ? 'From' : 'Account') | t }}</mat-label>
            <mat-select name="account" [ngModel]="accountId()" (ngModelChange)="setAccount($event)" required>
              @for (account of accountOptions(); track account.id) {
                <mat-option [value]="account.id">{{ account.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          @if (type() === 'TRANSFER') {
            <mat-form-field appearance="outline" class="half">
              <mat-label>{{ 'To' | t }}</mat-label>
              <mat-select name="target" [(ngModel)]="targetId" required>
                @for (account of targetOptions(); track account.id) {
                  <mat-option [value]="account.id">{{ account.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          } @else {
            <mat-form-field appearance="outline" class="half">
              <mat-label>{{ 'Category' | t }}</mat-label>
              <mat-select name="category" [(ngModel)]="categoryId" required>
                @for (category of categoryOptions(); track category.id) {
                  <mat-option [value]="category.id">{{ categories.label(category.name, category.isDefault) }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }

          @if (showMore()) {
            <mat-form-field appearance="outline">
              <mat-label>{{ 'Notes' | t }}</mat-label>
              <textarea matInput name="notes" rows="2" [(ngModel)]="notes"></textarea>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>{{ 'Tags' | t }}</mat-label>
              <input matInput name="tags" [(ngModel)]="tags" autocomplete="off" />
              <mat-hint>{{ 'Separate tags with commas' | t }}</mat-hint>
            </mat-form-field>
            <div class="receipt">
              @if (attachmentUrl(); as url) {
                <button mat-button type="button" (click)="attachments.open(url)">{{ 'Open receipt' | t }}</button>
                <button mat-button type="button" (click)="attachmentUrl.set(null)">{{ 'Remove' | t }}</button>
              } @else {
                <button mat-stroked-button type="button" [disabled]="uploading()" (click)="file.click()">
                  {{ (uploading() ? 'Uploading…' : 'Attach receipt') | t }}
                </button>
              }
              @for (url of earlierReceipts; track url) {
                <button mat-button type="button" (click)="attachments.open(url)">
                  {{ 'Earlier receipt {number}' | t: { number: $index + 1 } }}
                </button>
              }
              <input #file type="file" hidden [accept]="accept" (change)="attach(file)" />
            </div>
          } @else {
            <div>
              <button mat-button type="button" (click)="showMore.set(true)">{{ 'Add notes, tags or a receipt' | t }}</button>
              @if (!transaction) {
                <a mat-button routerLink="/transactions/intake" mat-dialog-close>{{ 'Scan a receipt instead' | t }}</a>
              }
            </div>
          }
        </div>
      </mat-dialog-content>
      <app-dialog-actions [saving]="saving()" [error]="error()" [invalid]="form.invalid || uploading()" />
    </form>
  `,
  styles: `.receipt { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }`
})
export class TransactionDialogComponent extends FormDialog {
  private readonly data = inject<TransactionDialogData>(MAT_DIALOG_DATA);
  private readonly accounts = inject(AccountService);
  private readonly transactions = inject(TransactionService);
  private readonly receipts = inject(ReceiptService);
  readonly categories = inject(CategoryService);
  readonly attachments = inject(AttachmentsService);
  readonly transaction = this.data.transaction;
  readonly accept = receiptAccept;
  readonly typeLabels = transactionTypeLabels;
  readonly types = Object.keys(transactionTypeLabels) as TransactionType[];
  readonly earlierReceipts = this.transaction?.priorAttachmentUrls ?? [];

  readonly type = signal<TransactionType>(this.transaction?.type ?? 'EXPENSE');
  readonly accountId = signal(
    this.transaction?.accountId ?? this.data.accountId ?? this.accounts.activeAccounts()[0]?.id ?? ''
  );
  readonly attachmentUrl = signal(this.transaction?.attachmentUrl ?? null);
  readonly uploading = signal(false);
  amount: number | null = this.transaction?.amount ?? null;
  date = this.transaction?.date ?? toIsoDate(new Date());
  description = this.transaction?.description ?? '';
  targetId = this.transaction?.destinationAccountId ?? '';
  categoryId = this.transaction?.categoryId ?? '';
  notes = this.transaction?.notes ?? '';
  tags = this.transaction?.tags.join(', ') ?? '';
  readonly showMore = signal(
    !!this.notes || !!this.tags || !!this.attachmentUrl() || this.earlierReceipts.length > 0
  );

  // Archived accounts and categories stay selectable where the transaction already uses them.
  readonly accountOptions = computed(() =>
    this.accounts.accounts().filter((item) => !item.isArchived || item.id === this.transaction?.accountId)
  );
  readonly targetOptions = computed(() =>
    this.accounts
      .accounts()
      .filter(
        (item) =>
          item.id !== this.accountId() &&
          item.currency === this.currency() &&
          (!item.isArchived || item.id === this.transaction?.destinationAccountId)
      )
  );
  readonly categoryOptions = computed(() =>
    this.categories
      .categories()
      .filter(
        (item) => item.type === this.type() && (!item.isArchived || item.id === this.transaction?.categoryId)
      )
  );
  readonly currency = computed(
    () => this.accounts.accounts().find((item) => item.id === this.accountId())?.currency ?? ''
  );

  setType(type: TransactionType): void {
    this.type.set(type);
    if (!this.categoryOptions().some((item) => item.id === this.categoryId)) this.categoryId = '';
    this.pickTarget();
  }

  setAccount(accountId: string): void {
    this.accountId.set(accountId);
    this.pickTarget();
  }

  async attach(input: HTMLInputElement): Promise<void> {
    const file = input.files?.item(0);
    input.value = '';
    if (!file) return;
    const problem = receiptFileProblem(file);
    this.error.set(problem ?? '');
    if (problem) return;
    this.uploading.set(true);
    try {
      this.attachmentUrl.set((await this.receipts.uploadAttachment(file)).attachmentUrl);
    } catch (error) {
      this.error.set(apiErrorMessage(error));
    } finally {
      this.uploading.set(false);
    }
  }

  save(): Promise<void> {
    const transfer = this.type() === 'TRANSFER';
    const request: TransactionRequest = {
      accountId: this.accountId(),
      destinationAccountId: transfer ? this.targetId : null,
      type: this.type(),
      categoryId: transfer ? null : this.categoryId,
      amount: Number(this.amount),
      currency: this.currency(),
      date: this.date,
      description: this.description.trim() || null,
      notes: this.notes.trim() || null,
      tags: this.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      attachmentUrl: this.attachmentUrl()
    };
    const transaction = this.transaction;
    return this.submit(() =>
      transaction
        ? this.transactions.updateTransactionMutation.mutateAsync({ transactionId: transaction.id, request })
        : this.transactions.createTransactionMutation.mutateAsync(request)
    );
  }

  private pickTarget(): void {
    const targets = this.targetOptions();
    if (!targets.some((item) => item.id === this.targetId)) this.targetId = targets[0]?.id ?? '';
  }
}
