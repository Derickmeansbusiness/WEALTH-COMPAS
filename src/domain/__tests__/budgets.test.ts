import { describe, it, expect } from 'vitest';
import { budgetPeriodRange, previousPeriodRange, computeUtilization, validateAllocations, suggestAllocations, groupTotals, nextPeriodStart } from '@/domain/budgets';
import { budget, tx, category } from './fixtures';
import { percentOf } from '@/lib/money';

describe('budgetPeriodRange', () => {
  it('monthly', () => {
    expect(budgetPeriodRange({ period: 'monthly' }, new Date(2026, 2, 15))).toEqual({ start: '2026-03-01', end: '2026-03-31' });
  });
  it('weekly starts on Monday', () => {
    expect(budgetPeriodRange({ period: 'weekly' }, new Date(2026, 2, 18))).toEqual({ start: '2026-03-16', end: '2026-03-22' });
  });
  it('payday-based: before and after payday', () => {
    expect(budgetPeriodRange({ period: 'payday', paydayDay: 25 }, new Date(2026, 2, 15))).toEqual({ start: '2026-02-25', end: '2026-03-24' });
    expect(budgetPeriodRange({ period: 'payday', paydayDay: 25 }, new Date(2026, 2, 28))).toEqual({ start: '2026-03-25', end: '2026-04-24' });
    expect(budgetPeriodRange({ period: 'payday', paydayDay: 31 }, new Date(2026, 1, 10))).toEqual({ start: '2026-01-28', end: '2026-02-27' });
  });
  it('previousPeriodRange and nextPeriodStart chain correctly', () => {
    const cur = budgetPeriodRange({ period: 'monthly' }, new Date(2026, 2, 15));
    expect(previousPeriodRange({ period: 'monthly' }, cur)).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(nextPeriodStart({ period: 'monthly' }, new Date(2026, 2, 15))).toBe('2026-04-01');
  });
});

describe('computeUtilization', () => {
  const b = budget({ startDate: '2026-01-01', allocations: [{ categoryId: 'food', amountMinor: 1000, rollover: false }, { categoryId: 'transport', amountMinor: 500, rollover: false }] });
  const txs = [
    tx({ type: 'expense', amountMinor: 850, date: '2026-03-04', accountId: 'A', categoryId: 'food' }),
    tx({ type: 'expense', amountMinor: 600, date: '2026-03-05', accountId: 'A', categoryId: 'transport' }),
    tx({ type: 'expense', amountMinor: 200, date: '2026-03-06', accountId: 'A', categoryId: 'other' }),
    tx({ type: 'transfer', amountMinor: 999, date: '2026-03-06', accountId: 'A', toAccountId: 'B' }),
  ];
  it('computes statuses, totals, unbudgeted spend and projection', () => {
    const u = computeUtilization(b, txs, new Date(2026, 2, 10));
    expect(u.period).toEqual({ start: '2026-03-01', end: '2026-03-31' });
    const food = u.categories.find((c) => c.categoryId === 'food')!;
    const transport = u.categories.find((c) => c.categoryId === 'transport')!;
    expect(food.status).toBe('warning');
    expect(food.remainingMinor).toBe(150);
    expect(transport.status).toBe('over');
    expect(transport.remainingMinor).toBe(-100);
    expect(u.totalAllocatedMinor).toBe(1500);
    expect(u.totalSpentMinor).toBe(1450);
    expect(u.unbudgetedSpendingMinor).toBe(200);
    expect(u.daysElapsed).toBe(10);
    expect(u.daysTotal).toBe(31);
    expect(u.projectedPeriodSpendingMinor).toBe(1650); // spending here lands on fewer than 3 distinct days per category, so it is not extrapolated
    expect(u.ratio).toBeCloseTo(1450 / 1500);
  });
  it('ok status below threshold', () => {
    const u = computeUtilization(b, [tx({ type: 'expense', amountMinor: 100, date: '2026-03-04', accountId: 'A', categoryId: 'food' })], new Date(2026, 2, 10));
    expect(u.categories.find((c) => c.categoryId === 'food')!.status).toBe('ok');
  });
  it('rollover carries unspent and overspent amounts from previous periods, not before budget start', () => {
    const rb = budget({ startDate: '2026-01-01', allocations: [{ categoryId: 'food', amountMinor: 1000, rollover: true }] });
    const history = [
      tx({ type: 'expense', amountMinor: 700, date: '2026-01-10', accountId: 'A', categoryId: 'food' }), // +300
      tx({ type: 'expense', amountMinor: 1200, date: '2026-02-10', accountId: 'A', categoryId: 'food' }), // -200
      tx({ type: 'expense', amountMinor: 5000, date: '2025-12-10', accountId: 'A', categoryId: 'food' }), // before start: ignored
      tx({ type: 'expense', amountMinor: 300, date: '2026-03-02', accountId: 'A', categoryId: 'food' }),
    ];
    const u = computeUtilization(rb, history, new Date(2026, 2, 10));
    const food = u.categories[0]!;
    expect(food.rolloverMinor).toBe(100);
    expect(food.availableMinor).toBe(1100);
    expect(food.remainingMinor).toBe(800);
  });
});

describe('validateAllocations', () => {
  const allocs = [{ categoryId: 'a', amountMinor: 600, rollover: false }, { categoryId: 'b', amountMinor: 300, rollover: false }];
  it('custom and 50/30/20 allow unallocated income but not over-allocation', () => {
    expect(validateAllocations('custom', 1000, allocs)).toMatchObject({ ok: true, totalMinor: 900, differenceMinor: 100 });
    expect(validateAllocations('fifty_thirty_twenty', 800, allocs).ok).toBe(false);
  });
  it('zero-based and envelope must balance exactly', () => {
    expect(validateAllocations('zero_based', 1000, allocs).ok).toBe(false);
    expect(validateAllocations('zero_based', 900, allocs).ok).toBe(true);
    expect(validateAllocations('envelope', 850, allocs).message).toMatch(/exceed/);
  });
  it('negative allocations are rejected', () => {
    expect(validateAllocations('custom', 1000, [{ categoryId: 'a', amountMinor: -1, rollover: false }]).ok).toBe(false);
  });
});

describe('suggestAllocations', () => {
  const cats = [
    category({ id: 'housing', key: 'housing', essential: true }),
    category({ id: 'food', key: 'food', essential: true }),
    category({ id: 'debt', key: 'debt_interest', essential: true }),
    category({ id: 'fun', key: 'entertainment', essential: false }),
    category({ id: 'shop', key: 'shopping', essential: false }),
    category({ id: 'other', key: 'other_expense', essential: false }),
    category({ id: 'salary', key: 'salary', kind: 'income' }),
  ];
  it('splits needs and wants to the configured percentages and preserves totals', () => {
    const a = suggestAllocations(650000, cats, { needs: 60, wants: 15, savings: 25 });
    const t = groupTotals(a);
    expect(t.needs).toBe(percentOf(650000, 60));
    expect(t.wants).toBe(percentOf(650000, 15));
    expect(a.find((x) => x.categoryId === 'debt')).toBeUndefined();
    expect(a.find((x) => x.categoryId === 'other')).toBeUndefined();
    expect(a.find((x) => x.categoryId === 'salary')).toBeUndefined();
  });
  it('weights by recent spending', () => {
    const a = suggestAllocations(100000, cats, undefined, new Map([['housing', 3000], ['food', 1000]]));
    expect(a.find((x) => x.categoryId === 'housing')!.amountMinor).toBe(37500);
    expect(a.find((x) => x.categoryId === 'food')!.amountMinor).toBe(12500);
  });
});
