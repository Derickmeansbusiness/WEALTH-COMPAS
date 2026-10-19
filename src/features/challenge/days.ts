import type { Finance } from '@/features/finance/useFinance';
import type { LearningProgress } from '@/db/types';
import { isCleared } from '@/domain/ledger';

export interface ChallengeContext { finance: Finance; learning: LearningProgress[]; startDate: string; today: string }
export interface ChallengeDay {
  day: number;
  week: 1 | 2 | 3 | 4;
  title: string;
  description: string;
  minutes: number;
  action?: { to: string; label: string };
  /** Returns true when the records show the activity has been done (since the challenge started). */
  autoCheck?: (ctx: ChallengeContext) => boolean;
}
export interface ChallengeWeek { week: 1 | 2 | 3 | 4; title: string; theme: string; pillar: string; color: string }

export const WEEKS: ChallengeWeek[] = [
  { week: 1, title: 'Know Your Money', theme: 'Track income and spending. No judgement, just seeing clearly.', pillar: 'Know', color: '#2563eb' },
  { week: 2, title: 'Take Control', theme: 'Set a budget and find the spending that does not earn its place.', pillar: 'Control', color: '#087f63' },
  { week: 3, title: 'Build Your Safety Net', theme: 'Create a savings goal or an emergency fund plan.', pillar: 'Protect', color: '#b7791f' },
  { week: 4, title: 'Start Building Wealth', theme: 'An investment learning plan or a long-term financial goal.', pillar: 'Build', color: '#7c3aed' },
];

const since = (ctx: ChallengeContext) => ctx.finance.transactions.filter((t) => isCleared(t) && t.date >= ctx.startDate);
const learned = (ctx: ChallengeContext, id: string) => ctx.learning.some((l) => l.moduleId === id && l.completedAt);
const hasExpense = (ctx: ChallengeContext, n = 1) => since(ctx).filter((t) => t.type === 'expense').length >= n;
const daysWithExpense = (ctx: ChallengeContext) => new Set(since(ctx).filter((t) => t.type === 'expense').map((t) => t.date)).size;

