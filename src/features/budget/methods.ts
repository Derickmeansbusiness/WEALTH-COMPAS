import type { BudgetMethod, BudgetPeriod } from '@/db/types';

export interface MethodInfo { value: BudgetMethod; title: string; short: string; how: string; mustBalance: boolean }

export const METHODS: MethodInfo[] = [
  {
    value: 'fifty_thirty_twenty',
    title: '50 / 30 / 20',
    short: 'Needs, wants, savings — a planning example you can adjust.',
    mustBalance: false,
    how: 'Split income into three slices: needs (housing, food, transport, family), wants (eating out, entertainment, shopping) and savings & debt. The 50/30/20 numbers are a starting example, not a rule. Rent in the UAE often takes more than half of a salary, so set percentages that match your real life — the point is to decide the split before the month starts.',
  },
  {
    value: 'zero_based',
    title: 'Zero-based',
    short: 'Give every dirham a job until nothing is left unassigned.',
    mustBalance: true,
    how: 'Income minus all allocations must equal zero. Anything you want to save or repay gets its own line, so money never "disappears". Takes more effort each period but gives the most control. Allocations must balance exactly before you can save the plan.',
  },
  {
    value: 'envelope',
    title: 'Envelope',
    short: 'Fixed amounts per category; when the envelope is empty, you stop.',
    mustBalance: true,
    how: 'Each category is an envelope filled at the start of the period. You spend only from the envelope. Popular with cash users: withdraw groceries money and keep it separate. Envelopes must add up to your income basis.',
  },
  {
    value: 'custom',
    title: 'Custom',
    short: 'Set limits only on the categories you want to watch.',
    mustBalance: false,
    how: 'Choose a few categories and give each a limit. Unlimited categories still show as "unbudgeted spending" so nothing hides. Good first budget: just food and transport.',
  },
];

export const PERIODS: { value: BudgetPeriod; label: string; help: string }[] = [
  { value: 'monthly', label: 'Monthly', help: 'Calendar month. Simplest for salaried workers.' },
  { value: 'weekly', label: 'Weekly', help: 'Monday to Sunday. Useful for daily-wage or variable income.' },
  { value: 'payday', label: 'Payday-based', help: 'Starts on the day you are paid and ends the day before the next payday.' },
];

export function methodInfo(m: BudgetMethod): MethodInfo {
  return METHODS.find((x) => x.value === m) ?? METHODS[3]!;
}
