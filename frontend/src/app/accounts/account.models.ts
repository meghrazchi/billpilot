export type AccountType = 'BANK_ACCOUNT' | 'CASH_WALLET' | 'CREDIT_CARD' | 'SAVINGS_ACCOUNT';
export type AccountEntryType = 'OPENING_BALANCE' | 'TRANSFER_DEBIT' | 'TRANSFER_CREDIT' | 'ADJUSTMENT';

export interface Account {
  id: string;
  tenantId: string;
  name: string;
  type: AccountType;
  currency: string;
  openingBalance: number;
  currentBalance: number;
  creditLimit: number | null;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AccountEntry {
  id: string;
  accountId: string;
  type: AccountEntryType;
  amount: number;
  balanceAfter: number;
  description: string | null;
  transferGroupId: string | null;
  createdAt: string;
}

export interface CreateAccountRequest {
  name: string;
  type: AccountType;
  currency: string;
  openingBalance: number;
  creditLimit?: number | null;
}

export interface UpdateAccountRequest {
  name: string;
  type: AccountType;
  currency: string;
  creditLimit?: number | null;
  isArchived: boolean;
}

export interface TransferRequest {
  sourceAccountId: string;
  destinationAccountId: string;
  amount: number;
  description?: string | null;
}

export interface TransferResponse {
  source: Account;
  destination: Account;
  entries: AccountEntry[];
}
