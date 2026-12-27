import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { AttachmentsService } from '../attachments.service';

@Component({
  selector: 'app-attachment-image',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (source()) {
      <img [src]="source()" [alt]="'Attached receipt' | t" />
    } @else {
      <span class="muted">{{ (failed() ? 'No preview available' : 'Loading') | t }}</span>
    }
  `,
  styles: `
    :host { display: grid; place-items: center; min-height: 80px; overflow: hidden; border-radius: 8px; background: var(--hover); }
    img { display: block; max-width: 100%; max-height: inherit; object-fit: contain; }
  `
})
export class AttachmentImageComponent {
  private readonly attachments = inject(AttachmentsService);
  readonly url = input.required<string>();
  readonly source = signal<string | null>(null);
  readonly failed = signal(false);

  constructor() {
    effect((onCleanup) => {
      const url = this.url();
      let objectUrl: string | null = null;
      let current = true;
      this.source.set(null);
      this.failed.set(!this.attachments.isUploaded(url));
      if (this.attachments.isUploaded(url)) {
        this.attachments.load(url).then(
          (blob) => {
            if (!current) return;
            objectUrl = URL.createObjectURL(blob);
            this.source.set(objectUrl);
          },
          () => current && this.failed.set(true)
        );
      }
      onCleanup(() => {
        current = false;
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      });
    });
  }
}
