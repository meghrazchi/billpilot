import { TestBed } from '@angular/core/testing';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { german } from './de';
import { I18nService } from './i18n.service';

const root = join(process.cwd(), 'src/app');
const text = `'([^'\\n]+)'`;

/** Finds the texts that are translated: pipes, `t()` calls, notifications and lists of labels. */
function textsIn(source: string): string[] {
  const found: string[] = [];
  const collect = (pattern: RegExp, starts = /^[A-Z{“\d]/) => {
    for (const match of source.matchAll(pattern)) {
      for (const [, literal] of match[0].matchAll(new RegExp(text, 'g'))) if (starts.test(literal) && !/^[A-Z_]+$/.test(literal)) found.push(literal);
    }
  };
  collect(new RegExp(`${text}\\s*\\|\\s*t\\b`, 'g'));
  collect(/\([^()\n]*(?:\([^()\n]*\)[^()\n]*)*\)\s*\|\s*t\b/g, /^[A-Z{“\d][^A-Z_]*\s|^[A-Z][a-z…]+$/);
  collect(new RegExp(`i18n\\.t\\(\\s*${text}`, 'g'));
  collect(/notify\.show\([^;]*;/g);
  collect(new RegExp(`\\b(?:label|text|action): ${text}`, 'g'));
  collect(new RegExp(`return ${text};`, 'g'));
  collect(/notify\.run\((?:[^;]|;(?!\n))*;/g, /^[A-Z][a-z]+[ .].*|^(?:Paused|Resumed)$/);
  return found;
}

function sources(): { file: string; source: string }[] {
  return readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.(ts|html)$/.test(file) && !/\.spec\.ts$|de\.ts$/.test(file))
    .map((file) => ({ file, source: readFileSync(join(root, file), 'utf8') }));
}

describe('German translation', () => {
  it('covers every text in the app', () => {
    const missing = sources().flatMap(({ file, source }) =>
      textsIn(source).filter((literal) => !(literal in german)).map((literal) => `${file}: ${literal}`)
    );
    expect(missing).toEqual([]);
  });

  it('finds the texts it is meant to check', () => {
    const all = sources().flatMap(({ source }) => textsIn(source));
    expect(new Set(all).size).toBeGreaterThan(250);
    expect(all).toContain('Budgets copied');
    expect(all).toContain('{amount} over');
  });

  it('keeps the placeholders', () => {
    const names = (value: string) => (value.match(/\{\w+\}/g) ?? []).sort();
    for (const [english, translated] of Object.entries(german)) expect(names(translated), english).toEqual(names(english));
  });
});

describe('I18nService', () => {
  beforeEach(() => localStorage.clear());

  it('switches language, fills in values and falls back to English', () => {
    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('en');
    expect(i18n.t('{count} selected', { count: 3 })).toBe('3 selected');
    i18n.setLanguage('de');
    expect(i18n.t('{count} selected', { count: 3 })).toBe('3 ausgewählt');
    expect(i18n.t('My own category')).toBe('My own category');
  });
});
