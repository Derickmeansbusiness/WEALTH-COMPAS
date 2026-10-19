import { describe, it, expect } from 'vitest';
import { parseDateLoose, guessMapping, parseRows, dedupeHash, rowsToTransactions, suggestCategory } from '@/domain/importer';
import { account, category } from './fixtures';

describe('parseDateLoose', () => {
  it('reads ISO, DD/MM/YYYY, YYYY/M/D and rejects garbage', () => {
    expect(parseDateLoose('2026-03-05')).toBe('2026-03-05');
    expect(parseDateLoose('2026-03-05T10:00:00Z')).toBe('2026-03-05');
    expect(parseDateLoose('05/03/2026')).toBe('2026-03-05');
    expect(parseDateLoose('5.3.2026')).toBe('2026-03-05');
    expect(parseDateLoose('2026/3/5')).toBe('2026-03-05');
    expect(parseDateLoose('not a date')).toBeNull();
  });
});

describe('guessMapping', () => {
  it('maps amount-style and debit/credit-style headers', () => {
    expect(guessMapping(['Date', 'Description', 'Amount', 'Category'])).toMatchObject({ date: 0, description: 1, amount: 2, category: 3 });
    const dc = guessMapping(['Posted Date', 'Details', 'Debit', 'Credit']);
    expect(dc.amount).toBe(-1);
    expect(dc.debit).toBe(2);
    expect(dc.credit).toBe(3);
    expect(dc.description).toBe(1);
  });
});

describe('parseRows', () => {
  it('signed amounts and a type column decide direction', () => {
    const csv = 'Date,Description,Amount,Type\n2026-03-01,Carrefour,-50.00,\n2026-03-02,Salary,"6,500.00",credit\n2026-03-03,Fee,10,debit\n2026-03-04,Zero,0,\nbad,x,1,';
    const { rows, errors } = parseRows(csv, guessMapping(['Date', 'Description', 'Amount', 'Type']), 'AED');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ date: '2026-03-01', amountMinor: 5000, direction: 'out', description: 'Carrefour' });
    expect(rows[1]).toMatchObject({ amountMinor: 650000, direction: 'in' });
    expect(rows[2]).toMatchObject({ amountMinor: 1000, direction: 'out' });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/Row 5: unreadable date/);
  });
  it('debit/credit columns', () => {
    const csv = 'Date,Details,Debit,Credit\n01/03/2026,Rent,2200.00,\n02/03/2026,Pay,,6500\n03/03/2026,Nothing,,';
    const { rows, errors } = parseRows(csv, guessMapping(['Date', 'Details', 'Debit', 'Credit']), 'AED');
    expect(rows.map((r) => [r.amountMinor, r.direction])).toEqual([[220000, 'out'], [650000, 'in']]);
    expect(errors[0]).toMatch(/no debit or credit/);
  });
});

describe('dedupe', () => {
  const acc = account({ id: 'acc' });
  const cats = [category({ id: 'food', key: 'food' }), category({ id: 'other', key: 'other_expense' }), category({ id: 'salary', key: 'salary', kind: 'income' }), category({ id: 'oi', key: 'other_income', kind: 'income' })];
  it('dedupeHash is stable and normalises whitespace/case', () => {
    expect(dedupeHash('acc', '2026-03-01', 5000, 'out', 'Carrefour  Mall')).toBe(dedupeHash('acc', '2026-03-01', 5000, 'out', 'carrefour mall'));
    expect(dedupeHash('acc', '2026-03-01', 5000, 'out', 'a')).not.toBe(dedupeHash('acc', '2026-03-01', 5000, 'in', 'a'));
  });
  it('skips rows already imported and duplicates within the file', () => {
    const csv = 'Date,Description,Amount\n2026-03-01,Carrefour,-50\n2026-03-01,Carrefour,-50\n2026-03-02,Payroll salary,6500\n2026-03-03,Unknown shop,-20';
    const { rows } = parseRows(csv, guessMapping(['Date', 'Description', 'Amount']), 'AED');
    const existing = new Set([dedupeHash('acc', '2026-03-03', 2000, 'out', 'Unknown shop')]);
    const { transactions, duplicates } = rowsToTransactions(rows, acc, cats, existing, 'batch');
    expect(transactions).toHaveLength(2);
    expect(duplicates).toHaveLength(2);
    expect(transactions[0]).toMatchObject({ type: 'expense', categoryId: 'food', accountId: 'acc', importBatchId: 'batch', tags: ['imported'], status: 'cleared' });
    expect(transactions[1]).toMatchObject({ type: 'income', categoryId: 'salary' });
    expect(transactions[0]!.dedupeHash).toBe(dedupeHash('acc', '2026-03-01', 5000, 'out', 'Carrefour'));
  });
  it('falls back to the other category', () => {
    const { rows } = parseRows('Date,Description,Amount\n2026-03-03,Zzz,-20', guessMapping(['Date', 'Description', 'Amount']), 'AED');
    expect(rowsToTransactions(rows, acc, cats, new Set(), 'b').transactions[0]!.categoryId).toBe('other');
  });
});

describe('suggestCategory', () => {
  const cats = [category({ id: 'food', key: 'food' }), category({ id: 'transport', key: 'transport' }), category({ id: 'remit', key: 'remittances' }), category({ id: 'subs', key: 'subscriptions' }), category({ id: 'salary', key: 'salary', kind: 'income' })];
  it('matches keywords by kind', () => {
    expect(suggestCategory('CARREFOUR MALL OF EMIRATES', cats, 'expense')?.id).toBe('food');
    expect(suggestCategory('Careem ride', cats, 'expense')?.id).toBe('transport');
    expect(suggestCategory('Al Ansari Exchange', cats, 'expense')?.id).toBe('remit');
    expect(suggestCategory('Netflix.com', cats, 'expense')?.id).toBe('subs');
    expect(suggestCategory('WPS salary', cats, 'income')?.id).toBe('salary');
    expect(suggestCategory('WPS salary', cats, 'expense')).toBeUndefined();
    expect(suggestCategory('qwerty', cats, 'expense')).toBeUndefined();
  });
});
