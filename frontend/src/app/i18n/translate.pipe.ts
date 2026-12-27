import { inject, Pipe, PipeTransform } from '@angular/core';
import { I18nService, TranslationParams } from './i18n.service';

/** Impure, because the result also depends on the selected language. */
@Pipe({ name: 't', pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(text: string, params?: TranslationParams): string {
    return this.i18n.t(text, params);
  }
}
