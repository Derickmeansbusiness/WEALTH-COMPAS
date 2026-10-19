import { describe, it, expect } from 'vitest';
import { generateDue, detectRecurring } from '@/domain/recurring';
import { rule, tx } from './fixtures';

describe('generateDue', () => {
  it('posts every due occurrence up to the date and advances the rule', () => {
    const r = rule({ id: 'r', nextDate: '2026-01-01', frequency: 'monthly' });
    const { transactions, rule: next } = generateDue(r, '2026-03-15');
    expect(transactions.map((t) => t.date)).toEqual(['2026-01-01', '2026-02-01', '2026-03-01']);
    expect(transactions.every((t) => t.recurringRuleId === 'r' && t.status === 'cleared' && t.amountMinor === 100000)).toBe(true);
    expect(new Set(transactions.map((t) => t.id)).size).toBe(3);
    expect(next.nextDate).toBe('2026-04-01');
    expect(next.lastGeneratedDate).toBe('2026-03-01');
  });
  it('nothing due → unchanged', () => {
    const r = rule({ nextDate: '2026-04-01' });
    const out = generateDue(r, '2026-03-15');
    expect(out.transactions).toEqual([]);
    expect(out.rule.nextDate).toBe('2026-04-01');
  });
  it('respects endDate, inactive rules and autoPost=false (expected)', () => {
    expect(generateDue(rule({ nextDate: '2026-01-01', endDate: '2026-02-01' }), '2026-06-01').transactions).toHaveLength(2);
    expect(generateDue(rule({ nextDate: '2026-01-01', active: false }), '2026-06-01').transactions).toHaveLength(0);
    const exp = generateDue(rule({ nextDate: '2026-01-01', autoPost: false }), '2026-01-01').transactions;
    expect(exp).toHaveLength(1);
    expect(exp[0]!.status).toBe('expected');
  });
  it('supports intervals and other frequencies', () => {
    expect(generateDue(rule({ nextDate: '2026-01-05', frequency: 'weekly', interval: 2 }), '2026-02-05').transactions.map((t) => t.date)).toEqual(['2026-01-05', '2026-01-19', '2026-02-02']);
    expect(generateDue(rule({ nextDate: '2025-01-01', frequency: 'yearly' }), '2026-12-31').transactions).toHaveLength(2);
  });
});

describe('detectRecurring', () => {
  it('finds ~monthly patterns with similar amounts and ignores irregular ones', () => {
    const regular = ['2026-01-06', '2026-02-06', '2026-03-06', '2026-04-06'].map((d, i) => tx({ type: 'expense', amountMinor: 3900 + i * 10, date: d, accountId: 'A', merchant: 'Netflix', categoryId: 'subs' }));
    const irregular = ['2026-01-01', '2026-01-03', '2026-04-20'].map((d) => tx({ type: 'expense', amountMinor: 2000, date: d, accountId: 'A', merchant: 'Cafe', categoryId: 'food' }));
    const tooFew = ['2026-01-01', '2026-02-01'].map((d) => tx({ type: 'expense', amountMinor: 2000, date: d, accountId: 'A', merchant: 'Gym', categoryId: 'fun' }));
    const alreadyRule = ['2026-01-01', '2026-02-01', '2026-03-01'].map((d) => tx({ type: 'expense', amountMinor: 2000, date: d, accountId: 'A', merchant: 'Rent', categoryId: 'housing', recurringRuleId: 'r' }));
    const found = detectRecurring([...regular, ...irregular, ...tooFew, ...alreadyRule]);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ merchant: 'Netflix', categoryId: 'subs', occurrences: 4, lastDate: '2026-04-06' });
    expect(found[0]!.averageIntervalDays).toBeGreaterThanOrEqual(28);
    expect(found[0]!.averageIntervalDays).toBeLessThanOrEqual(31);
  });
  it('ignores entries whose amounts differ by more than 15% of the median', () => {
    const txs = ['2026-01-06', '2026-02-06', '2026-03-06'].map((d, i) => tx({ type: 'expense', amountMinor: [1000, 5000, 20000][i]!, date: d, accountId: 'A', merchant: 'Shop', categoryId: 'x' }));
    expect(detectRecurring(txs)).toEqual([]);
  });
});
