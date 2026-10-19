import type { Account, Category, Transaction, SavingsGoal, GoalContribution, Investment, InvestmentValuation, Liability, ManualAsset, CurrencyRate, Budget, Project, RecurringRule } from '@/db/types';

const base = { createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', syncStatus: 'local' as const };
let seq = 0;
export const id = (p = 'id') => `${p}-${++seq}`;

export function account(p: Partial<Account> = {}): Account {
  return { id: id('acc'), name: 'Main', type: 'bank', currency: 'AED', openingBalanceMinor: 0, openingDate: '2026-01-01', includeInNetWorth: true, isLiquid: true, archived: false, sortOrder: 0, ...base, ...p };
}
export function category(p: Partial<Category> = {}): Category {
  return { id: id('cat'), key: 'food', name: 'Food', kind: 'expense', icon: 'ShoppingBasket', color: '#000', essential: true, custom: false, sortOrder: 0, archived: false, ...base, ...p };
}
export function tx(p: Partial<Transaction> & Pick<Transaction, 'type' | 'amountMinor' | 'date'>): Transaction {
  return { id: id('tx'), currency: 'AED', accountId: null, tags: [], attachmentIds: [], status: 'cleared', ...base, ...p };
}
export function goal(p: Partial<SavingsGoal> = {}): SavingsGoal {
  return { id: id('goal'), name: 'Fund', type: 'emergency', targetMinor: 100000, currency: 'AED', targetDate: null, frequency: 'monthly', accountId: null, icon: 'Umbrella', color: '#087f63', priority: 1, ...base, ...p };
}
export function contribution(p: Partial<GoalContribution> & Pick<GoalContribution, 'goalId' | 'amountMinor' | 'date'>): GoalContribution {
  return { id: id('contrib'), ...base, ...p };
}
export function investment(p: Partial<Investment> = {}): Investment {
  return { id: id('inv'), name: 'ETF', category: 'etf', currency: 'AED', purchaseDate: '2025-01-01', journal: {}, archived: false, attachmentIds: [], ...base, ...p };
}
export function valuation(p: Partial<InvestmentValuation> & Pick<InvestmentValuation, 'investmentId' | 'date' | 'valueMinor'>): InvestmentValuation {
  return { id: id('val'), source: 'manual', ...base, ...p };
}
export function liability(p: Partial<Liability> = {}): Liability {
  return { id: id('liab'), name: 'Loan', type: 'personal_loan', creditor: 'Bank', currency: 'AED', openingBalanceMinor: 100000, openingDate: '2026-01-01', interestRateAnnual: 12, minimumPaymentMinor: 5000, frequency: 'monthly', ...base, ...p };
}
export function asset(p: Partial<ManualAsset> = {}): ManualAsset {
  return { id: id('asset'), name: 'Car', type: 'vehicle', currency: 'AED', valueMinor: 500000, isLiquid: false, valuationDate: '2026-01-01', history: [], ...base, ...p };
}
export function rate(p: Partial<CurrencyRate> & Pick<CurrencyRate, 'base' | 'quote' | 'rate'>): CurrencyRate {
  return { id: id('rate'), date: '2026-01-01', source: 'manual', ...base, ...p };
}
export function budget(p: Partial<Budget> = {}): Budget {
  return { id: id('bud'), name: 'Plan', method: 'custom', period: 'monthly', currency: 'AED', incomeBasisMinor: 500000, allocations: [], active: true, startDate: '2025-01-01', alertThreshold: 0.8, ...base, ...p };
}
export function project(p: Partial<Project> = {}): Project {
  return { id: id('proj'), name: 'Shop', category: 'business', currency: 'AED', plannedBudgetMinor: 100000, fundingSecuredMinor: 0, startDate: '2026-01-01', milestones: [], status: 'active', attachmentIds: [], ...base, ...p };
}
export function rule(p: Partial<RecurringRule> = {}): RecurringRule {
  return { id: id('rule'), name: 'Rent', template: { type: 'expense', amountMinor: 100000, currency: 'AED', accountId: 'a', categoryId: 'c', tags: [], status: 'cleared' }, frequency: 'monthly', interval: 1, nextDate: '2026-01-01', autoPost: true, active: true, isSubscription: false, ...base, ...p };
}
