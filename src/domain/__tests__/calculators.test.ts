import { describe, it, expect } from 'vitest';
import { compoundGrowth, savingsGoalContribution, emergencyFund, financialIndependence, inflationImpact, investmentROI } from '@/domain/calculators';

describe('compoundGrowth', () => {
  it('matches the closed-form future value of a monthly annuity within 0.5%', () => {
    const r = compoundGrowth({ initial: 0, contribution: 100, contributionFrequency: 'monthly', annualReturnPct: 6, years: 10, compounding: 'monthly' });
    const i = 0.06 / 12, n = 120;
    const fv = 100 * ((Math.pow(1 + i, n) - 1) / i);
    expect(Math.abs(r.endingBalance - fv) / fv).toBeLessThan(0.005);
    expect(r.totalContributed).toBe(12000);
    expect(r.growth).toBeCloseTo(r.endingBalance - 12000, 6);
    expect(r.series[0]).toEqual({ year: 0, balance: 0, contributed: 0, real: 0 });
    expect(r.series[r.series.length - 1]!.year).toBe(10);
  });
  it('initial capital compounds: FV = P(1+i)^n', () => {
    const r = compoundGrowth({ initial: 1000, contribution: 0, contributionFrequency: 'monthly', annualReturnPct: 12, years: 2, compounding: 'annually' });
    expect(r.endingBalance).toBeCloseTo(1000 * 1.12 * 1.12, 6);
  });
  it('zero return equals the sum of contributions', () => {
    const r = compoundGrowth({ initial: 500, contribution: 50, contributionFrequency: 'weekly', annualReturnPct: 0, years: 2, compounding: 'daily' });
    expect(r.endingBalance).toBeCloseTo(500 + 50 * 104, 6);
  });
  it('inflation lowers the real value and fees drag returns', () => {
    const base = compoundGrowth({ initial: 1000, contribution: 100, contributionFrequency: 'monthly', annualReturnPct: 7, years: 5, compounding: 'monthly', inflationPct: 3 });
    expect(base.inflationAdjusted).toBeLessThan(base.endingBalance);
    expect(base.inflationAdjusted).toBeCloseTo(base.endingBalance / Math.pow(1.03, 5), 4);
    const fee = compoundGrowth({ initial: 1000, contribution: 100, contributionFrequency: 'monthly', annualReturnPct: 7, years: 5, compounding: 'monthly', feePct: 1 });
    expect(fee.endingBalance).toBeLessThan(base.endingBalance);
  });
});

describe('savingsGoalContribution', () => {
  it('zero rate → remaining / months', () => {
    expect(savingsGoalContribution({ target: 12000, current: 0, months: 12 })).toEqual({ monthly: 1000, totalContributed: 12000, interestEarned: 0 });
    expect(savingsGoalContribution({ target: 12000, current: 3000, months: 9 }).monthly).toBe(1000);
  });
  it('with a return the contributions grow to the target', () => {
    const r = savingsGoalContribution({ target: 10000, current: 0, months: 12, annualReturnPct: 6 });
    const i = 0.005;
    const fv = r.monthly * ((Math.pow(1 + i, 12) - 1) / i);
    expect(fv).toBeCloseTo(10000, 4);
    expect(r.interestEarned).toBeCloseTo(10000 - r.totalContributed, 6);
  });
  it('already-funded goals need nothing', () => {
    expect(savingsGoalContribution({ target: 1000, current: 2000, months: 6 }).monthly).toBe(0);
  });
});

describe('emergencyFund', () => {
  it('target, gap, months to reach, coverage', () => {
    expect(emergencyFund(3000, 3, 4500, 500)).toEqual({ target: 9000, gap: 4500, monthsToReach: 9, coverageMonths: 1.5 });
    expect(emergencyFund(3000, 3, 0, 0).monthsToReach).toBeNull();
    expect(emergencyFund(0, 3).coverageMonths).toBe(0);
  });
});

describe('financialIndependence', () => {
  it('target = annual spending / withdrawal rate', () => {
    const r = financialIndependence({ annualSpending: 40000, currentInvested: 0, monthlyContribution: 1000, annualReturnPct: 6, withdrawalRatePct: 4 });
    expect(r.target).toBe(1_000_000);
    expect(r.reachable).toBe(true);
    expect(r.years).toBeGreaterThan(20);
    expect(r.years).toBeLessThan(40);
    expect(r.series[r.series.length - 1]!.balance).toBeGreaterThanOrEqual(r.target);
  });
  it('already independent → zero years; nothing invested → not reachable', () => {
    expect(financialIndependence({ annualSpending: 40000, currentInvested: 2_000_000, monthlyContribution: 0, annualReturnPct: 5, withdrawalRatePct: 4 })).toMatchObject({ years: 0, reachable: true });
    expect(financialIndependence({ annualSpending: 40000, currentInvested: 0, monthlyContribution: 0, annualReturnPct: 5, withdrawalRatePct: 4 }).reachable).toBe(false);
  });
  it('inflation slows progress', () => {
    const a = financialIndependence({ annualSpending: 40000, currentInvested: 100000, monthlyContribution: 1000, annualReturnPct: 7, withdrawalRatePct: 4 });
    const b = financialIndependence({ annualSpending: 40000, currentInvested: 100000, monthlyContribution: 1000, annualReturnPct: 7, withdrawalRatePct: 4, inflationPct: 3 });
    expect(b.months).toBeGreaterThan(a.months);
  });
});

describe('inflationImpact', () => {
  it('future cost and purchasing power', () => {
    const r = inflationImpact(1000, 3, 10);
    expect(r.futureCost).toBeCloseTo(1000 * Math.pow(1.03, 10), 6);
    expect(r.purchasingPower).toBeCloseTo(1000 / Math.pow(1.03, 10), 6);
    expect(r.series).toHaveLength(11);
    expect(r.series[0]).toEqual({ year: 0, purchasingPower: 1000, costOfSame: 1000 });
  });
});

describe('investmentROI', () => {
  it('net gain treats fees as cost and income as return; annualised uses years', () => {
    const r = investmentROI({ invested: 1000, currentValue: 1200, fees: 50, income: 30, years: 2 });
    expect(r.netGain).toBe(180);
    expect(r.roi).toBeCloseTo(0.18);
    expect(r.totalCost).toBe(1050);
    expect(r.annualized).toBeCloseTo(Math.sqrt(1.18) - 1, 6);
    expect(investmentROI({ invested: 0, currentValue: 10, fees: 0, income: 0 }).roi).toBe(0);
    expect(investmentROI({ invested: 100, currentValue: 90, fees: 0, income: 0 }).annualized).toBeNull();
  });
});
