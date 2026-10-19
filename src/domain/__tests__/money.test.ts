import { describe, it, expect } from 'vitest';
import { parseMoney, formatMoney, convertMinor, allocate, percentOf, mulRatio } from '@/lib/money';

describe('money', () => {
  it('parses locale-tolerant input into minor units', () => {
    expect(parseMoney('1,250.50', 'AED')).toBe(125050);
    expect(parseMoney('1 250,50', 'EUR')).toBe(125050);
    expect(parseMoney('1250', 'AED')).toBe(125000);
    expect(parseMoney('0.1', 'AED')).toBe(10);
    expect(parseMoney('12', 'XAF')).toBe(12);
    expect(parseMoney('1.234', 'KWD')).toBe(1234);
    expect(parseMoney('abc', 'AED')).toBeNull();
    expect(parseMoney('-45.5', 'AED')).toBe(-4550);
  });
  it('formats with currency code and exponent', () => {
    expect(formatMoney(650000, 'AED')).toMatch(/AED\s?6,500\.00/);
    expect(formatMoney(12, 'XAF')).toMatch(/12/);
  });
  it('avoids floating point drift: 0.1 + 0.2', () => {
    const a = parseMoney('0.1', 'USD')!, b = parseMoney('0.2', 'USD')!;
    expect(a + b).toBe(30);
    expect(formatMoney(a + b, 'USD')).toMatch(/0\.30/);
  });
  it('converts currencies exactly with BigInt and exponent differences', () => {
    expect(convertMinor(100000, 'AED', 'NGN', 435)).toBe(43500000); // 1,000 AED → 435,000 NGN
    expect(convertMinor(100000, 'AED', 'XAF', 163.5)).toBe(163500); // XAF has 0 decimals
    expect(convertMinor(1000, 'KWD', 'USD', 3.25)).toBe(325); // 1.000 KWD → 3.25 USD
    expect(convertMinor(367250, 'AED', 'USD', 1 / 3.6725)).toBe(100000);
    expect(() => convertMinor(1, 'AED', 'USD', 0)).toThrow();
  });
  it('allocates proportionally while preserving the total', () => {
    const parts = allocate(100000, [1, 1, 1]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(100000);
    expect(parts).toEqual([33334, 33333, 33333]);
    expect(allocate(10, [0, 0])).toEqual([0, 0]);
  });
  it('percent helpers round half-up', () => {
    expect(percentOf(650000, 50)).toBe(325000);
    expect(mulRatio(1001, 1, 2)).toBe(501);
  });
});
