import { motion, useReducedMotion } from 'motion/react';
import { ArrowUp, ArrowDown, Pencil, Plus, Trash2, CheckCircle2, Flame, CalendarDays, Bell, BellOff } from 'lucide-react';
import { Button, Badge, Icon, Money, ProgressRing, ProgressBar } from '@/components/ui';
import type { SavingsGoal } from '@/db/types';
import type { GoalProgress } from '@/domain/goals';
import { formatDate } from '@/lib/dates';
import { cn } from '@/lib/cn';
import { FREQUENCY_LABEL } from './presets';

export function GoalCard({ goal, progress, locale, index, hasReminder, onContribute, onEdit, onDelete, onComplete, onMove, onToggleReminder, onOpen, canUp, canDown }: {
  goal: SavingsGoal; progress: GoalProgress; locale: string; index: number; hasReminder: boolean;
  onContribute: () => void; onEdit: () => void; onDelete: () => void; onComplete: () => void; onMove: (dir: -1 | 1) => void; onToggleReminder: () => void; onOpen: () => void; canUp: boolean; canDown: boolean;
}) {
  const reduce = useReducedMotion();
  const done = !!goal.completedAt;
  return (
    <motion.article initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * index, duration: 0.35, ease: [0.16, 1, 0.3, 1] }} className={cn('card relative overflow-hidden p-4 sm:p-5', done && 'opacity-80')} aria-label={goal.name}>
      <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-[0.08]" style={{ background: goal.color }} />
      <div className="flex items-start gap-4">
        <button type="button" onClick={onOpen} aria-label={`Open ${goal.name}`} className="shrink-0 rounded-full">
          <ProgressRing value={progress.ratio} size={76} stroke={7} tone={goal.color} label={`${goal.name} progress`}>
            <Icon name={goal.icon} className="h-6 w-6" style={{ color: goal.color }} />
          </ProgressRing>
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={onOpen} className="truncate text-left font-display text-base font-semibold hover:underline">{goal.name}</button>
            {done ? <Badge tone="success">Complete</Badge> : progress.complete ? <Badge tone="gold">Funded</Badge> : null}
            {progress.streakMonths >= 2 && !done && <Badge tone="gold" className="gap-1"><Flame className="h-3 w-3" />{progress.streakMonths}-month streak</Badge>}
          </div>
          <p className="mt-0.5 text-sm text-fg-muted">
            <Money minor={progress.fundedMinor} currency={goal.currency} className="font-semibold text-fg" /> of <Money minor={goal.targetMinor} currency={goal.currency} /> · {Math.round(progress.ratio * 100)}%
          </p>
          <ProgressBar value={progress.ratio} className="mt-2" label={`${goal.name} funded`} tone={progress.complete ? 'gold' : 'emerald'} />
          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs sm:grid-cols-4">
            <div><dt className="text-fg-muted">Remaining</dt><dd className="font-medium tnum"><Money minor={progress.remainingMinor} currency={goal.currency} /></dd></div>
            <div><dt className="text-fg-muted">Target date</dt><dd className="font-medium">{goal.targetDate ? formatDate(goal.targetDate, locale) : 'No date'}</dd></div>
            <div><dt className="text-fg-muted">Needed {FREQUENCY_LABEL[goal.frequency].toLowerCase()}</dt><dd className="font-medium tnum">{progress.perPeriodRequiredMinor != null ? <Money minor={progress.perPeriodRequiredMinor} currency={goal.currency} /> : progress.complete ? 'Done' : 'Set a date'}</dd></div>
            <div><dt className="text-fg-muted">Projected finish</dt><dd className="font-medium">{progress.complete ? 'Reached' : progress.projectedCompletionDate ? formatDate(progress.projectedCompletionDate, locale) : 'No recent contributions'}</dd></div>
          </dl>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        {!done && <Button size="sm" onClick={onContribute}><Plus className="h-4 w-4" />Contribute</Button>}
        {!done && progress.complete && <Button size="sm" variant="gold" onClick={onComplete}><CheckCircle2 className="h-4 w-4" />Mark complete</Button>}
        {!done && <Button size="sm" variant={hasReminder ? 'secondary' : 'ghost'} onClick={onToggleReminder} aria-pressed={hasReminder} title="In-app reminder only">{hasReminder ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}{hasReminder ? 'Reminder on' : 'Remind me'}</Button>}
        <span className="flex-1" />
        {!done && <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Move up" disabled={!canUp} onClick={() => onMove(-1)}><ArrowUp className="h-4 w-4" /></Button>}
        {!done && <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Move down" disabled={!canDown} onClick={() => onMove(1)}><ArrowDown className="h-4 w-4" /></Button>}
        <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Edit goal" onClick={onEdit}><Pencil className="h-4 w-4" /></Button>
        <Button size="icon" variant="ghost" className="h-9 w-9 text-rose" aria-label="Delete goal" onClick={onDelete}><Trash2 className="h-4 w-4" /></Button>
      </div>
      {done && goal.completedAt && <p className="mt-2 flex items-center gap-1 text-xs text-fg-muted"><CalendarDays className="h-3.5 w-3.5" />Completed {formatDate(goal.completedAt, locale)}</p>}
    </motion.article>
  );
}