export const DAYS: ChallengeDay[] = [
  { day: 1, week: 1, title: 'Record today\'s spending', description: 'Every dirham, including the coffee and the taxi. Awareness starts here.', minutes: 3, action: { to: '/expenses', label: 'Record an expense' }, autoCheck: (c) => hasExpense(c) },
  { day: 2, week: 1, title: 'Record your income', description: 'Add your salary or last payment and the account it lands in. Mark it expected if it has not arrived yet.', minutes: 3, action: { to: '/income', label: 'Add income' }, autoCheck: (c) => c.finance.transactions.some((t) => t.type === 'income' && t.date >= c.startDate) || c.finance.curTotals.incomeMinor > 0 },
  { day: 3, week: 1, title: 'Add all your accounts', description: 'Bank, cash wallet, mobile wallet. Enter each balance so the app knows what you actually have.', minutes: 5, action: { to: '/networth', label: 'Manage accounts' }, autoCheck: (c) => c.finance.accounts.filter((a) => !a.archived).length >= 2 },
  { day: 4, week: 1, title: 'Read: Understanding Money', description: 'A four-minute lesson on the three jobs every dirham does.', minutes: 4, action: { to: '/academy?module=understanding-money', label: 'Open the lesson' }, autoCheck: (c) => learned(c, 'understanding-money') },
  { day: 5, week: 1, title: 'Record the money you send home', description: 'Log your last remittance with the fee and the amount that arrived. See the real cost.', minutes: 3, action: { to: '/expenses', label: 'Record a remittance' }, autoCheck: (c) => since(c).some((t) => !!t.remittance) },
  { day: 6, week: 1, title: 'Keep the streak: three days of records', description: 'Spending recorded on at least three different days since you started. Consistency beats perfection.', minutes: 2, action: { to: '/expenses', label: 'Record today' }, autoCheck: (c) => daysWithExpense(c) >= 3 },
  { day: 7, week: 1, title: 'Look at where the money went', description: 'Open the spending breakdown. Which category surprised you? Write it down in a note.', minutes: 4, action: { to: '/expenses', label: 'View analytics' }, autoCheck: (c) => hasExpense(c, 5) },
  { day: 8, week: 2, title: 'Create your first budget', description: 'Use the real numbers from week one. Start with food, transport and one more category.', minutes: 8, action: { to: '/budget', label: 'Create a budget' }, autoCheck: (c) => c.finance.activeBudget != null },
  { day: 9, week: 2, title: 'Read: How to Create a Budget', description: 'Fixed costs first, then the choices. Five minutes.', minutes: 5, action: { to: '/academy?module=how-to-create-a-budget', label: 'Open the lesson' }, autoCheck: (c) => learned(c, 'how-to-create-a-budget') },
  { day: 10, week: 2, title: 'Find every subscription', description: 'Mark recurring charges as subscriptions in the Recurring tab. Cancel one you no longer use.', minutes: 5, action: { to: '/expenses', label: 'Recurring & subscriptions' }, autoCheck: (c) => c.finance.recurringRules.some((r) => r.isSubscription) },
  { day: 11, week: 2, title: 'Spot one unnecessary expense', description: 'Pick a single purchase from the last two weeks you would not repeat. Tag it "skip-next-time".', minutes: 3, action: { to: '/expenses', label: 'Review transactions' }, autoCheck: (c) => since(c).some((t) => t.tags.some((x) => /skip/i.test(x))) },
  { day: 12, week: 2, title: 'Compare remittance providers', description: 'Check the fee and rate of two providers for your usual amount. Record what the cheaper route would save.', minutes: 6, action: { to: '/expenses', label: 'Remittance history' } },
  { day: 13, week: 2, title: 'Check your budget pace', description: 'Open the budget. Are you on pace? If one category is already over, move money from another instead of giving up.', minutes: 3, action: { to: '/budget', label: 'Open budget' }, autoCheck: (c) => c.finance.activeBudget != null && daysWithExpense(c) >= 6 },
  { day: 14, week: 2, title: 'Read: Saving With a Small Income', description: 'Pay yourself first, even AED 50. The habit matters more than the amount.', minutes: 4, action: { to: '/academy?module=saving-with-a-small-income', label: 'Open the lesson' }, autoCheck: (c) => learned(c, 'saving-with-a-small-income') },
  { day: 15, week: 3, title: 'Create a savings goal', description: 'Name it. "Flight home", "Sister\'s fees", "Safety fund". Named money is harder to spend.', minutes: 4, action: { to: '/goals?new=1', label: 'Create a goal' }, autoCheck: (c) => c.finance.goals.length > 0 },
  { day: 16, week: 3, title: 'Size your emergency fund', description: 'Use the planner. Start with one month of essential costs, not six.', minutes: 5, action: { to: '/goals', label: 'Emergency Fund Planner' }, autoCheck: (c) => c.finance.goals.some((g) => g.type === 'emergency') },
  { day: 17, week: 3, title: 'Read: Building an Emergency Fund', description: 'What counts as an emergency, and where the money should live.', minutes: 4, action: { to: '/academy?module=building-an-emergency-fund', label: 'Open the lesson' }, autoCheck: (c) => learned(c, 'building-an-emergency-fund') },
  { day: 18, week: 3, title: 'Make your first contribution', description: 'Any amount. Move it to the goal today and record it.', minutes: 2, action: { to: '/goals', label: 'Add a contribution' }, autoCheck: (c) => c.finance.contributions.some((x) => x.amountMinor > 0 && x.date >= c.startDate) },
  { day: 19, week: 3, title: 'List your debts', description: 'Every balance, rate and minimum payment, including money owed to family.', minutes: 6, action: { to: '/debts?new=1', label: 'Record a debt' }, autoCheck: (c) => c.finance.liabilities.length > 0 || learned(c, 'good-debt-vs-bad-debt') },
  { day: 20, week: 3, title: 'Read: Good Debt vs Bad Debt', description: 'The interest rate is the whole story. Compare snowball and avalanche.', minutes: 5, action: { to: '/academy?module=good-debt-vs-bad-debt', label: 'Open the lesson' }, autoCheck: (c) => learned(c, 'good-debt-vs-bad-debt') },
  { day: 21, week: 3, title: 'Set a contribution reminder', description: 'Turn on an in-app reminder for your goal so payday has a plan attached.', minutes: 2, action: { to: '/goals', label: 'Goal reminders' }, autoCheck: (c) => c.finance.reminders.some((r) => r.type === 'savings' && !r.done) },
  { day: 22, week: 4, title: 'Read: Introduction to Investing', description: 'Saving protects, investing grows. What ordinary people can invest in, and what to avoid.', minutes: 5, action: { to: '/academy?module=introduction-to-investing', label: 'Open the lesson' }, autoCheck: (c) => learned(c, 'introduction-to-investing') },
  { day: 23, week: 4, title: 'Run the compound growth calculator', description: 'Your own numbers, a long horizon, a modest assumed return. Save the scenario.', minutes: 5, action: { to: '/calculators', label: 'Open calculators' } },
  { day: 24, week: 4, title: 'Read: Risk and Return', description: 'Why there is no free lunch, and the one exception: diversification.', minutes: 4, action: { to: '/academy?module=risk-and-return', label: 'Open the lesson' }, autoCheck: (c) => learned(c, 'risk-and-return') },
  { day: 25, week: 4, title: 'Record what you already own', description: 'Gold, a fixed deposit, a plot of land, a share in a business. Add it to Investments or Assets.', minutes: 6, action: { to: '/investments?new=1', label: 'Add an investment' }, autoCheck: (c) => c.finance.investments.length > 0 || c.finance.assets.length > 0 },
  { day: 26, week: 4, title: 'Read: Compound Growth', description: 'Time beats amount. Why starting this month matters more than the size.', minutes: 4, action: { to: '/academy?module=compound-growth', label: 'Open the lesson' }, autoCheck: (c) => learned(c, 'compound-growth') },
  { day: 27, week: 4, title: 'Set one long-term goal', description: 'Five years or more: property deposit, business capital, retirement. Give it a date.', minutes: 4, action: { to: '/goals?new=1', label: 'Create a goal' }, autoCheck: (c) => c.finance.goals.some((g) => !!g.targetDate && g.targetDate >= c.startDate.slice(0, 4) + '-12-31' && Number(g.targetDate.slice(0, 4)) - Number(c.startDate.slice(0, 4)) >= 3) },
  { day: 28, week: 4, title: 'Check your net worth', description: 'Open the Net Worth screen. The number is a starting line, not a verdict.', minutes: 3, action: { to: '/networth', label: 'View net worth' }, autoCheck: (c) => c.finance.snapshots.some((s) => s.date >= c.startDate) },
  { day: 29, week: 4, title: 'Write your investment learning plan', description: 'Three lines in the investment journal or a project note: what you will learn, from where, and by when.', minutes: 5, action: { to: '/investments', label: 'Investment journal' }, autoCheck: (c) => c.finance.investments.some((i) => !!i.journal.thesis) || learned(c, 'building-long-term-wealth') },
  { day: 30, week: 4, title: 'Read: Building Long-Term Wealth and review your month', description: 'Open Reports. Compare this month with the day you started. Decide the one habit you will keep.', minutes: 8, action: { to: '/reports', label: 'Open reports' }, autoCheck: (c) => learned(c, 'building-long-term-wealth') },
];

export const MILESTONES = [
  { days: 7, title: 'Week one done', message: 'You can now see your money clearly. Most people never get this far.' },
  { days: 14, title: 'Halfway', message: 'A budget and a leak-free month. Control is becoming a habit.' },
  { days: 21, title: 'Safety net started', message: 'The next emergency becomes an inconvenience, not a debt.' },
  { days: 30, title: 'Challenge complete', message: 'Thirty days of real financial habits. Keep the ones that worked.' },
];
