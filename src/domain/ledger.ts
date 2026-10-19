import type { Account, Category, Transaction, ID } from '@/db/types';
import type { Minor } from '@/lib/money';
import { inRange, monthKey } from '@/lib/dates';

/** Signed effect of a transaction on a given account's balance, in that account's currency. */
export function accountEffect(tx: Transaction, accountId: ID): Minor {
  if (tx.deletedAt) return 0;
  if (tx.status === 'expected') return 0;
  const fee = tx.feeMinor ?? 0;
  switch (tx.type) {
    case 'income':
    case 'investment_income':
      return tx.accountId === accountId ? tx.amountMinor : 0;
    case 'expense':
      return tx.accountId === accountId ? -tx.amountMinor : 0;
    case 'transfer': {
      let d = 0;
      if (tx.accountId === accountId) d -= tx.amountMinor;
      if (tx.toAccountId === accountId) d += tx.toAmountMinor ?? tx.amountMinor;
      return d;
    }
    case 'investment_buy':
      return tx.accountId === accountId ? -(tx.amountMinor + fee) : 0;
    case 'investment_sell':
      return tx.accountId === accountId ? tx.amountMinor - fee : 0;
    case 'debt_payment':
      return tx.accountId === accountId ? -tx.amountMinor : 0;
    case 'adjustment':
      return tx.accountId === accountId ? tx.amountMinor : 0; // signed
  }
}

export function accountBalance(account: Account, transactions: Transaction[], asOf?: string): Minor {
  let bal = account.openingBalanceMinor;
  for (const tx of transactions) {
    if (asOf && tx.date > asOf) continue;
    bal += accountEffect(tx, account.id);
  }
  return bal;
}

export function balancesByAccount(accounts: Account[], transactions: Transaction[], asOf?: string): Map<ID, Minor> {
  const map = new Map<ID, Minor>();
  for (const a of accounts) map.set(a.id, a.openingBalanceMinor);
  for (const tx of transactions) {
    if (tx.deletedAt || tx.status === 'expected') continue;
    if (asOf && tx.date > asOf) continue;
    const touched = new Set<ID>();
    if (tx.accountId) touched.add(tx.accountId);
    if (tx.toAccountId) touched.add(tx.toAccountId);
    for (const id of touched) {
      if (!map.has(id)) continue;
      map.set(id, map.get(id)! + accountEffect(tx, id));
    }
  }
  return map;
}

export const isLive = (tx: Transaction) => !tx.deletedAt;
export const isCleared = (tx: Transaction) => isLive(tx) && tx.status === 'cleared';

/** Does this transaction count as INCOME (money earned, not moved)? */
export function isIncome(tx: Transaction): boolean {
  return tx.type === 'income' || tx.type === 'investment_income';
}
/** Consumption spending: ordinary expenses plus the interest/fee portion of debt payments. Transfers, investment purchases and debt principal are NOT spending. */
export function spendingAmount(tx: Transaction): Minor {
  if (tx.type === 'expense') return tx.amountMinor;
  if (tx.type === 'debt_payment') return (tx.interestMinor ?? 0) + (tx.feeMinor ?? 0);
  return 0;
}
export function incomeAmount(tx: Transaction): Minor {
  return isIncome(tx) ? tx.amountMinor : 0;
}
/** Money set aside into wealth: investment purchases + debt principal repaid. (Goal contributions are tracked separately.) */
export function wealthBuildingAmount(tx: Transaction): Minor {
  if (tx.type === 'investment_buy') return tx.amountMinor;
  if (tx.type === 'debt_payment') return tx.principalMinor ?? 0;
  return 0;
}

export interface PeriodTotals {
  incomeMinor: Minor;
  spendingMinor: Minor;
  netMinor: Minor;
  investedMinor: Minor;
  debtPrincipalMinor: Minor;
  expectedIncomeMinor: Minor;
  count: number;
}
export function periodTotals(transactions: Transaction[], start: string, end: string): PeriodTotals {
  const t: PeriodTotals = { incomeMinor: 0, spendingMinor: 0, netMinor: 0, investedMinor: 0, debtPrincipalMinor: 0, expectedIncomeMinor: 0, count: 0 };
  for (const tx of transactions) {
    if (!isLive(tx) || !inRange(tx.date, start, end)) continue;
    if (tx.status === 'expected') {
      if (isIncome(tx)) t.expectedIncomeMinor += tx.amountMinor;
      continue;
    }
    t.count++;
    t.incomeMinor += incomeAmount(tx);
    t.spendingMinor += spendingAmount(tx);
    if (tx.type === 'investment_buy') t.investedMinor += tx.amountMinor;
    if (tx.type === 'debt_payment') t.debtPrincipalMinor += tx.principalMinor ?? 0;
  }
  t.netMinor = t.incomeMinor - t.spendingMinor;
  return t;
}

