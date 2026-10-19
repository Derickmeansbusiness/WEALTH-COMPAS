import { useState } from 'react';
import { Umbrella, ShieldCheck } from 'lucide-react';
import { Button, Card, CardHeader, Money, ProgressBar, Slider, Input, InlineAlert } from '@/components/ui';
import type { Category, SavingsGoal } from '@/db/types';
import type { GoalProgress } from '@/domain/goals';
import { emergencyFundTarget, emergencyCoverageMonths } from '@/domain/goals';
import { updateProfile } from '@/db/repo';
import { formatMoney } from '@/lib/money';
import { daysBetween, fromISODate, toISODate, addMonths } from '@/lib/dates';

export function EmergencyPlanner({ essentialMonthly, categories, currency, locale, defaultMonths, emergency, onCreateGoal }: {
  essentialMonthly: number; categories: Category[]; currency: string; locale: string; defaultMonths: number;
  emergency: { goal: SavingsGoal; progress: GoalProgress } | undefined; onCreateGoal: (targetMinor: number) => void;
}) {
  const [months, setMonths] = useState(defaultMonths);
  const [byDate, setByDate] = useState(toISODate(addMonths(new Date(), 12)));
  const target = emergencyFundTarget(essentialMonthly, months);
  const funded = emergency?.progress.fundedMinor ?? 0;
  const coverage = emergencyCoverageMonths(funded, essentialMonthly);
  const gap = Math.max(0, target - funded);
  const monthsToDate = Math.max(1, Math.ceil(daysBetween(fromISODate(byDate), new Date()) / 30.4375));
  const monthlyNeeded = Math.ceil(gap / monthsToDate);
  const essentialNames = categories.filter((c) => c.kind === 'expense' && c.essential && c.key !== 'debt_interest' && !c.archived).map((c) => c.name);
  const fmt = (m: number) => formatMoney(m, currency, { locale });

  return (
    <Card>
      <CardHeader icon={<Umbrella className="h-4.5 w-4.5" />} title="Emergency Fund Planner" subtitle="How many months could you cover if income stopped?" />
      {essentialMonthly <= 0 ? (
        <InlineAlert tone="info" title="Record a month of spending first">The planner uses your average essential spending over the last three months. Essential categories: {essentialNames.join(', ')}.</InlineAlert>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
          <div className="space-y-4">
            <div className="rounded-2xl bg-muted p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-fg-muted">Your essential costs</p>
              <p className="font-display text-2xl font-bold tnum">{fmt(essentialMonthly)} <span className="text-sm font-normal text-fg-muted">per month</span></p>
              <p className="mt-1 text-xs text-fg-muted">Average of the last 3 months across: {essentialNames.join(', ')}. Wants are left out on purpose: in an emergency you cut those first.</p>
            </div>
            <Slider label="Months of cover" value={months} min={1} max={12} onChange={(v) => { setMonths(v); void updateProfile({ emergencyMonths: v }); }} format={(v) => `${v} month${v === 1 ? '' : 's'}`} />
            <p className="text-sm">Target: <strong className="tnum">{fmt(target)}</strong>. In plain words: with {fmt(target)} set aside you could pay for {months} month{months === 1 ? '' : 's'} of rent, food, transport and the other essentials without borrowing.</p>
            <Input label="I want to reach it by" type="date" value={byDate} onChange={(e) => e.target.value && setByDate(e.target.value)} />
          </div>
          <div className="space-y-3">
            <div className="rounded-2xl border border-border p-4">
              <div className="mb-2 flex items-center justify-between text-sm"><span className="font-medium">Saved so far</span><Money minor={funded} currency={currency} className="font-semibold" /></div>
              <ProgressBar value={target > 0 ? funded / target : 0} tone={funded >= target ? 'gold' : 'emerald'} label="Emergency fund progress" />
              <p className="mt-2 text-xs text-fg-muted">{coverage == null ? '' : `Covers about ${coverage.toFixed(1)} month${coverage >= 1.95 || coverage < 1.05 ? 's' : ''} of essentials today.`}</p>
            </div>
            {gap > 0 ? (
              <div className="rounded-2xl border border-border p-4 text-sm">
                <p>Gap to target: <strong className="tnum">{fmt(gap)}</strong></p>
                <p className="mt-1">To get there by {new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { month: 'long', year: 'numeric' }).format(fromISODate(byDate))}, set aside about <strong className="tnum">{fmt(monthlyNeeded)}</strong> a month ({monthsToDate} month{monthsToDate === 1 ? '' : 's'}).</p>
                <p className="mt-1 text-xs text-fg-muted">If that feels heavy, aim for one month of cover first. A partial fund still turns an emergency into an inconvenience.</p>
              </div>
            ) : (
              <InlineAlert tone="success" title="Target reached"><span className="flex items-center gap-1"><ShieldCheck className="h-4 w-4" />Your emergency fund covers {months} months. Consider directing new savings to another goal.</span></InlineAlert>
            )}
            {!emergency && <Button onClick={() => onCreateGoal(target)}>Create emergency fund goal ({fmt(target)})</Button>}
          </div>
        </div>
      )}
    </Card>
  );
}
