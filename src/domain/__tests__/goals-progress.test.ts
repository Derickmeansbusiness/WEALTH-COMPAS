import { describe, it, expect } from 'vitest';
import { goalProgress, emergencyFundTarget, emergencyCoverageMonths } from '@/domain/goals';
import type { SavingsGoal, GoalContribution } from '@/db/types';

const base = { createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', syncStatus: 'local' as const };
const goal: SavingsGoal = { id: 'g1', name: 'Emergency fund', type: 'emergency', targetMinor: 1200000, currency: 'AED', targetDate: '2027-04-19', frequency: 'monthly', icon: 'Umbrella', color: '#087f63', priority: 1, ...base };
const c = (date: string, amountMinor: number, goalId = 'g1'): GoalContribution => ({ id: `${goalId}-${date}-${amountMinor}`, goalId, amountMinor, date, ...base });
const at = new Date(2026, 9, 19); // 19 Oct 2026

describe('goalProgress', () => {
  it('sums contributions (withdrawals negative) and ignores other goals', () => {
    const p = goalProgress(goal, [c('2026-08-26', 50000), c('2026-09-26', 50000), c('2026-10-02', -10000), c('2026-10-05', 99999, 'other')], at);
    expect(p.fundedMinor).toBe(90000);
    expect(p.remainingMinor).toBe(1110000);
    expect(p.complete).toBe(false);
    expect(p.ratio).toBeCloseTo(0.075, 5);
  });
  it('computes monthly requirement from the target date and per-period for the frequency', () => {
    const p = goalProgress(goal, [c('2026-10-01', 200000)], at);
    expect(p.monthsRemaining).not.toBeNull();
    const months = Math.ceil(p.monthsRemaining!);
    expect(p.monthlyRequiredMinor).toBe(Math.ceil(1000000 / months));
    const weekly = goalProgress({ ...goal, frequency: 'weekly' }, [c('2026-10-01', 200000)], at);
    expect(weekly.perPeriodRequiredMinor).toBe(Math.ceil(weekly.monthlyRequiredMinor! / (52 / 12)));
  });
  it('projects completion from the recent 3-month pace and tracks streaks', () => {
    const p = goalProgress(goal, [c('2026-08-26', 60000), c('2026-09-26', 60000), c('2026-10-10', 60000)], at);
    expect(p.averageMonthlyContributionMinor).toBe(60000);
    expect(p.streakMonths).toBe(3);
    expect(p.projectedCompletionDate).toBe('2028-03-19'); // 1,020,000 / 60,000 = 17 months
    const none = goalProgress(goal, [c('2026-03-01', 60000)], at);
    expect(none.projectedCompletionDate).toBeNull();
    expect(none.streakMonths).toBe(0);
  });
  it('marks complete at 100% and reports milestones', () => {
    const p = goalProgress(goal, [c('2026-10-01', 1200000)], at);
    expect(p.complete).toBe(true);
    expect(p.monthlyRequiredMinor).toBeNull();
    expect(p.milestones.every((m) => m.reached)).toBe(true);
  });
});

describe('emergency fund', () => {
  it('targets essential spending × months and computes coverage', () => {
    expect(emergencyFundTarget(450000, 3)).toBe(1350000);
    expect(emergencyCoverageMonths(900000, 450000)).toBe(2);
    expect(emergencyCoverageMonths(900000, 0)).toBeNull();
  });
});
