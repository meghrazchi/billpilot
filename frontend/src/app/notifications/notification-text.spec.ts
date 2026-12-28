import { TestBed } from '@angular/core/testing';
import { I18nService } from '../i18n/i18n.service';
import { Formatter } from '../shared/format';
import { describeNotification } from './notification-text';
import { AppNotification } from './notification.models';

const base = { id: 'n', subjectId: 's', label: 'Studio Nord', read: false, createdAt: '2026-12-28T10:00:00Z' };

describe('describeNotification', () => {
  const describeIt = (item: AppNotification) => describeNotification(item, TestBed.inject(I18nService), TestBed.inject(Formatter));
  beforeEach(() => {
    localStorage.clear();
    TestBed.inject(I18nService).setLanguage('en');
  });

  it('tells a warning from a limit that was passed', () => {
    const data = { over: false, percent: 85, threshold: 80, limit: 100 };
    expect(describeIt({ ...base, kind: 'BUDGET', data })).toMatchObject({ title: 'Studio Nord is close to its limit', detail: '85% of the budget used' });
    expect(describeIt({ ...base, kind: 'BUDGET', data: { ...data, over: true } }).title).toBe('Studio Nord is over budget');
  });

  it('leads to the invoice', () => {
    const view = describeIt({ ...base, kind: 'INVOICE_OVERDUE', data: { date: '2026-12-01', amount: 120, currency: 'EUR' } });
    expect(view.link).toEqual(['/invoices', 's']);
    expect(view.detail).toContain('€120.00');
  });

  it('manages without a currency when the account is gone', () => {
    expect(describeIt({ ...base, kind: 'BILL_DUE', data: { date: '2026-12-31', amount: 800, currency: null } }).detail).toContain('800.00');
  });

  it('translates the reason of a failure', () => {
    TestBed.inject(I18nService).setLanguage('de');
    const view = describeIt({ ...base, kind: 'RULE_FAILED', data: { date: '2026-12-28', reason: 'Account not found' } });
    expect(view.detail).toBe('Konto nicht gefunden');
  });
});
