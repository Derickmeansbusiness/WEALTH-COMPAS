import type { Account, CurrencyRate, Investment, InvestmentValuation, Liability, ManualAsset, Transaction } from '@/db/types';
import type { Minor } from '@/lib/money';
import { balancesByAccount } from './ledger';
import { computePosition } from './investments';
import { liabilityBalance } from './debts';
import { consolidate } from './fx';

export interface NetWorthBreakdown {
  currency: string;
  cashMinor: Minor; // liquid account balances (positive)
  accountsMinor: Minor; // all account balances in net worth (positive balances)
  creditBalancesMinor: Minor; // negative account balances (e.g. credit cards) counted as liabilities
  investmentsMinor: Minor;
  otherAssetsMinor: Minor;
  liquidAssetsMinor: Minor;
  illiquidAssetsMinor: Minor;
  totalAssetsMinor: Minor;
  liabilitiesMinor: Minor;
  netWorthMinor: Minor;
  unconverted: { currency: string; minor: Minor; kind: string }[];
  investmentsAtCostBasisCount: number;
}

export function computeNetWorth(input: {
  reporting: string;
  accounts: Account[];
  transactions: Transaction[];
  investments: Investment[];
  valuations: InvestmentValuation[];
  assets: ManualAsset[];
  liabilities: Liability[];
  rates: CurrencyRate[];
  asOf?: string;
}): NetWorthBreakdown {
  const { reporting, rates, asOf } = input;
  const unconverted: NetWorthBreakdown['unconverted'] = [];
  const balances = balancesByAccount(input.accounts, input.transactions, asOf);

  const accountItems: { minor: Minor; currency: string; liquid: boolean }[] = [];
  for (const a of input.accounts) {
    if (a.archived || a.deletedAt || !a.includeInNetWorth) continue;
    accountItems.push({ minor: balances.get(a.id) ?? 0, currency: a.currency, liquid: a.isLiquid });
  }
  const positive = consolidate(accountItems.filter((i) => i.minor > 0), reporting, rates);
  const negative = consolidate(accountItems.filter((i) => i.minor < 0).map((i) => ({ ...i, minor: -i.minor })), reporting, rates);
  const liquid = consolidate(accountItems.filter((i) => i.minor > 0 && i.liquid), reporting, rates);
  positive.unconverted.forEach((u) => unconverted.push({ ...u, kind: 'accounts' }));

  let costBasisCount = 0;
  const invItems = input.investments
    .filter((i) => !i.archived && !i.deletedAt)
    .map((i) => {
      const p = computePosition(i, input.transactions, input.valuations, asOf);
      if (p.valuationSource === 'cost_basis' && p.currentValueMinor > 0) costBasisCount++;
      return { minor: p.currentValueMinor, currency: i.currency };
    });
  const inv = consolidate(invItems, reporting, rates);
  inv.unconverted.forEach((u) => unconverted.push({ ...u, kind: 'investments' }));

  const assetItems = input.assets.filter((a) => !a.deletedAt).map((a) => ({ minor: a.valueMinor, currency: a.currency, liquid: a.isLiquid }));
  const other = consolidate(assetItems, reporting, rates);
  const otherLiquid = consolidate(assetItems.filter((a) => a.liquid), reporting, rates);
  other.unconverted.forEach((u) => unconverted.push({ ...u, kind: 'assets' }));

  const liabItems = input.liabilities.filter((l) => !l.deletedAt && !l.closedAt).map((l) => ({ minor: liabilityBalance(l, input.transactions, asOf), currency: l.currency }));
  const liab = consolidate(liabItems, reporting, rates);
  liab.unconverted.forEach((u) => unconverted.push({ ...u, kind: 'liabilities' }));

  const totalAssets = positive.totalMinor + inv.totalMinor + other.totalMinor;
  const liabilities = liab.totalMinor + negative.totalMinor;
  const liquidAssets = liquid.totalMinor + otherLiquid.totalMinor;
  return {
    currency: reporting,
    cashMinor: liquid.totalMinor,
    accountsMinor: positive.totalMinor,
    creditBalancesMinor: negative.totalMinor,
    investmentsMinor: inv.totalMinor,
    otherAssetsMinor: other.totalMinor,
    liquidAssetsMinor: liquidAssets,
    illiquidAssetsMinor: totalAssets - liquidAssets,
    totalAssetsMinor: totalAssets,
    liabilitiesMinor: liabilities,
    netWorthMinor: totalAssets - liabilities,
    unconverted,
    investmentsAtCostBasisCount: costBasisCount,
  };
}
