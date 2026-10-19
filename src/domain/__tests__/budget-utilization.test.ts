import { describe, it, expect } from 'vitest';
import { computeUtilization, validateAllocations, suggestAllocations, budgetPeriodRange, previousPeriodRange, groupTotals } from '@/domain/budgets';
import type { Budget, Category, Transaction } from '@/db/types';

const base = { createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', syncStatus: 'local' as const };
const cat = (id: string, essential: boolean, key = id): Category => ({ id, key, name: id, kind: 'expense', icon: 'Home', color: '#000', essential, custom: false, sortOrder: 0, archived: false, ...base });
const categories = [cat('housing', true), cat('food', true), cat('fun', false, 'entertainment'), cat('debt_interest', true)];
const tx = (p: Partial<Transaction> & Pick<Transaction, 'amountMinor' | 'date'>): Transaction => ({ id: Math.random().toString(36), type: 'expense', currency: 'AED', accountId: 'a', categoryId: 'food', tags: [], attachmentIds: [], status: 'cleared', ...base, ...p });
const budget: Budget = { id: 'b', name: 'Test', method: 'custom', period: 'monthly', currency: 'AED', incomeBasisMinor: 500000, allocations: [{ categoryId: 'housing', amountMinor: 200000, rollover: false }, { categoryId: 'food', amountMinor: 100000, rollover: true }], active: true, startDate: '2026-01-01', alertThreshold: 0.8, ...base };

describe('budget utilization', () => {
  it('computes spent, remaining, status and unbudgeted spending for the period', () => {
    const txs = [tx({ amountMinor: 200001, date: '2026-03-01', categoryId: 'housing' }), tx({ amountMinor: 85000, date: '2026-03-10', categoryId: 'food' }), tx({ amountMinor: 5000, date: '2026-03-12', categoryId: 'fun' }), tx({ amountMinor: 9999, date: '2026-02-28', categoryId: 'fun' })];
    const noRoll = { ...budget, allocations: budget.allocations.map((a) => ({ ...a, rollover: false })) };
    const u = computeUtilization(noRoll, txs, new Date(2026, 2, 15), 'debt_interest');
    expect(u.period).toEqual({ start: '2026-03-01', end: '2026-03-31' });
    const housing = u.categories.find((c) => c.categoryId === 'housing')!;
    expect(housing.spentMinor).toBe(200001);
    expect(housing.status).toBe('over');
    const food = u.categories.find((c) => c.categoryId === 'food')!;
    expect(food.status).toBe('warning');
    expect(u.unbudgetedSpendingMinor).toBe(5000);
    expect(u.totalSpentMinor).toBe(285001);
    expect(u.daysTotal).toBe(31);
    expect(u.daysElapsed).toBe(15);
    expect(u.projectedPeriodSpendingMinor).toBe(290001); // single-day lump sums are not extrapolated
  });
  it('rolls over unspent and overspent amounts only for rollover categories', () => {
    const txs = [tx({ amountMinor: 60000, date: '2026-02-05', categoryId: 'food' }), tx({ amountMinor: 250000, date: '2026-02-01', categoryId: 'housing' })];
    const u = computeUtilization(budget, txs, new Date(2026, 2, 15), 'debt_interest');
    expect(u.categories.find((c) => c.categoryId === 'food')!.rolloverMinor).toBe(40000 + 100000 /* Jan untouched */);
    expect(u.categories.find((c) => c.categoryId === 'housing')!.rolloverMinor).toBe(0);
  });
  it('routes debt interest to the debt-interest category and ignores transfers and expected items', () => {
    const txs = [tx({ type: 'debt_payment', amountMinor: 42000, principalMinor: 35000, interestMinor: 7000, feeMinor: 0, date: '2026-03-05', categoryId: null }), tx({ type: 'transfer', amountMinor: 100000, date: '2026-03-06', toAccountId: 'b', categoryId: null }), tx({ amountMinor: 50000, date: '2026-03-07', status: 'expected' })];
    const b2 = { ...budget, allocations: [...budget.allocations, { categoryId: 'debt_interest', amountMinor: 10000, rollover: false }] };
    const u = computeUtilization(b2, txs, new Date(2026, 2, 15), 'debt_interest');
    expect(u.categories.find((c) => c.categoryId === 'debt_interest')!.spentMinor).toBe(7000);
    expect(u.totalSpentMinor).toBe(7000);
    expect(u.unbudgetedSpendingMinor).toBe(0);
  });
  it('validates balancing requirements per method', () => {
    const allocs = [{ categoryId: 'a', amountMinor: 300000, rollover: false }, { categoryId: 'b', amountMinor: 200000, rollover: false }];
    expect(validateAllocations('zero_based', 500000, allocs).ok).toBe(true);
    expect(validateAllocations('zero_based', 500001, allocs).ok).toBe(false);
    expect(validateAllocations('envelope', 400000, allocs).ok).toBe(false);
    expect(validateAllocations('custom', 400000, allocs).ok).toBe(false);
    expect(validateAllocations('custom', 600000, allocs).ok).toBe(true);
    expect(validateAllocations('custom', 600000, [{ categoryId: 'a', amountMinor: -1, rollover: false }]).ok).toBe(false);
  });
  it('suggests allocations that respect the percentages and preserve totals', () => {
    const s = suggestAllocations(500000, categories, { needs: 60, wants: 20, savings: 20 });
    const g = groupTotals(s);
    expect(g.needs).toBe(300000);
    expect(g.wants).toBe(100000);
    expect(s.some((a) => a.categoryId === 'debt_interest')).toBe(false);
  });
  it('handles weekly and payday periods', () => {
    expect(budgetPeriodRange({ period: 'weekly', paydayDay: null }, new Date(2026, 2, 18))).toEqual({ start: '2026-03-16', end: '2026-03-22' });
    expect(budgetPeriodRange({ period: 'payday', paydayDay: 25 }, new Date(2026, 2, 10))).toEqual({ start: '2026-02-25', end: '2026-03-24' });
    expect(previousPeriodRange({ period: 'payday', paydayDay: 25 }, { start: '2026-02-25' })).toEqual({ start: '2026-01-25', end: '2026-02-24' });
  });
});
