import type { Budget, Category, GoalContribution, Liability, Project, RecurringRule, SavingsGoal, Transaction } from '@/db/types';
import { formatMoney, type Minor } from '@/lib/money';
import { monthRange, previousMonthRange, lastNMonths, today, monthKey } from '@/lib/dates';
import { periodTotals, spendingByCategory, percentChange, isCleared } from './ledger';
import { computeUtilization } from './budgets';
import { goalProgress } from './goals';
import { liabilityBalance } from './debts';

export type InsightKind = 'fact' | 'suggestion' | 'warning' | 'celebration';
export interface Insight { id: string; kind: InsightKind; title: string; body: string; href?: string }

export interface InsightContext {
  currency: string;
  locale: string;
  transactions: Transaction[];
  categories: Category[];
  budgets: Budget[];
  goals: SavingsGoal[];
  contributions: GoalContribution[];
  liabilities: Liability[];
  projects: Project[];
  recurringRules: RecurringRule[];
  at?: Date;
}

/** Deterministic, rule-based insights. Every statement is derived from the records in `ctx`; nothing is invented. */
export function generateInsights(ctx: InsightContext): Insight[] {
  const at = ctx.at ?? new Date();
  const out: Insight[] = [];
  const fmt = (m: Minor) => formatMoney(m, ctx.currency, { locale: ctx.locale });
  const cur = monthRange(at);
  const prev = previousMonthRange(at);
  const tCur = periodTotals(ctx.transactions, cur.start, cur.end);
  const tPrev = periodTotals(ctx.transactions, prev.start, prev.end);
  const catById = new Map(ctx.categories.map((c) => [c.id, c]));
  const debtCat = ctx.categories.find((c) => c.key === 'debt_interest');

  if (tCur.count === 0) {
    out.push({ id: 'no-data', kind: 'suggestion', title: 'Start with one transaction', body: 'Record today\'s income or an expense. Insights appear as soon as there is something to analyse.', href: '/expenses' });
    return out;
  }

  // Income comparison (only when both months have income)
  if (tCur.incomeMinor > 0 && tPrev.incomeMinor > 0) {
    const pc = percentChange(tCur.incomeMinor, tPrev.incomeMinor)!;
    out.push({ id: 'income-change', kind: 'fact', title: `Income ${pc >= 0 ? 'up' : 'down'} ${Math.abs(pc).toFixed(0)}% vs last month`, body: `${fmt(tCur.incomeMinor)} this month compared with ${fmt(tPrev.incomeMinor)} last month.`, href: '/income' });
  } else if (tCur.incomeMinor > 0 && tPrev.incomeMinor === 0) {
    out.push({ id: 'income-nobase', kind: 'fact', title: `${fmt(tCur.incomeMinor)} income recorded this month`, body: 'No income was recorded last month, so a percentage comparison is not available yet.', href: '/income' });
  }

  // Top spending category
  const byCat = spendingByCategory(ctx.transactions, cur.start, cur.end, debtCat?.id);
  const top = [...byCat].sort((a, b) => b[1] - a[1])[0];
  if (top && tCur.spendingMinor > 0) {
    const name = catById.get(top[0])?.name ?? 'Uncategorised';
    const share = (top[1] / tCur.spendingMinor) * 100;
    out.push({ id: 'top-cat', kind: 'fact', title: `${name} is your largest expense`, body: `${fmt(top[1])}, about ${share.toFixed(0)}% of this month's spending.`, href: '/expenses' });
  }

  // Living within means
  if (tCur.incomeMinor > 0) {
    const r = tCur.spendingMinor / tCur.incomeMinor;
    if (r > 1) out.push({ id: 'overspend', kind: 'warning', title: 'Spending is above income this month', body: `You have spent ${fmt(tCur.spendingMinor)} against ${fmt(tCur.incomeMinor)} of income. If income arrives later in the month this may resolve; otherwise review the largest categories.`, href: '/budget' });
    else if (r <= 0.7) out.push({ id: 'within-means', kind: 'celebration', title: `You kept spending to ${(r * 100).toFixed(0)}% of income`, body: `That leaves ${fmt(tCur.incomeMinor - tCur.spendingMinor)} that can go to savings, debt or investments.`, href: '/goals' });
  }

  // Budget status
  const budget = ctx.budgets.find((b) => b.active && !b.deletedAt);
  if (budget) {
    const u = computeUtilization(budget, ctx.transactions, at, debtCat?.id);
    const over = u.categories.filter((c) => c.status === 'over');
    const warn = u.categories.filter((c) => c.status === 'warning');
    if (over.length) out.push({ id: 'budget-over', kind: 'warning', title: `${over.length} budget ${over.length === 1 ? 'category is' : 'categories are'} over limit`, body: over.map((c) => `${catById.get(c.categoryId)?.name ?? '?'} (${fmt(c.spentMinor)} of ${fmt(c.availableMinor)})`).join(', ') + '.', href: '/budget' });
    else if (warn.length) out.push({ id: 'budget-warn', kind: 'suggestion', title: `Approaching the limit in ${warn.map((c) => catById.get(c.categoryId)?.name).filter(Boolean).join(', ')}`, body: `${u.daysTotal - u.daysElapsed} days remain in this budget period.`, href: '/budget' });
    if (u.projectedPeriodSpendingMinor > u.totalAllocatedMinor && u.totalAllocatedMinor > 0 && u.daysElapsed >= 5) out.push({ id: 'budget-projection', kind: 'warning', title: 'On current pace you will exceed your budget', body: `Projected spending ${fmt(u.projectedPeriodSpendingMinor)} vs ${fmt(u.totalAllocatedMinor)} planned.`, href: '/budget' });
  } else if (tCur.spendingMinor > 0) {
    out.push({ id: 'no-budget', kind: 'suggestion', title: 'You have recorded spending consistently this month', body: 'Consider setting a food budget to understand your weekly limit. A budget turns awareness into control.', href: '/budget' });
  }

  // Subscriptions
  const subs = ctx.recurringRules.filter((r) => r.active && r.isSubscription && !r.deletedAt);
  if (subs.length) {
    const monthly = subs.reduce((a, r) => a + monthlyEquivalent(r.template.amountMinor, r.frequency, r.interval), 0);
    out.push({ id: 'subs', kind: 'fact', title: `${subs.length} subscriptions cost about ${fmt(monthly)} a month`, body: subs.map((s) => s.name).join(', ') + '. Cancel one you no longer use and redirect it to a goal.', href: '/expenses' });
  }

  // Goals
  for (const g of ctx.goals.filter((g) => !g.deletedAt && !g.completedAt).slice(0, 3)) {
    const p = goalProgress(g, ctx.contributions, at);
    if (p.complete) out.push({ id: `goal-done-${g.id}`, kind: 'celebration', title: `${g.name} is fully funded`, body: 'Mark it complete and choose your next goal.', href: '/goals' });
    else if (p.monthlyRequiredMinor && p.averageMonthlyContributionMinor < p.monthlyRequiredMinor && p.averageMonthlyContributionMinor > 0)
      out.push({ id: `goal-pace-${g.id}`, kind: 'suggestion', title: `${g.name} needs ${fmt(p.monthlyRequiredMinor)} a month`, body: `Your recent pace is ${fmt(p.averageMonthlyContributionMinor)} a month. Increase the contribution or move the target date.`, href: '/goals' });
    else if (p.streakMonths >= 3) out.push({ id: `goal-streak-${g.id}`, kind: 'celebration', title: `${p.streakMonths}-month saving streak on ${g.name}`, body: 'Consistency is what builds the balance. Keep it going.', href: '/goals' });
  }

  // Debts
  const debts = ctx.liabilities.filter((l) => !l.deletedAt && !l.closedAt);
  if (debts.length) {
    const total = debts.reduce((a, l) => a + liabilityBalance(l, ctx.transactions), 0);
    const highest = [...debts].sort((a, b) => b.interestRateAnnual - a.interestRateAnnual)[0]!;
    if (total > 0) out.push({ id: 'debt', kind: 'fact', title: `Outstanding debt: ${fmt(total)}`, body: `${highest.name} carries the highest rate (${highest.interestRateAnnual}%). Extra payments there save the most interest.`, href: '/debts' });
  }

  // Projects
  for (const p of ctx.projects.filter((p) => !p.deletedAt && p.status === 'active').slice(0, 2)) {
    const spent = ctx.transactions.filter((t) => isCleared(t) && t.projectId === p.id && t.type === 'expense').reduce((a, t) => a + t.amountMinor, 0);
    if (p.plannedBudgetMinor > 0 && spent > p.plannedBudgetMinor) out.push({ id: `proj-over-${p.id}`, kind: 'warning', title: `${p.name} is over its planned budget`, body: `${fmt(spent)} spent vs ${fmt(p.plannedBudgetMinor)} planned.`, href: '/projects' });
    else if (p.plannedBudgetMinor > 0) out.push({ id: `proj-${p.id}`, kind: 'fact', title: `${p.name}: ${((spent / p.plannedBudgetMinor) * 100).toFixed(0)}% of budget used`, body: `${fmt(p.plannedBudgetMinor - spent)} remains of the planned budget.`, href: '/projects' });
  }

  return out;
}

