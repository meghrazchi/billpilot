import { TransactionRequest, TransactionType } from '../transactions/transaction.models';
import { InvoiceTemplate, RecurringRule } from './recurring.models';

/** What a rule creates, as people think of it. */
export type RecurringKind = TransactionType | 'INVOICE';

export interface RecurringTemplate {
  kind: RecurringKind;
  amount: number;
  currency: string;
  transaction?: TransactionRequest;
  invoice?: InvoiceTemplate;
}

/** The API stores the template as JSON text. Returns null when it cannot be read. */
export function readTemplate(rule: RecurringRule): RecurringTemplate | null {
  try {
    if (rule.targetType === 'INVOICE') {
      const invoice = JSON.parse(rule.templateData) as InvoiceTemplate;
      return { kind: 'INVOICE', amount: Number(invoice.amount), currency: invoice.currency, invoice };
    }
    const transaction = JSON.parse(rule.templateData) as TransactionRequest;
    return {
      kind: transaction.type,
      amount: Number(transaction.amount),
      currency: transaction.currency ?? '',
      transaction
    };
  } catch {
    return null;
  }
}
