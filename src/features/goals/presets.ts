import type { GoalType, ContributionFrequency } from '@/db/types';

export interface GoalPreset { type: GoalType; name: string; icon: string; color: string; hint: string }
export const GOAL_PRESETS: GoalPreset[] = [
  { type: 'emergency', name: 'Emergency fund', icon: 'Umbrella', color: '#087f63', hint: 'Cash for the unexpected: job loss, illness, urgent travel.' },
  { type: 'education', name: 'Education', icon: 'GraduationCap', color: '#7c3aed', hint: 'School fees, a diploma, a course that raises your income.' },
  { type: 'property', name: 'Property deposit', icon: 'Home', color: '#1e3a8a', hint: 'The down payment on a home or land.' },
  { type: 'business', name: 'Business startup', icon: 'Rocket', color: '#0f766e', hint: 'Capital to launch or expand a business.' },
  { type: 'wedding', name: 'Wedding', icon: 'Heart', color: '#be123c', hint: 'Celebrate without starting married life in debt.' },
  { type: 'vacation', name: 'Family vacation', icon: 'Plane', color: '#0e7490', hint: 'A trip home or a holiday, paid in full.' },
  { type: 'vehicle', name: 'New vehicle', icon: 'Car', color: '#334155', hint: 'A car or motorbike, bought with cash or a bigger deposit.' },
  { type: 'retirement', name: 'Retirement', icon: 'PiggyBank', color: '#b45309', hint: 'Money that will work for you when you stop working.' },
  { type: 'investment', name: 'Investment capital', icon: 'TrendingUp', color: '#15803d', hint: 'A lump sum to invest once it reaches a useful size.' },
  { type: 'relocation', name: 'Relocation expenses', icon: 'Globe', color: '#0891b2', hint: 'Moving costs, deposits, flights, first month of rent.' },
  { type: 'custom', name: 'Custom goal', icon: 'Target', color: '#64748b', hint: 'Anything else you are saving for.' },
];
export const GOAL_COLORS = ['#087f63', '#0b493c', '#d9bc76', '#101d30', '#7c3aed', '#0e7490', '#be123c', '#b45309', '#1e3a8a', '#15803d', '#0891b2', '#64748b'];
export const FREQUENCY_LABEL: Record<ContributionFrequency, string> = { weekly: 'Weekly', biweekly: 'Every two weeks', monthly: 'Monthly' };
export const FREQUENCY_DAYS: Record<ContributionFrequency, number> = { weekly: 7, biweekly: 14, monthly: 30 };
export function presetFor(type: GoalType): GoalPreset {
  return GOAL_PRESETS.find((p) => p.type === type) ?? GOAL_PRESETS[GOAL_PRESETS.length - 1]!;
}
