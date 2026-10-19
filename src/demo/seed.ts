/**
 * Conference demonstration dataset — entirely fictional.
 * Profile: "Amina", a UAE-based healthcare administrator earning AED 6,500/month, supporting family in Nigeria.
 * Six months of internally consistent records, generated relative to today so the dashboard always looks current.
 */
import { WealthCompassDB, DEMO_DB_NAME, setDataMode } from '@/db/schema';
import { SEED_CATEGORIES } from '@/db/categories';
import type { Account, Category, Transaction, SavingsGoal, GoalContribution, Investment, InvestmentValuation, Liability, Project, RecurringRule, CurrencyRate, Budget, Reminder, ManualAsset, Profile } from '@/db/types';
import { newId } from '@/lib/id';
import { addMonths, startOfMonth, toISODate, nowISO, today } from '@/lib/dates';
import { addDays } from 'date-fns';

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }

export async function seedDemo(dbInstance?: WealthCompassDB): Promise<void> {
  const db = dbInstance ?? new WealthCompassDB(DEMO_DB_NAME);
  const ts = nowISO();
  const base = { createdAt: ts, updatedAt: ts, syncStatus: 'local' as const };
  const rand = rng(20261025);
  const vary = (amt: number, pct: number) => Math.round(amt * (1 + (rand() * 2 - 1) * pct));

  const categories: Category[] = SEED_CATEGORIES.map((c, i) => ({ ...c, id: newId(), custom: false, archived: false, sortOrder: i, ...base }));
  const cat = (key: string) => categories.find((c) => c.key === key)!.id;

  const now = new Date();
  const firstMonth = startOfMonth(addMonths(now, -5));
  const openingDate = toISODate(addDays(firstMonth, -1));

  const main: Account = { id: newId(), name: 'Main bank (salary)', type: 'bank', currency: 'AED', openingBalanceMinor: 320000, openingDate, includeInNetWorth: true, isLiquid: true, archived: false, sortOrder: 0, ...base };
  const wallet: Account = { id: newId(), name: 'Cash wallet', type: 'cash', currency: 'AED', openingBalanceMinor: 45000, openingDate, includeInNetWorth: true, isLiquid: true, archived: false, sortOrder: 1, ...base };
  const savings: Account = { id: newId(), name: 'Savings account', type: 'savings', currency: 'AED', openingBalanceMinor: 250000, openingDate, includeInNetWorth: true, isLiquid: true, archived: false, sortOrder: 2, ...base };
  const accounts = [main, wallet, savings];

  const emergency: SavingsGoal = { id: newId(), name: 'Emergency fund', type: 'emergency', targetMinor: 1500000, currency: 'AED', targetDate: toISODate(addMonths(now, 14)), frequency: 'monthly', accountId: savings.id, icon: 'Umbrella', color: '#087f63', priority: 1, notes: 'Three months of essential costs.', ...base };
  const education: SavingsGoal = { id: newId(), name: 'Nursing diploma top-up', type: 'education', targetMinor: 1200000, currency: 'AED', targetDate: toISODate(addMonths(now, 20)), frequency: 'monthly', accountId: savings.id, icon: 'GraduationCap', color: '#7c3aed', priority: 2, ...base };
  const goals = [emergency, education];
  // Opening earmarks (savings account already had AED 2,500 set aside)
  const contributions: GoalContribution[] = [{ id: newId(), goalId: emergency.id, amountMinor: 250000, date: openingDate, note: 'Already saved before using Wealth Compass', ...base }];

  const etf: Investment = { id: newId(), name: 'Global index fund (monthly plan)', category: 'etf', currency: 'AED', purchaseDate: toISODate(firstMonth), journal: { thesis: 'Low-cost, diversified, long horizon. I do not try to time the market.', horizon: '10+ years', riskLevel: 'medium', reviewDate: toISODate(addMonths(now, 6)) }, archived: false, attachmentIds: [], ...base };
  const gold: Investment = { id: newId(), name: 'Gold (10 g bar)', category: 'gold', currency: 'AED', purchaseDate: toISODate(addMonths(firstMonth, -8)), journal: { thesis: 'Family tradition; a hedge, not a growth engine.', horizon: '5 years', riskLevel: 'medium' }, archived: false, attachmentIds: [], ...base };
  const investments = [etf, gold];
  const valuations: InvestmentValuation[] = [];

  const loan: Liability = { id: newId(), name: 'Personal loan (furniture)', type: 'personal_loan', creditor: 'Bank', currency: 'AED', openingBalanceMinor: 900000, openingDate, interestRateAnnual: 9.5, minimumPaymentMinor: 42000, frequency: 'monthly', dueDay: 5, nextDueDate: nextDue(5), targetPayoffDate: toISODate(addMonths(now, 18)), ...base };
  const familyDebt: Liability = { id: newId(), name: 'Borrowed from cousin', type: 'family_debt', creditor: 'Cousin Ibrahim', currency: 'AED', openingBalanceMinor: 150000, openingDate, interestRateAnnual: 0, minimumPaymentMinor: 25000, frequency: 'monthly', dueDay: 28, nextDueDate: nextDue(28), ...base };
  const liabilities = [loan, familyDebt];

  const project: Project = { id: newId(), name: 'Home catering side business', description: 'Weekend meal prep for colleagues. Testing demand before committing.', category: 'business', currency: 'AED', plannedBudgetMinor: 600000, fundingSecuredMinor: 100000, startDate: toISODate(addMonths(now, -2)), targetDate: toISODate(addMonths(now, 4)), milestones: [{ id: newId(), title: 'Buy equipment', done: true }, { id: newId(), title: 'First 10 paying customers', done: false, dueDate: toISODate(addMonths(now, 1)) }, { id: newId(), title: 'Trade licence', done: false, dueDate: toISODate(addMonths(now, 3)) }], expectedRevenueMinor: 250000, status: 'active', attachmentIds: [], ...base };

  const transactions: Transaction[] = [];
  const tx = (p: Partial<Transaction> & Pick<Transaction, 'type' | 'amountMinor' | 'date'>): Transaction => ({ id: newId(), currency: 'AED', accountId: main.id, tags: [], attachmentIds: [], status: 'cleared', ...base, ...p });

  const monthsList = Array.from({ length: 6 }, (_, i) => addMonths(firstMonth, i));
  monthsList.forEach((m, idx) => {
    const d = (day: number) => toISODate(addDays(m, Math.min(day, 27) - 1));
    const isCurrent = idx === 5;
    const salaryDay = 1; // paid at the start of the month so the current month always shows a complete picture
    // Salary: previous months received; current month received if day passed else expected
    const salaryReceived = !isCurrent || now.getDate() >= salaryDay;
    transactions.push(tx({ type: 'income', amountMinor: 650000, date: d(salaryDay), categoryId: cat('salary'), merchant: 'Employer payroll (WPS)', status: salaryReceived ? 'cleared' : 'expected' }));
    if (idx === 2) transactions.push(tx({ type: 'income', amountMinor: 80000, date: d(27), categoryId: cat('bonus'), merchant: 'Quarterly performance bonus' }));
    if (idx === 4) transactions.push(tx({ type: 'income', amountMinor: 30000, date: d(12), categoryId: cat('freelance'), merchant: 'Weekend catering order', projectId: project.id }));
    // Rent
    transactions.push(tx({ type: 'expense', amountMinor: 220000, date: d(1), categoryId: cat('housing'), merchant: 'Landlord — shared flat', tags: ['fixed'] }));
    // Utilities
    transactions.push(tx({ type: 'expense', amountMinor: vary(18000, 0.15), date: d(8), categoryId: cat('utilities'), merchant: 'DEWA' }));
    transactions.push(tx({ type: 'expense', amountMinor: 9900, date: d(10), categoryId: cat('utilities'), merchant: 'du mobile plan', tags: ['fixed'] }));
    // Groceries (3-4 trips)
    const trips = 3 + (rand() > 0.5 ? 1 : 0);
    for (let k = 0; k < trips; k++) transactions.push(tx({ type: 'expense', amountMinor: vary(24000, 0.3), date: d(3 + k * 7), categoryId: cat('food'), merchant: k % 2 ? 'Lulu Hypermarket' : 'Carrefour', accountId: k === trips - 1 ? wallet.id : main.id }));
    // Eating out
    transactions.push(tx({ type: 'expense', amountMinor: vary(9000, 0.4), date: d(14), categoryId: cat('food'), merchant: 'Cafeteria & snacks', accountId: wallet.id }));
    // Transport
    transactions.push(tx({ type: 'expense', amountMinor: 30000, date: d(2), categoryId: cat('transport'), merchant: 'Nol card top-up' }));
    transactions.push(tx({ type: 'expense', amountMinor: vary(6000, 0.5), date: d(19), categoryId: cat('transport'), merchant: 'Careem' }));
    // Remittance to family (NGN)
    const sendMinor = 100000; const feeMinor = 2500; const rate = 420 + idx * 3;
    transactions.push(tx({ type: 'expense', amountMinor: sendMinor + feeMinor, date: d(4), categoryId: cat('remittances'), merchant: 'Mum (Lagos)', remittance: { destinationCurrency: 'NGN', destinationAmountMinor: sendMinor * rate, feeMinor, recipient: 'Mum (Lagos)', country: 'Nigeria', purpose: 'family_support' } }));
    // Subscriptions
    transactions.push(tx({ type: 'expense', amountMinor: 3900, date: d(6), categoryId: cat('subscriptions'), merchant: 'Streaming' }));
    transactions.push(tx({ type: 'expense', amountMinor: 1900, date: d(6), categoryId: cat('subscriptions'), merchant: 'Cloud storage' }));
    // Healthcare / shopping occasionally
    if (idx % 2 === 1) transactions.push(tx({ type: 'expense', amountMinor: vary(12000, 0.4), date: d(16), categoryId: cat('healthcare'), merchant: 'Pharmacy' }));
    if (idx % 3 === 0) transactions.push(tx({ type: 'expense', amountMinor: vary(22000, 0.5), date: d(21), categoryId: cat('shopping'), merchant: 'Clothing & household' }));
    if (idx === 3) transactions.push(tx({ type: 'expense', amountMinor: 15000, date: d(9), categoryId: cat('entertainment'), merchant: 'Eid outing', accountId: wallet.id }));
    // Charity
    transactions.push(tx({ type: 'expense', amountMinor: 5000, date: d(7), categoryId: cat('charity'), merchant: 'Mosque donation', accountId: wallet.id }));
    // Cash withdrawal (transfer) to wallet
    transactions.push(tx({ type: 'transfer', amountMinor: 60000, date: d(2), toAccountId: wallet.id, description: 'ATM withdrawal' }));
    // Debt payments: loan (principal+interest), cousin (interest-free)
    const loanBal = 900000 - 35000 * idx;
    const interest = Math.round((loanBal * 0.095) / 12);
    transactions.push(tx({ type: 'debt_payment', amountMinor: 42000, date: d(5), liabilityId: loan.id, principalMinor: 42000 - interest, interestMinor: interest, feeMinor: 0, merchant: 'Bank loan instalment' }));
    transactions.push(tx({ type: 'debt_payment', amountMinor: 25000, date: d(27), liabilityId: familyDebt.id, principalMinor: 25000, interestMinor: 0, feeMinor: 0, merchant: 'Repayment to cousin' }));
    // Savings: transfer to savings account + goal earmarks (only if salary received)
    if (salaryReceived) {
      const t1 = tx({ type: 'transfer', amountMinor: 50000, date: d(2), toAccountId: savings.id, description: 'Savings: Emergency fund', goalId: emergency.id });
      transactions.push(t1);
      contributions.push({ id: newId(), goalId: emergency.id, amountMinor: 50000, date: d(2), transactionId: t1.id, ...base });
      if (idx >= 2) {
        const t2 = tx({ type: 'transfer', amountMinor: 30000, date: d(2), toAccountId: savings.id, description: 'Savings: Nursing diploma', goalId: education.id });
        transactions.push(t2);
        contributions.push({ id: newId(), goalId: education.id, amountMinor: 30000, date: d(2), transactionId: t2.id, ...base });
      }
      // Investment plan: AED 300/month into index fund
      transactions.push(tx({ type: 'investment_buy', amountMinor: 30000, date: d(3), investmentId: etf.id, quantity: Math.round((30000 / (3700 + idx * 45)) * 1000) / 1000, feeMinor: 0, merchant: 'Monthly plan purchase' }));
    }
    // ETF valuation at month end (manual, from the provider statement); the current month gets a mid-month valuation so the demo is never dated in the future
    if (isCurrent && now.getDate() < 28) { const u = transactions.filter((t) => t.investmentId === etf.id && t.type === 'investment_buy').reduce((a, t) => a + (t.quantity ?? 0), 0); if (u > 0) valuations.push({ id: newId(), investmentId: etf.id, date: toISODate(addDays(now, -3)), valueMinor: Math.round(u * (3700 + idx * 45 + 20)), source: 'manual', note: 'From provider statement', ...base }); }
    const unitsSoFar = transactions.filter((t) => t.investmentId === etf.id && t.type === 'investment_buy').reduce((a, t) => a + (t.quantity ?? 0), 0);
    if (unitsSoFar > 0 && (!isCurrent || now.getDate() >= 28)) valuations.push({ id: newId(), investmentId: etf.id, date: d(28), valueMinor: Math.round(unitsSoFar * (3700 + idx * 45 + (idx === 5 ? 20 : 0))), source: 'manual', note: 'From provider statement', ...base });
    // Project expenses
    if (idx === 3) transactions.push(tx({ type: 'expense', amountMinor: 180000, date: d(11), categoryId: cat('business'), merchant: 'Commercial blender & containers', projectId: project.id }));
    if (idx === 4) transactions.push(tx({ type: 'expense', amountMinor: 42000, date: d(4), categoryId: cat('business'), merchant: 'Packaging & labels', projectId: project.id }));
    if (idx === 5) transactions.push(tx({ type: 'expense', amountMinor: 26000, date: d(3), categoryId: cat('business'), merchant: 'Ingredients (first orders)', projectId: project.id }));
  });

  // Gold: bought earlier, off-ledger opening position, valued manually
  transactions.push(tx({ type: 'investment_buy', amountMinor: 245000, date: toISODate(addMonths(firstMonth, -8)), investmentId: gold.id, quantity: 10, feeMinor: 0, accountId: null, merchant: 'Gold souk — opening position (recorded without cash movement)' }));
  valuations.push({ id: newId(), investmentId: gold.id, date: toISODate(addDays(now, -10)), valueMinor: 298000, source: 'manual', note: 'Jeweller quote' , ...base });

  // Remove any demo transaction dated in the future (keeps "today" consistent)
  const tdy = today();
  const finalTx = transactions.filter((t) => t.date <= tdy || t.status === 'expected');

  const budget: Budget = {
    id: newId(), name: 'Monthly plan', method: 'custom', period: 'monthly', currency: 'AED', incomeBasisMinor: 650000, percentages: { needs: 60, wants: 15, savings: 25 }, active: true, startDate: toISODate(firstMonth), alertThreshold: 0.8,
    allocations: [
      { categoryId: cat('housing'), amountMinor: 220000, rollover: false, group: 'needs' },
      { categoryId: cat('food'), amountMinor: 100000, rollover: true, group: 'needs' },
      { categoryId: cat('transport'), amountMinor: 40000, rollover: false, group: 'needs' },
      { categoryId: cat('utilities'), amountMinor: 30000, rollover: false, group: 'needs' },
      { categoryId: cat('remittances'), amountMinor: 105000, rollover: false, group: 'needs' },
      { categoryId: cat('healthcare'), amountMinor: 10000, rollover: true, group: 'needs' },
      { categoryId: cat('subscriptions'), amountMinor: 6000, rollover: false, group: 'wants' },
      { categoryId: cat('shopping'), amountMinor: 15000, rollover: true, group: 'wants' },
      { categoryId: cat('entertainment'), amountMinor: 10000, rollover: false, group: 'wants' },
      { categoryId: cat('charity'), amountMinor: 5000, rollover: false, group: 'wants' },
    ], ...base,
  };

  const rules: RecurringRule[] = [
    { id: newId(), name: 'Streaming', template: { type: 'expense', amountMinor: 3900, currency: 'AED', accountId: main.id, categoryId: cat('subscriptions'), merchant: 'Streaming', tags: [], status: 'cleared' }, frequency: 'monthly', interval: 1, nextDate: nextDue(6), autoPost: true, active: true, isSubscription: true, ...base },
    { id: newId(), name: 'Cloud storage', template: { type: 'expense', amountMinor: 1900, currency: 'AED', accountId: main.id, categoryId: cat('subscriptions'), merchant: 'Cloud storage', tags: [], status: 'cleared' }, frequency: 'monthly', interval: 1, nextDate: nextDue(6), autoPost: true, active: true, isSubscription: true, ...base },
    { id: newId(), name: 'Rent', template: { type: 'expense', amountMinor: 220000, currency: 'AED', accountId: main.id, categoryId: cat('housing'), merchant: 'Landlord — shared flat', tags: ['fixed'], status: 'cleared' }, frequency: 'monthly', interval: 1, nextDate: nextDue(1), autoPost: false, active: true, isSubscription: false, ...base },
  ];
  const rates: CurrencyRate[] = [{ id: newId(), base: 'AED', quote: 'NGN', rate: 435, date: today(), source: 'manual', ...base }, { id: newId(), base: 'USD', quote: 'AED', rate: 3.6725, date: today(), source: 'manual', ...base }];
  const reminders: Reminder[] = [{ id: newId(), type: 'review', title: 'Monthly money review', dueDate: toISODate(addDays(now, 6)), done: false, recurrence: 'monthly', ...base }];
  const assets: ManualAsset[] = [{ id: newId(), name: 'Laptop & phone', type: 'equipment', currency: 'AED', valueMinor: 350000, isLiquid: false, valuationDate: today(), history: [{ date: today(), valueMinor: 350000 }], ...base }];
  const profile: Profile = { id: 'me', name: 'Amina', locale: 'en', currency: 'AED', profileType: 'salaried', priorities: ['emergency_fund', 'support_family', 'start_investing', 'fund_education'], monthlyIncomeMinor: 650000, onboardingComplete: true, createdAt: ts, updatedAt: ts, emergencyMonths: 3, notifications: { bills: true, budget: true, savings: true, debt: true, review: true, goals: true } };

  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear();
    await db.profile.put(profile);
    await db.categories.bulkPut(categories);
    await db.accounts.bulkPut(accounts);
    await db.transactions.bulkPut(finalTx);
    await db.goals.bulkPut(goals);
    await db.goalContributions.bulkPut(contributions);
    await db.investments.bulkPut(investments);
    await db.investmentValuations.bulkPut(valuations);
    await db.liabilities.bulkPut(liabilities);
    await db.projects.put(project);
    await db.budgets.put(budget);
    await db.recurringRules.bulkPut(rules);
    await db.currencyRates.bulkPut(rates);
    await db.reminders.bulkPut(reminders);
    await db.assets.bulkPut(assets);
    await db.challengeProgress.bulkPut([1, 2, 3, 4, 5].map((day) => ({ day, completedAt: toISODate(addDays(now, -(6 - day))) })));
    await db.learningProgress.bulkPut([{ moduleId: 'understanding-money', completedAt: ts, quizScore: 3, quizTotal: 3, updatedAt: ts }]);
  });
  if (!dbInstance) db.close();
}

function nextDue(day: number): string {
  const now = new Date();
  let d = new Date(now.getFullYear(), now.getMonth(), Math.min(day, 28));
  if (d < now) d = addMonths(d, 1);
  return toISODate(d);
}

export async function enterDemo(): Promise<void> {
  await seedDemo();
  setDataMode('demo');
  window.location.href = '/';
}
export async function resetDemo(): Promise<void> {
  await seedDemo();
}
