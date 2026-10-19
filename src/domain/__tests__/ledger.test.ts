import { describe, it, expect } from 'vitest';
import { accountEffect, accountBalance, balancesByAccount, periodTotals, spendingByCategory, incomeByCategory, monthlySeries, percentChange, validateTransaction, isIncome, spendingAmount, wealthBuildingAmount } from '@/domain/ledger';
import { account, tx, category } from './fixtures';

const A = account({ id: 'A', openingBalanceMinor: 100000 });
const B = account({ id: 'B', openingBalanceMinor: 0, currency: 'USD' });
const C = account({ id: 'C', openingBalanceMinor: 0 });

describe('accountEffect', () => {
  it('income and investment income credit the account', () => {
    expect(accountEffect(tx({ type: 'income', amountMinor: 500, date: '2026-01-02', accountId: 'A' }), 'A')).toBe(500);
    expect(accountEffect(tx({ type: 'investment_income', amountMinor: 50, date: '2026-01-02', accountId: 'A' }), 'A')).toBe(50);
    expect(accountEffect(tx({ type: 'income', amountMinor: 500, date: '2026-01-02', accountId: 'A' }), 'B')).toBe(0);
  });
  it('expense debits', () => {
    expect(accountEffect(tx({ type: 'expense', amountMinor: 300, date: '2026-01-02', accountId: 'A' }), 'A')).toBe(-300);
  });
  it('transfer debits source and credits destination, cross-currency uses toAmountMinor', () => {
    const t = tx({ type: 'transfer', amountMinor: 36725, date: '2026-01-02', accountId: 'A', toAccountId: 'B', toAmountMinor: 10000 });
    expect(accountEffect(t, 'A')).toBe(-36725);
    expect(accountEffect(t, 'B')).toBe(10000);
    const same = tx({ type: 'transfer', amountMinor: 1000, date: '2026-01-02', accountId: 'A', toAccountId: 'C' });
    expect(accountEffect(same, 'C')).toBe(1000);
  });
  it('investment buy debits amount + fee; sell credits amount − fee', () => {
    expect(accountEffect(tx({ type: 'investment_buy', amountMinor: 1000, feeMinor: 10, date: '2026-01-02', accountId: 'A', investmentId: 'i' }), 'A')).toBe(-1010);
    expect(accountEffect(tx({ type: 'investment_sell', amountMinor: 1200, feeMinor: 20, date: '2026-01-02', accountId: 'A', investmentId: 'i' }), 'A')).toBe(1180);
    expect(accountEffect(tx({ type: 'investment_buy', amountMinor: 1000, date: '2026-01-02', accountId: null, investmentId: 'i' }), 'A')).toBe(0);
  });
  it('debt payment debits the full payment; adjustment is signed', () => {
    expect(accountEffect(tx({ type: 'debt_payment', amountMinor: 500, principalMinor: 400, interestMinor: 100, date: '2026-01-02', accountId: 'A', liabilityId: 'l' }), 'A')).toBe(-500);
    expect(accountEffect(tx({ type: 'adjustment', amountMinor: -250, date: '2026-01-02', accountId: 'A' }), 'A')).toBe(-250);
    expect(accountEffect(tx({ type: 'adjustment', amountMinor: 250, date: '2026-01-02', accountId: 'A' }), 'A')).toBe(250);
  });
  it('expected and deleted transactions have no effect', () => {
    expect(accountEffect(tx({ type: 'income', amountMinor: 500, date: '2026-01-02', accountId: 'A', status: 'expected' }), 'A')).toBe(0);
    expect(accountEffect(tx({ type: 'income', amountMinor: 500, date: '2026-01-02', accountId: 'A', deletedAt: 'x' }), 'A')).toBe(0);
  });
});

describe('balances', () => {
  const txs = [
    tx({ type: 'income', amountMinor: 650000, date: '2026-01-25', accountId: 'A' }),
    tx({ type: 'expense', amountMinor: 220000, date: '2026-02-01', accountId: 'A' }),
    tx({ type: 'transfer', amountMinor: 50000, date: '2026-02-02', accountId: 'A', toAccountId: 'C' }),
    tx({ type: 'income', amountMinor: 999, date: '2026-02-03', accountId: 'A', status: 'expected' }),
  ];
  it('accountBalance sums opening + effects with asOf', () => {
    expect(accountBalance(A, txs)).toBe(100000 + 650000 - 220000 - 50000);
    expect(accountBalance(A, txs, '2026-01-31')).toBe(750000);
    expect(accountBalance(C, txs)).toBe(50000);
  });
  it('balancesByAccount matches accountBalance for each account', () => {
    const m = balancesByAccount([A, B, C], txs);
    expect(m.get('A')).toBe(accountBalance(A, txs));
    expect(m.get('C')).toBe(50000);
    expect(m.get('B')).toBe(0);
  });
});

