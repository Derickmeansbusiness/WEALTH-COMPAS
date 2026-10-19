import { describe, it, expect } from 'vitest';
import { goalProgress, emergencyFundTarget, emergencyCoverageMonths } from '@/domain/goals';
import { goal, contribution } from './fixtures';

const at = new Date(2026, 2, 15);

describe('goalProgress', () => {
  const g = goal({ id: 'g', targetMinor: 100000, targetDate: '2026-08-15' });
  const contribs = [contribution({ goalId: 'g', amountMinor: 25000, date: '2026-01-10' }), contribution({ goalId: 'g', amountMinor: 25000, date: '2026-02-10' }), contribution({ goalId: 'other', amountMinor: 99999, date: '2026-02-10' })];
  it('funded, remaining, ratio and milestones', () => {
    const p = goalProgress(g, contribs, at);
    expect(p.fundedMinor).toBe(50000);
    expect(p.remainingMinor).toBe(50000);
    expect(p.ratio).toBe(0.5);
    expect(p.complete).toBe(false);
    expect(p.milestones.map((m) => m.reached)).toEqual([true, true, false, false]);
  });
  it('monthly and per-period requirement from target date', () => {
    const p = goalProgress(g, contribs, at);
    expect(p.monthsRemaining).toBeCloseTo(153 / 30.4375, 3);
    expect(p.monthlyRequiredMinor).toBe(Math.ceil(50000 / 6));
    expect(p.perPeriodRequiredMinor).toBe(Math.ceil(50000 / 6));
    const weekly = goalProgress({ ...g, frequency: 'weekly' }, contribs, at);
    expect(weekly.perPeriodRequiredMinor).toBe(Math.ceil(Math.ceil(50000 / 6) / (52 / 12)));
  });
  it('projected completion from the 3-month average pace, and streak counting', () => {
    const p = goalProgress(g, contribs, at);
    expect(p.averageMonthlyContributionMinor).toBe(Math.round(50000 / 3));
    expect(p.projectedCompletionDate).toBe('2026-06-15');
    expect(p.streakMonths).toBe(2);
  });
  it('no target date → no requirement; no recent pace → no projection', () => {
    const p = goalProgress(goal({ id: 'g2', targetDate: null }), [contribution({ goalId: 'g2', amountMinor: 100, date: '2025-01-01' })], at);
    expect(p.monthlyRequiredMinor).toBeNull();
    expect(p.projectedCompletionDate).toBeNull();
    expect(p.streakMonths).toBe(0);
  });
  it('withdrawals reduce funding and do not count towards streaks', () => {
    const p = goalProgress(g, [...contribs, contribution({ goalId: 'g', amountMinor: -10000, date: '2026-03-01' })], at);
    expect(p.fundedMinor).toBe(40000);
    expect(p.streakMonths).toBe(2);
  });
  it('complete goals', () => {
    const p = goalProgress(g, [contribution({ goalId: 'g', amountMinor: 120000, date: '2026-03-01' })], at);
    expect(p.complete).toBe(true);
    expect(p.ratio).toBe(1);
    expect(p.remainingMinor).toBe(0);
    expect(p.monthlyRequiredMinor).toBeNull();
    expect(p.streakMonths).toBe(1);
  });
  it('zero target is never complete', () => {
    expect(goalProgress(goal({ id: 'z', targetMinor: 0 }), [], at).complete).toBe(false);
  });
});

describe('emergency fund helpers', () => {
  it('target and coverage', () => {
    expect(emergencyFundTarget(300000, 3)).toBe(900000);
    expect(emergencyFundTarget(300000, -1)).toBe(0);
    expect(emergencyCoverageMonths(450000, 300000)).toBe(1.5);
    expect(emergencyCoverageMonths(450000, 0)).toBeNull();
  });
});
