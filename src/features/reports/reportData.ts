import type { Finance } from '@/features/finance/useFinance';
import type { Period } from './periods';
import { formatMoney, type Minor } from '@/lib/money';
import { periodTotals, spendingByCategory, incomeByCategory, monthlySeries, accountBalance, accountEffect, isCleared, percentChange } from '@/domain/ledger';
import { computeUtilization, budgetPeriodRange } from '@/domain/budgets';
import { monthlyMinimum, paymentsForLiability } from '@/domain/debts';
import { computeNetWorth } from '@/domain/networth';
import { consolidate } from '@/domain/fx';
import { addDays, fromISODate, toISODate, formatMonth, formatDate, inRange } from '@/lib/dates';
import type { Transaction } from '@/db/types';

export type ReportId = 'statement' | 'income_expense' | 'categories' | 'cashflow' | 'budget' | 'savings' | 'investments' | 'debts' | 'networth' | 'projects' | 'annual';

export interface ReportTable { title: string; columns: string[]; rows: (string | number)[][]; align?: ('left' | 'right')[] }
export interface ReportKpi { label: string; value: string; tone?: 'up' | 'down' | 'neutral'; sub?: string }
export interface ReportChart { kind: 'bars' | 'donut' | 'trend' | 'multi'; title: string; data: Record<string, unknown>[]; lines?: { key: string; name: string; color: string }[]; dataKey?: string; color?: string }
export interface ReportModel {
  id: ReportId; title: string; periodLabel: string; generatedAt: string; currency: string;
  kpis: ReportKpi[]; charts: ReportChart[]; tables: ReportTable[]; notes: string[]; highlights: string[];
  /** main table used for CSV export */
  mainTableIndex: number;
}

export const REPORTS: { id: ReportId; title: string; blurb: string }[] = [
  { id: 'statement', title: 'Monthly Financial Statement', blurb: 'Income, spending, what was set aside, and the net result.' },
  { id: 'income_expense', title: 'Income & Expense Summary', blurb: 'Totals by source and category with month-over-month change.' },
  { id: 'categories', title: 'Spending Category Analysis', blurb: 'Where the money went, by share and versus the previous period.' },
  { id: 'cashflow', title: 'Cash Flow Report', blurb: 'Opening and closing balances per account, with money in and out.' },
  { id: 'budget', title: 'Budget Performance Report', blurb: 'Planned versus actual for the active budget.' },
  { id: 'savings', title: 'Savings Progress Report', blurb: 'Goal funding, contributions and projected completion.' },
  { id: 'investments', title: 'Investment Portfolio Report', blurb: 'Positions, cost basis, valuations, gains and income.' },
  { id: 'debts', title: 'Debt Summary', blurb: 'Balances, rates, minimums and repayments in the period.' },
  { id: 'networth', title: 'Net Worth Statement', blurb: 'Assets minus liabilities, liquid versus illiquid.' },
  { id: 'projects', title: 'Project Financial Report', blurb: 'Planned budget, actual spending and funding gaps per project.' },
  { id: 'annual', title: 'Annual Financial Review', blurb: 'Twelve months at a glance with highlights drawn from your records.' },
];

const DISCLAIMER = 'Figures are computed from the records you entered. Amounts in other currencies are listed separately where no manual exchange rate exists; nothing is estimated.';

function fmtFactory(currency: string, locale: string) {
  return (m: Minor, c = currency) => formatMoney(m, c, { locale });
}
function pctText(cur: Minor, prev: Minor): string {
  const p = percentChange(cur, prev);
  return p == null ? 'n/a (no previous data)' : `${p >= 0 ? '+' : ''}${p.toFixed(1)}%`;
}
function inReporting(f: Finance): Transaction[] { return f.transactions.filter((t) => t.currency === f.currency); }
function otherCurrencies(f: Finance, start: string, end: string): ReportTable | null {
  const others = f.transactions.filter((t) => t.currency !== f.currency && isCleared(t) && inRange(t.date, start, end));
  if (!others.length) return null;
  const byCur = new Map<string, { income: Minor; spending: Minor; count: number }>();
  for (const t of others) {
    const e = byCur.get(t.currency) ?? { income: 0, spending: 0, count: 0 };
    const tot = periodTotals([t], start, end);
    e.income += tot.incomeMinor; e.spending += tot.spendingMinor; e.count++;
    byCur.set(t.currency, e);
  }
  return { title: 'Records in other currencies (not converted)', columns: ['Currency', 'Records', 'Income', 'Spending'], rows: [...byCur].map(([c, v]) => [c, v.count, formatMoney(v.income, c), formatMoney(v.spending, c)]), align: ['left', 'right', 'right', 'right'] };
}

function base(f: Finance, id: ReportId, period: Period): ReportModel {
  return { id, title: REPORTS.find((r) => r.id === id)!.title, periodLabel: period.label, generatedAt: new Date().toISOString(), currency: f.currency, kpis: [], charts: [], tables: [], notes: [DISCLAIMER], highlights: [], mainTableIndex: 0 };
}

