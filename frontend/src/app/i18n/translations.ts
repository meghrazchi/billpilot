import { deTranslations } from './translations/de';
import { enTranslations } from './translations/en';

export type AppLanguage = 'en' | 'de';

export const translations: Record<AppLanguage, Record<string, string>> = {
  en: enTranslations,
  de: deTranslations
};
