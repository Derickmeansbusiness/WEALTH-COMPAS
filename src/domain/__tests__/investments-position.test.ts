import { describe, it, expect } from 'vitest';
import { computePosition, xirr } from '@/domain/investments';
import type { Investment, InvestmentValuation, Transaction } from '@/db/types';

const base = { createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', syncStatus: 'local' as const };
const inv: Investment = { id: 'inv1', name: 'Fund', category: 'etf', currency: 'AED', purchaseDate: '2025-01-10', journal: {}, archived: false, attachmentIds: [], ...base };
const tx = (p: Partial<Transaction> & Pick<Transaction, 'type' | 'amountMinor' | 'date'>): Transaction => ({ id: Math.random().toString(36).slice(2), currency: 'AED', investmentId: 'inv1', tags: [], attachmentIds: [], status: 'cleared', ...base, ...p });

describe('investment positions', () => {
  it('builds cost basis incl. fees and marks holdings at cost without a valuation', () => {
    const p = computePosition(inv, [tx({ type: 'investment_buy', amountMinor: 100000, quantity: 10, feeMinor: 500, date: '2025-01-10' })], []);
    expect(p.costBasisMinor).toBe(100500);
    expect(p.contributedMinor).toBe(100500);
    expect(p.currentValueMinor).toBe(100500);
    expect(p.valuationSource).toBe('cost_basis');
    expect(p.unrealizedGainMinor).toBe(0);
  });
  it('uses average cost for realized gains and deducts sale fees', () => {
    const txs = [
      tx({ type: 'investment_buy', amountMinor: 100000, quantity: 10, date: '2025-01-10' }), // 10,000/unit
      tx({ type: 'investment_buy', amountMinor: 120000, quantity: 10, date: '2025-02-10' }), // avg 11,000
      tx({ type: 'investment_sell', amountMinor: 65000, quantity: 5, feeMinor: 1000, date: '2025-03-10' }), // basis sold 55,000; net 64,000
    ];
    const p = computePosition(inv, txs, []);
    expect(p.quantity).toBe(15);
    expect(p.costBasisMinor).toBe(165000);
    expect(p.proceedsMinor).toBe(64000);
    expect(p.realizedGainMinor).toBe(9000);
    expect(p.feesMinor).toBe(1000);
  });
  it('applies the latest manual valuation and counts income in total return', () => {
    const vals: InvestmentValuation[] = [
      { id: 'v1', investmentId: 'inv1', date: '2025-06-30', valueMinor: 110000, source: 'manual', ...base },
      { id: 'v2', investmentId: 'inv1', date: '2025-12-31', valueMinor: 120000, source: 'manual', ...base },
    ];
    const txs = [tx({ type: 'investment_buy', amountMinor: 100000, quantity: 1, date: '2025-01-10' }), tx({ type: 'investment_income', amountMinor: 3000, date: '2025-07-01' })];
    const p = computePosition(inv, txs, vals);
    expect(p.currentValueMinor).toBe(120000);
    expect(p.valuationDate).toBe('2025-12-31');
    expect(p.unrealizedGainMinor).toBe(20000);
    expect(p.incomeMinor).toBe(3000);
    expect(p.totalReturnMinor).toBe(23000);
    expect(p.simpleReturn).toBeCloseTo(0.23, 6);
    expect(p.annualizedReturn).not.toBeNull();
    expect(p.annualizedReturn!).toBeGreaterThan(0.2);
    expect(p.annualizedReturn!).toBeLessThan(0.3);
    // asOf before the second valuation uses the first one
    expect(computePosition(inv, txs, vals, '2025-09-01').currentValueMinor).toBe(110000);
  });
  it('withholds the annualized return when history is shorter than 30 days', () => {
    const p = computePosition(inv, [tx({ type: 'investment_buy', amountMinor: 100000, quantity: 1, date: '2026-10-01' })], [{ id: 'v', investmentId: 'inv1', date: '2026-10-15', valueMinor: 101000, source: 'manual', ...base }]);
    expect(p.annualizedReturn).toBeNull();
  });
  it('xirr recovers a known annual rate', () => {
    const r = xirr([{ date: new Date('2025-01-01'), amount: -1000 }, { date: new Date('2026-01-01'), amount: 1100 }]);
    expect(r).not.toBeNull();
    expect(r!).toBeCloseTo(0.1, 2);
    expect(xirr([{ date: new Date('2025-01-01'), amount: -1000 }])).toBeNull();
  });
});
