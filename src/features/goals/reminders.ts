import type { Reminder, SavingsGoal } from '@/db/types';
import { saveReminder, remove, stamp } from '@/db/repo';
import { addDays, toISODate } from '@/lib/dates';
import { FREQUENCY_DAYS } from './presets';

export function reminderForGoal(reminders: Reminder[], goalId: string): Reminder | undefined {
  return reminders.find((r) => r.linkedType === 'goal' && r.linkedId === goalId && !r.done);
}

export async function setGoalReminder(goal: SavingsGoal, reminders: Reminder[], on: boolean): Promise<void> {
  const existing = reminderForGoal(reminders, goal.id);
  if (!on) { if (existing) await remove('reminders', existing.id); return; }
  if (existing) return;
  const r = stamp({
    type: 'savings', title: `Contribute to ${goal.name}`, dueDate: toISODate(addDays(new Date(), FREQUENCY_DAYS[goal.frequency])),
    amountMinor: null, currency: goal.currency, linkedType: 'goal', linkedId: goal.id, done: false, recurrence: goal.frequency,
  }) as Reminder;
  await saveReminder(r);
}
