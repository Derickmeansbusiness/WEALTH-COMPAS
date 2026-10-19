import type { Investment, InvestmentValuation, Transaction, ID } from '@/db/types';
import type { Minor } from '@/lib/money';
import { daysBetween, fromISODate } from '@/lib/dates';

export interface Position {
  investmentId: ID;
  /** Cost basis of units still held (average cost method), including purchase fees. */
  costBasisMinor: Minor;
  /** Total capital contributed over the life of the investment (all buys incl. fees). */
  contributedMinor: Minor;
  /** Net proceeds from sales (after fees). */
  proceedsMinor: Minor;
  realizedGainMinor: Minor;
  incomeMinor: Minor; // dividends / interest received
  feesMinor: Minor;
  quantity: number;
  currentValueMinor: Minor;
  valuationSource: 'manual' | 'cost_basis';
  valuationDate: string | null;
  unrealizedGainMinor: Minor;
  totalReturnMinor: Minor; // unrealized + realized + income
  simpleReturn: number | null; // totalReturn / contributed
  annualizedReturn: number | null; // money-weighted (XIRR) when computable
  firstDate: string | null;
}

export function computePosition(inv: Investment, transactions: Transaction[], valuations: InvestmentValuation[], asOf?: string): Position {
  const txs = transactions
    .filter((t) => t.investmentId === inv.id && !t.deletedAt && t.status === 'cleared' && (!asOf || t.date <= asOf))
    .sort((a, b) => a.date.localeCompare(b.date));
  let qty = 0;
  let cost = 0; // cost basis of held units
  let contributed = 0;
  let proceeds = 0;
  let realized = 0;
  let income = 0;
  let fees = 0;
  let first: string | null = null;
  for (const t of txs) {
    first ??= t.date;
    const fee = t.feeMinor ?? 0;
    fees += fee;
    if (t.type === 'investment_buy') {
      const q = t.quantity ?? 1;
      qty += q;
      cost += t.amountMinor + fee;
      contributed += t.amountMinor + fee;
    } else if (t.type === 'investment_sell') {
      const q = Math.min(t.quantity ?? qty, qty);
      const avg = qty > 0 ? cost / qty : 0;
      const basisSold = Math.round(avg * q);
      const net = t.amountMinor - fee;
      proceeds += net;
      realized += net - basisSold;
      cost -= basisSold;
      qty -= q;
      if (qty <= 1e-9) { qty = 0; cost = 0; }
    } else if (t.type === 'investment_income') {
      income += t.amountMinor;
    }
  }
  const vals = valuations
    .filter((v) => v.investmentId === inv.id && !v.deletedAt && (!asOf || v.date <= asOf))
    .sort((a, b) => a.date.localeCompare(b.date));
  const latest = vals[vals.length - 1];
  const currentValue = qty > 0 || cost > 0 ? (latest ? latest.valueMinor : cost) : (latest && latest.valueMinor > 0 && txs.length === 0 ? latest.valueMinor : 0);
  const unrealized = currentValue - cost;
  const totalReturn = unrealized + realized + income;

  // Money-weighted annualised return (XIRR): outflows = buys (negative), inflows = sells + income, terminal = current value.
  let annualized: number | null = null;
  const flows: { date: Date; amount: number }[] = [];
  for (const t of txs) {
    const fee = t.feeMinor ?? 0;
    if (t.type === 'investment_buy') flows.push({ date: fromISODate(t.date), amount: -(t.amountMinor + fee) });
    else if (t.type === 'investment_sell') flows.push({ date: fromISODate(t.date), amount: t.amountMinor - fee });
    else if (t.type === 'investment_income') flows.push({ date: fromISODate(t.date), amount: t.amountMinor });
  }
  const endDate = asOf ? fromISODate(asOf) : latest ? fromISODate(latest.date) : new Date();
  if (flows.length > 0 && currentValue > 0) flows.push({ date: endDate, amount: currentValue });
  if (flows.length >= 2 && first && daysBetween(endDate, fromISODate(first)) >= 30) annualized = xirr(flows);

  return {
    investmentId: inv.id,
    costBasisMinor: Math.round(cost),
    contributedMinor: contributed,
    proceedsMinor: proceeds,
    realizedGainMinor: Math.round(realized),
    incomeMinor: income,
    feesMinor: fees,
    quantity: qty,
    currentValueMinor: Math.round(currentValue),
    valuationSource: latest ? 'manual' : 'cost_basis',
    valuationDate: latest?.date ?? null,
    unrealizedGainMinor: Math.round(unrealized),
    totalReturnMinor: Math.round(totalReturn),
    simpleReturn: contributed > 0 ? totalReturn / contributed : null,
    annualizedReturn: annualized,
    firstDate: first,
  };
}

/** Internal rate of return for dated cash flows (annualised). Returns null when it does not converge. */
export function xirr(flows: { date: Date; amount: number }[]): number | null {
  if (flows.length < 2) return null;
  const hasPos = flows.some((f) => f.amount > 0), hasNeg = flows.some((f) => f.amount < 0);
  if (!hasPos || !hasNeg) return null;
  const t0 = flows[0]!.date.getTime();
  const years = flows.map((f) => (f.date.getTime() - t0) / (365.25 * 86400000));
  const npv = (r: number) => flows.reduce((s, f, i) => s + f.amount / Math.pow(1 + r, years[i]!), 0);
  const dnpv = (r: number) => flows.reduce((s, f, i) => s - (years[i]! * f.amount) / Math.pow(1 + r, years[i]! + 1), 0);
  let r = 0.1;
  for (let i = 0; i < 100; i++) {
    const f = npv(r), d = dnpv(r);
    if (!Number.isFinite(f) || !Number.isFinite(d) || d === 0) break;
    const next = r - f / d;
    if (next <= -0.9999) { r = (r - 0.9999) / 2; continue; }
    if (Math.abs(next - r) < 1e-8) return next;
    r = next;
  }
  // bisection fallback
  let lo = -0.9999, hi = 10;
  let flo = npv(lo), fhi = npv(hi);
  if (!Number.isFinite(flo) || !Number.isFinite(fhi) || flo * fhi > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fm = npv(mid);
    if (Math.abs(fm) < 1e-6) return mid;
    if (flo * fm < 0) { hi = mid; fhi = fm; } else { lo = mid; flo = fm; }
  }
  return (lo + hi) / 2;
}

export interface PortfolioSummary {
  currentValueMinor: Minor;
  costBasisMinor: Minor;
  contributedMinor: Minor;
  unrealizedMinor: Minor;
  realizedMinor: Minor;
  incomeMinor: Minor;
  totalReturnMinor: Minor;
  allocation: { category: Investment['category']; valueMinor: Minor; share: number }[];
  positions: (Position & { investment: Investment })[];
  unconvertedCurrencies: string[];
}
