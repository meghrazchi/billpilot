import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs/operators';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { TransactionRequest, TransactionType } from './transaction.models';
import { TransactionService } from './transaction.service';
import { WorkspaceService } from '../workspaces/workspace.service';
import { ReceiptService } from '../receipts/receipt.service';

@Component({
  selector: 'app-transaction-edit-page',
  imports: [
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule
  ],
  template: `
    <section class="page-shell">
      <div class="edit-layout">
        <header class="page-header">
          <div>
            <h1 class="page-title">Edit Transaction</h1>
            <p class="page-subtitle">Update details and review the attached receipt.</p>
          </div>
          <a mat-button routerLink="/transactions">Back to transactions</a>
        </header>

        @if (!transactionId()) {
          <mat-card appearance="outlined"><mat-card-content class="error">Missing transaction id.</mat-card-content></mat-card>
        } @else if (transactionQuery.isError()) {
          <mat-card appearance="outlined"><mat-card-content class="error">Transaction could not be loaded.</mat-card-content></mat-card>
        } @else if (!displayTransaction()) {
          <mat-card appearance="outlined"><mat-card-content>Loading transaction...</mat-card-content></mat-card>
        } @else {
          <div class="edit-grid">
            <mat-card appearance="outlined">
              <mat-card-header>
                <mat-card-title>Edit Details</mat-card-title>
              </mat-card-header>
              <mat-card-content class="form-grid">
                <mat-form-field appearance="outline">
                  <mat-label>Type</mat-label>
                  <mat-select [ngModel]="type()" (ngModelChange)="setType($event)">
                    <mat-option value="INCOME">Income</mat-option>
                    <mat-option value="EXPENSE">Expense</mat-option>
                    <mat-option value="TRANSFER">Transfer</mat-option>
                  </mat-select>
                </mat-form-field>

                <mat-form-field appearance="outline">
                  <mat-label>{{ type() === 'TRANSFER' ? 'From account' : 'Account' }}</mat-label>
                  <mat-select [(ngModel)]="accountId">
                    @for (account of activeAccounts(); track account.id) {
                      <mat-option [value]="account.id">{{ account.name }} · {{ account.currency }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>

                @if (type() === 'TRANSFER') {
                  <mat-form-field appearance="outline">
                    <mat-label>To account</mat-label>
                    <mat-select [(ngModel)]="destinationAccountId">
                      @for (account of activeAccounts(); track account.id) {
                        <mat-option [value]="account.id" [disabled]="account.id === accountId">{{ account.name }} · {{ account.currency }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                } @else {
                  <mat-form-field appearance="outline">
                    <mat-label>Category</mat-label>
                    <mat-select [ngModel]="categoryId" (ngModelChange)="selectCategory($event)">
                      @for (category of selectableCategories(); track category.id) {
                        <mat-option [value]="category.id">{{ category.name }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>

                  @if (shouldShowCategoryWarning()) {
                    <div class="category-warning">
                      <span>Create an active {{ type().toLowerCase() }} category before saving this transaction.</span>
                      <button mat-flat-button type="button" (click)="goToCategories()">Go to Categories</button>
                    </div>
                  }
                }

                <mat-form-field appearance="outline">
                  <mat-label>Amount</mat-label>
                  <input matInput type="number" min="0.01" step="0.01" [(ngModel)]="amount" />
                </mat-form-field>

                <mat-form-field appearance="outline">
                  <mat-label>Date</mat-label>
                  <input matInput type="date" [(ngModel)]="date" />
                </mat-form-field>

                <mat-form-field appearance="outline" class="wide">
                  <mat-label>Description</mat-label>
                  <input matInput [(ngModel)]="description" />
                </mat-form-field>

                <mat-form-field appearance="outline" class="wide">
                  <mat-label>Notes</mat-label>
                  <textarea matInput rows="3" [(ngModel)]="notes"></textarea>
                </mat-form-field>

                <mat-form-field appearance="outline" class="wide">
                  <mat-label>Tags</mat-label>
                  <input matInput placeholder="comma separated" [(ngModel)]="tagsText" />
                </mat-form-field>

                <div class="actions wide">
                  <a mat-button routerLink="/transactions">Cancel</a>
                  <button mat-flat-button type="button" (click)="save()" [disabled]="!canSubmit() || saving()" class="primary">Save</button>
                </div>
              </mat-card-content>
            </mat-card>

            <mat-card appearance="outlined">
              <mat-card-header>
                <mat-card-title>Attachment Preview</mat-card-title>
              </mat-card-header>
              <mat-card-content>
                @if (priorAttachmentUrls().length > 0) {
                  <div class="prior-attachments">
                    <h3 class="prior-attachments-title">Previous attachments</h3>
                    <ul class="prior-attachments-list">
                      @for (url of priorAttachmentUrls(); track $index; let i = $index) {
                        <li>
                          <a class="prior-attachment-link" [href]="url" target="_blank" rel="noreferrer">
                            Open attachment {{ i + 1 }} (previous)
                          </a>
                        </li>
                      }
                    </ul>
                  </div>
                }
                <div class="attachment-preview">
                  @if (attachmentUrl.trim(); as href) {
                    <a class="attachment-preview-link" [href]="href" target="_blank" rel="noreferrer">
                      @if (showAttachmentImage()) {
                        <img [src]="href" alt="Transaction attachment preview" (error)="attachmentPreviewError.set(true)" />
                      } @else {
                        <div class="attachment-placeholder attachment-placeholder-open">Open attachment</div>
                      }
                    </a>
                  } @else {
                    <div class="attachment-placeholder">No attachment</div>
                  }
                </div>
                <input
                  #attachmentFileInput
                  type="file"
                  class="hidden-file-input"
                  accept="image/*,.pdf"
                  [disabled]="replaceAttachmentBusy()"
                  (change)="onAttachmentFileSelected($event, attachmentFileInput)"
                />
                <div class="attachment-toolbar">
                  <button
                    mat-stroked-button
                    type="button"
                    (click)="attachmentFileInput.click()"
                    [disabled]="replaceAttachmentBusy() || saving()"
                  >
                    {{ attachmentUrl.trim() ? 'Replace attachment' : 'Add attachment' }}
                  </button>
                  @if (replaceAttachmentBusy()) {
                    <span class="attachment-toolbar-hint">Uploading…</span>
                  }
                </div>
                @if (replaceAttachmentError()) {
                  <p class="attachment-error">{{ replaceAttachmentError() }}</p>
                }
              </mat-card-content>
            </mat-card>
          </div>
        }
      </div>
    </section>
  `,
  styles: [`
    .edit-layout {
      width: min(1120px, 100%);
      margin: 0 auto;
    }

    .edit-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(300px, 0.7fr);
      gap: 16px;
    }

    .form-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }

    .wide {
      grid-column: 1 / -1;
    }

    .error {
      color: #b91c1c;
      font-weight: 700;
    }

    .category-warning {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin: 0;
      padding: 10px 12px;
      border: 1px solid #fed7aa;
      border-radius: 6px;
      background: #fff7ed;
      color: #92400e;
      font-size: 13px;
      font-weight: 700;
      grid-column: 1 / -1;
    }

    .category-warning .mat-mdc-unelevated-button {
      flex: 0 0 auto;
      min-height: 32px;
      --mdc-filled-button-container-color: #f97316;
      --mdc-filled-button-label-text-color: #ffffff;
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      align-items: center;
    }

    .primary {
      --mdc-filled-button-container-color: #003366;
      --mdc-filled-button-label-text-color: #ffffff;
    }

    .prior-attachments {
      margin-bottom: 14px;
    }

    .prior-attachments-title {
      margin: 0 0 8px;
      font-size: 13px;
      font-weight: 700;
      color: #475569;
      letter-spacing: 0.02em;
    }

    .prior-attachments-list {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .prior-attachment-link {
      font-size: 13px;
      font-weight: 600;
      color: #003366;
      text-decoration: underline;
      text-underline-offset: 2px;
    }

    .prior-attachment-link:hover {
      color: #0055aa;
    }

    .attachment-preview {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 8px;
      background: #f8fafc;
      min-height: 220px;
    }

    .attachment-preview-link {
      display: block;
      text-decoration: none;
      color: inherit;
      border-radius: 6px;
    }

    .attachment-preview-link:focus-visible {
      outline: 2px solid #003366;
      outline-offset: 2px;
    }

    .attachment-preview img {
      display: block;
      width: 100%;
      max-height: 520px;
      object-fit: contain;
      border-radius: 6px;
      background: #ffffff;
    }

    .attachment-placeholder-open {
      cursor: pointer;
      color: #003366;
      border-color: #94a3b8;
    }

    .attachment-placeholder {
      min-height: 200px;
      display: grid;
      place-items: center;
      border: 1px dashed #cbd5e1;
      border-radius: 6px;
      color: #94a3b8;
      font-size: 13px;
      font-weight: 700;
      background: #ffffff;
    }

    .hidden-file-input {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    .attachment-toolbar {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-top: 12px;
      flex-wrap: wrap;
    }

    .attachment-toolbar-hint {
      font-size: 13px;
      color: #64748b;
      font-weight: 600;
    }

    .attachment-error {
      margin: 8px 0 0;
      font-size: 13px;
      font-weight: 700;
      color: #b91c1c;
    }

    @media (max-width: 940px) {
      .edit-grid {
        grid-template-columns: 1fr;
      }

      .form-grid {
        grid-template-columns: 1fr;
      }
    }
  `]
})
export class TransactionEditPageComponent {
  private readonly transactionService = inject(TransactionService);
  readonly accountService = inject(AccountService);
  readonly categoryService = inject(CategoryService);
  private readonly workspaceService = inject(WorkspaceService);
  private readonly receiptService = inject(ReceiptService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly transactionId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('transactionId') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('transactionId') ?? '' }
  );
  readonly loadedTransactionId = signal('');
  readonly saving = signal(false);
  readonly attachmentPreviewError = signal(false);
  readonly replaceAttachmentBusy = signal(false);
  readonly replaceAttachmentError = signal<string | null>(null);
  /** URLs of replaced attachments (newest first); persisted on save with the transaction. */
  readonly priorAttachmentUrls = signal<string[]>([]);

  readonly type = signal<TransactionType>('EXPENSE');
  accountId = '';
  destinationAccountId = '';
  categoryId = '';
  amount = 0;
  date = new Date().toISOString().slice(0, 10);
  description = '';
  notes = '';
  tagsText = '';
  attachmentUrl = '';

  readonly activeAccounts = computed(() => this.accountService.accounts().filter((account) => !account.isArchived));
  readonly selectableCategories = computed(() =>
    this.categoryService.categories().filter((category) => category.type === this.type() && !category.isArchived)
  );

  readonly transactionQuery = injectQuery(() => ({
    queryKey: ['transaction-detail', this.transactionId(), this.workspaceService.apiWorkspaceId() ?? ''],
    queryFn: () => this.transactionService.get(this.transactionId()),
    enabled: !!this.transactionId() && !!this.workspaceService.apiWorkspaceId(),
    retry: false,
    refetchOnWindowFocus: false
  }));

  /** Only the row that matches the current route param (avoids stale cache while params change). */
  readonly displayTransaction = computed(() => {
    const id = this.transactionId();
    const row = this.transactionQuery.data();
    if (!id || !row || row.id !== id) {
      return null;
    }
    return row;
  });

  readonly showAttachmentImage = computed(() => !!this.attachmentUrl.trim() && !this.attachmentPreviewError());

  constructor() {
    effect(() => {
      const transaction = this.displayTransaction();
      if (!transaction || this.loadedTransactionId() === transaction.id) {
        return;
      }
      this.type.set(transaction.type);
      this.accountId = transaction.accountId;
      this.destinationAccountId = transaction.destinationAccountId ?? '';
      this.categoryId = transaction.categoryId ?? '';
      this.amount = transaction.amount;
      this.date = transaction.date;
      this.description = transaction.description ?? '';
      this.notes = transaction.notes ?? '';
      this.tagsText = (transaction.tags ?? []).join(', ');
      this.attachmentUrl = transaction.attachmentUrl ?? '';
      this.priorAttachmentUrls.set(transaction.priorAttachmentUrls ?? []);
      this.attachmentPreviewError.set(false);
      this.replaceAttachmentError.set(null);
      this.loadedTransactionId.set(transaction.id);
      this.syncCategoryForType();
    });

    effect(() => {
      const transaction = this.displayTransaction();
      const categoriesReady = this.categoryService.categoriesQuery.isSuccess();
      if (!transaction || !categoriesReady || this.loadedTransactionId() !== transaction.id) {
        return;
      }
      if (this.type() === 'TRANSFER') {
        return;
      }
      this.syncCategoryForType();
    });
  }

  setType(type: TransactionType): void {
    this.type.set(type);
    this.syncCategoryForType();
  }

  syncCategoryForType(): void {
    if (this.type() === 'TRANSFER') {
      this.categoryId = '';
      return;
    }

    if (!this.categoryService.categoriesQuery.isSuccess()) {
      return;
    }

    if (!this.validSelectedCategory()) {
      this.categoryId = this.selectableCategories()[0]?.id ?? '';
    }
  }

  selectCategory(categoryId: string): void {
    this.categoryId = this.selectableCategories().some((category) => category.id === categoryId) ? categoryId : '';
  }

  validSelectedCategory() {
    if (this.type() === 'TRANSFER') return null;
    return this.selectableCategories().find((category) => category.id === this.categoryId) ?? null;
  }

  shouldShowCategoryWarning(): boolean {
    if (this.type() === 'TRANSFER') {
      return false;
    }
    if (!this.categoryService.categoriesQuery.isSuccess()) {
      return false;
    }
    return !this.validSelectedCategory();
  }

  canSubmit(): boolean {
    if (!this.accountId || this.amount <= 0 || !this.date) {
      return false;
    }
    if (this.type() === 'TRANSFER') {
      return Boolean(this.destinationAccountId && this.destinationAccountId !== this.accountId);
    }
    if (!this.categoryService.categoriesQuery.isSuccess()) {
      return false;
    }
    return Boolean(this.validSelectedCategory());
  }

  async save(): Promise<void> {
    const id = this.transactionId();
    if (!this.canSubmit() || !id) {
      return;
    }
    const account = this.activeAccounts().find((candidate) => candidate.id === this.accountId);
    const request: TransactionRequest = {
      accountId: this.accountId,
      destinationAccountId: this.type() === 'TRANSFER' ? this.destinationAccountId : null,
      type: this.type(),
      categoryId: this.type() === 'TRANSFER' ? null : this.validSelectedCategory()?.id ?? null,
      amount: Number(this.amount),
      currency: account?.currency,
      date: this.date,
      description: this.description.trim() || null,
      notes: this.notes.trim() || null,
      tags: this.tagsText.split(',').map((tag) => tag.trim()).filter(Boolean),
      attachmentUrl: this.attachmentUrl.trim() || null,
      priorAttachmentUrls: this.priorAttachmentUrls().length > 0 ? [...this.priorAttachmentUrls()] : undefined
    };
    this.saving.set(true);
    try {
      await this.transactionService.update(id, request);
      this.transactionService.invalidateTransactionQueries();
      await this.router.navigate(['/transactions']);
    } finally {
      this.saving.set(false);
    }
  }

  goToCategories(): void {
    this.router.navigate(['/categories']);
  }

  async onAttachmentFileSelected(event: Event, input: HTMLInputElement): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    this.replaceAttachmentError.set(null);
    this.replaceAttachmentBusy.set(true);
    try {
      const uploaded = await this.receiptService.uploadAttachment(file);
      const previous = this.attachmentUrl.trim();
      if (previous) {
        this.priorAttachmentUrls.update((list) => {
          const rest = list.filter((u) => u !== previous);
          return [previous, ...rest];
        });
      }
      this.attachmentUrl = uploaded.attachmentUrl;
      this.attachmentPreviewError.set(false);
    } catch {
      this.replaceAttachmentError.set('Could not upload the file. Check your connection and try again.');
    } finally {
      this.replaceAttachmentBusy.set(false);
    }
  }
}