export function monthlyEquivalent(amountMinor: Minor, frequency: RecurringRule['frequency'], interval = 1): Minor {
  const perYear: Record<RecurringRule['frequency'], number> = { daily: 365, weekly: 52, biweekly: 26, monthly: 12, quarterly: 4, yearly: 1 };
  return Math.round((amountMinor * perYear[frequency]) / Math.max(1, interval) / 12);
}

/** Rule-based assistant: maps a question to a factual, record-derived answer. */
export interface AssistantAnswer { answer: string; facts: string[]; suggestions: string[]; href?: string }
export function answerQuestion(question: string, ctx: InsightContext & { netWorthNow?: Minor | null; netWorthPrev?: Minor | null; investedYearMinor?: Minor; emergencyRoomMinor?: Minor | null }): AssistantAnswer {
  const q = question.toLowerCase();
  const at = ctx.at ?? new Date();
  const fmt = (m: Minor) => formatMoney(m, ctx.currency, { locale: ctx.locale });
  const cur = monthRange(at);
  const t = periodTotals(ctx.transactions, cur.start, cur.end);
  const catById = new Map(ctx.categories.map((c) => [c.id, c]));
  const debtCat = ctx.categories.find((c) => c.key === 'debt_interest');

  if (/spend|spent|where.*money|most money|biggest|largest/.test(q) && !/subscription/.test(q)) {
    const byCat = [...spendingByCategory(ctx.transactions, cur.start, cur.end, debtCat?.id)].sort((a, b) => b[1] - a[1]);
    if (!byCat.length) return { answer: 'No spending has been recorded this month yet.', facts: [], suggestions: ['Record an expense to start seeing where your money goes.'], href: '/expenses' };
    const top3 = byCat.slice(0, 3).map(([id, m]) => `${catById.get(id)?.name ?? 'Uncategorised'}: ${fmt(m)}`);
    return { answer: `Your largest spending this month is ${catById.get(byCat[0]![0])?.name ?? 'Uncategorised'} at ${fmt(byCat[0]![1])}.`, facts: [`Total spending: ${fmt(t.spendingMinor)}`, ...top3], suggestions: ['Set a limit on the top category in the Budget Planner.'], href: '/expenses' };
  }
  if (/subscription/.test(q)) {
    const subs = ctx.recurringRules.filter((r) => r.active && r.isSubscription && !r.deletedAt);
    if (!subs.length) return { answer: 'You have not marked any recurring expense as a subscription.', facts: [], suggestions: ['Open Expenses → Recurring and mark subscriptions so they can be tracked.'], href: '/expenses' };
    const facts = subs.map((s) => `${s.name}: ${fmt(monthlyEquivalent(s.template.amountMinor, s.frequency, s.interval))}/month`);
    const total = subs.reduce((a, s) => a + monthlyEquivalent(s.template.amountMinor, s.frequency, s.interval), 0);
    return { answer: `${subs.length} subscriptions cost about ${fmt(total)} per month${t.incomeMinor > 0 ? `, ${((total / t.incomeMinor) * 100).toFixed(1)}% of this month's income` : ''}.`, facts, suggestions: ['Cancel anything unused for 60 days and move the amount to a savings goal.'], href: '/expenses' };
  }
  if (/saving.*consisten|save more|improve.*saving|consistency/.test(q)) {
    const months = lastNMonths(6, at);
    const withContrib = months.filter((m) => ctx.contributions.some((c) => !c.deletedAt && c.amountMinor > 0 && monthKey(c.date) === m) || ctx.transactions.some((tx) => isCleared(tx) && tx.type === 'investment_buy' && monthKey(tx.date) === m));
    return {
      answer: `You saved or invested in ${withContrib.length} of the last 6 months.`,
      facts: withContrib.length ? [`Months with a contribution: ${withContrib.join(', ')}`] : [],
      suggestions: ['Move the contribution to the day after payday so it happens before spending.', 'Pick a fixed amount you can sustain, then increase it by 5% every three months.', 'Link each contribution to a named goal; named money is harder to spend.'],
      href: '/goals',
    };
  }
  if (/emergency/.test(q)) {
    const room = ctx.emergencyRoomMinor ?? (t.incomeMinor - t.spendingMinor);
    return {
      answer: room > 0 ? `Based on this month's records, up to ${fmt(room)} is unallocated and could go to your emergency fund.` : 'This month\'s spending already equals or exceeds income, so there is no surplus to allocate right now.',
      facts: [`Income this month: ${fmt(t.incomeMinor)}`, `Spending this month: ${fmt(t.spendingMinor)}`],
      suggestions: ['Use the Emergency Fund Planner to set a target of 3–6 months of essential costs.'],
      href: '/calculators',
    };
  }
  if (/invest/.test(q)) {
    const yearStart = `${at.getFullYear()}-01-01`;
    const invested = ctx.transactions.filter((tx) => isCleared(tx) && tx.type === 'investment_buy' && tx.date >= yearStart).reduce((a, tx) => a + tx.amountMinor + (tx.feeMinor ?? 0), 0);
    return { answer: `You have invested ${fmt(invested)} since the start of ${at.getFullYear()} (including fees).`, facts: [], suggestions: invested === 0 ? ['Start with the Compound Growth calculator to see what a small monthly amount can become.'] : ['Review your allocation in the Investments module at least twice a year.'], href: '/investments' };
  }
  if (/net worth|networth/.test(q)) {
    if (ctx.netWorthNow == null) return { answer: 'Net worth needs at least one account, asset or liability.', facts: [], suggestions: ['Add your accounts under Assets & Liabilities.'], href: '/networth' };
    const facts = [`Net worth today: ${fmt(ctx.netWorthNow)}`];
    let answer = `Your net worth is ${fmt(ctx.netWorthNow)}.`;
    if (ctx.netWorthPrev != null) { const d = ctx.netWorthNow - ctx.netWorthPrev; answer += ` That is ${d >= 0 ? 'up' : 'down'} ${fmt(Math.abs(d))} compared with a month ago.`; }
    return { answer, facts, suggestions: ['Net worth moves with savings, debt repayment and valuations, not only with income.'], href: '/networth' };
  }
  if (/project/.test(q)) {
    const active = ctx.projects.filter((p) => !p.deletedAt && p.status !== 'completed');
    if (!active.length) return { answer: 'No active projects yet.', facts: [], suggestions: ['Create a project to track a business, property or education plan.'], href: '/projects' };
    const facts = active.map((p) => { const spent = ctx.transactions.filter((tx) => isCleared(tx) && tx.projectId === p.id && tx.type === 'expense').reduce((a, tx) => a + tx.amountMinor, 0); return `${p.name}: ${fmt(spent)} of ${fmt(p.plannedBudgetMinor)} spent`; });
    return { answer: `You have ${active.length} active project${active.length > 1 ? 's' : ''}.`, facts, suggestions: ['Link expenses to the project when recording them to keep the budget accurate.'], href: '/projects' };
  }
  if (/income|earn/.test(q)) {
    return { answer: `Income recorded this month: ${fmt(t.incomeMinor)}${t.expectedIncomeMinor > 0 ? `, with ${fmt(t.expectedIncomeMinor)} still expected` : ''}.`, facts: [], suggestions: [], href: '/income' };
  }
  if (/debt|loan|owe/.test(q)) {
    const debts = ctx.liabilities.filter((l) => !l.deletedAt && !l.closedAt);
    const total = debts.reduce((a, l) => a + liabilityBalance(l, ctx.transactions), 0);
    return { answer: debts.length ? `You owe ${fmt(total)} across ${debts.length} debt${debts.length > 1 ? 's' : ''}.` : 'No debts recorded.', facts: debts.map((l) => `${l.name}: ${fmt(liabilityBalance(l, ctx.transactions))} at ${l.interestRateAnnual}%`), suggestions: ['Compare snowball vs avalanche in the Debt Manager.'], href: '/debts' };
  }
  return {
    answer: 'I can answer questions about your spending, subscriptions, savings consistency, emergency fund, investments, net worth, debts and projects, using only the records you have entered.',
    facts: [`Income this month: ${fmt(t.incomeMinor)}`, `Spending this month: ${fmt(t.spendingMinor)}`],
    suggestions: ['Try: "Where did I spend the most money this month?"'],
  };
}

export { today };
