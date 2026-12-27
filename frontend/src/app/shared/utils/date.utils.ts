/** The calendar date in the user's time zone. `toISOString` would shift it to UTC. */
export function toIsoDate(value: Date): string {
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${month}-${day}`;
}

export function currentMonth(): string {
  return toIsoDate(new Date()).slice(0, 7);
}

/** Parses `2026-05`, `2026-05-31` or a timestamp. Plain dates are read in the user's time zone. */
export function parseDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3] ?? 1)) : new Date(value);
}
