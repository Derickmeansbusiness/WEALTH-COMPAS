import type { Budget, BudgetAllocation, BudgetMethod, Category, Transaction, ID } from '@/db/types';
import type { Minor } from '@/lib/money';
import { allocate, percentOf } from '@/lib/money';
import { addDays, daysBetween, fromISODate, monthRange, paydayRange, toISODate, weekRange, addPeriod } from '@/lib/dates';
import { spendingByCategory } from './ledger';

export function budgetPeriodRange(budget: Pick<Budget, 'period' | 'paydayDay'>, at: Date): { start: string; end: string } {
  if (budget.period === 'weekly') return weekRange(at);
  if (budget.period === 'payday') return paydayRange(at, budget.paydayDay ?? 25);
  return monthRange(at);
}
export function previousPeriodRange(budget: Pick<Budget, 'period' | 'paydayDay'>, current: { start: string }): { start: string; end: string } {
  const prevEnd = addDays(fromISODate(current.start), -1);
  return budgetPeriodRange(budget, prevEnd);
}

export interface CategoryUtilization {
  categoryId: ID;
  allocatedMinor: Minor;
  rolloverMinor: Minor;
  availableMinor: Minor;
  spentMinor: Minor;
  remainingMinor: Minor;
  ratio: number;
  status: 'ok' | 'warning' | 'over';
  group?: BudgetAllocation['group'];
}
export interface BudgetUtilization {
  period: { start: string; end: string };
  categories: CategoryUtilization[];
  totalAllocatedMinor: Minor;
  totalSpentMinor: Minor;
  totalRemainingMinor: Minor;
  unbudgetedSpendingMinor: Minor;
  projectedPeriodSpendingMinor: Minor;
  daysElapsed: number;
  daysTotal: number;
  ratio: number;
}

export function computeUtilization(
  budget: Budget,
  transactions: Transaction[],
  at: Date,
  debtInterestCategoryId?: ID | null,
  rolloverDepth = 3,
): BudgetUtilization {
  const period = budgetPeriodRange(budget, at);
  const spent = spendingByCategory(transactions, period.start, period.end, debtInterestCategoryId);
  const daysTotal = daysBetween(fromISODate(period.end), fromISODate(period.start)) + 1;
  const todayISO = toISODate(at);
  const daysElapsed = Math.min(daysTotal, Math.max(1, daysBetween(fromISODate(todayISO > period.end ? period.end : todayISO), fromISODate(period.start)) + 1));

  // Rollover: carry unspent (or overspent) amounts from previous periods for allocations that enable it.
  const rollovers = new Map<ID, Minor>();
  for (const alloc of budget.allocations) {
    if (!alloc.rollover) continue;
    let carry = 0;
    let range = period;
    for (let i = 0; i < rolloverDepth; i++) {
      range = previousPeriodRange(budget, range);
      if (range.end < budget.startDate) break;
      const prevSpent = spendingByCategory(transactions, range.start, range.end, debtInterestCategoryId).get(alloc.categoryId) ?? 0;
      carry += alloc.amountMinor - prevSpent;
    }
    rollovers.set(alloc.categoryId, carry);
  }

  const categories: CategoryUtilization[] = budget.allocations.map((a) => {
    const roll = rollovers.get(a.categoryId) ?? 0;
    const available = a.amountMinor + roll;
    const s = spent.get(a.categoryId) ?? 0;
    const r = available > 0 ? s / available : s > 0 ? 1 : 0;
    return {
      categoryId: a.categoryId,
      allocatedMinor: a.amountMinor,
      rolloverMinor: roll,
      availableMinor: available,
      spentMinor: s,
      remainingMinor: available - s,
      ratio: r,
      status: s > available ? 'over' : r >= budget.alertThreshold ? 'warning' : 'ok',
      group: a.group,
    };
  });
  const budgeted = new Set(budget.allocations.map((a) => a.categoryId));
  let unbudgeted = 0;
  for (const [cid, amt] of spent) if (!budgeted.has(cid)) unbudgeted += amt;
  const totalAllocated = categories.reduce((a, c) => a + c.availableMinor, 0);
  const totalSpent = categories.reduce((a, c) => a + c.spentMinor, 0);
  // Projection: only categories with spending spread over 3+ distinct days are extrapolated linearly.
  // Lump sums (rent, a remittance, a utility bill) are taken as already paid, not multiplied.
  const daysByCat = new Map<ID, Set<string>>();
  for (const tx of transactions) {
    if (tx.deletedAt || tx.status !== 'cleared' || tx.date < period.start || tx.date > period.end) continue;
    const ids: ID[] = tx.type === 'expense' ? (tx.splits?.length ? tx.splits.map((s) => s.categoryId) : [tx.categoryId ?? 'uncategorised']) : tx.type === 'debt_payment' && ((tx.interestMinor ?? 0) + (tx.feeMinor ?? 0)) > 0 ? [debtInterestCategoryId ?? tx.categoryId ?? 'uncategorised'] : [];
    for (const id of ids) { if (!daysByCat.has(id)) daysByCat.set(id, new Set()); daysByCat.get(id)!.add(tx.date); }
  }
  let projected = 0;
  for (const [cid, amt] of spent) {
    const spread = (daysByCat.get(cid)?.size ?? 0) >= 3 && daysElapsed > 0;
    projected += spread ? Math.round((amt / daysElapsed) * daysTotal) : amt;
  }
  return {
    period,
    categories,
    totalAllocatedMinor: totalAllocated,
    totalSpentMinor: totalSpent,
    totalRemainingMinor: totalAllocated - totalSpent,
    unbudgetedSpendingMinor: unbudgeted,
    projectedPeriodSpendingMinor: projected,
    daysElapsed,
    daysTotal,
    ratio: totalAllocated > 0 ? totalSpent / totalAllocated : 0,
  };
}

