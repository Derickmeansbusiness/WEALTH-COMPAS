import { describe, it, expect } from 'vitest';
import { feasibility, projectStats } from '@/features/projects/projectMath';
import type { Project, Transaction } from '@/db/types';

const base = { createdAt: 'x', updatedAt: 'x', syncStatus: 'local' as const };
const project: Project = { id: 'p1', name: 'Shop', category: 'business', currency: 'AED', plannedBudgetMinor: 100000, fundingSecuredMinor: 30000, startDate: '2026-01-01', targetDate: null, milestones: [{ id: 'm1', title: 'a', done: true }, { id: 'm2', title: 'b', done: false }], status: 'active', attachmentIds: [], ...base };
const tx = (p: Partial<Transaction> & Pick<Transaction, 'type' | 'amountMinor'>): Transaction => ({ id: Math.random().toString(), currency: 'AED', accountId: 'a', date: '2026-02-01', tags: [], attachmentIds: [], status: 'cleared', ...base, ...p });

describe('projectStats', () => {
  it('sums only cleared linked expenses/incomes and does not double count', () => {
    const txs = [tx({ type: 'expense', amountMinor: 40000, projectId: 'p1' }), tx({ type: 'expense', amountMinor: 5000, projectId: 'p1', status: 'expected' }), tx({ type: 'income', amountMinor: 20000, projectId: 'p1' }), tx({ type: 'expense', amountMinor: 999, projectId: 'other' }), tx({ type: 'transfer', amountMinor: 777, projectId: 'p1', toAccountId: 'b' })];
    const s = projectStats(project, txs);
    expect(s.spentMinor).toBe(40000);
    expect(s.revenueMinor).toBe(20000);
    expect(s.remainingMinor).toBe(60000);
    expect(s.fundingGapMinor).toBe(70000);
    expect(s.spendRatio).toBeCloseTo(0.4);
    expect(s.milestonesDone).toBe(1);
    expect(s.marginPct).toBeCloseTo(-100);
  });
});

describe('feasibility', () => {
  it('finds break-even month with growth', () => {
    const r = feasibility({ setupCostMinor: 100000, monthlyCostMinor: 20000, monthlyRevenueMinor: 40000, months: 12, growthPctPerMonth: 0 });
    expect(r.breakEvenMonth).toBe(5);
    expect(r.totalProfitMinor).toBe(-100000 + 12 * 20000);
    expect(r.series).toHaveLength(13);
  });
  it('reports no break-even when revenue never covers cost', () => {
    const r = feasibility({ setupCostMinor: 10000, monthlyCostMinor: 5000, monthlyRevenueMinor: 4000, months: 6, growthPctPerMonth: 0 });
    expect(r.breakEvenMonth).toBeNull();
    expect(r.totalProfitMinor).toBe(-16000);
  });
});
