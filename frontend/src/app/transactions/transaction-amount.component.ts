import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MoneyPipe } from '../shared/format';
import { TransactionType } from './transaction.models';

/** Income has a plus and is green. Spending is the normal case, so it stays quiet. */
@Component({
  selector: 'app-transaction-amount',
  imports: [MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'amount', '[class.good]': 'type() === "INCOME"' },
  template: `{{ type() === 'INCOME' ? '+' : type() === 'EXPENSE' ? '−' : '' }}{{ amount() | money: currency() }}`
})
export class TransactionAmountComponent {
  readonly type = input.required<TransactionType>();
  readonly amount = input.required<number>();
  readonly currency = input.required<string>();
}