export function buildReport(f: Finance, id: ReportId, period: Period): ReportModel {
  switch (id) {
    case 'statement': return statement(f, period);
    case 'income_expense': return incomeExpense(f, period);
    case 'categories': return categories(f, period);
    case 'cashflow': return cashflow(f, period);
    case 'budget': return budget(f, period);
    case 'savings': return savings(f, period);
    case 'investments': return investments(f, period);
    case 'debts': return debts(f, period);
    case 'networth': return networth(f, period);
    case 'projects': return projects(f, period);
    case 'annual': return annual(f, period);
  }
}

function statement(f: Finance, p: Period): ReportModel {
  const r = base(f, 'statement', p);
  const fmt = fmtFactory(f.currency, f.locale);
  const txs = inReporting(f);
  const t = periodTotals(txs, p.start, p.end);
  const tp = periodTotals(txs, p.prevStart, p.prevEnd);
  const contribs = f.contributions.filter((c) => inRange(c.date, p.start, p.end) && f.goals.find((g) => g.id === c.goalId)?.currency === f.currency).reduce((a, c) => a + c.amountMinor, 0);
  const setAside = contribs + t.investedMinor + t.debtPrincipalMinor;
  r.kpis = [
    { label: 'Income', value: fmt(t.incomeMinor), sub: `vs previous ${pctText(t.incomeMinor, tp.incomeMinor)}` },
    { label: 'Spending', value: fmt(t.spendingMinor), sub: `vs previous ${pctText(t.spendingMinor, tp.spendingMinor)}` },
    { label: 'Net result', value: fmt(t.netMinor), tone: t.netMinor >= 0 ? 'up' : 'down' },
    { label: 'Set aside', value: fmt(setAside), sub: 'goals + investments + debt principal' },
  ];
  const catById = new Map(f.categories.map((c) => [c.id, c]));
  const inc = [...incomeByCategory(txs, p.start, p.end)].sort((a, b) => b[1] - a[1]);
  const spend = [...spendingByCategory(txs, p.start, p.end, f.debtInterestCat?.id)].sort((a, b) => b[1] - a[1]);
  r.tables = [
    { title: 'Summary', columns: ['Line', 'Amount'], rows: [['Income received', fmt(t.incomeMinor)], ['Expected income (not yet received)', fmt(t.expectedIncomeMinor)], ['Spending (incl. debt interest & fees)', fmt(t.spendingMinor)], ['Net cash result', fmt(t.netMinor)], ['Goal contributions', fmt(contribs)], ['Investment purchases', fmt(t.investedMinor)], ['Debt principal repaid', fmt(t.debtPrincipalMinor)], ['Total set aside', fmt(setAside)], ['Savings rate (net ÷ income)', t.incomeMinor > 0 ? `${((t.netMinor / t.incomeMinor) * 100).toFixed(1)}%` : 'n/a']], align: ['left', 'right'] },
    { title: 'Income by source', columns: ['Category', 'Amount', 'Share'], rows: inc.map(([id, m]) => [catById.get(id)?.name ?? 'Uncategorised', fmt(m), t.incomeMinor ? `${((m / t.incomeMinor) * 100).toFixed(1)}%` : '—']), align: ['left', 'right', 'right'] },
    { title: 'Spending by category', columns: ['Category', 'Amount', 'Share'], rows: spend.map(([id, m]) => [catById.get(id)?.name ?? 'Uncategorised', fmt(m), t.spendingMinor ? `${((m / t.spendingMinor) * 100).toFixed(1)}%` : '—']), align: ['left', 'right', 'right'] },
  ];
  const oc = otherCurrencies(f, p.start, p.end); if (oc) r.tables.push(oc);
  r.charts = [{ kind: 'donut', title: 'Spending breakdown', data: spend.slice(0, 8).map(([id, m]) => ({ name: catById.get(id)?.name ?? 'Uncategorised', value: m, color: catById.get(id)?.color ?? '#64748b' })) }];
  if (t.incomeMinor > 0) r.highlights.push(t.netMinor >= 0 ? `You lived within your means: spending was ${((t.spendingMinor / t.incomeMinor) * 100).toFixed(0)}% of income.` : `Spending exceeded income by ${fmt(-t.netMinor)} in this period.`);
  if (spend[0]) r.highlights.push(`${catById.get(spend[0][0])?.name ?? 'Uncategorised'} was the largest expense at ${fmt(spend[0][1])}.`);
  return r;
}

