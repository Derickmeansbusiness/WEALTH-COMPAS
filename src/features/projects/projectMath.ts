import type { Project, Transaction } from '@/db/types';
import type { Minor } from '@/lib/money';
import { isCleared } from '@/domain/ledger';
import { daysBetween, fromISODate } from '@/lib/dates';

export interface ProjectStats {
  spentMinor: Minor;
  revenueMinor: Minor;
  remainingMinor: Minor;
  fundingGapMinor: Minor;
  spendRatio: number;
  fundingRatio: number;
  milestonesDone: number;
  milestonesTotal: number;
  daysLeft: number | null;
  netMinor: Minor;
  marginPct: number | null;
  linked: Transaction[];
}

export function projectStats(project: Project, transactions: Transaction[], at = new Date()): ProjectStats {
  const linked = transactions.filter((t) => t.projectId === project.id && !t.deletedAt);
  const spent = linked.filter((t) => isCleared(t) && t.type === 'expense').reduce((a, t) => a + t.amountMinor, 0);
  const revenue = linked.filter((t) => isCleared(t) && t.type === 'income').reduce((a, t) => a + t.amountMinor, 0);
  const planned = project.plannedBudgetMinor;
  const fundingGap = Math.max(0, planned - project.fundingSecuredMinor);
  const milestonesTotal = project.milestones.length;
  const milestonesDone = project.milestones.filter((m) => m.done).length;
  const daysLeft = project.targetDate ? daysBetween(fromISODate(project.targetDate), at) : null;
  const net = revenue - spent;
  return {
    spentMinor: spent,
    revenueMinor: revenue,
    remainingMinor: planned - spent,
    fundingGapMinor: fundingGap,
    spendRatio: planned > 0 ? spent / planned : spent > 0 ? 1 : 0,
    fundingRatio: planned > 0 ? Math.min(1, project.fundingSecuredMinor / planned) : 0,
    milestonesDone,
    milestonesTotal,
    daysLeft,
    netMinor: net,
    marginPct: revenue > 0 ? (net / revenue) * 100 : null,
    linked,
  };
}

export interface FeasibilityInput {
  setupCostMinor: Minor;
  monthlyCostMinor: Minor;
  monthlyRevenueMinor: Minor;
  months: number;
  growthPctPerMonth: number;
}
export interface FeasibilityPoint { month: number; label: string; revenueMinor: Minor; costMinor: Minor; cumulativeMinor: Minor }
export interface FeasibilityResult { series: FeasibilityPoint[]; breakEvenMonth: number | null; totalProfitMinor: Minor; totalRevenueMinor: Minor; totalCostMinor: Minor }

/** Simple cumulative cash-position projection. All values are estimates from the user's assumptions. */
export function feasibility(i: FeasibilityInput): FeasibilityResult {
  const months = Math.max(1, Math.min(120, Math.round(i.months)));
  const series: FeasibilityPoint[] = [{ month: 0, label: 'Start', revenueMinor: 0, costMinor: i.setupCostMinor, cumulativeMinor: -i.setupCostMinor }];
  let cumulative = -i.setupCostMinor;
  let breakEven: number | null = cumulative >= 0 ? 0 : null;
  let totalRevenue = 0;
  let totalCost = i.setupCostMinor;
  for (let m = 1; m <= months; m++) {
    const revenue = Math.round(i.monthlyRevenueMinor * Math.pow(1 + i.growthPctPerMonth / 100, m - 1));
    cumulative += revenue - i.monthlyCostMinor;
    totalRevenue += revenue;
    totalCost += i.monthlyCostMinor;
    if (breakEven === null && cumulative >= 0) breakEven = m;
    series.push({ month: m, label: `M${m}`, revenueMinor: revenue, costMinor: i.monthlyCostMinor, cumulativeMinor: cumulative });
  }
  return { series, breakEvenMonth: breakEven, totalProfitMinor: cumulative, totalRevenueMinor: totalRevenue, totalCostMinor: totalCost };
}
