import { HttpErrorResponse } from '@angular/common/http';

/** A message that is safe and useful to show. Server faults never expose technical details. */
export function apiErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'BillPilot cannot be reached. Check your connection and try again.';
    const message = (error.error as { message?: unknown } | null)?.message;
    if (error.status < 500 && typeof message === 'string' && message) return message;
  }
  return 'Something went wrong. Please try again.';
}