function incomeExpense(f: Finance, p: Period): ReportModel {
  const r = base(f, 'income_expense', p);
  const fmt = fmtFactory(f.currency, f.locale);
  const txs = inReporting(f);
  const series = monthlySeries(txs, p.months);
  const t = periodTotals(txs, p.start, p.end);
  r.kpis = [{ label: 'Income', value: fmt(t.incomeMinor) }, { label: 'Spending', value: fmt(t.spendingMinor) }, { label: 'Net', value: fmt(t.netMinor), tone: t.netMinor >= 0 ? 'up' : 'down' }, { label: 'Months', value: String(p.months.length) }];
  r.charts = [{ kind: 'bars', title: 'Income vs spending by month', data: series.map((m) => ({ ...m })) }];
  r.tables = [{ title: 'Monthly totals', columns: ['Month', 'Income', 'Spending', 'Net', 'Change in spending'], rows: series.map((m, i) => [formatMonth(m.month, f.locale), fmt(m.incomeMinor), fmt(m.spendingMinor), fmt(m.netMinor), i === 0 ? '—' : pctText(m.spendingMinor, series[i - 1]!.spendingMinor)]), align: ['left', 'right', 'right', 'right', 'right'] }];
  const catById = new Map(f.categories.map((c) => [c.id, c]));
  const inc = [...incomeByCategory(txs, p.start, p.end)].sort((a, b) => b[1] - a[1]);
  const incPrev = incomeByCategory(txs, p.prevStart, p.prevEnd);
  r.tables.push({ title: 'Income by source', columns: ['Source', 'This period', 'Previous', 'Change'], rows: inc.map(([id, m]) => [catById.get(id)?.name ?? 'Uncategorised', fmt(m), fmt(incPrev.get(id) ?? 0), pctText(m, incPrev.get(id) ?? 0)]), align: ['left', 'right', 'right', 'right'] });
  const oc = otherCurrencies(f, p.start, p.end); if (oc) r.tables.push(oc);
  const best = [...series].sort((a, b) => b.netMinor - a.netMinor)[0];
  if (best && series.length > 1) r.highlights.push(`${formatMonth(best.month, f.locale)} had the strongest net result (${fmt(best.netMinor)}).`);
  return r;
}

function categories(f: Finance, p: Period): ReportModel {
  const r = base(f, 'categories', p);
  const fmt = fmtFactory(f.currency, f.locale);
  const txs = inReporting(f);
  const catById = new Map(f.categories.map((c) => [c.id, c]));
  const cur = spendingByCategory(txs, p.start, p.end, f.debtInterestCat?.id);
  const prev = spendingByCategory(txs, p.prevStart, p.prevEnd, f.debtInterestCat?.id);
  const total = [...cur.values()].reduce((a, b) => a + b, 0);
  const prevTotal = [...prev.values()].reduce((a, b) => a + b, 0);
  const rows = [...cur].sort((a, b) => b[1] - a[1]);
  const essential = rows.filter(([id]) => catById.get(id)?.essential).reduce((a, [, m]) => a + m, 0);
  r.kpis = [{ label: 'Total spending', value: fmt(total), sub: `vs previous ${pctText(total, prevTotal)}` }, { label: 'Essential', value: fmt(essential), sub: total ? `${((essential / total) * 100).toFixed(0)}% of spending` : undefined }, { label: 'Discretionary', value: fmt(total - essential) }, { label: 'Categories used', value: String(rows.length) }];
  r.charts = [{ kind: 'donut', title: 'Share by category', data: rows.slice(0, 8).map(([id, m]) => ({ name: catById.get(id)?.name ?? 'Uncategorised', value: m, color: catById.get(id)?.color ?? '#64748b' })) }];
  r.tables = [{ title: 'Spending by category', columns: ['Category', 'Type', 'Amount', 'Share', 'Previous period', 'Change'], rows: rows.map(([id, m]) => [catById.get(id)?.name ?? 'Uncategorised', catById.get(id)?.essential ? 'Essential' : 'Discretionary', fmt(m), total ? `${((m / total) * 100).toFixed(1)}%` : '—', fmt(prev.get(id) ?? 0), pctText(m, prev.get(id) ?? 0)]), align: ['left', 'left', 'right', 'right', 'right', 'right'] }];
  const oc = otherCurrencies(f, p.start, p.end); if (oc) r.tables.push(oc);
  const biggestRise = rows.map(([id, m]) => ({ id, m, d: m - (prev.get(id) ?? 0), hadPrev: (prev.get(id) ?? 0) > 0 })).filter((x) => x.hadPrev).sort((a, b) => b.d - a.d)[0];
  if (biggestRise && biggestRise.d > 0) r.highlights.push(`${catById.get(biggestRise.id)?.name} rose the most versus the previous period (+${fmt(biggestRise.d)}).`);
  return r;
}

