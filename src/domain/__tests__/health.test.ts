import { describe, it, expect } from 'vitest';
import { computeHealthScore, healthLabel, type HealthInputs } from '@/domain/health';

const good: HealthInputs = { monthsWithData: 6, incomeMinor: 650000, spendingMinor: 350000, savingsMonthsWithContribution: 6, emergencyCoverageMonths: 6, monthlyDebtPaymentsMinor: 0, hasBudget: true, goalsCount: 2, goalsOnTrack: 2, hasInvestments: true, transactionsThisMonth: 12 };

describe('computeHealthScore', () => {
  it('is unavailable without a month of income and spending', () => {
    expect(computeHealthScore({ ...good, monthsWithData: 0 }).available).toBe(false);
    expect(computeHealthScore({ ...good, incomeMinor: 0 })).toMatchObject({ available: false, score: 0 });
    expect(computeHealthScore({ ...good, spendingMinor: 0 }).reason).toMatch(/Not enough information/);
  });
  it('perfect inputs reach 100 and dimensions sum to the score', () => {
    const s = computeHealthScore(good);
    expect(s.available).toBe(true);
    expect(s.score).toBe(100);
    expect(s.dimensions.reduce((a, d) => a + d.score, 0)).toBe(100);
    expect(s.dimensions.reduce((a, d) => a + d.max, 0)).toBe(100);
    expect(s.dimensions.every((d) => d.action === undefined)).toBe(true);
  });
  it('spending ratio boundaries', () => {
    const at = (ratio: number) => computeHealthScore({ ...good, spendingMinor: Math.round(good.incomeMinor * ratio) }).dimensions[0]!.score;
    expect(at(0.6)).toBe(25);
    expect(at(0.75)).toBe(21);
    expect(at(0.9)).toBe(15);
    expect(at(1)).toBe(8);
    expect(at(1.2)).toBe(0);
  });
  it('emergency and debt boundaries, with actions when weak', () => {
    const e = (m: number | null) => computeHealthScore({ ...good, emergencyCoverageMonths: m }).dimensions[2]!;
    expect(e(3).score).toBe(15); expect(e(1).score).toBe(9); expect(e(0.5).score).toBe(4); expect(e(0).score).toBe(0);
    expect(e(null).explanation).toMatch(/No emergency fund/);
    expect(e(1).action).toBeDefined();
    const d = (pay: number) => computeHealthScore({ ...good, monthlyDebtPaymentsMinor: pay }).dimensions[3]!;
    expect(d(65000).score).toBe(13); expect(d(130000).score).toBe(10); expect(d(200000).score).toBe(5); expect(d(300000).score).toBe(0);
    expect(d(200000).action).toMatch(/Debt Manager/);
  });
  it('savings consistency, planning and goals scale', () => {
    expect(computeHealthScore({ ...good, savingsMonthsWithContribution: 3 }).dimensions[1]!.score).toBe(10);
    expect(computeHealthScore({ ...good, savingsMonthsWithContribution: 9 }).dimensions[1]!.score).toBe(20);
    expect(computeHealthScore({ ...good, hasBudget: false, transactionsThisMonth: 4, hasInvestments: false }).dimensions[4]!.score).toBe(1);
    expect(computeHealthScore({ ...good, goalsCount: 0 }).dimensions[5]).toMatchObject({ score: 0 });
    expect(computeHealthScore({ ...good, goalsCount: 4, goalsOnTrack: 1 }).dimensions[5]!.score).toBe(3);
  });
  it('total never exceeds 100 and labels map', () => {
    expect(computeHealthScore(good).score).toBeLessThanOrEqual(100);
    expect(healthLabel(85)).toBe('Strong'); expect(healthLabel(60)).toBe('Building'); expect(healthLabel(40)).toBe('Getting started'); expect(healthLabel(10)).toBe('Needs attention');
  });
});
