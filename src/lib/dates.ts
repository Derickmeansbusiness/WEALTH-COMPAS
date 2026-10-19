import { addDays, addMonths, addWeeks, addYears, endOfMonth, format, parseISO, startOfMonth, differenceInCalendarDays, differenceInCalendarMonths, isAfter, isBefore, isSameDay, startOfWeek, endOfWeek, subMonths } from 'date-fns';

export type ISODate = string; // YYYY-MM-DD

export function toISODate(d: Date): ISODate {
  return format(d, 'yyyy-MM-dd');
}
export function today(): ISODate {
  return toISODate(new Date());
}
export function nowISO(): string {
  return new Date().toISOString();
}
export function fromISODate(s: ISODate): Date {
  return parseISO(s);
}
export function monthKey(s: ISODate): string {
  return s.slice(0, 7);
}
export function monthRange(d: Date): { start: ISODate; end: ISODate } {
  return { start: toISODate(startOfMonth(d)), end: toISODate(endOfMonth(d)) };
}
export function weekRange(d: Date): { start: ISODate; end: ISODate } {
  return { start: toISODate(startOfWeek(d, { weekStartsOn: 1 })), end: toISODate(endOfWeek(d, { weekStartsOn: 1 })) };
}
/** Payday-based period: from the most recent payday (day-of-month) up to the day before the next one. */
export function paydayRange(d: Date, paydayDay: number): { start: ISODate; end: ISODate } {
  const day = Math.min(Math.max(1, paydayDay), 28);
  let start = new Date(d.getFullYear(), d.getMonth(), day);
  if (isAfter(start, d)) start = addMonths(start, -1);
  const end = addDays(addMonths(start, 1), -1);
  return { start: toISODate(start), end: toISODate(end) };
}
export function inRange(date: ISODate, start: ISODate, end: ISODate): boolean {
  return date >= start && date <= end;
}
export function previousMonthRange(d: Date) {
  return monthRange(subMonths(d, 1));
}
export function lastNMonths(n: number, from = new Date()): string[] {
  const keys: string[] = [];
  for (let i = n - 1; i >= 0; i--) keys.push(format(subMonths(from, i), 'yyyy-MM'));
  return keys;
}
export function addPeriod(date: Date, frequency: 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly', interval = 1): Date {
  switch (frequency) {
    case 'daily': return addDays(date, interval);
    case 'weekly': return addWeeks(date, interval);
    case 'biweekly': return addWeeks(date, 2 * interval);
    case 'monthly': return addMonths(date, interval);
    case 'quarterly': return addMonths(date, 3 * interval);
    case 'yearly': return addYears(date, interval);
  }
}
export const daysBetween = differenceInCalendarDays;
export const monthsBetween = differenceInCalendarMonths;
export { isAfter, isBefore, isSameDay, format, addDays, addMonths, startOfMonth, endOfMonth };

export function formatDate(iso: ISODate | string, locale = 'en', opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
  try {
    const d = iso.length === 10 ? parseISO(iso) : new Date(iso);
    return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', opts).format(d);
  } catch {
    return iso;
  }
}
export function formatMonth(key: string, locale = 'en'): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y!, (m ?? 1) - 1, 1);
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { month: 'short', year: 'numeric' }).format(d);
}
