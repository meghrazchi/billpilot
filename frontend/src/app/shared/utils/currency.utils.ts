export function formatCurrency(value: number, currency: string, maximumFractionDigits = 0): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits
    }).format(value);
  } catch {
    return `${currency} ${Math.round(value)}`;
  }
}

export function formatCurrencyCompact(value: number, currency: string, threshold = 100): string {
  const abs = Math.abs(value);
  const fractionDigits = abs < threshold ? 2 : 0;
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: fractionDigits
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(fractionDigits)}`;
  }
}
