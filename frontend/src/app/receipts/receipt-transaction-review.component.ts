import { CurrencyPipe, NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatNativeDateModule } from '@angular/material/core';
import { MatSelectModule } from '@angular/material/select';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { WorkspaceService } from '../workspaces/workspace.service';
import { ConfirmReceiptTransactionRequest, ReceiptExtractionResponse } from './receipt.models';
import { ReceiptService } from './receipt.service';
import { TransactionType } from '../transactions/transaction.models';

@Component({
  selector: 'app-receipt-transaction-review',
  imports: [
    CurrencyPipe,
    FormsModule,
    RouterLink,
    NgOptimizedImage,
    MatButtonModule,
    MatCardModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatNativeDateModule,
    MatSelectModule
  ],
  template: `
    <section class="page-shell">
      <div class="review-layout">
        <header class="review-header">
          <div>
            <h1 class="page-title">Receipt Intake Review</h1>
            <p class="page-subtitle">Upload a receipt, verify the prefilled fields, and submit the transaction.</p>
          </div>
          <a mat-button routerLink="/transactions">Back to transactions</a>
        </header>

        @if (!activeWorkspaceId()) {
          <div class="warning-alert">
            <div>
              <strong>Select or create a workspace to continue.</strong>
              <span>Receipt intake is scoped to the active workspace.</span>
            </div>
            <a mat-flat-button routerLink="/workspaces">Go to Workspace</a>
          </div>
        } @else {
          <mat-card appearance="outlined" class="upload-card">
            <mat-card-content class="upload-row">
              <div class="file-meta">
                <strong>{{ selectedFileName() || 'No file selected' }}</strong>
                <span>Images and PDF files are supported.</span>
              </div>
              <div class="upload-actions">
                <input
                  #fileInput
                  class="hidden-input"
                  type="file"
                  accept=".png,.jpg,.jpeg,.gif,.webp,.heic,.heif,image/png,image/jpeg,image/gif,image/webp,image/heic,image/heif"
                  (change)="onFileSelected($event)"
                />
                <button mat-stroked-button type="button" (click)="fileInput.click()">
                  <mat-icon aria-hidden="true">upload_file</mat-icon>
                  Select File
                </button>
                <button mat-flat-button type="button" class="primary" (click)="extract()" [disabled]="!selectedFile() || isBusy()">
                  <mat-icon aria-hidden="true">auto_awesome</mat-icon>
                  Extract Data
                </button>
              </div>
            </mat-card-content>
          </mat-card>

          @if (errorMessage()) {
            <p class="error-message">{{ errorMessage() }}</p>
          }

          @if (isBusy()) {
            <mat-card appearance="outlined">
              <mat-card-content class="loading-state">
                <mat-icon aria-hidden="true">hourglass_top</mat-icon>
                <span>Extracting receipt data...</span>
              </mat-card-content>
            </mat-card>
          }

          @if (extraction(); as result) {
            <div class="review-grid">
              <mat-card appearance="outlined" class="preview-card">
                <mat-card-header>
                  <mat-card-title>Document Preview</mat-card-title>
                  <mat-card-subtitle>{{ result.attachmentContentType }}</mat-card-subtitle>
                </mat-card-header>
                <mat-card-content>
                  @if (isImage(result.attachmentContentType)) {
                    <img [ngSrc]="result.attachmentUrl" width="680" height="960" alt="Uploaded receipt preview" class="receipt-image" />
                  } @else {
                    <div class="preview-fallback">
                      <mat-icon aria-hidden="true">description</mat-icon>
                      <span>Preview not available for this file type.</span>
                      <a mat-flat-button [href]="result.attachmentUrl" target="_blank" rel="noreferrer">Open File</a>
                    </div>
                  }
                </mat-card-content>
              </mat-card>

              <mat-card appearance="outlined" class="form-card">
                <mat-card-header>
                  <mat-card-title>Review & Confirm</mat-card-title>
                  <mat-card-subtitle>
                    {{ result.data?.docType || 'UNKNOWN' }} · Suggested {{ result.data?.suggestedTarget || 'TRANSACTION' }}
                  </mat-card-subtitle>
                </mat-card-header>
                <mat-card-content class="form-grid">
                  <mat-form-field appearance="outline">
                    <mat-label>Type</mat-label>
                    <mat-select [ngModel]="transactionType()" (ngModelChange)="setTransactionType($event)">
                      <mat-option value="EXPENSE">Expense</mat-option>
                      <mat-option value="INCOME">Income</mat-option>
                    </mat-select>
                  </mat-form-field>

                  <mat-form-field appearance="outline">
                    <mat-label>Account</mat-label>
                    <mat-select [ngModel]="accountId()" (ngModelChange)="accountId.set($event)">
                      @for (account of accountService.activeAccounts(); track account.id) {
                        <mat-option [value]="account.id">{{ account.name }} · {{ account.currency }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>

                  <mat-form-field appearance="outline">
                    <mat-label>Category</mat-label>
                    <mat-select [ngModel]="categoryId()" (ngModelChange)="categoryId.set($event)">
                      @for (category of selectableCategories(); track category.id) {
                        <mat-option [value]="category.id">{{ category.name }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>

                  <mat-form-field appearance="outline">
                    <mat-label>Date</mat-label>
                    <input
                      matInput
                      readonly
                      [matDatepicker]="receiptDatePicker"
                      [ngModel]="datePickerValue()"
                      (ngModelChange)="onDatePicked($event)"
                      (click)="receiptDatePicker.open()"
                    />
                    <mat-datepicker-toggle matIconSuffix [for]="receiptDatePicker"></mat-datepicker-toggle>
                    <mat-datepicker #receiptDatePicker></mat-datepicker>
                  </mat-form-field>

                  <mat-form-field appearance="outline">
                    <mat-label>Currency</mat-label>
                    <input matInput maxlength="3" [ngModel]="currency()" (ngModelChange)="currency.set(($event || '').toUpperCase())" />
                  </mat-form-field>

                  <mat-form-field appearance="outline">
                    <mat-label>Total amount</mat-label>
                    <input matInput type="number" min="0.01" step="0.01" [ngModel]="amount()" (ngModelChange)="amount.set($event)" />
                  </mat-form-field>

                  <mat-form-field appearance="outline" class="wide">
                    <mat-label>Merchant / Description</mat-label>
                    <input matInput [ngModel]="description()" (ngModelChange)="description.set($event)" />
                  </mat-form-field>

                  <mat-form-field appearance="outline" class="wide">
                    <mat-label>Notes</mat-label>
                    <textarea matInput rows="3" [ngModel]="notes()" (ngModelChange)="notes.set($event)"></textarea>
                  </mat-form-field>

                  <mat-form-field appearance="outline" class="wide">
                    <mat-label>Tags (comma separated)</mat-label>
                    <input matInput [ngModel]="tagsText()" (ngModelChange)="tagsText.set($event)" />
                  </mat-form-field>

                  @if (result.warnings.length > 0) {
                    <div class="warnings wide">
                      <strong>Warnings</strong>
                      @for (warning of result.warnings; track warning) {
                        <span>{{ warning }}</span>
                      }
                    </div>
                  }

                  <div class="optional wide">
                    <strong>Items (optional)</strong>
                    <span>{{ result.data?.itemCount ?? 0 }} item(s) detected</span>
                    @if ((result.data?.items ?? []).length > 0) {
                      <div class="items-table">
                        @for (item of result.data?.items ?? []; track item.description + $index) {
                          <div class="item-row">
                            <span>{{ item.description }}</span>
                            <span>{{ item.amount || 0 | currency:currency():'symbol':'1.0-2' }}</span>
                          </div>
                        }
                      </div>
                    }
                  </div>

                  <div class="actions wide">
                    <button mat-stroked-button type="button" (click)="clear()">Clear</button>
                    <button mat-flat-button type="button" class="primary" (click)="submit()" [disabled]="!canSubmit() || isSubmitting()">
                      Create transaction
                    </button>
                  </div>
                </mat-card-content>
              </mat-card>
            </div>
          }
        }
      </div>
    </section>
  `,
  styles: [
    `
      .review-layout {
        width: min(1240px, 100%);
        margin: 0 auto;
      }

      .review-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        margin-bottom: 16px;
      }

      .upload-card {
        margin-bottom: 14px;
      }

      .upload-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
      }

      .file-meta {
        display: grid;
        gap: 4px;
      }

      .file-meta strong {
        color: #0f172a;
        font-weight: 900;
      }

      .file-meta span {
        color: #64748b;
        font-size: 12px;
      }

      .upload-actions {
        display: flex;
        gap: 10px;
        align-items: center;
      }

      .hidden-input {
        display: none;
      }

      .primary {
        --mdc-filled-button-container-color: #003366;
        --mdc-filled-button-label-text-color: #ffffff;
      }

      .loading-state {
        display: flex;
        align-items: center;
        gap: 10px;
      }

      .review-grid {
        margin-top: 14px;
        display: grid;
        gap: 16px;
        grid-template-columns: minmax(0, 1fr) minmax(420px, 0.8fr);
      }

      .preview-card mat-card-content {
        min-height: 520px;
      }

      .receipt-image {
        width: 100%;
        height: auto;
        border-radius: 10px;
        border: 1px solid #e2e8f0;
      }

      .preview-fallback {
        min-height: 420px;
        display: grid;
        place-content: center;
        gap: 8px;
        text-align: center;
      }

      .preview-fallback mat-icon {
        width: 28px;
        height: 28px;
        font-size: 28px;
        line-height: 28px;
        margin: 0 auto;
        color: #64748b;
      }

      .form-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }

      .wide {
        grid-column: 1 / -1;
      }

      .warnings {
        border: 1px solid #fed7aa;
        border-radius: 10px;
        background: #fff7ed;
        padding: 10px 12px;
        display: grid;
        gap: 4px;
      }

      .warnings strong {
        color: #9a3412;
      }

      .warnings span {
        color: #92400e;
        font-size: 13px;
      }

      .optional {
        border: 1px solid #e2e8f0;
        border-radius: 10px;
        padding: 10px 12px;
        display: grid;
        gap: 6px;
      }

      .optional strong {
        color: #0f172a;
      }

      .optional > span {
        color: #64748b;
        font-size: 13px;
      }

      .items-table {
        display: grid;
        gap: 4px;
        max-height: 180px;
        overflow: auto;
      }

      .item-row {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        font-size: 13px;
      }

      .actions {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
      }

      .error-message {
        margin: 0 0 10px;
        padding: 10px 12px;
        border: 1px solid #fecaca;
        border-radius: 8px;
        background: #fef2f2;
        color: #b91c1c;
        font-weight: 700;
      }

      @media (max-width: 1020px) {
        .review-grid {
          grid-template-columns: 1fr;
        }
      }
    `
  ]
})
export class ReceiptTransactionReviewComponent {
  readonly receiptService = inject(ReceiptService);
  readonly accountService = inject(AccountService);
  readonly categoryService = inject(CategoryService);
  readonly workspaceService = inject(WorkspaceService);
  private readonly router = inject(Router);

