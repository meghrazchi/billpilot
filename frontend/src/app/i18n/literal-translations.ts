import { AppLanguage } from './translations';
import { deLiteralTranslations } from './literals/de';
import { enLiteralTranslations } from './literals/en';

export const literalTranslations: Record<AppLanguage, Record<string, string>> = {
  en: enLiteralTranslations,
  de: deLiteralTranslations
};
