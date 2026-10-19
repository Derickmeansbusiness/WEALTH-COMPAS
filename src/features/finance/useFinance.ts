import { useMemo } from 'react';
import { useLedger, useProfile } from '@/db/hooks';
import { balancesByAccount, periodTotals, spendingByCategory, monthlySeries, categoryByKey, isCleared } from '@/domain/ledger';
import { computeNetWorth } from '@/domain/networth';
import { computePosition } from '@/domain/investments';
import { goalProgress, emergencyCoverageMonths } from '@/domain/goals';
import { computeUtilization } from '@/domain/budgets';
import { liabilityBalance, monthlyMinimum } from '@/domain/debts';
import { computeHealthScore } from '@/domain/health';
import { generateInsights } from '@/domain/insights';
import { consolidate } from '@/domain/fx';
import { monthRange, previousMonthRange, lastNMonths, monthKey, toISODate, addMonths } from '@/lib/dates';
import { appConfig } from '@/config/app.config';
import type { Minor } from '@/lib/money';

/** Central derived-state hook. All numbers come from the ledger; nothing is hardcoded. */
export function useFinance(at: Date = new Date()) {
  const ledger = useLedger();
  const profile = useProfile();
  const currency = profile?.currency ?? appConfig.localization.defaultCurrency;
  const locale = profile?.locale ?? 'en';
  const atKey = toISODate(at);

  return useMemo(() => {
    const { accounts, categories, transactions, budgets, goals, contributions, investments, valuations, assets, liabilities, projects, recurringRules, reminders, rates, snapshots } = ledger;
    const active = accounts.filter((a) => !a.archived);
    const balances = balancesByAccount(active, transactions);
    const cash = consolidate(active.filter((a) => a.isLiquid && a.includeInNetWorth).map((a) => ({ minor: Math.max(0, balances.get(a.id) ?? 0), currency: a.currency })), currency, rates);
    const cur = monthRange(at);
    const prev = previousMonthRange(at);
    const curTotals = periodTotals(transactions, cur.start, cur.end);
    const prevTotals = periodTotals(transactions, prev.start, prev.end);
    const debtInterestCat = categoryByKey(categories, 'debt_interest');
    const spendByCat = spendingByCategory(transactions, cur.start, cur.end, debtInterestCat?.id);
    const months6 = lastNMonths(6, at);
    const series = monthlySeries(transactions, months6);
    const netWorth = computeNetWorth({ reporting: currency, accounts: active, transactions, investments, valuations, assets, liabilities, rates });
    const netWorthPrev = computeNetWorth({ reporting: currency, accounts: active, transactions, investments, valuations, assets, liabilities, rates, asOf: prev.end });
    const positions = investments.filter((i) => !i.archived).map((i) => ({ investment: i, position: computePosition(i, transactions, valuations) }));
    const portfolio = consolidate(positions.map((p) => ({ minor: p.position.currentValueMinor, currency: p.investment.currency })), currency, rates);
    const goalStates = goals.map((g) => ({ goal: g, progress: goalProgress(g, contributions, at) }));
    const activeBudget = budgets.find((b) => b.active) ?? null;
    const budgetUtil = activeBudget ? computeUtilization(activeBudget, transactions, at, debtInterestCat?.id) : null;
    const debtStates = liabilities.filter((l) => !l.closedAt).map((l) => ({ liability: l, balanceMinor: liabilityBalance(l, transactions) }));
    const savingsRate = curTotals.incomeMinor > 0 ? curTotals.netMinor / curTotals.incomeMinor : null;

    // Essential monthly spending: average of the last 3 months over categories flagged essential (excluding debt interest)
    const essentialIds = new Set(categories.filter((c) => c.essential && c.key !== 'debt_interest').map((c) => c.id));
    const last3 = lastNMonths(3, at);
    let essentialTotal = 0;
    for (const m of last3) {
      const r = monthRange(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1));
      const byCat = spendingByCategory(transactions, r.start, r.end, debtInterestCat?.id);
      for (const [cid, amt] of byCat) if (essentialIds.has(cid)) essentialTotal += amt;
    }
    const monthsWithData = new Set(transactions.filter(isCleared).map((t) => monthKey(t.date))).size;
    const essentialMonthly: Minor = Math.round(essentialTotal / Math.min(3, Math.max(1, monthsWithData)));
    const emergencyGoal = goalStates.find((g) => g.goal.type === 'emergency');
    const emergencyCoverage = emergencyGoal ? emergencyCoverageMonths(emergencyGoal.progress.fundedMinor, essentialMonthly) : null;

    // Health score inputs
    const months6Set = lastNMonths(6, at);
    const savingsMonths = months6Set.filter((m) => contributions.some((c) => c.amountMinor > 0 && monthKey(c.date) === m) || transactions.some((t) => isCleared(t) && t.type === 'investment_buy' && monthKey(t.date) === m)).length;
    const scoringTotals = curTotals.incomeMinor > 0 && curTotals.spendingMinor > 0 ? curTotals : prevTotals;
    const goalsOnTrack = goalStates.filter((g) => !g.goal.completedAt && (g.progress.complete || g.progress.monthlyRequiredMinor == null || g.progress.averageMonthlyContributionMinor >= g.progress.monthlyRequiredMinor)).length;
    const health = computeHealthScore({
      monthsWithData,
      incomeMinor: scoringTotals.incomeMinor,
      spendingMinor: scoringTotals.spendingMinor,
      savingsMonthsWithContribution: savingsMonths,
      emergencyCoverageMonths: emergencyCoverage,
      monthlyDebtPaymentsMinor: debtStates.filter((d) => d.balanceMinor > 0).reduce((a, d) => a + monthlyMinimum(d.liability), 0),
      hasBudget: !!activeBudget,
      goalsCount: goalStates.filter((g) => !g.goal.completedAt).length,
      goalsOnTrack,
      hasInvestments: positions.length > 0,
      transactionsThisMonth: curTotals.count,
    });
    const insights = generateInsights({ currency, locale, transactions, categories, budgets, goals, contributions, liabilities, projects, recurringRules, at });

    // Upcoming: reminders + recurring rules + liabilities due within 14 days
    const horizon = toISODate(addMonths(at, 1));
    const upcoming = [
      ...reminders.filter((r) => !r.done && r.dueDate <= horizon).map((r) => ({ id: r.id, title: r.title, date: r.dueDate, amountMinor: r.amountMinor ?? null, currency: r.currency ?? currency, kind: r.type as string })),
      ...recurringRules.filter((r) => r.active && r.nextDate <= horizon && r.template.type === 'expense').map((r) => ({ id: r.id, title: r.name, date: r.nextDate, amountMinor: r.template.amountMinor, currency: r.template.currency, kind: r.isSubscription ? 'subscription' : 'recurring' })),
      ...debtStates.filter((d) => d.balanceMinor > 0 && d.liability.nextDueDate && d.liability.nextDueDate <= horizon).map((d) => ({ id: d.liability.id, title: `${d.liability.name} payment`, date: d.liability.nextDueDate!, amountMinor: d.liability.minimumPaymentMinor, currency: d.liability.currency, kind: 'debt' })),
    ].sort((a, b) => a.date.localeCompare(b.date));

    return {
      ...ledger, profile, currency, locale, atKey, balances, cash, curTotals, prevTotals, spendByCat, series, netWorth, netWorthPrev, positions, portfolio, goalStates, activeBudget, budgetUtil, debtStates, savingsRate, essentialMonthly, emergencyGoal, emergencyCoverage, health, insights, upcoming, snapshots, debtInterestCat, monthsWithData,
      hasAnyData: transactions.length > 0 || accounts.length > 0,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ledger, profile, currency, locale, atKey]);
}
export type Finance = ReturnType<typeof useFinance>;