function cashflow(f: Finance, p: Period): ReportModel {
  const r = base(f, 'cashflow', p);
  const dayBefore = toISODate(addDays(fromISODate(p.start), -1));
  const rows: (string | number)[][] = [];
  for (const a of f.accounts.filter((a) => !a.archived)) {
    const opening = accountBalance(a, f.transactions, dayBefore);
    const closing = accountBalance(a, f.transactions, p.end);
    let inflow = 0, outflow = 0;
    for (const t of f.transactions) {
      if (!isCleared(t) || !inRange(t.date, p.start, p.end)) continue;
      const touches = t.accountId === a.id || t.toAccountId === a.id;
      if (!touches) continue;
      const eff = accountEffect(t, a.id);
      if (eff > 0) inflow += eff; else outflow += -eff;
    }
    rows.push([a.name, a.currency, formatMoney(opening, a.currency), formatMoney(inflow, a.currency), formatMoney(outflow, a.currency), formatMoney(closing, a.currency)]);
  }
  const fmt = fmtFactory(f.currency, f.locale);
  const txs = inReporting(f);
  const t = periodTotals(txs, p.start, p.end);
  const transfers = txs.filter((x) => isCleared(x) && x.type === 'transfer' && inRange(x.date, p.start, p.end)).reduce((a, x) => a + x.amountMinor, 0);
  r.kpis = [{ label: 'Money in (income)', value: fmt(t.incomeMinor) }, { label: 'Money out (spending)', value: fmt(t.spendingMinor) }, { label: 'Invested', value: fmt(t.investedMinor) }, { label: 'Moved between accounts', value: fmt(transfers), sub: 'not income or spending' }];
  r.tables = [{ title: 'Accounts', columns: ['Account', 'Currency', 'Opening', 'In', 'Out', 'Closing'], rows, align: ['left', 'left', 'right', 'right', 'right', 'right'] }];
  r.charts = [{ kind: 'bars', title: 'Income vs spending', data: monthlySeries(txs, p.months).map((m) => ({ ...m })) }];
  r.notes.push('Transfers between your own accounts appear as In on one account and Out on the other; they are never counted as income or spending.');
  return r;
}

function budget(f: Finance, p: Period): ReportModel {
  const r = base(f, 'budget', p);
  const fmt = fmtFactory(f.currency, f.locale);
  const b = f.activeBudget;
  if (!b) { r.notes.unshift('No active budget. Create one in the Budget Planner to see this report.'); r.tables = [{ title: 'Budget', columns: ['Status'], rows: [['No active budget']] }]; return r; }
  const catById = new Map(f.categories.map((c) => [c.id, c]));
  // One utilisation per month in the period (budget periods evaluated at mid-month)
  const perMonth = p.months.map((m) => {
    const at = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 15);
    return { month: m, u: computeUtilization(b, f.transactions, at, f.debtInterestCat?.id) };
  });
  const latest = perMonth[perMonth.length - 1]!.u;
  r.kpis = [{ label: 'Allocated', value: fmt(latest.totalAllocatedMinor), sub: `${budgetPeriodRange(b, new Date()).start} → ${budgetPeriodRange(b, new Date()).end}` }, { label: 'Spent', value: fmt(latest.totalSpentMinor) }, { label: 'Remaining', value: fmt(latest.totalRemainingMinor), tone: latest.totalRemainingMinor >= 0 ? 'up' : 'down' }, { label: 'Over limit', value: String(latest.categories.filter((c) => c.status === 'over').length), sub: 'categories' }];
  r.tables = [
    { title: `Category performance (${b.name}, latest period)`, columns: ['Category', 'Allocated', 'Rollover', 'Available', 'Spent', 'Remaining', 'Used'], rows: latest.categories.map((c) => [catById.get(c.categoryId)?.name ?? '?', fmt(c.allocatedMinor), fmt(c.rolloverMinor), fmt(c.availableMinor), fmt(c.spentMinor), fmt(c.remainingMinor), `${Math.round(c.ratio * 100)}%`]), align: ['left', 'right', 'right', 'right', 'right', 'right', 'right'] },
    { title: 'History by month', columns: ['Month', 'Allocated', 'Spent', 'Unbudgeted', 'Used'], rows: perMonth.map(({ month, u }) => [formatMonth(month, f.locale), fmt(u.totalAllocatedMinor), fmt(u.totalSpentMinor), fmt(u.unbudgetedSpendingMinor), `${Math.round(u.ratio * 100)}%`]), align: ['left', 'right', 'right', 'right', 'right'] },
  ];
  r.charts = [{ kind: 'multi', title: 'Allocated vs spent', data: perMonth.map(({ month, u }) => ({ label: formatMonth(month, f.locale).split(' ')[0], allocated: u.totalAllocatedMinor, spent: u.totalSpentMinor })), lines: [{ key: 'allocated', name: 'Allocated', color: '#101d30' }, { key: 'spent', name: 'Spent', color: '#c2410c' }] }];
  if (latest.unbudgetedSpendingMinor > 0) r.highlights.push(`${fmt(latest.unbudgetedSpendingMinor)} was spent in categories without a budget line.`);
  return r;
}

