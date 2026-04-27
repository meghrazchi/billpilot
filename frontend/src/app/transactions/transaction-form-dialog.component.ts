import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatNativeDateModule } from '@angular/material/core';
import { MatSelectModule } from '@angular/material/select';
import { Account } from '../accounts/account.models';
import { Category } from '../categories/category.models';
import { Transaction, TransactionRequest, TransactionType } from './transaction.models';

export interface TransactionFormDialogData {
  transaction?: Transaction;
  accounts: Account[];
  categories: Category[];
}

@Component({
  selector: 'app-transaction-form-dialog',
  imports: [
    FormsModule,
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatNativeDateModule,
    MatSelectModule
  ],
  template: `
    <h2 mat-dialog-title>{{ data.transaction ? 'Edit transaction' : 'Quick add transaction' }}</h2>
    <mat-dialog-content class="dialog-content">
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
          @for (account of activeAccounts; track account.id) {
            <mat-option [value]="account.id">{{ account.name }} · {{ account.currency }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      @if (type() === 'TRANSFER') {
        <mat-form-field appearance="outline">
          <mat-label>To account</mat-label>
          <mat-select [(ngModel)]="destinationAccountId">
            @for (account of activeAccounts; track account.id) {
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

        @if (!validSelectedCategory()) {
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
        <input
          matInput
          readonly
          [matDatepicker]="transactionDatePicker"
          [(ngModel)]="date"
          (click)="transactionDatePicker.open()"
        />
        <mat-datepicker-toggle matIconSuffix [for]="transactionDatePicker"></mat-datepicker-toggle>
        <mat-datepicker #transactionDatePicker></mat-datepicker>
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Description</mat-label>
        <input matInput [(ngModel)]="description" />
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Notes</mat-label>
        <textarea matInput rows="3" [(ngModel)]="notes"></textarea>
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Tags</mat-label>
        <input matInput placeholder="comma separated" [(ngModel)]="tagsText" />
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Attachment URL</mat-label>
        <input matInput [(ngModel)]="attachmentUrl" />
      </mat-form-field>

      <div class="attachment-preview">
        @if (isImageAttachmentUrl(attachmentUrl)) {
          <img [src]="attachmentUrl" alt="Transaction attachment preview" />
        } @else {
          <div class="attachment-placeholder">No attachment</div>
        }
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Cancel</button>
      <button mat-flat-button type="button" (click)="save()" [disabled]="!canSubmit()">Save</button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .dialog-content {
        display: grid;
        gap: 12px;
        min-width: min(560px, 82vw);
        padding-top: 8px;
      }

      .error {
        background: #fef2f2;
        border: 1px solid #fecaca;
        border-radius: 6px;
        color: #b91c1c;
        margin: 0;
        padding: 10px 12px;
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
      }

      .category-warning .mat-mdc-unelevated-button {
        flex: 0 0 auto;
        min-height: 32px;
        --mdc-filled-button-container-color: #f97316;
        --mdc-filled-button-label-text-color: #ffffff;
      }

      .attachment-preview {
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 8px;
        background: #f8fafc;
        min-height: 120px;
      }

      .attachment-preview img {
        display: block;
        width: 100%;
        max-height: 220px;
        object-fit: contain;
        border-radius: 6px;
        background: #ffffff;
      }

      .attachment-placeholder {
        min-height: 100px;
        display: grid;
        place-items: center;
        border: 1px dashed #cbd5e1;
        border-radius: 6px;
        color: #94a3b8;
        font-size: 13px;
        font-weight: 700;
        background: #ffffff;
      }
    `
  ]
})
export class TransactionFormDialogComponent {
  readonly data = inject<TransactionFormDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<TransactionFormDialogComponent, TransactionRequest>);
  private readonly router = inject(Router);

  readonly activeAccounts = this.data.accounts.filter((account) => !account.isArchived);
  readonly type = signal<TransactionType>(this.data.transaction?.type ?? 'EXPENSE');
  accountId = this.data.transaction?.accountId ?? this.activeAccounts[0]?.id ?? '';
  destinationAccountId = this.data.transaction?.destinationAccountId ?? this.activeAccounts.find((account) => account.id !== this.accountId)?.id ?? '';
  categoryId = this.data.transaction?.categoryId ?? '';
  amount = this.data.transaction?.amount ?? 0;
  date = this.data.transaction?.date ? new Date(`${this.data.transaction.date}T00:00:00`) : new Date();
  description = this.data.transaction?.description ?? '';
  notes = this.data.transaction?.notes ?? '';
  tagsText = this.data.transaction?.tags.join(', ') ?? '';
  attachmentUrl = this.data.transaction?.attachmentUrl ?? '';

  readonly selectableCategories = computed(() =>
    this.data.categories.filter((category) => category.type === this.type() && !category.isArchived)
  );

  constructor() {
    this.syncCategoryForType();
  }

  canSubmit(): boolean {
    if (!this.accountId || this.amount <= 0 || !this.date) {
      return false;
    }
    if (this.type() === 'TRANSFER') {
      return Boolean(this.destinationAccountId && this.destinationAccountId !== this.accountId);
    }
    return Boolean(this.validSelectedCategory());
  }

  save(): void {
    if (!this.canSubmit()) {
      return;
    }
    const account = this.activeAccounts.find((candidate) => candidate.id === this.accountId);
    this.dialogRef.close({
      accountId: this.accountId,
      destinationAccountId: this.type() === 'TRANSFER' ? this.destinationAccountId : null,
      type: this.type(),
      categoryId: this.type() === 'TRANSFER' ? null : this.validSelectedCategory()?.id ?? null,
      amount: Number(this.amount),
      currency: account?.currency,
      date: this.formatDate(this.date),
      description: this.description.trim() || null,
      notes: this.notes.trim() || null,
      tags: this.tagsText.split(',').map((tag) => tag.trim()).filter(Boolean),
      attachmentUrl: this.attachmentUrl.trim() || null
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

    if (!this.validSelectedCategory()) {
      this.categoryId = this.selectableCategories()[0]?.id ?? '';
    }
  }

  selectCategory(categoryId: string): void {
    this.categoryId = this.selectableCategories().some((category) => category.id === categoryId) ? categoryId : '';
  }

  isImageAttachmentUrl(url: string | null | undefined): boolean {
    if (!url?.trim()) {
      return false;
    }
    const value = url.trim().toLowerCase();
    if (value.startsWith('data:image/')) {
      return true;
    }
    const withoutQuery = value.split('?')[0].split('#')[0];
    return /\.(png|jpe?g|gif|webp|bmp|svg)$/.test(withoutQuery);
  }

  validSelectedCategory(): Category | undefined {
    return this.selectableCategories().find((category) => category.id === this.categoryId);
  }

  goToCategories(): void {
    this.dialogRef.close();
    this.router.navigate(['/categories']);
  }

  private formatDate(value: Date): string {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
