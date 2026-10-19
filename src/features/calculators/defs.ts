import { compoundGrowth, savingsGoalContribution, emergencyFund, financialIndependence, inflationImpact, investmentROI, type ContributionFrequency, type Compounding } from '@/domain/calculators';
import { simulatePayoff, type DebtInput } from '@/domain/debts';
import { formatMoney, fromMajor } from '@/lib/money';

export type Inputs = Record<string, number | string | boolean>;
export type CalcId = 'compound' | 'savings' | 'emergency' | 'debt' | 'fi' | 'inflation' | 'roi';
export interface SummaryRow { label: string; value: string }
export interface CalcDef { id: CalcId; title: string; short: string; blurb: string; summary: (inputs: Inputs, currency: string) => SummaryRow[] }

export const money = (v: number, currency: string) => formatMoney(fromMajor(Number.isFinite(v) ? v : 0, currency), currency, { maximumFractionDigits: 0 });
const num = (i: Inputs, k: string, d = 0) => (typeof i[k] === 'number' ? (i[k] as number) : Number(i[k] ?? d) || d);
const str = <T extends string>(i: Inputs, k: string, d: T): T => (typeof i[k] === 'string' ? (i[k] as T) : d);

export function runCompound(i: Inputs) {
  return compoundGrowth({ initial: num(i, 'initial'), contribution: num(i, 'contribution'), contributionFrequency: str<ContributionFrequency>(i, 'contributionFrequency', 'monthly'), annualReturnPct: num(i, 'annualReturnPct'), years: Math.max(1, num(i, 'years', 10)), compounding: str<Compounding>(i, 'compounding', 'monthly'), inflationPct: num(i, 'inflationPct'), feePct: num(i, 'feePct') });
}
export function runSavings(i: Inputs) {
  return savingsGoalContribution({ target: num(i, 'target'), current: num(i, 'current'), months: Math.max(1, num(i, 'months', 12)), annualReturnPct: num(i, 'annualReturnPct') });
}
export function runEmergency(i: Inputs) {
  return emergencyFund(num(i, 'essentialMonthly'), num(i, 'months', 3), num(i, 'current'), num(i, 'monthlyContribution'));
}
export function parseDebts(i: Inputs): DebtInput[] {
  try {
    const arr = JSON.parse(String(i.debtsJson ?? '[]')) as unknown;
    if (!Array.isArray(arr)) return [];
    return arr.map((d, idx) => { const o = d as Partial<DebtInput> & { balance?: number; minimum?: number }; return { id: String(o.id ?? idx), name: String(o.name ?? `Debt ${idx + 1}`), balanceMinor: Math.round(Number(o.balanceMinor ?? 0)), annualRate: Number(o.annualRate ?? 0), minimumMonthlyMinor: Math.round(Number(o.minimumMonthlyMinor ?? 0)) }; });
  } catch { return []; }
}
export function runDebt(i: Inputs, currency = 'AED') {
  const debts = parseDebts(i);
  const extra = fromMajor(num(i, 'extra'), currency);
  return { snowball: simulatePayoff(debts, 'snowball', extra), avalanche: simulatePayoff(debts, 'avalanche', extra), minimumOnly: simulatePayoff(debts, 'avalanche', 0), debts };
}
export function runFI(i: Inputs) {
  return financialIndependence({ annualSpending: num(i, 'annualSpending'), currentInvested: num(i, 'currentInvested'), monthlyContribution: num(i, 'monthlyContribution'), annualReturnPct: num(i, 'annualReturnPct', 6), withdrawalRatePct: num(i, 'withdrawalRatePct', 4), inflationPct: num(i, 'inflationPct') });
}
export function runInflation(i: Inputs) {
  return inflationImpact(num(i, 'amount'), num(i, 'inflationPct', 3), Math.max(1, num(i, 'years', 10)));
}
export function runROI(i: Inputs) {
  return investmentROI({ invested: num(i, 'invested'), currentValue: num(i, 'currentValue'), fees: num(i, 'fees'), income: num(i, 'income'), years: num(i, 'years') || undefined });
}

