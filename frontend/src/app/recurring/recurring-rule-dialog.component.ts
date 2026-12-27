import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { FormDialog } from '../shared/form-dialog';
import { currencies, frequencyLabels } from '../shared/labels';
import { DialogActionsComponent } from '../shared/ui/dialog-actions.component';
import { toIsoDate } from '../shared/utils/date.utils';
import { RecurringFrequency, RecurringRule, RecurringRuleRequest } from './recurring.models';
import { RecurringService } from './recurring.service';
import { readTemplate, RecurringKind } from './recurring-template';

export interface RecurringRuleDialogData {
  rule?: RecurringRule;
}

@Component({
  selector: 'app-recurring-rule-dialog',
  imports: [
    DialogActionsComponent, FormsModule, MatButtonToggleModule, MatDialogModule, MatFormFieldModule, MatInputModule,
    MatSelectModule, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form #form="ngForm" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ (rule ? 'Edit recurring entry' : 'Add recurring entry') | t }}</h2>
      <mat-dialog-content>
        <mat-button-toggle-group class="toggle" name="kind" hideSingleSelectionIndicator [ngModel]="kind()" (ngModelChange)="setKind($event)" [attr.aria-label]="'Type' | t">
          @for (option of kinds; track option.value) {
            <mat-button-toggle [value]="option.value">{{ option.label | t }}</mat-button-toggle>
          }
        </mat-button-toggle-group>
        <div class="form">
          <mat-form-field appearance="outline">
            <mat-label>{{ 'Name' | t }}</mat-label>
            <input matInput name="name" [(ngModel)]="name" required maxlength="160" autocomplete="off" />
          </mat-form-field>
          <mat-form-field appearance="outline" class="half">
            <mat-label>{{ 'Amount' | t }}</mat-label>
            <input matInput name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" [(ngModel)]="amount" required />
            @if (kind() !== 'INVOICE') {
              <span matTextSuffix>{{ accountCurrency() }}</span>
            }
          </mat-form-field>
          <mat-form-field appearance="outline" class="half">
            <mat-label>{{ 'Repeats' | t }}</mat-label>
            <mat-select name="frequency" [(ngModel)]="frequency">
              @for (option of frequencies; track option) {
                <mat-option [value]="option">{{ frequencyLabels[option] | t }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          @if (kind() === 'INVOICE') {
            <mat-form-field appearance="outline" class="half">
              <mat-label>{{ 'Customer' | t }}</mat-label>
              <input matInput name="customer" [(ngModel)]="customerName" required autocomplete="off" />
            </mat-form-field>
            <mat-form-field appearance="outline" class="half">
              <mat-label>{{ 'Currency' | t }}</mat-label>
              <mat-select name="currency" [(ngModel)]="invoiceCurrency">
                @for (option of currencies; track option) {
                  <mat-option [value]="option">{{ option }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          } @else {
            <mat-form-field appearance="outline" class="half">
              <mat-label>{{ (kind() === 'TRANSFER' ? 'From' : 'Account') | t }}</mat-label>
              <mat-select name="account" [ngModel]="accountId()" (ngModelChange)="setAccount($event)" required>
                @for (account of accounts.activeAccounts(); track account.id) {
                  <mat-option [value]="account.id">{{ account.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            @if (kind() === 'TRANSFER') {
              <mat-form-field appearance="outline" class="half">
                <mat-label>{{ 'To' | t }}</mat-label>
                <mat-select name="target" [(ngModel)]="targetId" required>
                  @for (account of targets(); track account.id) {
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
          }

          <mat-form-field appearance="outline" class="half">
            <mat-label>{{ (rule ? 'Next date' : 'First date') | t }}</mat-label>
            <input matInput name="next" type="date" [min]="rule?.startDate ?? ''" [(ngModel)]="nextDate" required />
          </mat-form-field>
          <mat-form-field appearance="outline" class="half">
            <mat-label>{{ 'Ends (optional)' | t }}</mat-label>
            <input matInput name="end" type="date" [min]="nextDate" [(ngModel)]="endDate" />
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <app-dialog-actions [saving]="saving()" [error]="error()" [invalid]="form.invalid" />
    </form>
  `
})
export class RecurringRuleDialogComponent extends FormDialog {
  private readonly recurring = inject(RecurringService);
  readonly accounts = inject(AccountService);
  readonly categories = inject(CategoryService);
  readonly rule = inject<RecurringRuleDialogData>(MAT_DIALOG_DATA).rule;
  private readonly template = this.rule ? readTemplate(this.rule) : null;
  private readonly transaction = this.template?.transaction;
  readonly frequencyLabels = frequencyLabels;
  readonly frequencies = Object.keys(frequencyLabels) as RecurringFrequency[];
  readonly kinds: { value: RecurringKind; label: string }[] = [
    { value: 'EXPENSE', label: 'Expense' },
    { value: 'INCOME', label: 'Income' },
    { value: 'TRANSFER', label: 'Transfer' },
    { value: 'INVOICE', label: 'Invoice' }
  ];

  readonly kind = signal<RecurringKind>(this.template?.kind ?? 'EXPENSE');
  readonly accountId = signal(this.transaction?.accountId ?? this.accounts.activeAccounts()[0]?.id ?? '');
  name = this.rule?.name ?? '';
  amount: number | null = this.template?.amount ?? null;
  frequency: RecurringFrequency = this.rule?.frequency ?? 'MONTHLY';
  categoryId = this.transaction?.categoryId ?? '';
  targetId = this.transaction?.destinationAccountId ?? '';
  customerName = this.template?.invoice?.customerName ?? '';
  invoiceCurrency = this.template?.invoice?.currency ?? this.accounts.mainCurrency();
  nextDate = this.rule?.nextRunAt ?? toIsoDate(new Date());
  endDate = this.rule?.endDate ?? '';
  readonly currencies = [...new Set([this.invoiceCurrency, ...currencies])];

  readonly accountCurrency = computed(
    () => this.accounts.accounts().find((item) => item.id === this.accountId())?.currency ?? ''
  );
  readonly targets = computed(() =>
    this.accounts
      .activeAccounts()
      .filter((item) => item.id !== this.accountId() && item.currency === this.accountCurrency())
  );
  readonly categoryOptions = computed(() =>
    this.categories
      .categories()
      .filter((item) => item.type === this.kind() && (!item.isArchived || item.id === this.transaction?.categoryId))
  );

  setKind(kind: RecurringKind): void {
    this.kind.set(kind);
    if (!this.categoryOptions().some((item) => item.id === this.categoryId)) this.categoryId = '';
    this.pickTarget();
  }

  setAccount(accountId: string): void {
    this.accountId.set(accountId);
    this.pickTarget();
  }

  save(): Promise<void> {
    const rule = this.rule;
    const request = this.request();
    return this.submit(() =>
      rule
        ? this.recurring.updateRuleMutation.mutateAsync({ ruleId: rule.id, request })
        : this.recurring.createRuleMutation.mutateAsync(request)
    );
  }

  private request(): RecurringRuleRequest {
    const kind = this.kind();
    const name = this.name.trim();
    const schedule = {
      name,
      frequency: this.frequency,
      startDate: this.rule?.startDate ?? this.nextDate,
      nextRunAt: this.nextDate,
      endDate: this.endDate || null
    };
    // A description that was only a copy of the name follows the name.
    const describe = (previous: string | null | undefined) => (previous && previous !== this.rule?.name ? previous : name);

    if (kind === 'INVOICE') {
      return {
        ...schedule,
        targetType: 'INVOICE',
        invoiceTemplate: {
          customerName: this.customerName.trim(),
          description: describe(this.template?.invoice?.description),
          amount: String(this.amount),
          currency: this.invoiceCurrency
        }
      };
    }
    return {
      ...schedule,
      targetType: 'TRANSACTION',
      transactionTemplate: {
        accountId: this.accountId(),
        destinationAccountId: kind === 'TRANSFER' ? this.targetId : null,
        type: kind,
        categoryId: kind === 'TRANSFER' ? null : this.categoryId,
        amount: Number(this.amount),
        currency: this.accountCurrency(),
        date: this.nextDate,
        description: describe(this.transaction?.description),
        notes: this.transaction?.notes ?? null,
        tags: this.transaction?.tags ?? ['recurring'],
        attachmentUrl: this.transaction?.attachmentUrl ?? null
      }
    };
  }

  private pickTarget(): void {
    const targets = this.targets();
    if (!targets.some((item) => item.id === this.targetId)) this.targetId = targets[0]?.id ?? '';
  }
}
