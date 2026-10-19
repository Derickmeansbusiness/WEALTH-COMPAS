import { describe, it, expect } from 'vitest';
import { computeNetWorth } from '@/domain/networth';
import { account, tx, investment, valuation, asset, liability, rate } from './fixtures';

const bank = account({ id: 'bank', openingBalanceMinor: 100000 });
const card = account({ id: 'card', type: 'credit_card', openingBalanceMinor: -30000, isLiquid: false });
const excluded = account({ id: 'ex', openingBalanceMinor: 99900, includeInNetWorth: false });
const archived = account({ id: 'arch', openingBalanceMinor: 55500, archived: true });
const inv1 = investment({ id: 'i1' });
const inv2 = investment({ id: 'i2' });
const txs = [
  tx({ type: 'investment_buy', amountMinor: 100000, quantity: 1, date: '2026-01-05', investmentId: 'i1' }),
  tx({ type: 'investment_buy', amountMinor: 100000, quantity: 1, date: '2026-01-05', investmentId: 'i2' }),
  tx({ type: 'debt_payment', amountMinor: 50000, principalMinor: 50000, interestMinor: 0, date: '2026-02-05', accountId: 'bank', liabilityId: 'loan' }),
];
const vals = [valuation({ investmentId: 'i2', date: '2026-02-01', valueMinor: 150000 })];
const assets = [asset({ id: 'car', valueMinor: 500000, isLiquid: false }), asset({ id: 'gold', valueMinor: 20000, isLiquid: true })];
const liabs = [liability({ id: 'loan', openingBalanceMinor: 200000 }), liability({ id: 'closed', openingBalanceMinor: 999999, closedAt: 'x' })];

describe('computeNetWorth', () => {
  it('assets − liabilities with liquid/illiquid split and credit balances as liabilities', () => {
    const nw = computeNetWorth({ reporting: 'AED', accounts: [bank, card, excluded, archived], transactions: txs, investments: [inv1, inv2], valuations: vals, assets, liabilities: liabs, rates: [] });
    expect(nw.accountsMinor).toBe(50000); // bank after the 50,000 debt payment
    expect(nw.creditBalancesMinor).toBe(30000);
    expect(nw.cashMinor).toBe(50000);
    expect(nw.investmentsMinor).toBe(250000);
    expect(nw.investmentsAtCostBasisCount).toBe(1);
    expect(nw.otherAssetsMinor).toBe(520000);
    expect(nw.totalAssetsMinor).toBe(50000 + 250000 + 520000);
    expect(nw.liabilitiesMinor).toBe(150000 + 30000);
    expect(nw.netWorthMinor).toBe(820000 - 180000);
    expect(nw.liquidAssetsMinor).toBe(50000 + 20000);
    expect(nw.illiquidAssetsMinor).toBe(820000 - 70000);
    expect(nw.unconverted).toEqual([]);
  });
  it('asOf recomputes history', () => {
    const nw = computeNetWorth({ reporting: 'AED', accounts: [bank], transactions: txs, investments: [inv2], valuations: vals, assets: [], liabilities: [liabs[0]!], rates: [], asOf: '2026-01-31' });
    expect(nw.accountsMinor).toBe(100000);
    expect(nw.investmentsMinor).toBe(100000); // valuation not yet recorded → cost basis
    expect(nw.liabilitiesMinor).toBe(200000);
    expect(nw.netWorthMinor).toBe(0);
  });
  it('lists amounts without an exchange rate instead of guessing', () => {
    const usd = account({ id: 'usd', currency: 'USD', openingBalanceMinor: 10000 });
    const nw = computeNetWorth({ reporting: 'AED', accounts: [bank, usd], transactions: [], investments: [], valuations: [], assets: [], liabilities: [liability({ id: 'eur', currency: 'EUR', openingBalanceMinor: 5000 })], rates: [] });
    expect(nw.accountsMinor).toBe(100000);
    expect(nw.unconverted).toEqual(expect.arrayContaining([{ currency: 'USD', minor: 10000, kind: 'accounts' }, { currency: 'EUR', minor: 5000, kind: 'liabilities' }]));
    expect(nw.netWorthMinor).toBe(100000);
  });
  it('converts with user-supplied rates', () => {
    const usd = account({ id: 'usd', currency: 'USD', openingBalanceMinor: 10000 });
    const nw = computeNetWorth({ reporting: 'AED', accounts: [usd], transactions: [], investments: [], valuations: [], assets: [], liabilities: [], rates: [rate({ base: 'USD', quote: 'AED', rate: 3.6725 })] });
    expect(nw.accountsMinor).toBe(36725);
    expect(nw.unconverted).toEqual([]);
  });
  it('goal earmarks never double count: a transfer into a savings account leaves net worth unchanged', () => {
    const savings = account({ id: 'sav', type: 'savings', openingBalanceMinor: 0 });
    const before = computeNetWorth({ reporting: 'AED', accounts: [bank, savings], transactions: [], investments: [], valuations: [], assets: [], liabilities: [], rates: [] });
    const after = computeNetWorth({ reporting: 'AED', accounts: [bank, savings], transactions: [tx({ type: 'transfer', amountMinor: 40000, date: '2026-02-01', accountId: 'bank', toAccountId: 'sav', goalId: 'g' })], investments: [], valuations: [], assets: [], liabilities: [], rates: [] });
    expect(after.netWorthMinor).toBe(before.netWorthMinor);
    expect(after.cashMinor).toBe(100000);
  });
});
