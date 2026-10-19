/**
 * Financial calculators. All inputs/outputs in MAJOR units (floats) because these are
 * hypothetical projections, not ledger records. Results are rounded for display.
 */
export type ContributionFrequency = 'monthly' | 'weekly' | 'yearly';
export type Compounding = 'monthly' | 'annually' | 'daily';

export interface CompoundInput {
  initial: number;
  contribution: number;
  contributionFrequency: ContributionFrequency;
  annualReturnPct: number;
  years: number;
  compounding: Compounding;
  inflationPct?: number;
  feePct?: number; // annual fee drag
}
export interface CompoundPoint { year: number; balance: number; contributed: number; real: number }
export interface CompoundResult {
  totalContributed: number;
  endingBalance: number;
  growth: number;
  inflationAdjusted: number;
  series: CompoundPoint[];
}

const PER_YEAR: Record<ContributionFrequency, number> = { monthly: 12, weekly: 52, yearly: 1 };
const COMPOUND_PER_YEAR: Record<Compounding, number> = { monthly: 12, annually: 1, daily: 365 };

export function compoundGrowth(i: CompoundInput): CompoundResult {
  const netRate = Math.max(-0.99, (i.annualReturnPct - (i.feePct ?? 0)) / 100);
  const m = COMPOUND_PER_YEAR[i.compounding];
  const periodicRate = netRate / m;
  const contribPerYear = PER_YEAR[i.contributionFrequency];
  const steps = Math.max(1, Math.round(i.years * m));
  const contribEvery = m / contribPerYear; // compounding steps per contribution (may be fractional)
  let balance = i.initial;
  let contributed = i.initial;
  const series: CompoundPoint[] = [{ year: 0, balance, contributed, real: balance }];
  let contribAccumulator = 0;
  for (let s = 1; s <= steps; s++) {
    balance *= 1 + periodicRate;
    contribAccumulator += 1;
    while (contribAccumulator >= contribEvery - 1e-9) {
      balance += i.contribution;
      contributed += i.contribution;
      contribAccumulator -= contribEvery;
    }
    if (s % m === 0 || s === steps) {
      const year = s / m;
      const real = (i.inflationPct ?? 0) > 0 ? balance / Math.pow(1 + (i.inflationPct ?? 0) / 100, year) : balance;
      series.push({ year: Math.round(year * 100) / 100, balance, contributed, real });
    }
  }
  const last = series[series.length - 1]!;
  return { totalContributed: contributed, endingBalance: balance, growth: balance - contributed, inflationAdjusted: last.real, series };
}

export interface SavingsGoalInput { target: number; current: number; months: number; annualReturnPct?: number }
/** Required periodic (monthly) contribution to reach a target. Uses future-value-of-annuity when a return is assumed. */
export function savingsGoalContribution(i: SavingsGoalInput): { monthly: number; totalContributed: number; interestEarned: number } {
  const n = Math.max(1, Math.round(i.months));
  const r = (i.annualReturnPct ?? 0) / 100 / 12;
  const remaining = Math.max(0, i.target - i.current * Math.pow(1 + r, n));
  let monthly: number;
  if (r === 0) monthly = remaining / n;
  else monthly = (remaining * r) / (Math.pow(1 + r, n) - 1);
  monthly = Math.max(0, monthly);
  const totalContributed = monthly * n;
  return { monthly, totalContributed, interestEarned: Math.max(0, i.target - i.current - totalContributed) };
}

export function emergencyFund(essentialMonthly: number, months: number, current = 0, monthlyContribution = 0) {
  const target = essentialMonthly * months;
  const gap = Math.max(0, target - current);
  const monthsToReach = monthlyContribution > 0 ? Math.ceil(gap / monthlyContribution) : null;
  return { target, gap, monthsToReach, coverageMonths: essentialMonthly > 0 ? current / essentialMonthly : 0 };
}

export interface FIInput {
  annualSpending: number;
  currentInvested: number;
  monthlyContribution: number;
  annualReturnPct: number;
  withdrawalRatePct: number; // e.g. 4 → target = spending / 0.04
  inflationPct?: number;
}
export function financialIndependence(i: FIInput) {
  const wr = Math.max(0.5, i.withdrawalRatePct) / 100;
  const target = i.annualSpending / wr;
  const realReturn = (1 + i.annualReturnPct / 100) / (1 + (i.inflationPct ?? 0) / 100) - 1;
  const r = realReturn / 12;
  let balance = i.currentInvested;
  let months = 0;
  const series: { year: number; balance: number }[] = [{ year: 0, balance }];
  if (balance >= target) return { target, years: 0, months: 0, series, reachable: true };
  while (balance < target && months < 12 * 80) {
    balance = balance * (1 + r) + i.monthlyContribution;
    months++;
    if (months % 12 === 0) series.push({ year: months / 12, balance });
  }
  const reachable = balance >= target;
  if (reachable && months % 12 !== 0) series.push({ year: Math.round((months / 12) * 10) / 10, balance });
  return { target, years: months / 12, months, series, reachable };
}

export function inflationImpact(amount: number, inflationPct: number, years: number) {
  const factor = Math.pow(1 + inflationPct / 100, years);
  const series = Array.from({ length: Math.floor(years) + 1 }, (_, y) => ({ year: y, purchasingPower: amount / Math.pow(1 + inflationPct / 100, y), costOfSame: amount * Math.pow(1 + inflationPct / 100, y) }));
  return { futureCost: amount * factor, purchasingPower: amount / factor, series };
}

export interface ROIInput { invested: number; currentValue: number; fees: number; income: number; years?: number }
export function investmentROI(i: ROIInput) {
  const net = i.currentValue + i.income - i.invested - i.fees;
  const roi = i.invested > 0 ? net / i.invested : 0;
  const annualized = i.years && i.years > 0 && i.invested > 0 && i.currentValue + i.income > 0 ? Math.pow((i.currentValue + i.income - i.fees) / i.invested, 1 / i.years) - 1 : null;
  return { netGain: net, roi, annualized, totalCost: i.invested + i.fees };
}