/** Spending by category for a period, honouring split transactions and routing debt interest to the given category id. */
export function spendingByCategory(transactions: Transaction[], start: string, end: string, debtInterestCategoryId?: ID | null): Map<ID, Minor> {
  const map = new Map<ID, Minor>();
  const bump = (id: ID, amt: Minor) => map.set(id, (map.get(id) ?? 0) + amt);
  for (const tx of transactions) {
    if (!isCleared(tx) || !inRange(tx.date, start, end)) continue;
    if (tx.type === 'expense') {
      if (tx.splits && tx.splits.length > 0) for (const s of tx.splits) bump(s.categoryId, s.amountMinor);
      else bump(tx.categoryId ?? 'uncategorised', tx.amountMinor);
    } else if (tx.type === 'debt_payment') {
      const cost = (tx.interestMinor ?? 0) + (tx.feeMinor ?? 0);
      if (cost > 0) bump(debtInterestCategoryId ?? tx.categoryId ?? 'uncategorised', cost);
    }
  }
  return map;
}
export function incomeByCategory(transactions: Transaction[], start: string, end: string): Map<ID, Minor> {
  const map = new Map<ID, Minor>();
  for (const tx of transactions) {
    if (!isCleared(tx) || !inRange(tx.date, start, end) || !isIncome(tx)) continue;
    const id = tx.categoryId ?? 'uncategorised';
    map.set(id, (map.get(id) ?? 0) + tx.amountMinor);
  }
  return map;
}

export interface MonthPoint { month: string; incomeMinor: Minor; spendingMinor: Minor; netMinor: Minor; investedMinor: Minor }
export function monthlySeries(transactions: Transaction[], months: string[]): MonthPoint[] {
  const byMonth = new Map<string, MonthPoint>();
  for (const m of months) byMonth.set(m, { month: m, incomeMinor: 0, spendingMinor: 0, netMinor: 0, investedMinor: 0 });
  for (const tx of transactions) {
    if (!isCleared(tx)) continue;
    const p = byMonth.get(monthKey(tx.date));
    if (!p) continue;
    p.incomeMinor += incomeAmount(tx);
    p.spendingMinor += spendingAmount(tx);
    if (tx.type === 'investment_buy') p.investedMinor += tx.amountMinor;
  }
  for (const p of byMonth.values()) p.netMinor = p.incomeMinor - p.spendingMinor;
  return months.map((m) => byMonth.get(m)!);
}

export function categoryLookup(categories: Category[]): Map<ID, Category> {
  return new Map(categories.map((c) => [c.id, c]));
}
export function categoryByKey(categories: Category[], key: string): Category | undefined {
  return categories.find((c) => c.key === key);
}

/** Percentage change helper that refuses to fabricate a rate when the baseline is zero. */
export function percentChange(current: Minor, previous: Minor): number | null {
  if (previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

/** Sanity validation shared by the forms and the import pipeline. */
export function validateTransaction(tx: Transaction, accounts: Account[]): string[] {
  const errors: string[] = [];
  if (!Number.isInteger(tx.amountMinor)) errors.push('Amount must be a whole number of minor units.');
  if (tx.type !== 'adjustment' && tx.amountMinor <= 0) errors.push('Amount must be greater than zero.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tx.date)) errors.push('Date must be YYYY-MM-DD.');
  const acc = tx.accountId ? accounts.find((a) => a.id === tx.accountId) : undefined;
  const needsAccount = !['investment_buy', 'investment_sell', 'investment_income'].includes(tx.type);
  if (needsAccount && !acc) errors.push('Please choose an account.');
  if (acc && acc.currency !== tx.currency) errors.push(`Transaction currency must match the account currency (${acc.currency}).`);
  if (tx.type === 'transfer') {
    if (!tx.toAccountId) errors.push('Please choose a destination account.');
    if (tx.toAccountId && tx.toAccountId === tx.accountId) errors.push('Source and destination accounts must differ.');
    const to = accounts.find((a) => a.id === tx.toAccountId);
    if (to && acc && to.currency !== acc.currency && !(tx.toAmountMinor && tx.toAmountMinor > 0)) errors.push('Enter the amount received in the destination currency.');
  }
  if (tx.type === 'debt_payment') {
    const p = tx.principalMinor ?? 0, i = tx.interestMinor ?? 0, f = tx.feeMinor ?? 0;
    if (p < 0 || i < 0 || f < 0) errors.push('Principal, interest and fees cannot be negative.');
    if (p + i + f !== tx.amountMinor) errors.push('Principal + interest + fees must equal the payment amount.');
    if (!tx.liabilityId) errors.push('Please choose the debt being paid.');
  }
  if (tx.splits && tx.splits.length > 0) {
    const sum = tx.splits.reduce((a, s) => a + s.amountMinor, 0);
    if (sum !== tx.amountMinor) errors.push('Split amounts must add up to the total.');
    if (tx.splits.some((s) => s.amountMinor <= 0)) errors.push('Each split must be greater than zero.');
  }
  if ((tx.type === 'investment_buy' || tx.type === 'investment_sell') && !tx.investmentId) errors.push('Please choose the investment.');
  return errors;
}
