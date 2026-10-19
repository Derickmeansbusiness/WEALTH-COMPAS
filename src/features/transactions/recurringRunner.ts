import { db } from '@/db/schema';
import { generateDue } from '@/domain/recurring';
import { today } from '@/lib/dates';
import { upsert } from '@/db/repo';

/** Posts any due recurring transactions (as cleared or expected depending on the rule) and advances the rules. */
export async function runRecurringRules(until = today()): Promise<number> {
  const rules = await db.recurringRules.where('active').equals(1).toArray().catch(() => db.recurringRules.toArray());
  let posted = 0;
  for (const rule of rules.filter((r) => r.active && r.nextDate <= until)) {
    const { transactions, rule: next } = generateDue(rule, until);
    for (const tx of transactions) { await upsert('transactions', tx); posted++; }
    await upsert('recurringRules', next);
  }
  return posted;
}
