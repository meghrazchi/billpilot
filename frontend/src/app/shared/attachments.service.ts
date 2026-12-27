import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { lastValueFrom } from 'rxjs';
import { NotifyService } from './notify.service';

const UPLOADED = '/api/attachments/';

/** Uploaded files need a signed-in request, so the browser cannot load them from a plain link. */
@Injectable({ providedIn: 'root' })
export class AttachmentsService {
  private readonly http = inject(HttpClient);
  private readonly notify = inject(NotifyService);

  isUploaded(url: string): boolean {
    return url.startsWith(UPLOADED);
  }

  load(url: string): Promise<Blob> {
    return lastValueFrom(this.http.get(url, { responseType: 'blob' }));
  }

  async open(url: string): Promise<void> {
    if (!this.isUploaded(url)) {
      if (/^https?:\/\//i.test(url)) window.open(url, '_blank', 'noopener');
      return;
    }
    // Opened before the download, because browsers block windows that open after a delay.
    const tab = window.open('', '_blank');
    try {
      const objectUrl = URL.createObjectURL(await this.load(url));
      if (tab) tab.location.href = objectUrl;
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch {
      tab?.close();
      this.notify.show('The attachment could not be opened.');
    }
  }
}
