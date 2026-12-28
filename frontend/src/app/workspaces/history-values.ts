import { Formatter } from '../shared/format';
import { I18nService } from '../i18n/i18n.service';
import {
  accountTypeLabels,
  frequencyLabels,
  invitationStatusLabels,
  invoiceStatusLabels,
  roleLabels,
  transactionTypeLabels
} from '../shared/labels';
import { AuditedType } from './workspace.models';

const amounts = new Set(['amount', 'totalAmount', 'plannedAmount', 'openingBalance', 'creditLimit']);

/** Which stored codes a field can hold depends on the kind of record. */
function labelsFor(field: string, type: AuditedType): Record<string, string> | undefined {
  if (field === 'role') return roleLabels;
  if (field === 'frequency') return frequencyLabels;
  if (field === 'status') return type === 'INVITATION' ? invitationStatusLabels : invoiceStatusLabels;
  if (field === 'type') return type === 'ACCOUNT' ? accountTypeLabels : transactionTypeLabels;
  return undefined;
}

/** Turns a stored value into what people see elsewhere in the app. */
export function historyValue(value: string, field: string, type: AuditedType, i18n: I18nService, formatter: Formatter): string {
  const label = labelsFor(field, type)?.[value];
  if (label) return i18n.t(label);
  if (value === 'true' || value === 'false') return i18n.t(value === 'true' ? 'Yes' : 'No');
  if (amounts.has(field)) return formatter.decimal(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return formatter.date(value);
  return value;
}
