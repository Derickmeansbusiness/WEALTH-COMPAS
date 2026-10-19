import type { CurrencyRate, Investment, InvestmentValuation, Transaction } from '@/db/types';
import { computePosition } from '@/domain/investments';
import { convertWithRates } from '@/domain/fx';
import { lastNMonths } from '@/lib/dates';
import { endOfMonth, toISODate } from '@/lib/dates';
import type { Minor } from '@/lib/money';

export interface GrowthPoint { label: string; contributed: Minor; value: Minor }

/** Monthly series of cumulative contributed capital vs portfolio value (reporting currency). Unconverted currencies are listed, not guessed. */
export function growthSeries(investments: Investment[], transactions: Transaction[], valuations: InvestmentValuation[], reporting: string, rates: CurrencyRate[], months = 12): { points: GrowthPoint[]; unconverted: string[] } {
  const unconverted = new Set<string>();
  const points: GrowthPoint[] = [];
  for (const m of lastNMonths(months)) {
    const [y, mo] = m.split('-').map(Number);
    const asOf = toISODate(endOfMonth(new Date(y!, (mo ?? 1) - 1, 1)));
    let contributed = 0;
    let value = 0;
    for (const inv of investments) {
      if (inv.archived) continue;
      const p = computePosition(inv, transactions, valuations, asOf);
      const c = convertWithRates(p.contributedMinor, inv.currency, reporting, rates);
      const v = convertWithRates(p.currentValueMinor, inv.currency, reporting, rates);
      if (!c.converted || !v.converted) { unconverted.add(inv.currency); continue; }
      contributed += c.minor;
      value += v.minor;
    }
    points.push({ label: m, contributed, value });
  }
  return { points, unconverted: [...unconverted] };
}

export function pct(v: number | null | undefined, digits = 1): string {
  if (v == null || !Number.isFinite(v)) return '—';
  return `${v >= 0 ? '+' : ''}${(v * 100).toFixed(digits)}%`;
}
