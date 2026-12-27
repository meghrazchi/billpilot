import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { InvoiceService } from './invoice.service';
import { PaymentDialogComponent } from './payment-dialog.component';

describe('PaymentDialogComponent', () => {
  const euro = { id: 'euro', name: 'Euro', currency: 'EUR' };
  const dollar = { id: 'dollar', name: 'Dollar', currency: 'USD' };
  const activeAccounts = signal<unknown[]>([]);
  const mutateAsync = vi.fn().mockResolvedValue({});
  const close = vi.fn();

  function dialog(): PaymentDialogComponent {
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { invoice: { id: 'invoice', currency: 'EUR', outstandingAmount: 60 } } },
        { provide: MatDialogRef, useValue: { close } },
        { provide: AccountService, useValue: { activeAccounts, accountsQuery: { isSuccess: () => true } } },
        { provide: CategoryService, useValue: { categories: signal([]), label: (name: string) => name } },
        { provide: InvoiceService, useValue: { payMutation: { mutateAsync } } }
      ]
    });
    return TestBed.createComponent(PaymentDialogComponent).componentInstance;
  }

  beforeEach(() => {
    activeAccounts.set([]);
    mutateAsync.mockClear();
  });

  it('suggests an account in the invoice currency, even when accounts load late', () => {
    const component = dialog();
    expect(component.accountId()).toBe('');
    activeAccounts.set([dollar, euro]);
    expect(component.accountId()).toBe('euro');
    expect(component.accountOptions()).toEqual([euro]);
  });

  it('sends the same request id again after a failure, so a retry cannot pay twice', async () => {
    const component = dialog();
    mutateAsync.mockRejectedValueOnce(new Error('timeout'));
    await component.save();
    expect(component.error()).not.toBe('');
    expect(close).not.toHaveBeenCalled();
    await component.save();
    const [first, second] = mutateAsync.mock.calls.map(([call]) => call.request);
    expect(second.requestId).toBe(first.requestId);
    expect(second).toMatchObject({ amount: 60, accountId: null, categoryId: null });
    expect(close).toHaveBeenCalledWith(true);
  });
});
