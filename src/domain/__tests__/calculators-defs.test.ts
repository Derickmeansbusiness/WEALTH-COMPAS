import { describe, it, expect } from 'vitest';
import { runCompound, runSavings, runDebt, runFI, runInflation, runROI, runEmergency, CALCS } from '@/features/calculators/defs';

describe('calculator definitions', () => {
  it('compound growth with zero return equals contributions', () => {
    const r = runCompound({ initial: 1000, contribution: 100, contributionFrequency: 'monthly', annualReturnPct: 0, years: 2, compounding: 'monthly' });
    expect(r.totalContributed).toBeCloseTo(1000 + 2400, 6);
    expect(r.endingBalance).toBeCloseTo(3400, 6);
  });
  it('compound growth: 10% annual compounding yearly for 1 year on 1000 = 1100', () => {
    const r = runCompound({ initial: 1000, contribution: 0, contributionFrequency: 'yearly', annualReturnPct: 10, years: 1, compounding: 'annually' });
    expect(r.endingBalance).toBeCloseTo(1100, 6);
  });
  it('savings goal with no return splits evenly', () => {
    expect(runSavings({ target: 1200, current: 0, months: 12, annualReturnPct: 0 }).monthly).toBeCloseTo(100);
  });
  it('savings goal with return needs less than even split', () => {
    const r = runSavings({ target: 12000, current: 0, months: 24, annualReturnPct: 6 });
    expect(r.monthly).toBeLessThan(500);
    expect(r.monthly).toBeGreaterThan(450);
  });
  it('emergency fund sizes from essentials', () => {
    const r = runEmergency({ essentialMonthly: 3000, months: 3, current: 1500, monthlyContribution: 500 });
    expect(r.target).toBe(9000); expect(r.gap).toBe(7500); expect(r.monthsToReach).toBe(15); expect(r.coverageMonths).toBeCloseTo(0.5);
  });
  it('debt payoff: avalanche never pays more interest than snowball', () => {
    const debtsJson = JSON.stringify([{ id: 'a', name: 'Card', balanceMinor: 500000, annualRate: 24, minimumMonthlyMinor: 25000 }, { id: 'b', name: 'Loan', balanceMinor: 1000000, annualRate: 8, minimumMonthlyMinor: 40000 }]);
    const r = runDebt({ debtsJson, extra: 200 });
    expect(r.avalanche.totalInterestMinor).toBeLessThanOrEqual(r.snowball.totalInterestMinor);
    expect(r.avalanche.months).toBeLessThanOrEqual(r.minimumOnly.months);
    expect(r.minimumOnly.totalInterestMinor).toBeGreaterThan(r.avalanche.totalInterestMinor);
  });
  it('FI target = spending / withdrawal rate', () => {
    const r = runFI({ annualSpending: 40000, currentInvested: 0, monthlyContribution: 1000, annualReturnPct: 6, withdrawalRatePct: 4 });
    expect(r.target).toBe(1_000_000);
    expect(r.reachable).toBe(true);
    expect(r.years).toBeGreaterThan(20);
  });
  it('inflation halves purchasing power roughly at 3.5% over 20 years', () => {
    const r = runInflation({ amount: 1000, inflationPct: 3.5, years: 20 });
    expect(r.purchasingPower).toBeCloseTo(502.6, 0);
    expect(r.futureCost).toBeCloseTo(1989.8, 0);
  });
  it('ROI treats fees as cost', () => {
    const r = runROI({ invested: 1000, currentValue: 1200, fees: 50, income: 30, years: 2 });
    expect(r.netGain).toBeCloseTo(180);
    expect(r.roi).toBeCloseTo(0.18);
    expect(r.annualized).toBeCloseTo(Math.sqrt(1180 / 1000) - 1, 6);
  });
  it('every calculator produces summary rows', () => {
    for (const c of CALCS) expect(c.summary({}, 'AED').length).toBeGreaterThan(0);
  });
});