export const CALCS: CalcDef[] = [
  { id: 'compound', title: 'Compound Growth', short: 'Growth', blurb: 'What regular contributions could become over time at an assumed return.',
    summary: (i, c) => { const r = runCompound(i); return [{ label: 'Years', value: String(num(i, 'years', 10)) }, { label: 'Assumed return', value: `${num(i, 'annualReturnPct')}%` }, { label: 'Contributed', value: money(r.totalContributed, c) }, { label: 'Projected balance', value: money(r.endingBalance, c) }, { label: 'Growth', value: money(r.growth, c) }, { label: 'Inflation-adjusted', value: money(r.inflationAdjusted, c) }]; } },
  { id: 'savings', title: 'Savings Goal Planner', short: 'Goal', blurb: 'How much to put aside each month to reach a target by a date.',
    summary: (i, c) => { const r = runSavings(i); return [{ label: 'Target', value: money(num(i, 'target'), c) }, { label: 'Months', value: String(num(i, 'months', 12)) }, { label: 'Monthly needed', value: money(r.monthly, c) }, { label: 'Total contributed', value: money(r.totalContributed, c) }, { label: 'Interest earned', value: money(r.interestEarned, c) }]; } },
  { id: 'emergency', title: 'Emergency Fund Planner', short: 'Emergency', blurb: 'A cash cushion sized from your essential monthly costs.',
    summary: (i, c) => { const r = runEmergency(i); return [{ label: 'Months of cover', value: String(num(i, 'months', 3)) }, { label: 'Target', value: money(r.target, c) }, { label: 'Gap', value: money(r.gap, c) }, { label: 'Months to reach', value: r.monthsToReach == null ? '—' : String(r.monthsToReach) }, { label: 'Current cover', value: `${r.coverageMonths.toFixed(1)} months` }]; } },
  { id: 'debt', title: 'Debt Payoff', short: 'Debt', blurb: 'Compare snowball and avalanche plans and see what extra payments save.',
    summary: (i, c) => { const r = runDebt(i, c); const m = (x: number) => formatMoney(x, c, { maximumFractionDigits: 0 }); return [{ label: 'Extra / month', value: money(num(i, 'extra'), c) }, { label: 'Snowball months', value: r.snowball.feasible ? String(r.snowball.months) : 'n/a' }, { label: 'Snowball interest', value: m(r.snowball.totalInterestMinor) }, { label: 'Avalanche months', value: r.avalanche.feasible ? String(r.avalanche.months) : 'n/a' }, { label: 'Avalanche interest', value: m(r.avalanche.totalInterestMinor) }]; } },
  { id: 'fi', title: 'Financial Independence', short: 'Independence', blurb: 'Estimate the wealth that could fund your spending, and how long it may take.',
    summary: (i, c) => { const r = runFI(i); return [{ label: 'Annual spending', value: money(num(i, 'annualSpending'), c) }, { label: 'Withdrawal rate', value: `${num(i, 'withdrawalRatePct', 4)}%` }, { label: 'Target wealth', value: money(r.target, c) }, { label: 'Years to reach', value: r.reachable ? r.years.toFixed(1) : 'Not within 80 years' }]; } },
  { id: 'inflation', title: 'Inflation', short: 'Inflation', blurb: 'What today\'s money buys in the future, and what today\'s prices become.',
    summary: (i, c) => { const r = runInflation(i); return [{ label: 'Amount today', value: money(num(i, 'amount'), c) }, { label: 'Inflation', value: `${num(i, 'inflationPct', 3)}% for ${num(i, 'years', 10)} yrs` }, { label: 'Future cost of the same', value: money(r.futureCost, c) }, { label: 'Purchasing power', value: money(r.purchasingPower, c) }]; } },
  { id: 'roi', title: 'Investment ROI', short: 'ROI', blurb: 'Net gain and return after fees, with an annualised view.',
    summary: (i, c) => { const r = runROI(i); return [{ label: 'Invested', value: money(num(i, 'invested'), c) }, { label: 'Total cost incl. fees', value: money(r.totalCost, c) }, { label: 'Net gain', value: money(r.netGain, c) }, { label: 'ROI', value: `${(r.roi * 100).toFixed(1)}%` }, { label: 'Annualised', value: r.annualized == null ? '—' : `${(r.annualized * 100).toFixed(1)}%` }]; } },
];
export const calcById = (id: CalcId) => CALCS.find((c) => c.id === id)!;