function savings(f: Finance, p: Period): ReportModel {
  const r = base(f, 'savings', p);
  const fmt = fmtFactory(f.currency, f.locale);
  const inPeriod = f.contributions.filter((c) => inRange(c.date, p.start, p.end));
  const total = inPeriod.reduce((a, c) => a + c.amountMinor, 0);
  const funded = f.goalStates.reduce((a, g) => a + g.progress.fundedMinor, 0);
  const target = f.goals.reduce((a, g) => a + g.targetMinor, 0);
  r.kpis = [{ label: 'Contributed this period', value: fmt(total) }, { label: 'Total funded', value: fmt(funded) }, { label: 'Total targets', value: fmt(target) }, { label: 'Goals', value: `${f.goals.filter((g) => !g.completedAt).length} active` }];
  r.tables = [{ title: 'Goals', columns: ['Goal', 'Target', 'Funded', 'Progress', 'Contributed this period', 'Monthly needed', 'Projected completion'], rows: f.goalStates.map(({ goal, progress }) => [goal.name, formatMoney(goal.targetMinor, goal.currency), formatMoney(progress.fundedMinor, goal.currency), `${Math.round(progress.ratio * 100)}%`, formatMoney(inPeriod.filter((c) => c.goalId === goal.id).reduce((a, c) => a + c.amountMinor, 0), goal.currency), progress.monthlyRequiredMinor == null ? (progress.complete ? 'Complete' : 'No target date') : formatMoney(progress.monthlyRequiredMinor, goal.currency), progress.projectedCompletionDate ? formatDate(progress.projectedCompletionDate, f.locale) : progress.complete ? '—' : 'No recent pace']), align: ['left', 'right', 'right', 'right', 'right', 'right', 'left'] }];
  const byMonth = p.months.map((m) => ({ month: m, contributions: f.contributions.filter((c) => c.date.slice(0, 7) === m).reduce((a, c) => a + c.amountMinor, 0) }));
  r.charts = [{ kind: 'trend', title: 'Contributions by month', data: byMonth, dataKey: 'contributions', color: '#087f63' }];
  r.notes.push('Goal money is earmarked inside your accounts; it is part of your cash balance and is not added to net worth a second time.');
  return r;
}

function investments(f: Finance, p: Period): ReportModel {
  const r = base(f, 'investments', p);
  const fmt = fmtFactory(f.currency, f.locale);
  const contributed = consolidate(f.positions.map((x) => ({ minor: x.position.contributedMinor, currency: x.investment.currency })), f.currency, f.rates);
  const unreal = consolidate(f.positions.map((x) => ({ minor: x.position.unrealizedGainMinor, currency: x.investment.currency })), f.currency, f.rates);
  const income = consolidate(f.positions.map((x) => ({ minor: x.position.incomeMinor, currency: x.investment.currency })), f.currency, f.rates);
  r.kpis = [{ label: 'Portfolio value', value: fmt(f.portfolio.totalMinor), sub: f.portfolio.unconverted.length ? `+ ${f.portfolio.unconverted.map((u) => formatMoney(u.minor, u.currency)).join(', ')} unconverted` : undefined }, { label: 'Contributed', value: fmt(contributed.totalMinor) }, { label: 'Unrealised gain', value: fmt(unreal.totalMinor), tone: unreal.totalMinor >= 0 ? 'up' : 'down' }, { label: 'Income received', value: fmt(income.totalMinor) }];
  const CAT: Record<string, string> = { stock: 'Stocks', etf: 'ETFs', mutual_fund: 'Mutual funds', bond: 'Bonds', fixed_deposit: 'Fixed deposits', treasury_bill: 'Treasury bills', real_estate: 'Real estate', business_equity: 'Business equity', gold: 'Gold', precious_metal: 'Precious metals', digital_asset: 'Digital assets', other: 'Other' };
  r.tables = [{ title: 'Positions', columns: ['Investment', 'Category', 'Currency', 'Contributed', 'Cost basis', 'Current value', 'Valuation', 'Unrealised', 'Realised', 'Income', 'Return'], rows: f.positions.map(({ investment: i, position: pos }) => [i.name, CAT[i.category] ?? i.category, i.currency, formatMoney(pos.contributedMinor, i.currency), formatMoney(pos.costBasisMinor, i.currency), formatMoney(pos.currentValueMinor, i.currency), pos.valuationSource === 'manual' ? `manual, ${formatDate(pos.valuationDate ?? '', f.locale)}` : 'at cost (no valuation)', formatMoney(pos.unrealizedGainMinor, i.currency), formatMoney(pos.realizedGainMinor, i.currency), formatMoney(pos.incomeMinor, i.currency), pos.simpleReturn == null ? '—' : `${(pos.simpleReturn * 100).toFixed(1)}%`]), align: ['left', 'left', 'left', 'right', 'right', 'right', 'left', 'right', 'right', 'right', 'right'] }];
  const byCat = new Map<string, Minor>();
  for (const x of f.positions) { const v = consolidate([{ minor: x.position.currentValueMinor, currency: x.investment.currency }], f.currency, f.rates).totalMinor; byCat.set(x.investment.category, (byCat.get(x.investment.category) ?? 0) + v); }
  const palette = ['#087f63', '#d9bc76', '#101d30', '#0e7490', '#7c3aed', '#b45309', '#64748b', '#15803d'];
  r.charts = [{ kind: 'donut', title: 'Allocation', data: [...byCat].map(([c, v], i) => ({ name: CAT[c] ?? c, value: v, color: palette[i % palette.length]! })) }];
  // Activity in period
  const act = f.transactions.filter((t) => isCleared(t) && t.investmentId && inRange(t.date, p.start, p.end));
  const bought = act.filter((t) => t.type === 'investment_buy').reduce((a, t) => a + t.amountMinor + (t.feeMinor ?? 0), 0);
  const sold = act.filter((t) => t.type === 'investment_sell').reduce((a, t) => a + t.amountMinor - (t.feeMinor ?? 0), 0);
  const inc = act.filter((t) => t.type === 'investment_income').reduce((a, t) => a + t.amountMinor, 0);
  r.tables.push({ title: 'Activity in period (face value, mixed currencies summed only when identical)', columns: ['Activity', 'Records', 'Amount'], rows: [['Purchases (incl. fees)', act.filter((t) => t.type === 'investment_buy').length, fmt(bought)], ['Sales (net of fees)', act.filter((t) => t.type === 'investment_sell').length, fmt(sold)], ['Dividends / interest', act.filter((t) => t.type === 'investment_income').length, fmt(inc)]], align: ['left', 'right', 'right'] });
  r.notes.push('Valuations are manual. No live market prices are used. Positions without a valuation are shown at cost basis.');
  return r;
}

