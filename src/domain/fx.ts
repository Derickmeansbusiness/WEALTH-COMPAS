import type { CurrencyRate } from '@/db/types';
import { convertMinor, type Minor } from '@/lib/money';

export interface ConversionResult { minor: Minor; converted: boolean; rate?: number; rateDate?: string }

/**
 * Finds the most recent user-supplied rate on or before `date` (direct or inverse).
 * Never fabricates a rate: returns undefined when none is stored.
 */
export function findRate(rates: CurrencyRate[], from: string, to: string, date?: string): { rate: number; date: string } | undefined {
  if (from === to) return { rate: 1, date: date ?? '' };
  let best: { rate: number; date: string } | undefined;
  for (const r of rates) {
    if (r.deletedAt) continue;
    if (date && r.date > date) continue;
    let rate: number | undefined;
    if (r.base === from && r.quote === to) rate = r.rate;
    else if (r.base === to && r.quote === from && r.rate > 0) rate = 1 / r.rate;
    if (rate === undefined) continue;
    if (!best || r.date > best.date) best = { rate, date: r.date };
  }
  // Fall back to the earliest rate after the date if nothing precedes it (still user-supplied, clearly flagged by date).
  if (!best && date) return findRate(rates, from, to);
  return best;
}

export function convertWithRates(amount: Minor, from: string, to: string, rates: CurrencyRate[], date?: string): ConversionResult {
  if (from === to) return { minor: amount, converted: true, rate: 1 };
  const found = findRate(rates, from, to, date);
  if (!found) return { minor: 0, converted: false };
  return { minor: convertMinor(amount, from, to, found.rate), converted: true, rate: found.rate, rateDate: found.date };
}

export interface Consolidated { totalMinor: Minor; unconverted: { currency: string; minor: Minor }[] }
/** Sum amounts in mixed currencies into the reporting currency; amounts without a rate are listed separately, never silently dropped or guessed. */
export function consolidate(items: { minor: Minor; currency: string }[], reporting: string, rates: CurrencyRate[]): Consolidated {
  let total = 0;
  const unconvertedMap = new Map<string, Minor>();
  for (const it of items) {
    const r = convertWithRates(it.minor, it.currency, reporting, rates);
    if (r.converted) total += r.minor;
    else unconvertedMap.set(it.currency, (unconvertedMap.get(it.currency) ?? 0) + it.minor);
  }
  return { totalMinor: total, unconverted: [...unconvertedMap].map(([currency, minor]) => ({ currency, minor })) };
}