  readonly activeWorkspaceId = computed(() => this.workspaceService.activeWorkspace()?.id ?? null);

  readonly selectedFile = signal<File | null>(null);
  readonly extraction = signal<ReceiptExtractionResponse | null>(null);
  readonly isBusy = signal(false);
  readonly isSubmitting = signal(false);
  readonly errorMessage = signal('');

  readonly transactionType = signal<TransactionType>('EXPENSE');
  readonly accountId = signal('');
  readonly categoryId = signal('');
  readonly amount = signal<number>(0);
  readonly currency = signal('USD');
  readonly date = signal(new Date().toISOString().slice(0, 10));
  readonly datePickerValue = signal<Date | null>(new Date());
  readonly description = signal('');
  readonly notes = signal('');
  readonly tagsText = signal('');

  readonly selectableCategories = computed(() =>
    this.categoryService.categories().filter((category) => category.type === this.transactionType() && !category.isArchived)
  );

  readonly selectedFileName = computed(() => this.selectedFile()?.name ?? '');
  private readonly supportedReceiptMimeTypes = new Set([
    'image/png',
    'image/jpeg',
    'image/gif',
    'image/webp',
    'image/heic',
    'image/heif'
  ]);
  private readonly supportedReceiptExtensions = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'heif']);

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.item(0) ?? null;
    this.errorMessage.set('');
    if (file && !this.isSupportedReceiptImage(file)) {
      this.selectedFile.set(null);
      this.errorMessage.set('Unsupported file format. Use PNG, JPEG, GIF, WEBP, HEIC, or HEIF.');
      if (input) input.value = '';
      return;
    }
    this.selectedFile.set(file);
  }

  async extract(): Promise<void> {
    const file = this.selectedFile();
    if (!file || !this.activeWorkspaceId()) return;

    this.errorMessage.set('');
    this.isBusy.set(true);
    this.extraction.set(null);
    try {
      const attachment = await this.receiptService.uploadAttachment(file);
      const extraction = await this.receiptService.createExtraction({ attachmentId: attachment.id });
      this.extraction.set(extraction);
      this.prefill(extraction);
    } catch (error) {
      this.errorMessage.set(this.message(error, 'Receipt extraction failed.'));
    } finally {
      this.isBusy.set(false);
    }
  }

  setTransactionType(type: TransactionType): void {
    this.transactionType.set(type);
    if (!this.selectableCategories().some((category) => category.id === this.categoryId())) {
      this.categoryId.set(this.selectableCategories()[0]?.id ?? '');
    }
  }

  canSubmit(): boolean {
    return Boolean(
      this.extraction() &&
      this.accountId() &&
      this.categoryId() &&
      this.currency().trim().length === 3 &&
      this.amount() > 0 &&
      this.date()
    );
  }

  async submit(): Promise<void> {
    const extraction = this.extraction();
    if (!extraction || !this.canSubmit()) return;
    this.errorMessage.set('');
    this.isSubmitting.set(true);
    const request: ConfirmReceiptTransactionRequest = {
      accountId: this.accountId(),
      type: this.transactionType(),
      categoryId: this.categoryId(),
      amount: Number(this.amount()),
      currency: this.currency().trim().toUpperCase(),
      date: this.date(),
      description: this.description().trim() || null,
      notes: this.notes().trim() || null,
      tags: this.tagsText().split(',').map((tag) => tag.trim()).filter(Boolean)
    };

    try {
      await this.receiptService.confirmTransaction(extraction.id, request);
      await this.router.navigate(['/transactions']);
    } catch (error) {
      this.errorMessage.set(this.message(error, 'Creating transaction failed.'));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  clear(): void {
    this.selectedFile.set(null);
    this.extraction.set(null);
    this.errorMessage.set('');
    this.transactionType.set('EXPENSE');
    this.accountId.set(this.accountService.activeAccounts()[0]?.id ?? '');
    this.categoryId.set('');
    this.amount.set(0);
    this.currency.set('USD');
    const today = new Date();
    this.date.set(this.toIsoLocalDate(today));
    this.datePickerValue.set(today);
    this.description.set('');
    this.notes.set('');
    this.tagsText.set('');
  }

  isImage(contentType: string): boolean {
    return contentType.startsWith('image/');
  }

  private isSupportedReceiptImage(file: File): boolean {
    const mimeType = file.type.trim().toLowerCase();
    if (mimeType && this.supportedReceiptMimeTypes.has(mimeType)) return true;
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    return this.supportedReceiptExtensions.has(extension);
  }

  private prefill(result: ReceiptExtractionResponse): void {
    const data = result.data;
    const type = data?.transactionTypeHint === 'INCOME' ? 'INCOME' : 'EXPENSE';
    this.transactionType.set(type);
    this.accountId.set(this.accountService.activeAccounts().find((account) => account.currency === (data?.currency ?? ''))?.id ?? this.accountService.activeAccounts()[0]?.id ?? '');
    const categories = this.categoryService.categories().filter((category) => category.type === type && !category.isArchived);
    this.categoryId.set(categories.find((category) => category.id === data?.categoryIdSuggestion)?.id ?? categories[0]?.id ?? '');
    this.amount.set(Number(data?.total ?? 0));
    this.currency.set((data?.currency ?? this.accountService.activeAccounts()[0]?.currency ?? 'USD').toUpperCase());
    const preferredDate =
      data?.docType === 'INVOICE' || data?.docType === 'BILL_NOTICE'
        ? data?.invoiceDate ?? data?.dueOrDebitDate ?? data?.transactionDate
        : data?.transactionDate ?? data?.invoiceDate ?? data?.dueOrDebitDate;
    const resolvedDate = preferredDate ? this.parseIsoDate(preferredDate) : new Date();
    this.date.set(this.toIsoLocalDate(resolvedDate));
    this.datePickerValue.set(resolvedDate);
    this.description.set(data?.merchantName ?? '');
    this.notes.set(this.prefillNotes(result));
    this.tagsText.set(data?.docType === 'INVOICE' || data?.docType === 'BILL_NOTICE' ? 'invoice' : '');
  }

  private prefillNotes(result: ReceiptExtractionResponse): string {
    const data = result.data;
    if (!data) return '';
    const references = data.references.map((ref) => `${ref.type}: ${ref.value}`);
    const lines = [
      data.invoiceDate ? `Invoice date: ${data.invoiceDate}` : '',
      data.dueOrDebitDate ? `Due/debit date: ${data.dueOrDebitDate}` : '',
      ...references
    ].filter(Boolean);
    return lines.join('\n');
  }

  private message(error: unknown, fallback: string): string {
    if (typeof error === 'object' && error !== null && 'error' in error) {
      const response = (error as { error?: { message?: string } }).error;
      if (response?.message) return response.message;
    }
    if (typeof error === 'object' && error !== null && 'message' in error) {
      return String((error as { message?: string }).message || fallback);
    }
    return fallback;
  }

  onDatePicked(value: Date | null): void {
    if (!(value instanceof Date) || Number.isNaN(value.getTime())) return;
    this.datePickerValue.set(value);
    this.date.set(this.toIsoLocalDate(value));
  }

  private parseIsoDate(value: string): Date {
    const parts = value.split('-').map((part) => Number(part));
    if (parts.length !== 3 || parts.some(Number.isNaN)) return new Date();
    const [year, month, day] = parts;
    return new Date(year, month - 1, day);
  }

  private toIsoLocalDate(value: Date): string {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
