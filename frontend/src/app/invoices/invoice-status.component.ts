import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '../i18n/translate.pipe';
import { invoiceStatusLabels } from '../shared/labels';
import { InvoiceStatus } from './invoice.models';

const tones: Partial<Record<InvoiceStatus, string>> = { PAID: 'good', PARTIALLY_PAID: 'warn', OVERDUE: 'bad' };

@Component({
  selector: 'app-invoice-status',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge {{ tones[status()] ?? '' }}">{{ labels[status()] | t }}</span>`,
  styles: `:host { display: inline-flex; flex: none; }`
})
export class InvoiceStatusComponent {
  readonly status = input.required<InvoiceStatus>();
  readonly labels = invoiceStatusLabels;
  readonly tones = tones;
}
