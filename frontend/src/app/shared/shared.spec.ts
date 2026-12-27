import { HttpErrorResponse } from '@angular/common/http';
import { receiptFileProblem } from '../receipts/receipt-files';
import { RecurringRule } from '../recurring/recurring.models';
import { readTemplate } from '../recurring/recurring-template';
import { apiErrorMessage } from './utils/api-error';
import { parseDate, toIsoDate } from './utils/date.utils';

describe('dates', () => {
  it('uses the local calendar day, also just after midnight and late in the evening', () => {
    expect(toIsoDate(new Date(2026, 0, 1, 0, 5))).toBe('2026-01-01');
    expect(toIsoDate(new Date(2026, 11, 31, 23, 55))).toBe('2026-12-31');
  });

  it('reads plain dates and months as local days', () => {
    expect(toIsoDate(parseDate('2026-05-31'))).toBe('2026-05-31');
    expect(toIsoDate(parseDate('2026-05'))).toBe('2026-05-01');
  });
});

describe('apiErrorMessage', () => {
  it('shows what the API explains, but no details of server faults', () => {
    const response = (status: number) => new HttpErrorResponse({ status, error: { message: 'Budget not found' } });
    expect(apiErrorMessage(response(404))).toBe('Budget not found');
    expect(apiErrorMessage(response(500))).toBe('Something went wrong. Please try again.');
    expect(apiErrorMessage(new HttpErrorResponse({ status: 0 }))).toContain('cannot be reached');
  });
});

describe('receiptFileProblem', () => {
  const file = (name: string, type: string, size = 10) => {
    const result = new File(['x'], name, { type });
    Object.defineProperty(result, 'size', { value: size });
    return result;
  };

  it('accepts photos, including HEIC without a type', () => {
    expect(receiptFileProblem(file('a.png', 'image/png'))).toBeNull();
    expect(receiptFileProblem(file('IMG_1.HEIC', ''))).toBeNull();
  });

  it('refuses other files and large photos', () => {
    expect(receiptFileProblem(file('a.pdf', 'application/pdf'))).toContain('Choose a photo');
    expect(receiptFileProblem(file('a.png', 'image/png', 16 * 1024 * 1024))).toContain('15 MB');
  });
});

describe('readTemplate', () => {
  const rule = (targetType: string, templateData: string) => ({ targetType, templateData }) as RecurringRule;

  it('reads transactions and invoices', () => {
    expect(readTemplate(rule('TRANSACTION', '{"type":"INCOME","amount":12.5,"currency":"EUR"}'))).toMatchObject({
      kind: 'INCOME',
      amount: 12.5,
      currency: 'EUR'
    });
    expect(readTemplate(rule('INVOICE', '{"customerName":"Ada","amount":"99.00","currency":"USD"}'))).toMatchObject({
      kind: 'INVOICE',
      amount: 99,
      currency: 'USD'
    });
  });

  it('does not fail on a template it cannot read', () => {
    expect(readTemplate(rule('TRANSACTION', 'not json'))).toBeNull();
  });
});
