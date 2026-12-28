import { TestBed } from '@angular/core/testing';
import { I18nService } from '../i18n/i18n.service';
import { Formatter } from '../shared/format';
import { historyFieldLabels } from '../shared/labels';
import { german } from '../i18n/de';
import { historyValue } from './history-values';
import { AuditedType } from './workspace.models';

describe('historyValue', () => {
  const read = (value: string, field: string, type: AuditedType) =>
    historyValue(value, field, type, TestBed.inject(I18nService), TestBed.inject(Formatter));
  beforeEach(() => {
    localStorage.clear();
    TestBed.inject(I18nService).setLanguage('en');
  });

  it('shows codes, amounts, dates and switches the way the app does', () => {
    expect(read('ADMIN', 'role', 'MEMBER')).toBe('Admin');
    expect(read('PENDING', 'status', 'INVITATION')).toBe('Open');
    expect(read('PARTIALLY_PAID', 'status', 'INVOICE')).toBe('Partly paid');
    expect(read('SAVINGS_ACCOUNT', 'type', 'ACCOUNT')).toBe('Savings');
    expect(read('1280.00', 'totalAmount', 'INVOICE')).toBe('1,280.00');
    expect(read('2026-12-01', 'date', 'TRANSACTION')).toContain('2026');
    expect(read('true', 'isArchived', 'ACCOUNT')).toBe('Yes');
  });

  it('leaves text that people typed alone', () => {
    expect(read('ADMIN', 'description', 'TRANSACTION')).toBe('ADMIN');
  });

  it('has a German name for every field', () => {
    expect(Object.values(historyFieldLabels).filter((label) => !(label in german))).toEqual([]);
  });
});
