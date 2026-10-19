import { describe, it, expect } from 'vitest';
import { generateInsights, answerQuestion, monthlyEquivalent, type InsightContext } from '@/domain/insights';
import { tx, category, budget, goal, contribution, liability, project, rule } from './fixtures';

const at = new Date(2026, 2, 15);
const cats = [category({ id: 'food', key: 'food', name: 'Food & Groceries' }), category({ id: 'rent', key: 'housing', name: 'Housing' }), category({ id: 'debt', key: 'debt_interest', name: 'Debt Interest & Fees' }), category({ id: 'salary', key: 'salary', kind: 'income', name: 'Salary' })];
const ctx = (over: Partial<InsightContext> = {}): InsightContext => ({ currency: 'AED', locale: 'en', transactions: [], categories: cats, budgets: [], goals: [], contributions: [], liabilities: [], projects: [], recurringRules: [], at, ...over });
const thisMonth = [tx({ type: 'income', amountMinor: 650000, date: '2026-03-01', accountId: 'A', categoryId: 'salary' }), tx({ type: 'expense', amountMinor: 220000, date: '2026-03-02', accountId: 'A', categoryId: 'rent' }), tx({ type: 'expense', amountMinor: 90000, date: '2026-03-03', accountId: 'A', categoryId: 'food' })];

describe('generateInsights', () => {
  it('suggests starting when there is no data', () => {
    const i = generateInsights(ctx());
    expect(i).toHaveLength(1);
    expect(i[0]!.id).toBe('no-data');
  });
  it('does not fabricate a percentage when last month had no income', () => {
    const i = generateInsights(ctx({ transactions: thisMonth }));
    const inc = i.find((x) => x.id === 'income-nobase')!;
    expect(inc).toBeDefined();
    expect(inc.body).toMatch(/not available/);
    expect(i.find((x) => x.id === 'income-change')).toBeUndefined();
    expect(i.every((x) => !/NaN|Infinity/.test(x.title + x.body))).toBe(true);
  });
  it('states income change when both months have income', () => {
    const i = generateInsights(ctx({ transactions: [...thisMonth, tx({ type: 'income', amountMinor: 600000, date: '2026-02-01', accountId: 'A', categoryId: 'salary' })] }));
    const inc = i.find((x) => x.id === 'income-change')!;
    expect(inc.title).toMatch(/up 8%/);
  });
  it('names the top category as a fact, and celebrates living within means', () => {
    const i = generateInsights(ctx({ transactions: thisMonth }));
    const top = i.find((x) => x.id === 'top-cat')!;
    expect(top.kind).toBe('fact');
    expect(top.title).toMatch(/Housing/);
    expect(top.body).toMatch(/71%/);
    expect(i.find((x) => x.id === 'within-means')).toBeDefined();
    expect(i.find((x) => x.id === 'no-budget')).toBeDefined();
  });
  it('warns on overspending and budget limits', () => {
    const b = budget({ startDate: '2026-01-01', allocations: [{ categoryId: 'food', amountMinor: 80000, rollover: false }, { categoryId: 'rent', amountMinor: 250000, rollover: false }] });
    const i = generateInsights(ctx({ transactions: [...thisMonth, tx({ type: 'expense', amountMinor: 400000, date: '2026-03-04', accountId: 'A', categoryId: 'food' })], budgets: [b] }));
    expect(i.find((x) => x.id === 'overspend')?.kind).toBe('warning');
    expect(i.find((x) => x.id === 'budget-over')!.body).toMatch(/Food & Groceries/);
    const b2 = budget({ startDate: '2026-01-01', allocations: [{ categoryId: 'food', amountMinor: 100000, rollover: false }, { categoryId: 'rent', amountMinor: 250000, rollover: false }] });
    const warn = generateInsights(ctx({ transactions: [...thisMonth, tx({ type: 'expense', amountMinor: 10000, date: '2026-03-04', accountId: 'A', categoryId: 'rent' })], budgets: [b2] }));
    expect(warn.find((x) => x.id === 'budget-over')).toBeUndefined();
    expect(warn.find((x) => x.id === 'budget-warn')!.title).toMatch(/Housing/);
  });
  it('reports subscriptions, goals, debts and projects from records', () => {
    const g = goal({ id: 'g', name: 'Emergency fund', targetMinor: 1000000, targetDate: '2026-12-31' });
    const i = generateInsights(ctx({
      transactions: [...thisMonth, tx({ type: 'expense', amountMinor: 50000, date: '2026-03-05', accountId: 'A', categoryId: 'food', projectId: 'p' })],
      recurringRules: [rule({ name: 'Streaming', isSubscription: true, template: { type: 'expense', amountMinor: 3900, currency: 'AED', accountId: 'A', categoryId: 'food', tags: [], status: 'cleared' } })],
      goals: [g], contributions: [contribution({ goalId: 'g', amountMinor: 10000, date: '2026-03-01' })],
      liabilities: [liability({ id: 'l', name: 'Car loan', openingBalanceMinor: 500000, interestRateAnnual: 7 })],
      projects: [project({ id: 'p', name: 'Shop', plannedBudgetMinor: 100000 })],
    }));
    expect(i.find((x) => x.id === 'subs')!.title).toMatch(/1 subscriptions cost about AED\s?39\.00/);
    expect(i.find((x) => x.id === 'goal-pace-g')!.title).toMatch(/Emergency fund needs/);
    expect(i.find((x) => x.id === 'debt')!.body).toMatch(/Car loan/);
    expect(i.find((x) => x.id === 'proj-p')!.title).toMatch(/50% of budget used/);
  });
  it('monthlyEquivalent converts frequencies', () => {
    expect(monthlyEquivalent(1200, 'yearly')).toBe(100);
    expect(monthlyEquivalent(100, 'weekly')).toBe(433);
    expect(monthlyEquivalent(100, 'monthly', 2)).toBe(50);
  });
});

