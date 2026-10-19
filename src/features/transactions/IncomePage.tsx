import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Plus, Target, CheckCircle2, Pencil } from 'lucide-react';
import { PageHeader, Button, Tabs, Money, Skeleton, Card, CardHeader, EmptyState, ProgressBar, MoneyInput, Icon, InlineAlert, Badge } from '@/components/ui';
import { CategoryDonut, IncomeExpenseChart } from '@/components/charts';
import { useFinance } from '@/features/finance/useFinance';
import { useUI } from '@/store/ui';
import { db } from '@/db/schema';
import { saveTransaction } from '@/db/repo';
import type { Transaction } from '@/db/types';
import { periodTotals, percentChange, incomeByCategory, monthlySeries, isIncome, isLive } from '@/domain/ledger';
import { previousMonthRange, lastNMonths, inRange, formatDate, formatMonth } from '@/lib/dates';
import { toast } from '@/store/toast';
import { MonthSelector, useMonthNav, TransactionDetailDialog, DeltaBadge } from './shared';
import { TransactionsTab } from './expenses/TransactionsTab';
import { RecurringTab } from './expenses/RecurringTab';
import { cn } from '@/lib/cn';

type Tab = 'overview' | 'transactions' | 'recurring';

export default function IncomePage() {
  const nav = useMonthNav();
  const f = useFinance(nav.month);
  const { openQuickAdd } = useUI();
  const reduce = useReducedMotion();
  const [tab, setTab] = useState<Tab>('overview');
  const [selected, setSelected] = useState<Transaction | null>(null);
  const prev = useMemo(() => previousMonthRange(nav.month), [nav.month]);
  const cur = useMemo(() => periodTotals(f.transactions, nav.range.start, nav.range.end), [f.transactions, nav.range]);
  const last = useMemo(() => periodTotals(f.transactions, prev.start, prev.end), [f.transactions, prev]);
  const delta = percentChange(cur.incomeMinor, last.incomeMinor);
  const catById = useMemo(() => new Map(f.categories.map((c) => [c.id, c])), [f.categories]);
  const monthIncome = useMemo(() => f.transactions.filter((t) => isLive(t) && isIncome(t) && inRange(t.date, nav.range.start, nav.range.end)).sort((a, b) => b.date.localeCompare(a.date)), [f.transactions, nav.range]);
  const received = monthIncome.filter((t) => t.status === 'cleared');
  const expected = useMemo(() => f.transactions.filter((t) => isLive(t) && isIncome(t) && t.status === 'expected').sort((a, b) => a.date.localeCompare(b.date)), [f.transactions]);
  const byCat = useMemo(() => incomeByCategory(f.transactions, nav.range.start, nav.range.end), [f.transactions, nav.range]);
  const donut = [...byCat].sort((a, b) => b[1] - a[1]).map(([id, v]) => ({ name: catById.get(id)?.name ?? 'Uncategorised', value: v, color: catById.get(id)?.color ?? '#087f63' }));
  const series = useMemo(() => monthlySeries(f.transactions, lastNMonths(6, nav.month)), [f.transactions, nav.month]);
  const sources = useMemo(() => {
    const m = new Map<string, { total: number; count: number }>();
    for (const t of received) { const k = (t.merchant ?? '').trim() || catById.get(t.categoryId ?? '')?.name || 'Unnamed source'; const e = m.get(k) ?? { total: 0, count: 0 }; e.total += t.amountMinor; e.count++; m.set(k, e); }
    return [...m].sort((a, b) => b[1].total - a[1].total);
  }, [received, catById]);

  // Income target (stored locally in syncMeta)
  const [target, setTarget] = useState<number | null>(null);
  const [editTarget, setEditTarget] = useState(false);
  const [targetDraft, setTargetDraft] = useState<number | null>(null);
  useEffect(() => { db.syncMeta.get('incomeTargetMinor').then((r) => setTarget(r ? Number(r.value) : null)); }, []);
  const saveTarget = async () => { if (targetDraft != null && targetDraft > 0) { await db.syncMeta.put({ key: 'incomeTargetMinor', value: String(targetDraft) }); setTarget(targetDraft); } else { await db.syncMeta.delete('incomeTargetMinor'); setTarget(null); } setEditTarget(false); };

  // Insights derived from records only
  const insights = useMemo(() => {
    const out: { text: string; tone: 'success' | 'info' | 'warning' }[] = [];
    if (cur.incomeMinor > 0 && last.incomeMinor > 0 && delta != null) out.push({ text: `Your income this month is ${Math.abs(delta).toFixed(0)}% ${delta >= 0 ? 'higher' : 'lower'} than last month.`, tone: delta >= 0 ? 'success' : 'warning' });
    else if (cur.incomeMinor > 0 && last.incomeMinor === 0) out.push({ text: 'No income was recorded last month, so a percentage comparison is not available.', tone: 'info' });
    if (sources.length > 0) out.push({ text: `${sources.length} income source${sources.length === 1 ? '' : 's'} this month${sources.length > 1 ? `; ${sources[0]![0]} is the largest at ${((sources[0]![1].total / Math.max(1, cur.incomeMinor)) * 100).toFixed(0)}%` : ''}.`, tone: 'info' });
    const incomes = series.map((p) => p.incomeMinor).filter((v) => v > 0);
    if (incomes.length >= 3) { const max = Math.max(...incomes), min = Math.min(...incomes); if (min > 0 && (max - min) / max > 0.3) out.push({ text: `Your monthly income varied by more than 30% over the last ${incomes.length} months with income. Budget on the lower months and treat the rest as a bonus.`, tone: 'warning' }); else out.push({ text: `Your income has been steady across the last ${incomes.length} months with records.`, tone: 'success' }); }
    if (cur.expectedIncomeMinor > 0) out.push({ text: `${formatMonth(nav.range.start.slice(0, 7), f.locale)}: expected income not yet received is tracked separately and excluded from balances.`, tone: 'info' });
    return out;
  }, [cur, last, delta, sources, series, nav.range, f.locale]);

  const markReceived = async (t: Transaction) => {
    await saveTransaction({ ...t, status: 'cleared' });
    toast.success('Marked as received', `${formatDate(t.date, f.locale)} · ${t.merchant ?? ''}`);
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Income" subtitle="Everything you earn, in one timeline." actions={<Button onClick={() => openQuickAdd('income')}><Plus className="h-4 w-4" />Add income</Button>} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <MonthSelector month={nav.month} onPrev={nav.prev} onNext={nav.next} onReset={nav.reset} isCurrent={nav.isCurrent} locale={f.locale} />
        {f.loading ? <Skeleton className="h-10 w-56" /> : (
          <div className="flex flex-wrap gap-6 text-sm">
            <div><p className="text-xs text-fg-muted">Received</p><p className="font-display text-lg font-bold tnum text-emerald"><Money minor={cur.incomeMinor} currency={f.currency} animate /></p></div>
            <div><p className="text-xs text-fg-muted">Expected</p><p className="font-display text-lg font-bold tnum"><Money minor={cur.expectedIncomeMinor} currency={f.currency} /></p></div>
            <div><p className="text-xs text-fg-muted">vs last month</p><p className="pt-1">{cur.incomeMinor > 0 && last.incomeMinor > 0 ? <DeltaBadgeIncome pct={delta} /> : <span className="text-xs text-fg-muted">comparison unavailable</span>}</p></div>
          </div>
        )}
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'overview', label: 'Overview' }, { value: 'transactions', label: 'All income' }, { value: 'recurring', label: 'Recurring', count: f.recurringRules.filter((r) => r.template.type === 'income').length || undefined }]} />

      {tab === 'overview' && (f.loading ? <div className="space-y-3"><Skeleton className="h-40" /><Skeleton className="h-64" /></div> : (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader title="Monthly income" subtitle="Received income, last 6 months (expected excluded)" />
              {series.some((p) => p.incomeMinor > 0) ? <IncomeExpenseChart data={series.map((p) => ({ month: p.month, incomeMinor: p.incomeMinor, spendingMinor: p.spendingMinor }))} currency={f.currency} /> : <EmptyState title="No income recorded yet" body="Add your salary or any money you receive." action={<Button size="sm" onClick={() => openQuickAdd('income')}>Add income</Button>} />}
            </Card>
            <Card>
              <CardHeader title="Monthly target" icon={<Target className="h-4.5 w-4.5" />} action={<Button variant="ghost" size="sm" onClick={() => { setTargetDraft(target); setEditTarget(!editTarget); }} aria-label="Edit target"><Pencil className="h-4 w-4" /></Button>} />
              {editTarget ? (
                <div className="space-y-2"><MoneyInput label="Target income per month" currency={f.currency} value={targetDraft} onChange={setTargetDraft} /><div className="flex justify-end gap-2"><Button variant="outline" size="sm" onClick={() => setEditTarget(false)}>Cancel</Button><Button size="sm" onClick={saveTarget}>Save</Button></div></div>
              ) : target ? (
                <div className="space-y-2"><p className="font-display text-xl font-bold tnum"><Money minor={cur.incomeMinor} currency={f.currency} /> <span className="text-sm font-normal text-fg-muted">of <Money minor={target} currency={f.currency} /></span></p><ProgressBar value={cur.incomeMinor / target} tone={cur.incomeMinor >= target ? 'emerald' : 'gold'} label="Progress to income target" /><p className="text-xs text-fg-muted">{cur.incomeMinor >= target ? 'Target reached this month.' : <><Money minor={target - cur.incomeMinor} currency={f.currency} /> to go{cur.expectedIncomeMinor > 0 ? <>, <Money minor={cur.expectedIncomeMinor} currency={f.currency} /> expected</> : ''}.</>}</p></div>
              ) : <p className="text-sm text-fg-muted">Set a monthly income target to track progress. Useful for freelancers and business owners.</p>}
            </Card>
          </div>
          {insights.length > 0 && <div className="grid gap-2 sm:grid-cols-2">{insights.map((i, k) => <InlineAlert key={k} tone={i.tone}>{i.text}</InlineAlert>)}</div>}
          {expected.length > 0 && (
            <Card>
              <CardHeader title="Expected income" subtitle="Not yet received — excluded from balances" />
              <ul className="divide-y divide-border">{expected.map((t) => <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm"><button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSelected(t)}><p className="truncate font-medium">{t.merchant || catById.get(t.categoryId ?? '')?.name || 'Income'}</p><p className="text-xs text-fg-muted">{formatDate(t.date, f.locale)} · {catById.get(t.categoryId ?? '')?.name}</p></button><Money minor={t.amountMinor} currency={t.currency} className="font-semibold" /><Button size="sm" variant="outline" onClick={() => markReceived(t)}><CheckCircle2 className="h-4 w-4" />Received</Button></li>)}</ul>
            </Card>
          )}
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader title="Income timeline" subtitle={new Intl.DateTimeFormat(f.locale === 'fr' ? 'fr-FR' : 'en-GB', { month: 'long', year: 'numeric' }).format(nav.month)} />
              {monthIncome.length ? (
                <ol className="relative ml-3 border-l-2 border-emerald/30 pl-5">
                  {monthIncome.map((t, i) => { const c = catById.get(t.categoryId ?? ''); return (
                    <motion.li key={t.id} initial={reduce ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04, duration: 0.3 }} className="relative pb-5 last:pb-0">
                      <span className={cn('absolute -left-[31px] top-1 flex h-6 w-6 items-center justify-center rounded-full ring-4 ring-bg', t.status === 'expected' ? 'bg-muted text-fg-muted' : 'bg-emerald text-white')}><Icon name={c?.icon ?? 'Wallet'} className="h-3 w-3" /></span>
                      <button type="button" onClick={() => setSelected(t)} className="w-full rounded-xl text-left transition-colors hover:bg-muted sm:px-2 sm:py-1">
                        <div className="flex items-center justify-between gap-3"><p className="truncate text-sm font-medium">{t.merchant || c?.name || 'Income'}</p><Money minor={t.amountMinor} currency={t.currency} className={cn('text-sm font-semibold', t.status === 'cleared' && 'text-emerald')} /></div>
                        <p className="text-xs text-fg-muted">{formatDate(t.date, f.locale, { weekday: 'short', day: 'numeric', month: 'short' })} · {c?.name ?? 'Uncategorised'} · {f.accounts.find((a) => a.id === t.accountId)?.name ?? ''}{t.status === 'expected' && <Badge tone="warning" className="ml-2">expected</Badge>}</p>
                      </button>
                    </motion.li>); })}
                </ol>
              ) : <EmptyState title="No income this month" body="Add salary, business income, gifts or anything else you received." />}
            </Card>
            <div className="space-y-4">
              <Card>
                <CardHeader title="By source type" />
                {donut.length ? <><CategoryDonut data={donut} currency={f.currency} height={170} inner={46} outer={70} /><ul className="mt-1 space-y-1">{donut.map((d) => <li key={d.name} className="flex items-center justify-between text-xs"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />{d.name}</span><Money minor={d.value} currency={f.currency} /></li>)}</ul></> : <p className="text-sm text-fg-muted">Nothing received this month.</p>}
              </Card>
              <Card>
                <CardHeader title="Sources" subtitle="This month" />
                {sources.length ? <ul className="divide-y divide-border">{sources.map(([name, s]) => <li key={name} className="flex items-center justify-between py-2 text-sm"><span><span className="font-medium">{name}</span><span className="ml-2 text-xs text-fg-muted">{s.count}× · avg <Money minor={Math.round(s.total / s.count)} currency={f.currency} /></span></span><Money minor={s.total} currency={f.currency} className="font-semibold" /></li>)}</ul> : <p className="text-sm text-fg-muted">—</p>}
              </Card>
            </div>
          </div>
        </div>
      ))}
      {tab === 'transactions' && <TransactionsTab kind="income" transactions={f.transactions} categories={f.categories} accounts={f.accounts} range={nav.range} locale={f.locale} loading={f.loading} />}
      {tab === 'recurring' && <RecurringTab kind="income" rules={f.recurringRules} transactions={f.transactions} categories={f.categories} accounts={f.accounts} currency={f.currency} locale={f.locale} />}
      <TransactionDetailDialog tx={selected} onClose={() => setSelected(null)} categories={f.categories} accounts={f.accounts} locale={f.locale} />
    </div>
  );
}

function DeltaBadgeIncome({ pct }: { pct: number | null }) {
  if (pct == null) return <DeltaBadge pct={null} />;
  return <Badge tone={pct >= 0 ? 'success' : 'danger'} className="tnum">{pct >= 0 ? '▲' : '▼'} {Math.abs(pct).toFixed(0)}%</Badge>;
}
