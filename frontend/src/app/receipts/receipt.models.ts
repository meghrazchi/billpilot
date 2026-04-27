import { Transaction, TransactionType } from '../transactions/transaction.models';

export type ReceiptDocType = 'RECEIPT' | 'INVOICE' | 'BILL_NOTICE' | 'UNKNOWN';
export type ReceiptSuggestedTarget = 'TRANSACTION' | 'INVOICE';
export type ReceiptExtractionStatus = 'COMPLETED' | 'FAILED' | 'CONFIRMED';
export type ReceiptPaymentHint = 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'DIRECT_DEBIT' | 'UNKNOWN';

export interface AttachmentResponse {
  id: string;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
  attachmentUrl: string;
}

export interface CreateReceiptExtractionRequest {
  attachmentId: string;
}

export interface ReceiptLineItem {
  description: string;
  quantity: number | null;
  unitPrice: number | null;
  amount: number | null;
}

export interface ReceiptReference {
  type: string;
  value: string;
}

export interface ReceiptExtractionConfidence {
  overall: number | null;
  merchant: number | null;
  total: number | null;
  currency: number | null;
  date: number | null;
  items: number | null;
}

export interface ReceiptExtractionData {
  docType: ReceiptDocType;
  suggestedTarget: ReceiptSuggestedTarget;
  languageHint: string | null;
  merchantName: string | null;
  transactionTypeHint: TransactionType;
  transactionDate: string | null;
  invoiceDate: string | null;
  dueOrDebitDate: string | null;
  currency: string | null;
  total: number | null;
  taxTotal: number | null;
  tip: number | null;
  paymentHint: ReceiptPaymentHint | null;
  categoryIdSuggestion: string | null;
  categoryNameGuess: string | null;
  categoryMatchType: string | null;
  categoryReason: string | null;
  items: ReceiptLineItem[];
  itemCount: number;
  references: ReceiptReference[];
}

export interface ReceiptExtractionResponse {
  id: string;
  attachmentId: string;
  attachmentContentType: string;
  attachmentUrl: string;
  status: ReceiptExtractionStatus;
  model: string | null;
  data: ReceiptExtractionData | null;
  warnings: string[];
  confidence: ReceiptExtractionConfidence | null;
  createdAt: string;
  confirmedAt: string | null;
}

export interface ConfirmReceiptTransactionRequest {
  accountId: string;
  type: TransactionType;
  categoryId: string | null;
  amount: number;
  currency: string;
  date: string;
  description: string | null;
  notes: string | null;
  tags: string[];
}

export type ConfirmReceiptTransactionResponse = Transaction;

