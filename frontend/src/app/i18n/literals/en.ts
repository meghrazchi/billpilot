import { deLiteralTranslations } from './de';

export const enLiteralTranslations: Record<string, string> = Object.fromEntries(
  Object.keys(deLiteralTranslations).map((key) => [key, key])
);
