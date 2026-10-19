import { describe, it, expect } from 'vitest';
import { guessMapping, parseRows, rowsToTransactions, parseDateLoose, suggestCategory } from '@/domain/importer';
import { parseCSV, toCSV } from '@/lib/csv';
import type { Account, Category } from '@/db/types';

const base = { createdAt: '', updatedAt: '', syncStatus: 'local' as const };
const account: Account = { id: 'acc', name: 'Main', type: 'bank', currency: 'AED', openingBalanceMinor: 0, openingDate: '2026-01-01', includeInNetWorth: true, isLiquid: true, archived: false, sortOrder: 0, ...base };
const categories: Category[] = [
  { id: 'food', key: 'food', name: 'Food & Groceries', kind: 'expense', icon: 'x', color: '#000', essential: true, custom: false, sortOrder: 0, archived: false, ...base },
  { id: 'other', key: 'other_expense', name: 'Other', kind: 'expense', icon: 'x', color: '#000', essential: false, custom: false, sortOrder: 1, archived: false, ...base },
  { id: 'salary', key: 'salary', name: 'Salary', kind: 'income', icon: 'x', color: '#000', essential: false, custom: false, sortOrder: 2, archived: false, ...base },
];

describe('CSV import', () => {
  const csv = 'Date,Description,Amount\n25/09/2026,WPS SALARY,6500.00\n26/09/2026,"Carrefour, Deira",-245.50\n26/09/2026,"Carrefour, Deira",-245.50\n';
  it('guesses mapping from headers and parses dates/amounts', () => {
    const rows = parseCSV(csv);
    const map = guessMapping(rows[0]!);
    expect(map.date).toBe(0); expect(map.amount).toBe(2); expect(map.description).toBe(1);
    const parsed = parseRows(csv, map, 'AED');
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows).toHaveLength(3);
    expect(parsed.rows[0]).toMatchObject({ date: '2026-09-25', amountMinor: 650000, direction: 'in' });
    expect(parsed.rows[1]).toMatchObject({ date: '2026-09-26', amountMinor: 24550, direction: 'out', description: 'Carrefour, Deira' });
  });
  it('skips duplicates within the file and against existing hashes, and suggests categories', () => {
    const map = guessMapping(['Date', 'Description', 'Amount']);
    const { rows } = parseRows(csv, map, 'AED');
    const first = rowsToTransactions(rows, account, categories, new Set(), 'b1');
    expect(first.transactions).toHaveLength(2);
    expect(first.duplicates).toHaveLength(1);
    expect(first.transactions[0]!.type).toBe('income');
    expect(first.transactions[0]!.categoryId).toBe('salary');
    expect(first.transactions[1]!.categoryId).toBe('food');
    const existing = new Set(first.transactions.map((t) => t.dedupeHash!));
    const second = rowsToTransactions(rows, account, categories, existing, 'b2');
    expect(second.transactions).toHaveLength(0);
    expect(second.duplicates).toHaveLength(3);
  });
  it('handles debit/credit columns', () => {
    const text = 'Date,Details,Debit,Credit\n2026-10-01,Rent,2200,\n2026-10-02,Refund,,50\n';
    const map = guessMapping(['Date', 'Details', 'Debit', 'Credit']);
    expect(map.amount).toBe(-1);
    const { rows, errors } = parseRows(text, map, 'AED');
    expect(errors).toEqual([]);
    expect(rows[0]).toMatchObject({ amountMinor: 220000, direction: 'out' });
    expect(rows[1]).toMatchObject({ amountMinor: 5000, direction: 'in' });
  });
  it('parses loose dates and round-trips CSV quoting', () => {
    expect(parseDateLoose('5/3/2026')).toBe('2026-03-05');
    expect(parseDateLoose('2026-03-05T10:00:00Z')).toBe('2026-03-05');
    expect(parseDateLoose('nonsense')).toBeNull();
    const out = toCSV([['a', 'b,c', 'd"e']]);
    expect(parseCSV(out)[0]).toEqual(['a', 'b,c', 'd"e']);
    expect(suggestCategory('CARREFOUR MALL', categories, 'expense')?.id).toBe('food');
  });
});
