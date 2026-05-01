import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { injectMutation, QueryClient } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import {
  AttachmentResponse,
  ConfirmReceiptTransactionRequest,
  ConfirmReceiptTransactionResponse,
  CreateReceiptExtractionRequest,
  ReceiptExtractionResponse
} from './receipt.models';
import { WorkspaceRequestContext } from '../shared/workspace-request-context.service';

@Injectable({ providedIn: 'root' })
export class ReceiptService {
  private readonly http = inject(HttpClient);
  private readonly workspaceRequestContext = inject(WorkspaceRequestContext);
  private readonly queryClient = inject(QueryClient);

  readonly uploadAttachmentMutation = injectMutation(() => ({
    mutationFn: (file: File) => this.uploadAttachment(file)
  }));

  readonly createExtractionMutation = injectMutation(() => ({
    mutationFn: (request: CreateReceiptExtractionRequest) => this.createExtraction(request)
  }));

  readonly confirmTransactionMutation = injectMutation(() => ({
    mutationFn: ({ extractionId, request }: { extractionId: string; request: ConfirmReceiptTransactionRequest }) =>
      this.confirmTransaction(extractionId, request),
    onSuccess: () => {
      this.queryClient.invalidateQueries({ queryKey: ['transactions'] });
      this.queryClient.invalidateQueries({ queryKey: ['accounts'] });
      this.queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    }
  }));

  uploadAttachment(file: File): Promise<AttachmentResponse> {
    const formData = new FormData();
    formData.append('file', file);
    return lastValueFrom(
      this.http.post<AttachmentResponse>('/api/receipts/attachments', formData, { headers: this.workspaceRequestContext.headers() })
    );
  }

  createExtraction(request: CreateReceiptExtractionRequest): Promise<ReceiptExtractionResponse> {
    return lastValueFrom(
      this.http.post<ReceiptExtractionResponse>('/api/receipts/extractions', request, { headers: this.workspaceRequestContext.headers() })
    );
  }

  getExtraction(extractionId: string): Promise<ReceiptExtractionResponse> {
    return lastValueFrom(
      this.http.get<ReceiptExtractionResponse>(`/api/receipts/extractions/${extractionId}`, { headers: this.workspaceRequestContext.headers() })
    );
  }

  confirmTransaction(extractionId: string, request: ConfirmReceiptTransactionRequest): Promise<ConfirmReceiptTransactionResponse> {
    return lastValueFrom(
      this.http.post<ConfirmReceiptTransactionResponse>(
        `/api/receipts/extractions/${extractionId}/confirm-transaction`,
        request,
        { headers: this.workspaceRequestContext.headers() }
      )
    );
  }
}