describe('answerQuestion', () => {
  const c = ctx({ transactions: thisMonth, liabilities: [liability({ id: 'l', name: 'Loan', openingBalanceMinor: 90000 })], projects: [project({ id: 'p', name: 'Shop', plannedBudgetMinor: 100000 })] });
  it('routes each example question', () => {
    expect(answerQuestion('Where did I spend the most money this month?', c).answer).toMatch(/Housing/);
    expect(answerQuestion('How can I improve my savings consistency?', c).answer).toMatch(/0 of the last 6 months/);
    expect(answerQuestion('How much can I allocate to my emergency fund?', c).answer).toMatch(/AED\s?3,400\.00/);
    expect(answerQuestion('Which subscriptions are affecting my budget?', c).answer).toMatch(/not marked any recurring/);
    expect(answerQuestion('How much have I invested this year?', c).answer).toMatch(/AED\s?0\.00 since the start of 2026/);
    expect(answerQuestion('How is my net worth changing?', { ...c, netWorthNow: 100000, netWorthPrev: 90000 }).answer).toMatch(/up AED\s?100\.00/);
    expect(answerQuestion('Am I on track with my project budget?', c).facts[0]).toMatch(/Shop: AED\s?0\.00 of AED\s?1,000\.00/);
    expect(answerQuestion('What is my income?', c).answer).toMatch(/AED\s?6,500\.00/);
    expect(answerQuestion('How much do I owe?', c).answer).toMatch(/AED\s?900\.00 across 1 debt/);
    expect(answerQuestion('Tell me a joke', c).answer).toMatch(/I can answer questions/);
  });
  it('separates facts from suggestions', () => {
    const a = answerQuestion('Where did I spend the most money this month?', c);
    expect(a.facts.length).toBeGreaterThan(0);
    expect(a.suggestions.length).toBeGreaterThan(0);
    expect(a.href).toBe('/expenses');
  });
  it('net worth without data', () => {
    expect(answerQuestion('net worth', c).answer).toMatch(/needs at least one account/);
  });
});
