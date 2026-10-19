import { describe, it, expect } from 'vitest';
import { findRate, convertWithRates, consolidate } from '@/domain/fx';
import { rate } from './fixtures';

const rates = [
  rate({ base: 'USD', quote: 'AED', rate: 3.67, date: '2026-01-01' }),
  rate({ base: 'USD', quote: 'AED', rate: 3.6725, date: '2026-02-01' }),
  rate({ base: 'AED', quote: 'NGN', rate: 435, date: '2026-03-01' }),
  rate({ base: 'GBP', quote: 'AED', rate: 4.7, date: '2026-01-15', deletedAt: 'x' }),
];

describe('findRate', () => {
  it('same currency is 1', () => expect(findRate([], 'AED', 'AED')?.rate).toBe(1));
  it('direct, latest when no date given', () => expect(findRate(rates, 'USD', 'AED')).toEqual({ rate: 3.6725, date: '2026-02-01' }));
  it('latest on or before the date', () => expect(findRate(rates, 'USD', 'AED', '2026-01-20')).toEqual({ rate: 3.67, date: '2026-01-01' }));
  it('inverse', () => expect(findRate(rates, 'AED', 'USD')?.rate).toBeCloseTo(1 / 3.6725));
  it('falls back to a later user rate when none precedes the date', () => expect(findRate(rates, 'AED', 'NGN', '2026-01-01')).toEqual({ rate: 435, date: '2026-03-01' }));
  it('never fabricates: unknown pair or deleted rate → undefined', () => {
    expect(findRate(rates, 'AED', 'XAF')).toBeUndefined();
    expect(findRate(rates, 'GBP', 'AED')).toBeUndefined();
  });
});

describe('convertWithRates / consolidate', () => {
  it('converts with metadata', () => {
    expect(convertWithRates(10000, 'USD', 'AED', rates)).toEqual({ minor: 36725, converted: true, rate: 3.6725, rateDate: '2026-02-01' });
    expect(convertWithRates(10000, 'USD', 'XAF', rates)).toEqual({ minor: 0, converted: false });
    expect(convertWithRates(500, 'AED', 'AED', rates)).toEqual({ minor: 500, converted: true, rate: 1 });
  });
  it('consolidates mixed currencies and groups unconverted by currency', () => {
    const c = consolidate([{ minor: 100000, currency: 'AED' }, { minor: 10000, currency: 'USD' }, { minor: 5, currency: 'XAF' }, { minor: 7, currency: 'XAF' }], 'AED', rates);
    expect(c.totalMinor).toBe(136725);
    expect(c.unconverted).toEqual([{ currency: 'XAF', minor: 12 }]);
  });
});
