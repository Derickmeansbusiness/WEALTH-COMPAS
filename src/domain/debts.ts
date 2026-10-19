import type { Liability, Transaction, ID } from '@/db/types';
import type { Minor } from '@/lib/money';

export function liabilityBalance(liability: Liability, transactions: Transaction[], asOf?: string): Minor {
  let bal = liability.openingBalanceMinor;
  for (const t of transactions) {
    if (t.deletedAt || t.status !== 'cleared' || t.liabilityId !== liability.id) continue;
    if (asOf && t.date > asOf) continue;
    if (t.type === 'debt_payment') bal -= t.principalMinor ?? 0;
    else if (t.type === 'adjustment') bal += t.amountMinor; // new borrowing (+) or correction (−)
  }
  return Math.max(0, bal);
}

export function paymentsForLiability(liability: Liability, transactions: Transaction[]): Transaction[] {
  return transactions.filter((t) => t.liabilityId === liability.id && t.type === 'debt_payment' && !t.deletedAt).sort((a, b) => b.date.localeCompare(a.date));
}

const PERIODS_PER_YEAR: Record<Liability['frequency'], number> = { weekly: 52, biweekly: 26, monthly: 12, quarterly: 4, yearly: 1 };

/** Convert a liability's minimum payment to a monthly-equivalent amount. */
export function monthlyMinimum(l: Liability): Minor {
  return Math.round((l.minimumPaymentMinor * PERIODS_PER_YEAR[l.frequency]) / 12);
}

export interface DebtInput { id: ID; name: string; balanceMinor: Minor; annualRate: number; minimumMonthlyMinor: Minor }
export interface PayoffMonth { month: number; balances: Record<ID, Minor>; interestMinor: Minor; paidMinor: Minor }
export interface PayoffResult {
  strategy: 'snowball' | 'avalanche';
  months: number;
  totalInterestMinor: Minor;
  totalPaidMinor: Minor;
  payoffOrder: { id: ID; name: string; month: number }[];
  schedule: PayoffMonth[];
  feasible: boolean;
  message?: string;
}

/**
 * Simulates repayment with a fixed monthly budget = sum of minimums + extra.
 * Each month: interest accrues (APR/12), minimums are paid, remaining budget goes to the priority debt.
 * Snowball = smallest balance first; Avalanche = highest rate first.
 */
export function simulatePayoff(debts: DebtInput[], strategy: 'snowball' | 'avalanche', extraMonthlyMinor: Minor, maxMonths = 600): PayoffResult {
  const active = debts.filter((d) => d.balanceMinor > 0).map((d) => ({ ...d, bal: d.balanceMinor }));
  const result: PayoffResult = { strategy, months: 0, totalInterestMinor: 0, totalPaidMinor: 0, payoffOrder: [], schedule: [], feasible: true };
  if (active.length === 0) return result;
  const budget = active.reduce((a, d) => a + d.minimumMonthlyMinor, 0) + Math.max(0, extraMonthlyMinor);
  // Feasibility: budget must exceed first-month interest or the balance never falls.
  const firstInterest = active.reduce((a, d) => a + Math.round((d.bal * d.annualRate) / 100 / 12), 0);
  if (budget <= firstInterest) {
    return { ...result, feasible: false, message: 'The monthly payment does not cover the interest, so the balance would never fall. Increase the payment or negotiate a lower rate.' };
  }
  const order = (list: typeof active) =>
    [...list].sort((a, b) => (strategy === 'snowball' ? a.bal - b.bal || b.annualRate - a.annualRate : b.annualRate - a.annualRate || a.bal - b.bal));
  let month = 0;
  while (active.some((d) => d.bal > 0) && month < maxMonths) {
    month++;
    let available = budget;
    let interestThisMonth = 0;
    let paidThisMonth = 0;
    for (const d of active) {
      if (d.bal <= 0) continue;
      const interest = Math.round((d.bal * d.annualRate) / 100 / 12);
      d.bal += interest;
      interestThisMonth += interest;
    }
    // minimums
    for (const d of active) {
      if (d.bal <= 0) continue;
      const pay = Math.min(d.minimumMonthlyMinor, d.bal, available);
      d.bal -= pay; available -= pay; paidThisMonth += pay;
    }
    // extra to priority debts
    for (const d of order(active)) {
      if (available <= 0) break;
      if (d.bal <= 0) continue;
      const pay = Math.min(d.bal, available);
      d.bal -= pay; available -= pay; paidThisMonth += pay;
    }
    for (const d of active) if (d.bal <= 0 && !result.payoffOrder.some((p) => p.id === d.id)) result.payoffOrder.push({ id: d.id, name: d.name, month });
    result.totalInterestMinor += interestThisMonth;
    result.totalPaidMinor += paidThisMonth;
    result.schedule.push({ month, balances: Object.fromEntries(active.map((d) => [d.id, Math.max(0, d.bal)])), interestMinor: interestThisMonth, paidMinor: paidThisMonth });
  }
  result.months = month;
  if (month >= maxMonths && active.some((d) => d.bal > 0)) { result.feasible = false; result.message = 'Repayment would take more than 50 years with this plan.'; }
  return result;
}

export function debtToInput(l: Liability, balanceMinor: Minor): DebtInput {
  return { id: l.id, name: l.name, balanceMinor, annualRate: l.interestRateAnnual, minimumMonthlyMinor: monthlyMinimum(l) };
}
