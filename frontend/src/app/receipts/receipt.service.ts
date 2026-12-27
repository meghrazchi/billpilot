import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { injectMutation } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import {
  AttachmentResponse,
  ConfirmReceiptTransactionRequest,
  ConfirmReceiptTransactionResponse,
  CreateReceiptExtractionRequest,
  ReceiptExtractionResponse
} from './receipt.models';

@Injectable({ providedIn: 'root' })
export class ReceiptService {
  private readonly http = inject(HttpClient);

  readonly confirmTransactionMutation = injectMutation(() => ({
    mutationFn: ({ extractionId, request }: { extractionId: string; request: ConfirmReceiptTransactionRequest }) =>
      this.confirmTransaction(extractionId, request)
  }));

  uploadAttachment(file: File): Promise<AttachmentResponse> {
    const formData = new FormData();
    formData.append('file', file);
    return lastValueFrom(
      this.http.post<AttachmentResponse>('/api/receipts/attachments', formData)
    );
  }

  createExtraction(request: CreateReceiptExtractionRequest): Promise<ReceiptExtractionResponse> {
    return lastValueFrom(
      this.http.post<ReceiptExtractionResponse>('/api/receipts/extractions', request)
    );
  }

  getExtraction(extractionId: string): Promise<ReceiptExtractionResponse> {
    return lastValueFrom(
      this.http.get<ReceiptExtractionResponse>(`/api/receipts/extractions/${extractionId}`)
    );
  }

  confirmTransaction(extractionId: string, request: ConfirmReceiptTransactionRequest): Promise<ConfirmReceiptTransactionResponse> {
    return lastValueFrom(
      this.http.post<ConfirmReceiptTransactionResponse>(
        `/api/receipts/extractions/${extractionId}/confirm-transaction`,
        request
      )
    );
  }
}