export interface AllocationValidation { ok: boolean; message?: string; totalMinor: Minor; differenceMinor: Minor }
/** Methods that must balance (zero-based, envelope) require allocations to equal the income basis exactly. */
export function validateAllocations(method: BudgetMethod, incomeBasisMinor: Minor, allocations: BudgetAllocation[]): AllocationValidation {
  const total = allocations.reduce((a, b) => a + b.amountMinor, 0);
  const diff = incomeBasisMinor - total;
  if (allocations.some((a) => a.amountMinor < 0)) return { ok: false, message: 'Allocations cannot be negative.', totalMinor: total, differenceMinor: diff };
  if (method === 'zero_based' || method === 'envelope') {
    if (diff !== 0) return { ok: false, message: diff > 0 ? 'Every unit of income must be given a job: unallocated money remains.' : 'Allocations exceed your income basis.', totalMinor: total, differenceMinor: diff };
  } else if (diff < 0) {
    return { ok: false, message: 'Allocations exceed your income basis.', totalMinor: total, differenceMinor: diff };
  }
  return { ok: true, totalMinor: total, differenceMinor: diff };
}

/** Suggest a starting allocation using the configurable needs/wants/savings split, spreading each group over its categories. */
export function suggestAllocations(
  incomeBasisMinor: Minor,
  categories: Category[],
  percentages = { needs: 50, wants: 30, savings: 20 },
  recentSpendByCategory?: Map<ID, Minor>,
): BudgetAllocation[] {
  const needsCats = categories.filter((c) => c.kind === 'expense' && !c.archived && c.essential && c.key !== 'debt_interest');
  const wantsCats = categories.filter((c) => c.kind === 'expense' && !c.archived && !c.essential && c.key !== 'other_expense');
  const needsTotal = percentOf(incomeBasisMinor, percentages.needs);
  const wantsTotal = percentOf(incomeBasisMinor, percentages.wants);
  const weightsFor = (cats: Category[]) => cats.map((c) => Math.max(1, recentSpendByCategory?.get(c.id) ?? 1));
  const needs = allocate(needsTotal, weightsFor(needsCats));
  const wants = allocate(wantsTotal, weightsFor(wantsCats));
  return [
    ...needsCats.map((c, i) => ({ categoryId: c.id, amountMinor: needs[i] ?? 0, rollover: false, group: 'needs' as const })),
    ...wantsCats.map((c, i) => ({ categoryId: c.id, amountMinor: wants[i] ?? 0, rollover: false, group: 'wants' as const })),
  ];
}

export function groupTotals(allocations: BudgetAllocation[]): Record<'needs' | 'wants' | 'savings' | 'other', Minor> {
  const t = { needs: 0, wants: 0, savings: 0, other: 0 };
  for (const a of allocations) t[a.group ?? 'other'] += a.amountMinor;
  return t;
}

export function nextPeriodStart(budget: Pick<Budget, 'period' | 'paydayDay'>, at: Date): string {
  const r = budgetPeriodRange(budget, at);
  return toISODate(addPeriod(fromISODate(r.end), 'daily', 1));
}