describe('periodTotals and classification', () => {
  const txs = [
    tx({ type: 'income', amountMinor: 6000, date: '2026-03-01', accountId: 'A' }),
    tx({ type: 'investment_income', amountMinor: 100, date: '2026-03-02', accountId: 'A' }),
    tx({ type: 'expense', amountMinor: 2000, date: '2026-03-03', accountId: 'A' }),
    tx({ type: 'transfer', amountMinor: 900, date: '2026-03-03', accountId: 'A', toAccountId: 'C' }),
    tx({ type: 'investment_buy', amountMinor: 500, feeMinor: 5, date: '2026-03-04', accountId: 'A', investmentId: 'i' }),
    tx({ type: 'debt_payment', amountMinor: 400, principalMinor: 300, interestMinor: 80, feeMinor: 20, date: '2026-03-05', accountId: 'A', liabilityId: 'l' }),
    tx({ type: 'income', amountMinor: 1000, date: '2026-03-20', accountId: 'A', status: 'expected' }),
    tx({ type: 'expense', amountMinor: 9999, date: '2026-04-01', accountId: 'A' }),
  ];
  it('isIncome / spendingAmount / wealthBuildingAmount', () => {
    expect(isIncome(txs[1]!)).toBe(true);
    expect(spendingAmount(txs[3]!)).toBe(0);
    expect(spendingAmount(txs[5]!)).toBe(100);
    expect(wealthBuildingAmount(txs[4]!)).toBe(500);
    expect(wealthBuildingAmount(txs[5]!)).toBe(300);
  });
  it('computes totals: transfers, principal and investment purchases are not spending', () => {
    const t = periodTotals(txs, '2026-03-01', '2026-03-31');
    expect(t.incomeMinor).toBe(6100);
    expect(t.spendingMinor).toBe(2100);
    expect(t.netMinor).toBe(4000);
    expect(t.investedMinor).toBe(500);
    expect(t.debtPrincipalMinor).toBe(300);
    expect(t.expectedIncomeMinor).toBe(1000);
    expect(t.count).toBe(6);
  });
});

describe('category grouping', () => {
  const food = category({ id: 'food', key: 'food' });
  const transport = category({ id: 'transport', key: 'transport' });
  const debtCat = category({ id: 'debt', key: 'debt_interest' });
  const salary = category({ id: 'salary', key: 'salary', kind: 'income' });
  void food; void transport; void debtCat; void salary;
  const txs = [
    tx({ type: 'expense', amountMinor: 1000, date: '2026-03-01', accountId: 'A', categoryId: 'food' }),
    tx({ type: 'expense', amountMinor: 300, date: '2026-03-02', accountId: 'A', categoryId: 'food', splits: [{ categoryId: 'food', amountMinor: 100 }, { categoryId: 'transport', amountMinor: 200 }] }),
    tx({ type: 'debt_payment', amountMinor: 400, principalMinor: 300, interestMinor: 80, feeMinor: 20, date: '2026-03-05', accountId: 'A', liabilityId: 'l' }),
    tx({ type: 'expense', amountMinor: 50, date: '2026-03-06', accountId: 'A', categoryId: null }),
    tx({ type: 'income', amountMinor: 5000, date: '2026-03-01', accountId: 'A', categoryId: 'salary' }),
    tx({ type: 'income', amountMinor: 200, date: '2026-03-01', accountId: 'A', categoryId: 'salary', status: 'expected' }),
  ];
  it('spendingByCategory honours splits and routes debt interest', () => {
    const m = spendingByCategory(txs, '2026-03-01', '2026-03-31', 'debt');
    expect(m.get('food')).toBe(1100);
    expect(m.get('transport')).toBe(200);
    expect(m.get('debt')).toBe(100);
    expect(m.get('uncategorised')).toBe(50);
  });
  it('incomeByCategory excludes expected', () => {
    expect(incomeByCategory(txs, '2026-03-01', '2026-03-31').get('salary')).toBe(5000);
  });
  it('monthlySeries fills requested months', () => {
    const s = monthlySeries(txs, ['2026-02', '2026-03']);
    expect(s[0]).toEqual({ month: '2026-02', incomeMinor: 0, spendingMinor: 0, netMinor: 0, investedMinor: 0 });
    expect(s[1]!.incomeMinor).toBe(5000);
    expect(s[1]!.spendingMinor).toBe(1450);
    expect(s[1]!.netMinor).toBe(3550);
  });
});

