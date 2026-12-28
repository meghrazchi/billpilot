import { inject, Injectable, Pipe, PipeTransform } from '@angular/core';
import { I18nService } from '../i18n/i18n.service';
import { parseDate } from './utils/date.utils';

export type DateStyle = 'day' | 'date' | 'month' | 'monthYear' | 'dateTime';

const dateStyles: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  day: { day: 'numeric', month: 'short' },
  date: { day: 'numeric', month: 'short', year: 'numeric' },
  month: { month: 'short' },
  monthYear: { month: 'long', year: 'numeric' },
  dateTime: { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
};

/** Formats numbers and dates in the language selected in the app. */
@Injectable({ providedIn: 'root' })
export class Formatter {
  private readonly i18n = inject(I18nService);
  private readonly numbers = new Map<string, Intl.NumberFormat>();
  private readonly dates = new Map<string, Intl.DateTimeFormat>();

  money(value: number | string | null | undefined, currency: string, whole = false): string {
    return this.number(`${currency}|${whole}`, {
      style: 'currency',
      currency,
      ...(whole ? { maximumFractionDigits: 0 } : {})
    }).format(Number(value ?? 0));
  }

  /** An amount whose currency is not known here. */
  decimal(value: number | string): string {
    return this.number('decimal', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value));
  }

  percent(value: number | string | null | undefined): string {
    return this.number('percent', { style: 'percent', maximumFractionDigits: 1 }).format(Number(value ?? 0) / 100);
  }

  date(value: string, style: DateStyle = 'date'): string {
    const key = `${this.i18n.language()}|${style}`;
    let format = this.dates.get(key);
    if (!format) {
      format = new Intl.DateTimeFormat(this.i18n.language(), dateStyles[style]);
      this.dates.set(key, format);
    }
    return format.format(parseDate(value));
  }

  private number(name: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
    const key = `${this.i18n.language()}|${name}`;
    let format = this.numbers.get(key);
    if (!format) {
      format = new Intl.NumberFormat(this.i18n.language(), options);
      this.numbers.set(key, format);
    }
    return format;
  }
}

@Pipe({ name: 'money', pure: false })
export class MoneyPipe implements PipeTransform {
  private readonly formatter = inject(Formatter);
  transform(value: number | string | null | undefined, currency: string): string {
    return this.formatter.money(value, currency);
  }
}

@Pipe({ name: 'day', pure: false })
export class DayPipe implements PipeTransform {
  private readonly formatter = inject(Formatter);
  transform(value: string, style?: DateStyle): string {
    return this.formatter.date(value, style);
  }
}

@Pipe({ name: 'percentage', pure: false })
export class PercentagePipe implements PipeTransform {
  private readonly formatter = inject(Formatter);
  transform(value: number | string | null | undefined): string {
    return this.formatter.percent(value);
  }
}
