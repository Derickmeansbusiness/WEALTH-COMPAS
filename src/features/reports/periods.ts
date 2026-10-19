import { addMonths, startOfMonth, endOfMonth, subMonths } from 'date-fns';
import { toISODate, formatDate, monthRange, previousMonthRange } from '@/lib/dates';

export type PeriodKey = 'this_month' | 'last_month' | 'last_3' | 'last_6' | 'last_12' | 'ytd' | 'custom';
export interface Period { key: PeriodKey; start: string; end: string; label: string; prevStart: string; prevEnd: string; months: string[] }

export const PERIOD_OPTIONS: { key: PeriodKey; label: string }[] = [
  { key: 'this_month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
  { key: 'last_3', label: 'Last 3 months' },
  { key: 'last_6', label: 'Last 6 months' },
  { key: 'last_12', label: 'Last 12 months' },
  { key: 'ytd', label: 'Year to date' },
  { key: 'custom', label: 'Custom range' },
];

function monthsBetween(start: string, end: string): string[] {
  const out: string[] = [];
  let d = startOfMonth(new Date(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, 1));
  const last = end.slice(0, 7);
  let guard = 0;
  while (toISODate(d).slice(0, 7) <= last && guard < 120) { out.push(toISODate(d).slice(0, 7)); d = addMonths(d, 1); guard++; }
  return out;
}

export function resolvePeriod(key: PeriodKey, locale: string, custom?: { start: string; end: string }, now = new Date()): Period {
  let start: string, end: string;
  switch (key) {
    case 'this_month': ({ start, end } = monthRange(now)); break;
    case 'last_month': ({ start, end } = previousMonthRange(now)); break;
    case 'last_3': start = toISODate(startOfMonth(subMonths(now, 2))); end = toISODate(endOfMonth(now)); break;
    case 'last_6': start = toISODate(startOfMonth(subMonths(now, 5))); end = toISODate(endOfMonth(now)); break;
    case 'last_12': start = toISODate(startOfMonth(subMonths(now, 11))); end = toISODate(endOfMonth(now)); break;
    case 'ytd': start = `${now.getFullYear()}-01-01`; end = toISODate(endOfMonth(now)); break;
    case 'custom': start = custom?.start || toISODate(startOfMonth(now)); end = custom?.end || toISODate(endOfMonth(now)); if (end < start) [start, end] = [end, start]; break;
  }
  const months = monthsBetween(start, end);
  // previous period of equal length (in months when aligned; else days)
  const n = months.length;
  const prevEndDate = new Date(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, Number(start.slice(8, 10)) - 1);
  const prevEnd = toISODate(prevEndDate);
  const prevStart = key === 'custom' ? toISODate(new Date(prevEndDate.getTime() - (new Date(end).getTime() - new Date(start).getTime()))) : toISODate(startOfMonth(subMonths(prevEndDate, n - 1)));
  const label = key === 'this_month' || key === 'last_month' ? formatDate(start, locale, { month: 'long', year: 'numeric' }) : `${formatDate(start, locale)} – ${formatDate(end, locale)}`;
  return { key, start, end, label, prevStart, prevEnd, months };
}
