import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Plus, Target, Flame, PiggyBank, Trash2, ArrowLeftRight } from 'lucide-react';
import { PageHeader, Button, Card, CardHeader, Stat, Money, EmptyState, Skeleton, ConfirmDialog, Dialog, Badge, Icon } from '@/components/ui';
import { useFinance } from '@/features/finance/useFinance';
import { useUI } from '@/store/ui';
import { toast } from '@/store/toast';
import { saveGoal, remove, upsert } from '@/db/repo';
import { goalProgress } from '@/domain/goals';
import type { SavingsGoal, GoalType } from '@/db/types';
import { lastNMonths, monthKey, formatMonth, formatDate, nowISO } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { GoalCard } from './GoalCard';
import { GoalForm } from './GoalForm';
import { ContributionDialog } from './ContributionDialog';
import { EmergencyPlanner } from './EmergencyPlanner';
import { Confetti } from './Confetti';
import { reminderForGoal, setGoalReminder } from './reminders';

type Modal = { kind: 'none' } | { kind: 'new'; preset?: { type: GoalType; targetMinor?: number; name?: string } } | { kind: 'edit'; goal: SavingsGoal } | { kind: 'contribute'; goal: SavingsGoal } | { kind: 'delete'; goal: SavingsGoal } | { kind: 'detail'; goal: SavingsGoal };

