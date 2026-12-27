import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Router, RouterLink } from '@angular/router';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { CategoryType } from '../categories/category.models';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { Formatter } from '../shared/format';
import { NotifyService } from '../shared/notify.service';
import { AttachmentImageComponent } from '../shared/ui/attachment-image.component';
import { PageHeaderComponent } from '../shared/ui/page-header.component';
import { apiErrorMessage } from '../shared/utils/api-error';
import { toIsoDate } from '../shared/utils/date.utils';
import { receiptAccept, receiptFileProblem } from './receipt-files';
import { ReceiptExtractionData, ReceiptExtractionResponse } from './receipt.models';
import { ReceiptService } from './receipt.service';

/** Drop a photo, check what was read, save. */
@Component({
  selector: 'app-receipt-intake',
  imports: [
    AttachmentImageComponent, FormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule,
    MatSelectModule, PageHeaderComponent, RouterLink, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header [heading]="'Scan receipt' | t">
        <a mat-button routerLink="/transactions">{{ 'Back to transactions' | t }}</a>
      </app-page-header>

      @if (error()) {
        <p class="notice bad" role="alert">{{ error() | t }}</p>
      }

      @if (extraction(); as result) {
        <div class="halves">
          <section class="card">
            <app-attachment-image class="preview" [url]="result.attachmentUrl" />
            <button mat-button type="button" (click)="reset()">{{ 'Use another photo' | t }}</button>
          </section>
          <form class="card" #form="ngForm" (ngSubmit)="save()">
            <div class="card-head"><h2>{{ 'Check the details' | t }}</h2></div>
            @if (!result.data) {
              <p class="notice warn">{{ 'The receipt could not be read. Please enter the details yourself.' | t }}</p>
            }
            @if (currencyMismatch()) {
              <p class="notice warn">
                {{ 'The receipt is in {receipt}, but the account uses {account}. Check the amount.' | t: { receipt: readCurrency(), account: currency() } }}
              </p>
            }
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
                <input matInput name="description" [(ngModel)]="description" />
              </mat-form-field>
              <mat-form-field appearance="outline" class="half">
                <mat-label>{{ 'Account' | t }}</mat-label>
                <mat-select name="account" [ngModel]="accountId()" (ngModelChange)="accountId.set($event)" required>
                  @for (account of accounts.activeAccounts(); track account.id) {
                    <mat-option [value]="account.id">{{ account.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline" class="half">
                <mat-label>{{ 'Category' | t }}</mat-label>
                <mat-select name="category" [(ngModel)]="categoryId" required>
                  @for (category of categoryOptions(); track category.id) {
                    <mat-option [value]="category.id">{{ categories.label(category.name, category.isDefault) }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline">
                <mat-label>{{ 'Notes (optional)' | t }}</mat-label>
                <textarea matInput name="notes" rows="2" [(ngModel)]="notes"></textarea>
              </mat-form-field>
              <button mat-flat-button type="submit" [disabled]="form.invalid || busy()">
                {{ (busy() ? 'Saving…' : 'Save transaction') | t }}
              </button>
            </div>
          </form>
        </div>
      } @else {
        <button
          class="drop"
          type="button"
          [class.over]="dragging()"
          [disabled]="busy()"
          (click)="file.click()"
          (dragover)="$event.preventDefault(); dragging.set(true)"
          (dragleave)="dragging.set(false)"
          (drop)="drop($event)"
        >
          <mat-icon fontSet="material-icons-outlined" aria-hidden="true">{{ busy() ? 'hourglass_empty' : 'add_a_photo' }}</mat-icon>
          <strong role="status">{{ (busy() ? 'Reading your receipt…' : 'Drop a photo here or click to choose one') | t }}</strong>
          <span class="muted">{{ (busy() ? 'This can take a few seconds.' : 'JPEG, PNG, GIF, WebP or HEIC, up to 15 MB') | t }}</span>
        </button>
        <input #file type="file" hidden [accept]="accept" (change)="choose(file)" />
        <p class="muted">{{ 'The photo is sent to OpenAI to read the text. You check everything before it is saved.' | t }}</p>
      }
    </div>
  `,
  styles: `
    .drop { display: grid; justify-items: center; gap: 6px; padding: 72px 24px; border: 2px dashed var(--mat-sys-outline); border-radius: var(--radius);
      background: var(--surface); color: var(--ink); font: inherit; cursor: pointer; }
    .drop:hover, .drop.over { border-color: var(--accent); background: var(--accent-soft); }
    .drop mat-icon { margin-bottom: 8px; color: var(--accent); }
    .drop strong { font-weight: 600; }
    .preview { max-height: 560px; margin-bottom: 8px; }
    .notice { margin-bottom: 12px; }
  `
})
export class ReceiptIntakeComponent {
  private readonly receipts = inject(ReceiptService);
  private readonly notify = inject(NotifyService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly formatter = inject(Formatter);
  readonly accounts = inject(AccountService);
  readonly categories = inject(CategoryService);
  readonly accept = receiptAccept;

  readonly dragging = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly extraction = signal<ReceiptExtractionResponse | null>(null);
  readonly type = signal<CategoryType>('EXPENSE');
  readonly accountId = signal('');
  amount: number | null = null;
  date = '';
  description = '';
  categoryId = '';
  notes = '';

  readonly categoryOptions = computed(() =>
    this.categories.categories().filter((item) => item.type === this.type() && !item.isArchived)
  );
  readonly currency = computed(
    () => this.accounts.accounts().find((item) => item.id === this.accountId())?.currency ?? ''
  );
  readonly readCurrency = computed(() => this.extraction()?.data?.currency?.toUpperCase() ?? '');
  readonly currencyMismatch = computed(() => !!this.readCurrency() && this.readCurrency() !== this.currency());

  drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    void this.read(event.dataTransfer?.files.item(0));
  }

  choose(input: HTMLInputElement): void {
    const file = input.files?.item(0);
    input.value = '';
    void this.read(file);
  }

  reset(): void {
    this.extraction.set(null);
    this.error.set('');
  }

  async save(): Promise<void> {
    const extraction = this.extraction();
    if (!extraction || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.receipts.confirmTransactionMutation.mutateAsync({
        extractionId: extraction.id,
        request: {
          accountId: this.accountId(),
          type: this.type(),
          categoryId: this.categoryId,
          amount: Number(this.amount),
          currency: this.currency(),
          date: this.date,
          description: this.description.trim() || null,
          notes: this.notes.trim() || null,
          tags: []
        }
      });
      this.notify.show('Transaction added');
      await this.router.navigateByUrl('/transactions');
    } catch (error) {
      this.error.set(apiErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  private async read(file: File | null | undefined): Promise<void> {
    if (!file || this.busy()) return;
    const problem = receiptFileProblem(file);
    this.error.set(problem ?? '');
    if (problem) return;
    this.busy.set(true);
    try {
      const attachment = await this.receipts.uploadAttachment(file);
      const extraction = await this.receipts.createExtraction({ attachmentId: attachment.id });
      this.prefill(extraction.data);
      this.extraction.set(extraction);
    } catch (error) {
      this.error.set(apiErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  private prefill(data: ReceiptExtractionData | null): void {
    const accounts = this.accounts.activeAccounts();
    const isBill = data?.docType === 'INVOICE' || data?.docType === 'BILL_NOTICE';
    const dates = isBill
      ? [data.invoiceDate, data.dueOrDebitDate, data.transactionDate]
      : [data?.transactionDate, data?.invoiceDate, data?.dueOrDebitDate];
    this.type.set(data?.transactionTypeHint === 'INCOME' ? 'INCOME' : 'EXPENSE');
    this.accountId.set((accounts.find((item) => item.currency === data?.currency?.toUpperCase()) ?? accounts[0])?.id ?? '');
    this.amount = data?.total ?? null;
    this.date = dates.find(Boolean) ?? toIsoDate(new Date());
    this.description = data?.merchantName ?? '';
    // A guess that is wrong is easily missed, so without a match the category stays empty.
    this.categoryId = this.categoryOptions().find((item) => item.id === data?.categoryIdSuggestion)?.id ?? '';
    this.notes = [
      data?.dueOrDebitDate ? `${this.i18n.t('Due')}: ${this.formatter.date(data.dueOrDebitDate)}` : '',
      ...(data?.references ?? []).map((reference) => `${reference.type}: ${reference.value}`)
    ].filter(Boolean).join('\n');
  }
}
