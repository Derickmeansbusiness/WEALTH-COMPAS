import { describe, it, expect } from 'vitest';
import { simulatePayoff, liabilityBalance, monthlyMinimum } from '@/domain/debts';
import type { Liability, Transaction } from '@/db/types';

const base = { createdAt: 'x', updatedAt: 'x', syncStatus: 'local' as const };
const loan: Liability = { id: 'L1', name: 'Loan', type: 'personal_loan', creditor: 'Bank', currency: 'AED', openingBalanceMinor: 900000, openingDate: '2026-01-01', interestRateAnnual: 9.5, minimumPaymentMinor: 42000, frequency: 'monthly', ...base };

describe('debts', () => {
  it('reduces liability balance only by principal, never interest', () => {
    const txs: Transaction[] = [
      { id: 't1', type: 'debt_payment', amountMinor: 42000, currency: 'AED', accountId: 'A', liabilityId: 'L1', principalMinor: 35000, interestMinor: 7000, feeMinor: 0, date: '2026-02-05', tags: [], attachmentIds: [], status: 'cleared', ...base },
      { id: 't2', type: 'debt_payment', amountMinor: 42000, currency: 'AED', accountId: 'A', liabilityId: 'L1', principalMinor: 35500, interestMinor: 6500, feeMinor: 0, date: '2026-03-05', tags: [], attachmentIds: [], status: 'expected', ...base },
    ];
    expect(liabilityBalance(loan, txs)).toBe(865000); // expected payment ignored
    expect(monthlyMinimum({ ...loan, frequency: 'weekly', minimumPaymentMinor: 10000 })).toBe(43333);
  });
  it('avalanche pays less interest than snowball and both finish', () => {
    const debts = [
      { id: 'a', name: 'Card', balanceMinor: 500000, annualRate: 30, minimumMonthlyMinor: 25000 },
      { id: 'b', name: 'Family', balanceMinor: 150000, annualRate: 0, minimumMonthlyMinor: 25000 },
    ];
    const snow = simulatePayoff(debts, 'snowball', 20000);
    const aval = simulatePayoff(debts, 'avalanche', 20000);
    expect(snow.feasible && aval.feasible).toBe(true);
    expect(aval.totalInterestMinor).toBeLessThanOrEqual(snow.totalInterestMinor);
    // Extra money goes to the smallest balance under snowball and to the highest rate under avalanche.
    expect(snow.schedule[0]!.balances['b']).toBeLessThan(aval.schedule[0]!.balances['b']!);
    expect(aval.schedule[0]!.balances['a']).toBeLessThan(snow.schedule[0]!.balances['a']!);
    expect(Object.values(aval.schedule[aval.schedule.length - 1]!.balances).every((b) => b === 0)).toBe(true);
  });
  it('flags plans whose payments do not cover interest', () => {
    const r = simulatePayoff([{ id: 'a', name: 'Card', balanceMinor: 1000000, annualRate: 36, minimumMonthlyMinor: 20000 }], 'avalanche', 0);
    expect(r.feasible).toBe(false);
  });
});
