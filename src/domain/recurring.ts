import type { RecurringRule, Transaction } from '@/db/types';
import { addPeriod, fromISODate, toISODate } from '@/lib/dates';
import { newId } from '@/lib/id';
import { nowISO } from '@/lib/dates';

/** Produce all transactions due from a rule up to and including `until` (YYYY-MM-DD), advancing the rule. */
export function generateDue(rule: RecurringRule, until: string): { transactions: Transaction[]; rule: RecurringRule } {
  const out: Transaction[] = [];
  let next = rule.nextDate;
  let guard = 0;
  while (rule.active && next <= until && (!rule.endDate || next <= rule.endDate) && guard < 120) {
    const ts = nowISO();
    out.push({
      ...rule.template,
      id: newId(),
      date: next,
      recurringRuleId: rule.id,
      attachmentIds: [],
      createdAt: ts,
      updatedAt: ts,
      syncStatus: 'local',
      status: rule.autoPost ? 'cleared' : 'expected',
    });
    next = toISODate(addPeriod(fromISODate(next), rule.frequency, rule.interval));
    guard++;
  }
  return { transactions: out, rule: { ...rule, nextDate: next, lastGeneratedDate: out.length ? out[out.length - 1]!.date : rule.lastGeneratedDate ?? null } };
}

/** Detects likely recurring patterns from manual history: same merchant/category, similar amount, ~monthly cadence. */
export function detectRecurring(transactions: Transaction[]): { key: string; merchant: string; categoryId: string | null; amountMinor: number; occurrences: number; lastDate: string; averageIntervalDays: number }[] {
  const groups = new Map<string, Transaction[]>();
  for (const t of transactions) {
    if (t.deletedAt || t.type !== 'expense' || t.recurringRuleId) continue;
    const key = `${(t.merchant ?? '').trim().toLowerCase() || 'x'}|${t.categoryId ?? ''}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(t);
  }
  const out: ReturnType<typeof detectRecurring> = [];
  for (const [key, list] of groups) {
    if (list.length < 3) continue;
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const amounts = sorted.map((t) => t.amountMinor);
    const median = [...amounts].sort((a, b) => a - b)[Math.floor(amounts.length / 2)]!;
    const similar = sorted.filter((t) => Math.abs(t.amountMinor - median) <= Math.max(1, median * 0.15));
    if (similar.length < 3) continue;
    let total = 0;
    for (let i = 1; i < similar.length; i++) total += (fromISODate(similar[i]!.date).getTime() - fromISODate(similar[i - 1]!.date).getTime()) / 86400000;
    const avg = total / (similar.length - 1);
    if (avg < 5 || avg > 45) continue;
    const last = similar[similar.length - 1]!;
    out.push({ key, merchant: last.merchant ?? '', categoryId: last.categoryId ?? null, amountMinor: median, occurrences: similar.length, lastDate: last.date, averageIntervalDays: Math.round(avg) });
  }
  return out.sort((a, b) => b.occurrences - a.occurrences);
}
