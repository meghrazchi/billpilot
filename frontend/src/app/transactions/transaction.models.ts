export type TransactionType = 'INCOME' | 'EXPENSE' | 'TRANSFER';

export interface Transaction {
  id: string;
  tenantId: string;
  accountId: string;
  accountName: string;
  destinationAccountId: string | null;
  destinationAccountName: string | null;
  type: TransactionType;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
  categoryIsDefault: boolean | null;
  amount: number;
  currency: string;
  date: string;
  description: string | null;
  notes: string | null;
  tags: string[];
  attachmentUrl: string | null;
  priorAttachmentUrls?: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionRequest {
  accountId: string;
  destinationAccountId?: string | null;
  type: TransactionType;
  categoryId?: string | null;
  amount: number;
  currency?: string | null;
  date: string;
  description?: string | null;
  notes?: string | null;
  tags: string[];
  attachmentUrl?: string | null;
  priorAttachmentUrls?: string[];
}

export interface TransactionPage {
  items: Transaction[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

export interface TransactionFilters {
  accountId?: string;
  categoryId?: string;
  type?: TransactionType;
  tag?: string;
  dateFrom?: string;
  dateTo?: string;
  amountMin?: number | null;
  amountMax?: number | null;
  search?: string;
  sort?: string;
  page: number;
  size: number;
}

export interface BulkUpdateTransactionsRequest {
  transactionIds: string[];
  categoryId?: string | null;
  addTags?: string[];
  removeTags?: string[];
}

export interface BulkDeleteTransactionsRequest {
  transactionIds: string[];
}

export interface BulkActionResponse {
  updated: number;
  deleted: number;
}