describe('percentChange', () => {
  it('returns null for a zero baseline instead of fabricating a rate', () => {
    expect(percentChange(100, 0)).toBeNull();
    expect(percentChange(110, 100)).toBeCloseTo(10);
    expect(percentChange(90, 100)).toBeCloseTo(-10);
  });
});

describe('validateTransaction', () => {
  const accounts = [A, B, C];
  it('accepts a sane expense', () => {
    expect(validateTransaction(tx({ type: 'expense', amountMinor: 100, date: '2026-01-02', accountId: 'A' }), accounts)).toEqual([]);
  });
  it('rejects zero amount, bad date, missing account, currency mismatch', () => {
    const errs = validateTransaction(tx({ type: 'expense', amountMinor: 0, date: '2026/01/02', accountId: 'B', currency: 'AED' }), accounts);
    expect(errs.join(' ')).toMatch(/greater than zero/);
    expect(errs.join(' ')).toMatch(/YYYY-MM-DD/);
    expect(errs.join(' ')).toMatch(/must match the account currency \(USD\)/);
    expect(validateTransaction(tx({ type: 'expense', amountMinor: 1, date: '2026-01-02', accountId: null }), accounts).join(' ')).toMatch(/choose an account/i);
  });
  it('rejects transfer to same account and cross-currency without received amount', () => {
    expect(validateTransaction(tx({ type: 'transfer', amountMinor: 100, date: '2026-01-02', accountId: 'A', toAccountId: 'A' }), accounts).join(' ')).toMatch(/must differ/);
    expect(validateTransaction(tx({ type: 'transfer', amountMinor: 100, date: '2026-01-02', accountId: 'A', toAccountId: 'B' }), accounts).join(' ')).toMatch(/destination currency/);
    expect(validateTransaction(tx({ type: 'transfer', amountMinor: 100, date: '2026-01-02', accountId: 'A', toAccountId: 'B', toAmountMinor: 27 }), accounts)).toEqual([]);
    expect(validateTransaction(tx({ type: 'transfer', amountMinor: 100, date: '2026-01-02', accountId: 'A' }), accounts).join(' ')).toMatch(/destination account/);
  });
  it('rejects debt payment whose parts do not sum, or without liability', () => {
    const errs = validateTransaction(tx({ type: 'debt_payment', amountMinor: 500, principalMinor: 300, interestMinor: 100, date: '2026-01-02', accountId: 'A' }), accounts);
    expect(errs.join(' ')).toMatch(/must equal the payment amount/);
    expect(errs.join(' ')).toMatch(/choose the debt/);
    expect(validateTransaction(tx({ type: 'debt_payment', amountMinor: 500, principalMinor: 400, interestMinor: 100, feeMinor: 0, date: '2026-01-02', accountId: 'A', liabilityId: 'l' }), accounts)).toEqual([]);
  });
  it('rejects splits that do not add up or contain zero', () => {
    expect(validateTransaction(tx({ type: 'expense', amountMinor: 100, date: '2026-01-02', accountId: 'A', splits: [{ categoryId: 'x', amountMinor: 60 }, { categoryId: 'y', amountMinor: 30 }] }), accounts).join(' ')).toMatch(/add up/);
    expect(validateTransaction(tx({ type: 'expense', amountMinor: 100, date: '2026-01-02', accountId: 'A', splits: [{ categoryId: 'x', amountMinor: 100 }, { categoryId: 'y', amountMinor: 0 }] }), accounts).join(' ')).toMatch(/greater than zero/);
  });
  it('investment trades require an investment and may omit an account', () => {
    expect(validateTransaction(tx({ type: 'investment_buy', amountMinor: 100, date: '2026-01-02' }), accounts).join(' ')).toMatch(/choose the investment/);
    expect(validateTransaction(tx({ type: 'investment_buy', amountMinor: 100, date: '2026-01-02', investmentId: 'i' }), accounts)).toEqual([]);
  });
});