export default function GoalsPage() {
  const f = useFinance();
  const { locale } = useUI();
  const [params, setParams] = useSearchParams();
  const [modal, setModal] = useState<Modal>({ kind: 'none' });
  const [burst, setBurst] = useState(0);
  const [deleteContribution, setDeleteContribution] = useState<string | null>(null);

  useEffect(() => {
    if (params.get('new') === '1') { setModal({ kind: 'new' }); params.delete('new'); setParams(params, { replace: true }); }
  }, [params, setParams]);

  const active = useMemo(() => f.goalStates.filter((g) => !g.goal.completedAt).sort((a, b) => a.goal.priority - b.goal.priority || a.goal.createdAt.localeCompare(b.goal.createdAt)), [f.goalStates]);
  const completed = useMemo(() => f.goalStates.filter((g) => !!g.goal.completedAt), [f.goalStates]);
  const totalSaved = f.goalStates.reduce((a, g) => a + g.progress.fundedMinor, 0);
  const thisMonth = monthKey(f.atKey);
  const contribThisMonth = f.contributions.filter((c) => monthKey(c.date) === thisMonth && c.amountMinor > 0).reduce((a, c) => a + c.amountMinor, 0);
  const months = lastNMonths(6);
  const chart = months.map((m) => ({ month: m, amount: f.contributions.filter((c) => monthKey(c.date) === m).reduce((a, c) => a + c.amountMinor, 0) }));
  const streak = useMemo(() => {
    const set = new Set(f.contributions.filter((c) => c.amountMinor > 0).map((c) => monthKey(c.date)));
    let n = 0; const d = new Date();
    if (!set.has(monthKey(f.atKey))) d.setMonth(d.getMonth() - 1);
    while (set.has(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`) && n < 120) { n++; d.setMonth(d.getMonth() - 1); }
    return n;
  }, [f.contributions, f.atKey]);
  const singleCurrency = f.goalStates.every((g) => g.goal.currency === f.currency);

  const move = async (goal: SavingsGoal, dir: -1 | 1) => {
    const idx = active.findIndex((g) => g.goal.id === goal.id);
    const other = active[idx + dir]?.goal;
    if (!other) return;
    const a = goal.priority, b = other.priority;
    const pa = a === b ? (dir === -1 ? b - 1 : b + 1) : b;
    const pb = a === b ? b : a;
    await saveGoal({ ...goal, priority: Math.max(1, pa) });
    await saveGoal({ ...other, priority: Math.max(1, pb) });
  };
  const complete = async (goal: SavingsGoal) => {
    await saveGoal({ ...goal, completedAt: nowISO() });
    setBurst((b) => b + 1);
    toast.celebrate(`${goal.name} complete`, 'Choose your next goal while the momentum is there.');
  };
  const afterContribution = (goal: SavingsGoal, amountMinor: number) => {
    const before = goalProgress(goal, f.contributions).ratio * 100;
    const after = Math.min(100, ((goalProgress(goal, f.contributions).fundedMinor + amountMinor) / Math.max(1, goal.targetMinor)) * 100);
    const crossed = [25, 50, 75, 100].filter((m) => before < m && after >= m);
    if (crossed.length) {
      setBurst((b) => b + 1);
      const top = crossed[crossed.length - 1]!;
      toast.celebrate(top === 100 ? `${goal.name} fully funded` : `${top}% of ${goal.name}`, top === 100 ? 'Mark it complete and pick what comes next.' : 'Milestone reached. Keep the rhythm.');
    } else toast.success(amountMinor > 0 ? 'Contribution saved' : 'Withdrawal saved', `${formatMoney(Math.abs(amountMinor), goal.currency)} · ${goal.name}`);
  };

  if (f.loading) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-9 w-56" /><div className="grid gap-3 sm:grid-cols-3"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div><Skeleton className="h-40" /><Skeleton className="h-40" /></div>;

  const detailGoal = modal.kind === 'detail' ? f.goalStates.find((g) => g.goal.id === modal.goal.id) : undefined;

  return (
    <div className="space-y-5">
      <Confetti burst={burst} />
      <PageHeader eyebrow="Protect your money" title="Savings & Goals" subtitle="Give every dirham a destination. Earmarked money is counted once, inside its account." actions={<Button onClick={() => setModal({ kind: 'new' })}><Plus className="h-4 w-4" />New goal</Button>} />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Saved toward goals" value={singleCurrency ? <Money minor={totalSaved} currency={f.currency} animate /> : 'Mixed currencies'} sub={`${active.length} active goal${active.length === 1 ? '' : 's'}`} />
        <Stat label="Added this month" value={singleCurrency ? <Money minor={contribThisMonth} currency={f.currency} animate /> : 'Mixed currencies'} sub={contribThisMonth > 0 ? 'Keep it going' : 'Nothing yet this month'} tone={contribThisMonth > 0 ? 'up' : 'neutral'} />
        <Stat label="Saving streak" value={<span className="flex items-center gap-1.5">{streak > 0 && <Flame className="h-5 w-5 text-gold-600" />}{streak} month{streak === 1 ? '' : 's'}</span>} sub="Consecutive months with a contribution" />
      </div>

      {active.length === 0 && completed.length === 0 ? (
        <EmptyState icon={<Target className="h-6 w-6" />} title="No goals yet" body="Name what you are saving for: an emergency fund, a course, a deposit. Goals with a date get a monthly amount you can actually plan around." action={<Button onClick={() => setModal({ kind: 'new' })}><Plus className="h-4 w-4" />Create your first goal</Button>} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {active.map(({ goal, progress }, i) => (
            <GoalCard key={goal.id} goal={goal} progress={progress} locale={locale} index={i} hasReminder={!!reminderForGoal(f.reminders, goal.id)} canUp={i > 0} canDown={i < active.length - 1}
              onContribute={() => setModal({ kind: 'contribute', goal })} onEdit={() => setModal({ kind: 'edit', goal })} onDelete={() => setModal({ kind: 'delete', goal })} onComplete={() => void complete(goal)} onMove={(d) => void move(goal, d)} onOpen={() => setModal({ kind: 'detail', goal })}
              onToggleReminder={async () => { const on = !reminderForGoal(f.reminders, goal.id); await setGoalReminder(goal, f.reminders, on); toast.info(on ? 'Reminder set' : 'Reminder removed', on ? 'Shown inside the app; this cannot send phone notifications.' : undefined); }} />
          ))}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader icon={<PiggyBank className="h-4.5 w-4.5" />} title="Contributions over 6 months" subtitle={singleCurrency ? 'Includes withdrawals as negatives' : 'Goals use several currencies; amounts are summed as entered'} />
          {chart.some((c) => c.amount !== 0) ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chart} margin={{ left: -8, right: 4, top: 8 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="month" tickFormatter={(m: string) => formatMonth(m, locale).split(' ')[0] ?? m} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v: number) => formatMoney(v, f.currency, { compact: true, hideSymbol: true, locale })} axisLine={false} tickLine={false} width={48} />
                <Tooltip cursor={{ fill: 'rgba(8,127,99,0.06)' }} content={({ active: a, payload, label }) => a && payload?.length ? <div className="rounded-xl glass px-3 py-2 text-xs shadow-float"><p className="font-semibold">{formatMonth(String(label), locale)}</p><p className="tnum">{formatMoney(Number(payload[0]?.value ?? 0), f.currency, { locale })}</p></div> : null} />
                <Bar dataKey="amount" name="Contributed" fill="#087f63" radius={[6, 6, 0, 0]} isAnimationActive animationDuration={700} />
              </BarChart>
            </ResponsiveContainer>
          ) : <EmptyState title="No contributions yet" body="Each contribution you record shows up here month by month." />}
        </Card>
        <Card>
          <CardHeader title="Completed goals" subtitle={completed.length ? `${completed.length} reached` : 'None yet'} />
          {completed.length ? (
            <ul className="space-y-2">{completed.map(({ goal, progress }) => (
              <li key={goal.id} className="flex items-center gap-3 rounded-xl border border-border p-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: `${goal.color}1a`, color: goal.color }}><Icon name={goal.icon} className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{goal.name}</p><p className="text-xs text-fg-muted"><Money minor={progress.fundedMinor} currency={goal.currency} /> · {goal.completedAt ? formatDate(goal.completedAt, locale) : ''}</p></div>
                <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Delete goal" onClick={() => setModal({ kind: 'delete', goal })}><Trash2 className="h-4 w-4" /></Button>
              </li>
            ))}</ul>
          ) : <p className="text-sm text-fg-muted">Goals you fully fund and mark complete will be listed here.</p>}
        </Card>
      </div>

      <EmergencyPlanner essentialMonthly={f.essentialMonthly} categories={f.categories} currency={f.currency} locale={locale} defaultMonths={f.profile?.emergencyMonths ?? 3} emergency={f.emergencyGoal} onCreateGoal={(targetMinor) => setModal({ kind: 'new', preset: { type: 'emergency', targetMinor, name: 'Emergency fund' } })} />

      {(modal.kind === 'new' || modal.kind === 'edit') && (
        <GoalForm open onClose={() => setModal({ kind: 'none' })} initial={modal.kind === 'edit' ? modal.goal : undefined} preset={modal.kind === 'new' ? modal.preset : undefined} currency={f.currency} accounts={f.accounts} nextPriority={active.length + 1} />
      )}
      {modal.kind === 'contribute' && (
        <ContributionDialog open onClose={() => setModal({ kind: 'none' })} goal={modal.goal} accounts={f.accounts} suggestedMinor={goalProgress(modal.goal, f.contributions).perPeriodRequiredMinor} onSaved={(amt) => afterContribution(modal.goal, amt)} />
      )}
      <ConfirmDialog open={modal.kind === 'delete'} onClose={() => setModal({ kind: 'none' })} title={modal.kind === 'delete' ? `Delete ${modal.goal.name}?` : 'Delete goal'} body="The goal and its contribution history are removed. Transfers already recorded between your accounts stay in the ledger." confirmLabel="Delete goal"
        onConfirm={async () => { if (modal.kind !== 'delete') return; const g = modal.goal; for (const c of f.contributions.filter((c) => c.goalId === g.id)) await remove('goalContributions', c.id); const r = reminderForGoal(f.reminders, g.id); if (r) await remove('reminders', r.id); await remove('goals', g.id); toast.success('Goal deleted', g.name); }} />

      <Dialog open={modal.kind === 'detail'} onClose={() => setModal({ kind: 'none' })} title={detailGoal?.goal.name ?? 'Goal'} description={detailGoal?.goal.notes} size="md"
        footer={detailGoal && !detailGoal.goal.completedAt ? <Button onClick={() => setModal({ kind: 'contribute', goal: detailGoal.goal })}><Plus className="h-4 w-4" />Contribute</Button> : undefined}>
        {detailGoal && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-xl bg-muted p-3"><p className="text-xs text-fg-muted">Funded</p><p className="font-semibold tnum"><Money minor={detailGoal.progress.fundedMinor} currency={detailGoal.goal.currency} /></p></div>
              <div className="rounded-xl bg-muted p-3"><p className="text-xs text-fg-muted">Average per month (3 mo)</p><p className="font-semibold tnum"><Money minor={detailGoal.progress.averageMonthlyContributionMinor} currency={detailGoal.goal.currency} /></p></div>
              <div className="rounded-xl bg-muted p-3"><p className="text-xs text-fg-muted">Needed per month</p><p className="font-semibold tnum">{detailGoal.progress.monthlyRequiredMinor != null ? <Money minor={detailGoal.progress.monthlyRequiredMinor} currency={detailGoal.goal.currency} /> : '—'}</p></div>
              <div className="rounded-xl bg-muted p-3"><p className="text-xs text-fg-muted">Linked account</p><p className="font-semibold">{f.accounts.find((a) => a.id === detailGoal.goal.accountId)?.name ?? 'None'}</p></div>
            </div>
            <div className="flex flex-wrap gap-1.5">{detailGoal.progress.milestones.map((m) => <Badge key={m.pct} tone={m.reached ? 'success' : 'neutral'}>{m.pct}%{m.reached ? ' ✓' : ''}</Badge>)}</div>
            <div>
              <h4 className="mb-2 text-sm font-semibold">Contribution history</h4>
              {(() => { const list = f.contributions.filter((c) => c.goalId === detailGoal.goal.id).sort((a, b) => b.date.localeCompare(a.date)); return list.length ? (
                <ul className="divide-y divide-border">{list.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 py-2 text-sm">
                    <div className="min-w-0 flex-1"><p className="font-medium">{formatDate(c.date, locale)}{c.note ? ` · ${c.note}` : ''}</p><p className="flex items-center gap-1 text-xs text-fg-muted">{c.transactionId ? <><ArrowLeftRight className="h-3 w-3" />Linked transfer</> : 'Earmark only'}</p></div>
                    <Money minor={c.amountMinor} currency={detailGoal.goal.currency} showSign className={c.amountMinor < 0 ? 'text-rose' : 'text-emerald'} />
                    <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Delete contribution" onClick={() => setDeleteContribution(c.id)}><Trash2 className="h-4 w-4" /></Button>
                  </li>))}</ul>
              ) : <p className="text-sm text-fg-muted">No contributions recorded yet.</p>; })()}
            </div>
          </div>
        )}
      </Dialog>
      <ConfirmDialog open={!!deleteContribution} onClose={() => setDeleteContribution(null)} title="Delete this contribution?" body="Only the earmark is removed. A linked transfer between accounts stays in your ledger; delete it under Expenses if needed." confirmLabel="Delete"
        onConfirm={async () => { if (deleteContribution) { await remove('goalContributions', deleteContribution); setDeleteContribution(null); } }} />
    </div>
  );
}
export { upsert };
