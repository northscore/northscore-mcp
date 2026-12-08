/**
 * Calendar-date helpers. Dates are `YYYY-MM-DD` strings; arithmetic runs in UTC
 * so daylight saving never shifts a day.
 */

export const DEFAULT_TIMEZONE = 'America/Toronto';

/** The API allows a window of fewer than 366 days; `end - start <= 365`. */
export const MAX_RANGE_DAYS = 365;

/** Dates outside this span are rejected, as in the API. */
export const MIN_DATE = '2000-01-01';
export const MAX_DATE = '2100-12-31';

const MS_PER_DAY = 86_400_000;

export function isTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** The calendar day of `now` in `timeZone`. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function daysBetween(start: string, end: string): number {
  return Math.round((Date.parse(end) - Date.parse(start)) / MS_PER_DAY);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Error message when `end` is before `start` or the span is too long, else null. */
export function dateRangeError(start: string, end: string): string | null {
  const days = daysBetween(start, end);
  if (days < 0) return 'end_date must not be before start_date';
  if (days > MAX_RANGE_DAYS)
    return `The date range must be at most ${MAX_RANGE_DAYS} days: set end_date closer to start_date`;
  return null;
}
