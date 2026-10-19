import { describe, it, expect } from 'vitest';
import { liabilityBalance, paymentsForLiability, monthlyMinimum, simulatePayoff, debtToInput } from '@/domain/debts';
import { liability, tx } from './fixtures';

describe('liabilityBalance', () => {
  const l = liability({ id: 'L', openingBalanceMinor: 100000 });
  const txs = [
    tx({ type: 'debt_payment', amountMinor: 25000, principalMinor: 20000, interestMinor: 5000, date: '2026-02-05', accountId: 'A', liabilityId: 'L' }),
    tx({ type: 'adjustment', amountMinor: 5000, date: '2026-02-10', accountId: 'A', liabilityId: 'L' }),
    tx({ type: 'debt_payment', amountMinor: 999, principalMinor: 999, interestMinor: 0, date: '2026-02-06', accountId: 'A', liabilityId: 'other' }),
    tx({ type: 'debt_payment', amountMinor: 1, principalMinor: 1, interestMinor: 0, date: '2026-02-07', accountId: 'A', liabilityId: 'L', status: 'expected' }),
  ];
  it('subtracts principal only, adds adjustments, supports asOf', () => {
    expect(liabilityBalance(l, txs)).toBe(85000);
    expect(liabilityBalance(l, txs, '2026-02-06')).toBe(80000);
    expect(liabilityBalance(l, txs, '2026-01-31')).toBe(100000);
  });
  it('never goes negative', () => {
    expect(liabilityBalance(l, [tx({ type: 'debt_payment', amountMinor: 200000, principalMinor: 200000, interestMinor: 0, date: '2026-02-05', accountId: 'A', liabilityId: 'L' })])).toBe(0);
  });
  it('paymentsForLiability sorts newest first', () => {
    const p = paymentsForLiability(l, txs);
    expect(p.map((t) => t.date)).toEqual(['2026-02-07', '2026-02-05']);
  });
});

describe('monthlyMinimum', () => {
  it('converts payment frequencies to monthly equivalents', () => {
    expect(monthlyMinimum(liability({ minimumPaymentMinor: 100, frequency: 'weekly' }))).toBe(433);
    expect(monthlyMinimum(liability({ minimumPaymentMinor: 100, frequency: 'biweekly' }))).toBe(217);
    expect(monthlyMinimum(liability({ minimumPaymentMinor: 300, frequency: 'quarterly' }))).toBe(100);
    expect(monthlyMinimum(liability({ minimumPaymentMinor: 1200, frequency: 'yearly' }))).toBe(100);
    expect(monthlyMinimum(liability({ minimumPaymentMinor: 500, frequency: 'monthly' }))).toBe(500);
  });
});

describe('simulatePayoff', () => {
  const small = { id: 'a', name: 'Small', balanceMinor: 100000, annualRate: 5, minimumMonthlyMinor: 5000 };
  const big = { id: 'b', name: 'Big', balanceMinor: 500000, annualRate: 30, minimumMonthlyMinor: 15000 };
  it('snowball pays the smallest balance first; avalanche the highest rate first', () => {
    const lowRate = { id: 'a', name: 'Low rate', balanceMinor: 300000, annualRate: 5, minimumMonthlyMinor: 3000 };
    const highRate = { id: 'b', name: 'High rate', balanceMinor: 320000, annualRate: 30, minimumMonthlyMinor: 3200 };
    const s = simulatePayoff([lowRate, highRate], 'snowball', 50000);
    const a = simulatePayoff([lowRate, highRate], 'avalanche', 50000);
    expect(s.payoffOrder[0]!.id).toBe('a');
    expect(a.payoffOrder[0]!.id).toBe('b');
    expect(s.feasible && a.feasible).toBe(true);
    // first month: the extra goes to the priority debt
    expect(s.schedule[0]!.balances['a']).toBeLessThan(a.schedule[0]!.balances['a']!);
    expect(a.schedule[0]!.balances['b']).toBeLessThan(s.schedule[0]!.balances['b']!);
  });
  it('avalanche never costs more interest than snowball', () => {
    const s = simulatePayoff([small, big], 'snowball', 10000);
    const a = simulatePayoff([small, big], 'avalanche', 10000);
    expect(a.totalInterestMinor).toBeLessThanOrEqual(s.totalInterestMinor);
    expect(a.months).toBeLessThanOrEqual(s.months);
  });
  it('extra payments shorten the timeline and reduce interest', () => {
    const base = simulatePayoff([small, big], 'avalanche', 0);
    const extra = simulatePayoff([small, big], 'avalanche', 20000);
    expect(extra.months).toBeLessThan(base.months);
    expect(extra.totalInterestMinor).toBeLessThan(base.totalInterestMinor);
    expect(extra.schedule.length).toBe(extra.months);
  });
  it('is infeasible when payments do not cover interest', () => {
    const r = simulatePayoff([{ id: 'x', name: 'X', balanceMinor: 1000000, annualRate: 120, minimumMonthlyMinor: 50000 }], 'snowball', 0);
    expect(r.feasible).toBe(false);
    expect(r.message).toMatch(/does not cover the interest/);
    expect(r.months).toBe(0);
  });
  it('zero-rate debt pays off exactly with no interest', () => {
    const r = simulatePayoff([{ id: 'z', name: 'Z', balanceMinor: 100000, annualRate: 0, minimumMonthlyMinor: 10000 }], 'snowball', 0);
    expect(r.months).toBe(10);
    expect(r.totalInterestMinor).toBe(0);
    expect(r.totalPaidMinor).toBe(100000);
    expect(r.payoffOrder).toEqual([{ id: 'z', name: 'Z', month: 10 }]);
  });
  it('empty or already-paid debts return an empty result', () => {
    const r = simulatePayoff([{ ...small, balanceMinor: 0 }], 'snowball', 0);
    expect(r.months).toBe(0);
    expect(r.schedule).toEqual([]);
  });
  it('debtToInput maps a liability', () => {
    expect(debtToInput(liability({ id: 'q', name: 'Q', interestRateAnnual: 9.5, minimumPaymentMinor: 300, frequency: 'quarterly' }), 12345)).toEqual({ id: 'q', name: 'Q', balanceMinor: 12345, annualRate: 9.5, minimumMonthlyMinor: 100 });
  });
});
