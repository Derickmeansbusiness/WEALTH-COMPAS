import { describe, it, expect } from 'vitest';
import { computePosition, xirr } from '@/domain/investments';
import { investment, tx, valuation } from './fixtures';

const inv = investment({ id: 'inv' });
const buys = [
  tx({ type: 'investment_buy', amountMinor: 1000, feeMinor: 10, quantity: 10, date: '2025-01-01', investmentId: 'inv' }),
  tx({ type: 'investment_buy', amountMinor: 1200, feeMinor: 0, quantity: 10, date: '2025-06-01', investmentId: 'inv' }),
];
const sell = tx({ type: 'investment_sell', amountMinor: 400, feeMinor: 5, quantity: 5, date: '2025-09-01', investmentId: 'inv' });
const income = tx({ type: 'investment_income', amountMinor: 30, date: '2025-10-01', investmentId: 'inv' });
const noise = tx({ type: 'investment_buy', amountMinor: 999, quantity: 1, date: '2025-01-01', investmentId: 'other' });

describe('computePosition', () => {
  it('average-cost basis includes fees; partial sale realises gain/loss', () => {
    const p = computePosition(inv, [...buys, sell, income, noise], []);
    expect(p.quantity).toBe(15);
    expect(p.contributedMinor).toBe(2210);
    expect(p.proceedsMinor).toBe(395);
    expect(p.realizedGainMinor).toBe(395 - 553);
    expect(p.costBasisMinor).toBe(2210 - 553);
    expect(p.incomeMinor).toBe(30);
    expect(p.feesMinor).toBe(15);
    expect(p.firstDate).toBe('2025-01-01');
  });
  it('falls back to cost basis when no valuation exists', () => {
    const p = computePosition(inv, [...buys, sell, income], []);
    expect(p.valuationSource).toBe('cost_basis');
    expect(p.currentValueMinor).toBe(1657);
    expect(p.unrealizedGainMinor).toBe(0);
    expect(p.totalReturnMinor).toBe(-158 + 30);
    expect(p.simpleReturn).toBeCloseTo(-128 / 2210);
  });
  it('uses the latest manual valuation', () => {
    const vals = [valuation({ investmentId: 'inv', date: '2025-11-01', valueMinor: 1800 }), valuation({ investmentId: 'inv', date: '2025-12-01', valueMinor: 2000 }), valuation({ investmentId: 'other', date: '2026-01-01', valueMinor: 1 })];
    const p = computePosition(inv, [...buys, sell, income], vals);
    expect(p.valuationSource).toBe('manual');
    expect(p.valuationDate).toBe('2025-12-01');
    expect(p.currentValueMinor).toBe(2000);
    expect(p.unrealizedGainMinor).toBe(343);
    expect(p.totalReturnMinor).toBe(343 - 158 + 30);
  });
  it('asOf excludes later trades and valuations', () => {
    const p = computePosition(inv, [...buys, sell, income], [valuation({ investmentId: 'inv', date: '2025-12-01', valueMinor: 2000 })], '2025-07-01');
    expect(p.quantity).toBe(20);
    expect(p.costBasisMinor).toBe(2210);
    expect(p.realizedGainMinor).toBe(0);
    expect(p.valuationSource).toBe('cost_basis');
  });
  it('annualized return is null with less than 30 days of history', () => {
    const p = computePosition(inv, [tx({ type: 'investment_buy', amountMinor: 1000, quantity: 1, date: '2026-01-01', investmentId: 'inv' })], [valuation({ investmentId: 'inv', date: '2026-01-15', valueMinor: 1100 })], '2026-01-15');
    expect(p.annualizedReturn).toBeNull();
  });
  it('annualized (money-weighted) return ≈ 10% for a one-year 10% gain', () => {
    const p = computePosition(inv, [tx({ type: 'investment_buy', amountMinor: 1000, quantity: 1, date: '2025-01-01', investmentId: 'inv' })], [valuation({ investmentId: 'inv', date: '2026-01-01', valueMinor: 1100 })], '2026-01-01');
    expect(p.annualizedReturn).not.toBeNull();
    expect(Math.abs(p.annualizedReturn! - 0.1)).toBeLessThan(1e-3);
  });
  it('fully sold position has zero quantity and cost', () => {
    const p = computePosition(inv, [buys[0]!, tx({ type: 'investment_sell', amountMinor: 1500, quantity: 10, date: '2025-03-01', investmentId: 'inv' })], []);
    expect(p.quantity).toBe(0);
    expect(p.costBasisMinor).toBe(0);
    expect(p.realizedGainMinor).toBe(1500 - 1010);
    expect(p.currentValueMinor).toBe(0);
  });
  it('ignores expected and deleted trades', () => {
    const p = computePosition(inv, [buys[0]!, tx({ type: 'investment_buy', amountMinor: 5000, quantity: 1, date: '2025-02-01', investmentId: 'inv', status: 'expected' }), tx({ type: 'investment_buy', amountMinor: 5000, quantity: 1, date: '2025-02-01', investmentId: 'inv', deletedAt: 'x' })], []);
    expect(p.contributedMinor).toBe(1010);
  });
});

describe('xirr', () => {
  it('solves a simple one-year flow', () => {
    const r = xirr([{ date: new Date(2025, 0, 1), amount: -1000 }, { date: new Date(2026, 0, 1), amount: 1100 }]);
    expect(r).not.toBeNull();
    expect(Math.abs(r! - 0.1)).toBeLessThan(1e-3);
  });
  it('handles multiple contributions', () => {
    const r = xirr([{ date: new Date(2024, 0, 1), amount: -1000 }, { date: new Date(2025, 0, 1), amount: -1000 }, { date: new Date(2026, 0, 1), amount: 2200 }]);
    expect(r).toBeGreaterThan(0.05);
    expect(r).toBeLessThan(0.08);
  });
  it('returns null without both inflows and outflows', () => {
    expect(xirr([{ date: new Date(), amount: -1 }, { date: new Date(), amount: -2 }])).toBeNull();
    expect(xirr([{ date: new Date(), amount: 1 }])).toBeNull();
  });
});
