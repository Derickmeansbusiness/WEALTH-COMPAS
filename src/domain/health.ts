import type { Minor } from '@/lib/money';

export interface HealthInputs {
  monthsWithData: number; // months that have at least one cleared transaction
  incomeMinor: Minor; // last full-ish period (current month or last month with income)
  spendingMinor: Minor;
  savingsMonthsWithContribution: number; // of last 6
  emergencyCoverageMonths: number | null;
  monthlyDebtPaymentsMinor: Minor; // minimums
  hasBudget: boolean;
  goalsCount: number;
  goalsOnTrack: number;
  hasInvestments: boolean;
  transactionsThisMonth: number;
}

export interface HealthDimension { key: string; label: string; score: number; max: number; explanation: string; action?: string }
export interface HealthScore { available: boolean; score: number; dimensions: HealthDimension[]; reason?: string }

/**
 * Transparent, documented scoring. Maximum 100 points:
 *  - Spending vs income      25
 *  - Savings consistency     20
 *  - Emergency fund cover    20
 *  - Debt burden             15
 *  - Planning habits         10
 *  - Goal progress           10
 * Requires at least one month of data with recorded income AND spending.
 */
export function computeHealthScore(i: HealthInputs): HealthScore {
  if (i.monthsWithData < 1 || i.incomeMinor <= 0 || i.spendingMinor <= 0) {
    return { available: false, score: 0, dimensions: [], reason: 'Not enough information yet. Record at least one month of income and spending to see your score.' };
  }
  const dims: HealthDimension[] = [];

  // 1. Spending relative to income (25)
  const spendRatio = i.spendingMinor / i.incomeMinor;
  let s1 = spendRatio <= 0.6 ? 25 : spendRatio <= 0.75 ? 21 : spendRatio <= 0.9 ? 15 : spendRatio <= 1 ? 8 : 0;
  dims.push({
    key: 'spending', label: 'Spending vs income', score: s1, max: 25,
    explanation: `You spent ${(spendRatio * 100).toFixed(0)}% of your income this period.`,
    action: spendRatio > 0.9 ? 'Look at your three largest categories and pick one to trim next month.' : undefined,
  });

  // 2. Savings consistency (20): months with a contribution in the last 6
  const s2 = Math.round((Math.min(6, i.savingsMonthsWithContribution) / 6) * 20);
  dims.push({
    key: 'savings', label: 'Savings consistency', score: s2, max: 20,
    explanation: `You added to savings or investments in ${i.savingsMonthsWithContribution} of the last 6 months.`,
    action: s2 < 14 ? 'Set a small automatic contribution right after payday, even AED 100 counts.' : undefined,
  });

  // 3. Emergency cover (20)
  const cov = i.emergencyCoverageMonths ?? 0;
  const s3 = cov >= 6 ? 20 : cov >= 3 ? 15 : cov >= 1 ? 9 : cov > 0 ? 4 : 0;
  dims.push({
    key: 'emergency', label: 'Emergency fund cover', score: s3, max: 20,
    explanation: i.emergencyCoverageMonths == null ? 'No emergency fund goal yet.' : `Your emergency savings cover about ${cov.toFixed(1)} months of essential costs.`,
    action: cov < 3 ? 'Create an Emergency Fund goal and aim for 3 months of essential spending first.' : undefined,
  });

  // 4. Debt burden (15): minimum debt payments as a share of income
  const dti = i.monthlyDebtPaymentsMinor / i.incomeMinor;
  const s4 = dti === 0 ? 15 : dti <= 0.1 ? 13 : dti <= 0.2 ? 10 : dti <= 0.35 ? 5 : 0;
  dims.push({
    key: 'debt', label: 'Debt burden', score: s4, max: 15,
    explanation: dti === 0 ? 'No recorded debt payments.' : `Minimum debt payments take ${(dti * 100).toFixed(0)}% of your income.`,
    action: dti > 0.2 ? 'Use the Debt Manager to compare snowball and avalanche plans.' : undefined,
  });

  // 5. Planning habits (10)
  let s5 = 0;
  if (i.hasBudget) s5 += 5;
  if (i.transactionsThisMonth >= 8) s5 += 3; else if (i.transactionsThisMonth >= 3) s5 += 1;
  if (i.hasInvestments) s5 += 2;
  dims.push({
    key: 'planning', label: 'Planning habits', score: s5, max: 10,
    explanation: `${i.hasBudget ? 'You have an active budget.' : 'No active budget.'} ${i.transactionsThisMonth} transactions recorded this month.`,
    action: !i.hasBudget ? 'Create a budget — even a simple one for food and transport.' : undefined,
  });

  // 6. Goal progress (10)
  const s6 = i.goalsCount === 0 ? 0 : Math.round((i.goalsOnTrack / i.goalsCount) * 10);
  dims.push({
    key: 'goals', label: 'Progress toward goals', score: s6, max: 10,
    explanation: i.goalsCount === 0 ? 'No savings goals yet.' : `${i.goalsOnTrack} of ${i.goalsCount} goals are on track.`,
    action: i.goalsCount === 0 ? 'Set one goal with a date. It makes saving concrete.' : undefined,
  });

  const score = dims.reduce((a, d) => a + d.score, 0);
  return { available: true, score, dimensions: dims };
}

export function healthLabel(score: number): string {
  if (score >= 80) return 'Strong';
  if (score >= 60) return 'Building';
  if (score >= 40) return 'Getting started';
  return 'Needs attention';
}
