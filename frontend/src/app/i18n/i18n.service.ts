import { DOCUMENT } from '@angular/common';
import { effect, inject, Injectable, signal } from '@angular/core';
import { german } from './de';

export type AppLanguage = 'en' | 'de';
export type TranslationParams = Record<string, string | number>;

const STORAGE_KEY = 'billpilot.language';

/**
 * The English text is the key, so templates stay readable. Text without a German entry is shown in
 * English; `i18n.spec.ts` fails when a template uses one that is missing.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly document = inject(DOCUMENT);
  readonly language = signal<AppLanguage>(this.storedLanguage());

  constructor() {
    effect(() => (this.document.documentElement.lang = this.language()));
  }

  setLanguage(language: AppLanguage): void {
    this.language.set(language);
    localStorage.setItem(STORAGE_KEY, language);
  }

  t(text: string, params: TranslationParams = {}): string {
    const translated = this.language() === 'de' ? (german[text] ?? text) : text;
    return translated.replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match));
  }

  private storedLanguage(): AppLanguage {
    const stored = localStorage.getItem(STORAGE_KEY) ?? navigator.language.slice(0, 2);
    return stored === 'de' ? 'de' : 'en';
  }
}