function debts(f: Finance, p: Period): ReportModel {
  const r = base(f, 'debts', p);
  const fmt = fmtFactory(f.currency, f.locale);
  const open = f.debtStates;
  const total = consolidate(open.map((d) => ({ minor: d.balanceMinor, currency: d.liability.currency })), f.currency, f.rates);
  const payments = f.transactions.filter((t) => isCleared(t) && t.type === 'debt_payment' && inRange(t.date, p.start, p.end));
  const principal = payments.reduce((a, t) => a + (t.principalMinor ?? 0), 0);
  const interest = payments.reduce((a, t) => a + (t.interestMinor ?? 0) + (t.feeMinor ?? 0), 0);
  r.kpis = [{ label: 'Outstanding', value: fmt(total.totalMinor) }, { label: 'Principal repaid', value: fmt(principal), tone: 'up' }, { label: 'Interest & fees paid', value: fmt(interest), tone: 'down' }, { label: 'Monthly minimums', value: fmt(open.reduce((a, d) => a + (d.liability.currency === f.currency ? monthlyMinimum(d.liability) : 0), 0)) }];
  const TYPE: Record<string, string> = { personal_loan: 'Personal loan', credit_card: 'Credit card', mortgage: 'Mortgage', business_loan: 'Business loan', family_debt: 'Family debt', car_loan: 'Car loan', other: 'Other' };
  r.tables = [
    { title: 'Debts', columns: ['Debt', 'Creditor', 'Type', 'Balance', 'Rate', 'Minimum', 'Next due', 'Paid in period'], rows: open.map((d) => { const pays = paymentsForLiability(d.liability, f.transactions).filter((t) => inRange(t.date, p.start, p.end)); return [d.liability.name, d.liability.creditor, TYPE[d.liability.type] ?? d.liability.type, formatMoney(d.balanceMinor, d.liability.currency), `${d.liability.interestRateAnnual}%`, `${formatMoney(d.liability.minimumPaymentMinor, d.liability.currency)} / ${d.liability.frequency}`, d.liability.nextDueDate ? formatDate(d.liability.nextDueDate, f.locale) : '—', formatMoney(pays.reduce((a, t) => a + t.amountMinor, 0), d.liability.currency)]; }), align: ['left', 'left', 'left', 'right', 'right', 'right', 'left', 'right'] },
    { title: 'Payments in period', columns: ['Date', 'Debt', 'Total', 'Principal', 'Interest', 'Fees'], rows: payments.sort((a, b) => b.date.localeCompare(a.date)).map((t) => [formatDate(t.date, f.locale), f.liabilities.find((l) => l.id === t.liabilityId)?.name ?? '?', formatMoney(t.amountMinor, t.currency), formatMoney(t.principalMinor ?? 0, t.currency), formatMoney(t.interestMinor ?? 0, t.currency), formatMoney(t.feeMinor ?? 0, t.currency)]), align: ['left', 'left', 'right', 'right', 'right', 'right'] },
  ];
  r.notes.push('Principal repayment reduces the liability and your cash; only interest and fees are counted as spending.');
  const hi = [...open].sort((a, b) => b.liability.interestRateAnnual - a.liability.interestRateAnnual)[0];
  if (hi && hi.balanceMinor > 0) r.highlights.push(`${hi.liability.name} carries the highest rate (${hi.liability.interestRateAnnual}%); extra payments there save the most interest.`);
  return r;
}

