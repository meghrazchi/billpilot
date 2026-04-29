import { Injectable, signal } from '@angular/core';
import { AppLanguage, translations } from './translations';
import { literalTranslations } from './literal-translations';

const STORAGE_KEY = 'billpilot.language';

@Injectable({ providedIn: 'root' })
export class I18nService {
  readonly language = signal<AppLanguage>(this.loadLanguage());

  setLanguage(language: AppLanguage): void {
    this.language.set(language);
    localStorage.setItem(STORAGE_KEY, language);
  }

  t(key: string): string {
    const lang = this.language();
    return translations[lang][key] ?? translations.en[key] ?? key;
  }

  translateLiteral(text: string): string {
    const lang = this.language();
    const translated = literalTranslations[lang][text];
    return translated ?? text;
  }

  private loadLanguage(): AppLanguage {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === 'de' || stored === 'en' ? stored : 'en';
  }
}
