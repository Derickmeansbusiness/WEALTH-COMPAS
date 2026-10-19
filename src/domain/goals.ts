import type { GoalContribution, SavingsGoal } from '@/db/types';
import type { Minor } from '@/lib/money';
import { daysBetween, fromISODate, monthKey, toISODate, addMonths } from '@/lib/dates';

export interface GoalProgress {
  fundedMinor: Minor;
  remainingMinor: Minor;
  ratio: number;
  complete: boolean;
  monthlyRequiredMinor: Minor | null; // null when no target date / already complete
  perPeriodRequiredMinor: Minor | null;
  monthsRemaining: number | null;
  projectedCompletionDate: string | null; // based on average contribution pace over the last 3 months
  averageMonthlyContributionMinor: Minor;
  streakMonths: number;
  milestones: { pct: number; reached: boolean }[];
}

const PERIODS_PER_MONTH: Record<SavingsGoal['frequency'], number> = { weekly: 52 / 12, biweekly: 26 / 12, monthly: 1 };

export function goalProgress(goal: SavingsGoal, contributions: GoalContribution[], at = new Date()): GoalProgress {
  const live = contributions.filter((c) => c.goalId === goal.id && !c.deletedAt);
  const funded = live.reduce((a, c) => a + c.amountMinor, 0);
  const remaining = Math.max(0, goal.targetMinor - funded);
  const ratio = goal.targetMinor > 0 ? Math.min(1, funded / goal.targetMinor) : 0;
  const complete = goal.targetMinor > 0 && funded >= goal.targetMinor;

  let monthsRemaining: number | null = null;
  let monthlyRequired: Minor | null = null;
  let perPeriod: Minor | null = null;
  if (goal.targetDate && !complete) {
    const days = daysBetween(fromISODate(goal.targetDate), at);
    monthsRemaining = Math.max(0, days / 30.4375);
    const m = Math.max(1, Math.ceil(monthsRemaining));
    monthlyRequired = Math.ceil(remaining / m);
    perPeriod = Math.ceil(monthlyRequired / PERIODS_PER_MONTH[goal.frequency]);
  }

  // Average pace over the last 3 calendar months (including current)
  const months: string[] = [];
  for (let i = 2; i >= 0; i--) months.push(toISODate(addMonths(at, -i)).slice(0, 7));
  const recent = live.filter((c) => months.includes(monthKey(c.date))).reduce((a, c) => a + c.amountMinor, 0);
  const avgMonthly = Math.round(recent / 3);
  let projected: string | null = null;
  if (!complete && avgMonthly > 0) {
    const monthsNeeded = Math.ceil(remaining / avgMonthly);
    projected = toISODate(addMonths(at, monthsNeeded));
  }

  // Streak: consecutive months (ending this month or last month) with a positive contribution
  const monthSet = new Set(live.filter((c) => c.amountMinor > 0).map((c) => monthKey(c.date)));
  let streak = 0;
  let cursor = at;
  if (!monthSet.has(toISODate(cursor).slice(0, 7))) cursor = addMonths(cursor, -1);
  while (monthSet.has(toISODate(cursor).slice(0, 7))) { streak++; cursor = addMonths(cursor, -1); if (streak > 120) break; }

  return {
    fundedMinor: funded,
    remainingMinor: remaining,
    ratio,
    complete,
    monthlyRequiredMinor: monthlyRequired,
    perPeriodRequiredMinor: perPeriod,
    monthsRemaining,
    projectedCompletionDate: projected,
    averageMonthlyContributionMinor: avgMonthly,
    streakMonths: streak,
    milestones: [25, 50, 75, 100].map((pct) => ({ pct, reached: ratio * 100 >= pct })),
  };
}

/** Emergency fund target = essential monthly spending × months of cover. */
export function emergencyFundTarget(essentialMonthlyMinor: Minor, months: number): Minor {
  return Math.round(essentialMonthlyMinor * Math.max(0, months));
}
export function emergencyCoverageMonths(fundedMinor: Minor, essentialMonthlyMinor: Minor): number | null {
  if (essentialMonthlyMinor <= 0) return null;
  return fundedMinor / essentialMonthlyMinor;
}