function networth(f: Finance, p: Period): ReportModel {
  const r = base(f, 'networth', p);
  const fmt = fmtFactory(f.currency, f.locale);
  const nw = f.netWorth;
  const prevNw = computeNetWorth({ reporting: f.currency, accounts: f.accounts.filter((a) => !a.archived), transactions: f.transactions, investments: f.investments, valuations: f.valuations, assets: f.assets, liabilities: f.liabilities, rates: f.rates, asOf: p.prevEnd });
  r.kpis = [{ label: 'Net worth', value: fmt(nw.netWorthMinor), sub: `vs ${formatDate(p.prevEnd, f.locale)}: ${pctText(nw.netWorthMinor, prevNw.netWorthMinor)}` }, { label: 'Total assets', value: fmt(nw.totalAssetsMinor) }, { label: 'Total liabilities', value: fmt(nw.liabilitiesMinor) }, { label: 'Liquid assets', value: fmt(nw.liquidAssetsMinor), sub: `illiquid ${fmt(nw.illiquidAssetsMinor)}` }];
  r.tables = [
    { title: 'Statement', columns: ['Line', 'Amount'], rows: [['Cash & bank accounts (positive balances)', fmt(nw.accountsMinor)], ['Investments (manual valuations / cost basis)', fmt(nw.investmentsMinor)], ['Other assets', fmt(nw.otherAssetsMinor)], ['TOTAL ASSETS', fmt(nw.totalAssetsMinor)], ['Debts & liabilities', fmt(nw.liabilitiesMinor - nw.creditBalancesMinor)], ['Negative account balances (e.g. credit cards)', fmt(nw.creditBalancesMinor)], ['TOTAL LIABILITIES', fmt(nw.liabilitiesMinor)], ['NET WORTH', fmt(nw.netWorthMinor)]], align: ['left', 'right'] },
    { title: 'Accounts', columns: ['Account', 'Type', 'Liquid', 'Balance'], rows: f.accounts.filter((a) => !a.archived).map((a) => [a.name, a.type, a.isLiquid ? 'Yes' : 'No', formatMoney(f.balances.get(a.id) ?? 0, a.currency)]), align: ['left', 'left', 'left', 'right'] },
    { title: 'Other assets', columns: ['Asset', 'Type', 'Liquid', 'Value', 'Valued on'], rows: f.assets.map((a) => [a.name, a.type, a.isLiquid ? 'Yes' : 'No', formatMoney(a.valueMinor, a.currency), formatDate(a.valuationDate, f.locale)]), align: ['left', 'left', 'left', 'right', 'left'] },
    { title: 'Liabilities', columns: ['Liability', 'Balance'], rows: f.debtStates.map((d) => [d.liability.name, formatMoney(d.balanceMinor, d.liability.currency)]), align: ['left', 'right'] },
  ];
  if (nw.unconverted.length) r.tables.push({ title: 'Not converted (no manual exchange rate)', columns: ['Kind', 'Currency', 'Amount'], rows: nw.unconverted.map((u) => [u.kind, u.currency, formatMoney(u.minor, u.currency)]), align: ['left', 'left', 'right'] });
  const snaps = f.snapshots.filter((s) => s.date >= p.start && s.date <= p.end);
  if (snaps.length >= 2) r.charts = [{ kind: 'trend', title: 'Net worth over time', data: snaps.map((s) => ({ month: s.date, netWorth: s.netWorthMinor })), dataKey: 'netWorth', color: '#087f63' }];
  r.notes.push('Illiquid asset values are estimates and are not available cash. Investments without a manual valuation are shown at cost.');
  if (nw.investmentsAtCostBasisCount > 0) r.notes.push(`${nw.investmentsAtCostBasisCount} investment(s) have no valuation yet and are shown at cost basis.`);
  return r;
}

function projects(f: Finance, p: Period): ReportModel {
  const r = base(f, 'projects', p);
  const fmt = fmtFactory(f.currency, f.locale);
  const rows = f.projects.map((pr) => {
    const spent = f.transactions.filter((t) => isCleared(t) && t.projectId === pr.id && t.type === 'expense').reduce((a, t) => a + t.amountMinor, 0);
    const revenue = f.transactions.filter((t) => isCleared(t) && t.projectId === pr.id && t.type === 'income').reduce((a, t) => a + t.amountMinor, 0);
    const spentPeriod = f.transactions.filter((t) => isCleared(t) && t.projectId === pr.id && t.type === 'expense' && inRange(t.date, p.start, p.end)).reduce((a, t) => a + t.amountMinor, 0);
    return { pr, spent, revenue, spentPeriod, gap: Math.max(0, pr.plannedBudgetMinor - pr.fundingSecuredMinor) };
  });
  const totalPlanned = rows.reduce((a, x) => a + (x.pr.currency === f.currency ? x.pr.plannedBudgetMinor : 0), 0);
  const totalSpent = rows.reduce((a, x) => a + (x.pr.currency === f.currency ? x.spent : 0), 0);
  r.kpis = [{ label: 'Projects', value: String(f.projects.length), sub: `${f.projects.filter((x) => x.status === 'active').length} active` }, { label: 'Planned budgets', value: fmt(totalPlanned) }, { label: 'Actual spending', value: fmt(totalSpent) }, { label: 'Spent in period', value: fmt(rows.reduce((a, x) => a + (x.pr.currency === f.currency ? x.spentPeriod : 0), 0)) }];
  r.tables = [{ title: 'Projects', columns: ['Project', 'Status', 'Planned', 'Spent', 'Remaining', 'Funding secured', 'Funding gap', 'Revenue', 'Milestones'], rows: rows.map(({ pr, spent, revenue, gap }) => [pr.name, pr.status, formatMoney(pr.plannedBudgetMinor, pr.currency), formatMoney(spent, pr.currency), formatMoney(pr.plannedBudgetMinor - spent, pr.currency), formatMoney(pr.fundingSecuredMinor, pr.currency), formatMoney(gap, pr.currency), formatMoney(revenue, pr.currency), `${pr.milestones.filter((m) => m.done).length}/${pr.milestones.length}`]), align: ['left', 'left', 'right', 'right', 'right', 'right', 'right', 'right', 'right'] }];
  r.charts = [{ kind: 'multi', title: 'Planned vs spent', data: rows.map(({ pr, spent }) => ({ label: pr.name.slice(0, 14), planned: pr.plannedBudgetMinor, spent })), lines: [{ key: 'planned', name: 'Planned', color: '#101d30' }, { key: 'spent', name: 'Spent', color: '#087f63' }] }];
  r.notes.push('Project spending is the sum of ledger transactions linked to the project; it is the same money shown in Expenses, never counted twice.');
  return r;
}

function annual(f: Finance, p: Period): ReportModel {
  const r = base(f, 'annual', p);
  const fmt = fmtFactory(f.currency, f.locale);
  const txs = inReporting(f);
  const months = p.months.length >= 12 ? p.months : p.months;
  const series = monthlySeries(txs, months);
  const t = periodTotals(txs, p.start, p.end);
  const contribs = f.contributions.filter((c) => inRange(c.date, p.start, p.end)).reduce((a, c) => a + c.amountMinor, 0);
  r.kpis = [{ label: 'Income', value: fmt(t.incomeMinor) }, { label: 'Spending', value: fmt(t.spendingMinor) }, { label: 'Net', value: fmt(t.netMinor), tone: t.netMinor >= 0 ? 'up' : 'down' }, { label: 'Saved & invested', value: fmt(contribs + t.investedMinor) }];
  r.charts = [{ kind: 'bars', title: 'Income vs spending', data: series.map((m) => ({ ...m })) }, { kind: 'trend', title: 'Net result by month', data: series.map((m) => ({ month: m.month, net: m.netMinor })), dataKey: 'net', color: '#d9bc76' }];
  r.tables = [{ title: 'Month by month', columns: ['Month', 'Income', 'Spending', 'Net', 'Invested', 'Savings rate'], rows: series.map((m) => [formatMonth(m.month, f.locale), fmt(m.incomeMinor), fmt(m.spendingMinor), fmt(m.netMinor), fmt(m.investedMinor), m.incomeMinor ? `${((m.netMinor / m.incomeMinor) * 100).toFixed(0)}%` : '—']), align: ['left', 'right', 'right', 'right', 'right', 'right'] }];
  const catById = new Map(f.categories.map((c) => [c.id, c]));
  const spend = [...spendingByCategory(txs, p.start, p.end, f.debtInterestCat?.id)].sort((a, b) => b[1] - a[1]);
  r.tables.push({ title: 'Top categories', columns: ['Category', 'Amount', 'Share'], rows: spend.slice(0, 10).map(([id, m]) => [catById.get(id)?.name ?? 'Uncategorised', fmt(m), t.spendingMinor ? `${((m / t.spendingMinor) * 100).toFixed(1)}%` : '—']), align: ['left', 'right', 'right'] });
  const withData = series.filter((m) => m.incomeMinor > 0 || m.spendingMinor > 0);
  if (withData.length) {
    const best = [...withData].sort((a, b) => b.netMinor - a.netMinor)[0]!;
    const worst = [...withData].sort((a, b) => a.netMinor - b.netMinor)[0]!;
    r.highlights.push(`${withData.length} month(s) with records. Best month: ${formatMonth(best.month, f.locale)} (${fmt(best.netMinor)} net). Hardest month: ${formatMonth(worst.month, f.locale)} (${fmt(worst.netMinor)} net).`);
    const positive = withData.filter((m) => m.netMinor >= 0).length;
    r.highlights.push(`You finished ${positive} of ${withData.length} months with income above spending.`);
    if (spend[0]) r.highlights.push(`${catById.get(spend[0][0])?.name ?? 'Uncategorised'} was the largest category for the year at ${fmt(spend[0][1])}.`);
    if (t.incomeMinor > 0) r.highlights.push(`Overall savings rate: ${((t.netMinor / t.incomeMinor) * 100).toFixed(1)}%.`);
  }
  const nwStart = f.snapshots.filter((s) => s.date <= p.start).slice(-1)[0];
  const nwEnd = f.snapshots.filter((s) => s.date <= p.end).slice(-1)[0];
  if (nwStart && nwEnd && nwStart.id !== nwEnd.id) r.highlights.push(`Net worth moved from ${fmt(nwStart.netWorthMinor)} (${formatDate(nwStart.date, f.locale)}) to ${fmt(nwEnd.netWorthMinor)} (${formatDate(nwEnd.date, f.locale)}).`);
  return r;
}

