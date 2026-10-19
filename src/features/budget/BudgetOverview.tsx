import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, AlertTriangle, TrendingUp, Info } from 'lucide-react';
import { Card, CardHeader, ProgressRing, ProgressBar, Icon, Money, Badge, InlineAlert, Dialog, EmptyState } from '@/components/ui';
import type { Budget, Category, Transaction } from '@/db/types';
import { computeUtilization, budgetPeriodRange, type CategoryUtilization } from '@/domain/budgets';
import { isCleared } from '@/domain/ledger';
import { fromISODate, toISODate, formatDate, addDays, inRange } from '@/lib/dates';
import { cn } from '@/lib/cn';
import { methodInfo } from './methods';

export function BudgetOverview({ budget, transactions, categories, locale, debtInterestCategoryId }: { budget: Budget; transactions: Transaction[]; categories: Category[]; locale: string; debtInterestCategoryId?: string | null }) {
  const [at, setAt] = useState(() => new Date());
  const [openCat, setOpenCat] = useState<CategoryUtilization | null>(null);
  const reduce = useReducedMotion();
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const u = useMemo(() => computeUtilization(budget, transactions, at, debtInterestCategoryId), [budget, transactions, at, debtInterestCategoryId]);
  const cur = budget.currency;
  const isCurrent = inRange(toISODate(new Date()), u.period.start, u.period.end);
  const isFuture = u.period.start > toISODate(new Date());
  const range = budgetPeriodRange(budget, at);
  const goPrev = () => setAt(addDays(fromISODate(range.start), -1));
  const goNext = () => setAt(addDays(fromISODate(range.end), 1));
  const over = u.categories.filter((c) => c.status === 'over');
  const warn = u.categories.filter((c) => c.status === 'warning');
  const pace = u.totalAllocatedMinor > 0 ? u.projectedPeriodSpendingMinor / u.totalAllocatedMinor : 0;
  const sorted = [...u.categories].sort((a, b) => b.ratio - a.ratio);
  const daysLeft = Math.max(0, u.daysTotal - u.daysElapsed);
  const catTx = openCat ? transactions.filter((t) => isCleared(t) && inRange(t.date, u.period.start, u.period.end) && ((t.type === 'expense' && (t.categoryId === openCat.categoryId || t.splits?.some((s) => s.categoryId === openCat.categoryId))) || (t.type === 'debt_payment' && openCat.categoryId === debtInterestCategoryId))) : [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={goPrev} aria-label="Previous period" className="rounded-xl p-2 hover:bg-muted"><ChevronLeft className="h-5 w-5" /></button>
        <div className="text-center">
          <p className="font-display font-semibold">{formatDate(u.period.start, locale, { day: 'numeric', month: 'short' })} – {formatDate(u.period.end, locale)}</p>
          <p className="text-xs text-fg-muted">{isCurrent ? `${daysLeft} day${daysLeft === 1 ? '' : 's'} left` : isFuture ? 'Upcoming period' : 'Past period'} · {methodInfo(budget.method).title}</p>
        </div>
        <button type="button" onClick={goNext} aria-label="Next period" className="rounded-xl p-2 hover:bg-muted"><ChevronRight className="h-5 w-5" /></button>
      </div>

      <Card>
        <div className="flex flex-col items-center gap-5 sm:flex-row">
          <ProgressRing value={Math.min(1, u.ratio)} size={132} stroke={11} tone={u.ratio >= 1 ? '#c2410c' : u.ratio >= budget.alertThreshold ? '#b7791f' : '#087f63'} label="Overall budget used">
            <div className="text-center"><p className="font-display text-2xl font-bold tnum">{Math.round(u.ratio * 100)}%</p><p className="text-[10px] uppercase tracking-wider text-fg-muted">used</p></div>
          </ProgressRing>
          <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
            <Mini label="Spent" value={<Money minor={u.totalSpentMinor} currency={cur} compact animate />} />
            <Mini label="Planned" value={<Money minor={u.totalAllocatedMinor} currency={cur} compact />} sub={u.categories.some((c) => c.rolloverMinor !== 0) ? 'incl. rollover' : undefined} />
            <Mini label="Remaining" value={<Money minor={u.totalRemainingMinor} currency={cur} compact animate />} tone={u.totalRemainingMinor < 0 ? 'down' : 'up'} />
            <Mini label="Unbudgeted" value={<Money minor={u.unbudgetedSpendingMinor} currency={cur} compact />} sub="not in any category limit" />
          </div>
        </div>
        {isCurrent && u.daysElapsed >= 3 && u.totalAllocatedMinor > 0 && (
          <div className={cn('mt-4 flex items-start gap-2 rounded-2xl p-3 text-sm', pace > 1 ? 'bg-rose-soft/60 dark:bg-rose/10' : 'bg-emerald-50 dark:bg-emerald/10')}>
            <TrendingUp className={cn('mt-0.5 h-4 w-4 shrink-0', pace > 1 ? 'text-rose' : 'text-emerald')} />
            <p>
              <strong>{pace > 1 ? 'Over pace.' : 'On pace.'}</strong> At the current rate you would spend about <Money minor={u.projectedPeriodSpendingMinor} currency={cur} /> by {formatDate(u.period.end, locale, { day: 'numeric', month: 'short' })}{pace > 1 ? <>, about <Money minor={u.projectedPeriodSpendingMinor - u.totalAllocatedMinor} currency={cur} /> above plan. Slowing the top category for the rest of the period closes most of that gap.</> : <>, leaving roughly <Money minor={Math.max(0, u.totalAllocatedMinor - u.projectedPeriodSpendingMinor)} currency={cur} /> unspent.</>}
              <span className="block text-xs text-fg-muted">Estimate: categories with spending on 3 or more days are extrapolated over the full period; one-off bills such as rent are counted once, not multiplied.</span>
            </p>
          </div>
        )}
        {isCurrent && u.daysElapsed < 3 && <p className="mt-3 flex items-center gap-1.5 text-xs text-fg-muted"><Info className="h-3.5 w-3.5" />End-of-period estimate appears after 3 days of the period.</p>}
      </Card>

      {(over.length > 0 || warn.length > 0) && (
        <InlineAlert tone={over.length ? 'danger' : 'warning'} title={over.length ? `${over.length} ${over.length === 1 ? 'category is' : 'categories are'} over the limit` : `${warn.length} ${warn.length === 1 ? 'category is' : 'categories are'} close to the limit`}>
          <ul className="mt-1 space-y-0.5">
            {[...over, ...warn].map((c) => <li key={c.categoryId} className="flex items-center justify-between gap-2"><span className="flex items-center gap-1.5"><AlertTriangle className={cn('h-3.5 w-3.5', c.status === 'over' ? 'text-rose' : 'text-amber')} />{catById.get(c.categoryId)?.name}</span><span className="tnum"><Money minor={c.spentMinor} currency={cur} compact /> of <Money minor={c.availableMinor} currency={cur} compact /></span></li>)}
          </ul>
        </InlineAlert>
      )}

      <Card>
        <CardHeader title="Categories" subtitle="Tap one to see its transactions this period" />
        {sorted.length === 0 ? <EmptyState title="No categories in this budget" body="Edit the budget to add category limits." /> : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {sorted.map((c, i) => {
              const cat = catById.get(c.categoryId);
              return (
                <motion.li key={c.categoryId} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * i, duration: 0.3 }}>
                  <button type="button" onClick={() => setOpenCat(c)} className="w-full rounded-2xl border border-border p-3 text-left transition-colors hover:bg-muted">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: `${cat?.color ?? '#64748b'}1a`, color: cat?.color ?? '#64748b' }}><Icon name={cat?.icon ?? 'CircleEllipsis'} className="h-4 w-4" /></span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-medium">{cat?.name ?? 'Category'}</p><Badge tone={c.status === 'over' ? 'danger' : c.status === 'warning' ? 'warning' : 'success'}>{c.status === 'over' ? 'Over' : c.status === 'warning' ? 'Near limit' : 'OK'}</Badge></div>
                        <p className="text-xs text-fg-muted tnum"><Money minor={c.spentMinor} currency={cur} /> of <Money minor={c.availableMinor} currency={cur} />{c.rolloverMinor !== 0 && <span title="Rollover from previous periods"> ({c.rolloverMinor > 0 ? '+' : ''}<Money minor={c.rolloverMinor} currency={cur} compact /> rolled over)</span>}</p>
                      </div>
                    </div>
                    <ProgressBar value={c.ratio} tone={c.status === 'over' ? 'rose' : c.status === 'warning' ? 'amber' : 'emerald'} className="mt-2.5 h-1.5" label={`${cat?.name} used`} />
                    <p className={cn('mt-1.5 text-xs tnum', c.remainingMinor < 0 ? 'text-rose' : 'text-fg-muted')}>{c.remainingMinor < 0 ? <>Over by <Money minor={-c.remainingMinor} currency={cur} /></> : <><Money minor={c.remainingMinor} currency={cur} /> left{isCurrent && daysLeft > 0 ? <> · about <Money minor={Math.floor(c.remainingMinor / daysLeft)} currency={cur} /> per day</> : ''}</>}</p>
                  </button>
                </motion.li>
              );
            })}
          </ul>
        )}
      </Card>

      <Dialog open={!!openCat} onClose={() => setOpenCat(null)} title={catById.get(openCat?.categoryId ?? '')?.name ?? 'Category'} description={`${formatDate(u.period.start, locale, { day: 'numeric', month: 'short' })} – ${formatDate(u.period.end, locale)}`} size="md">
        {catTx.length === 0 ? <EmptyState title="Nothing recorded in this category for the period" /> : (
          <ul className="divide-y divide-border">
            {catTx.sort((a, b) => b.date.localeCompare(a.date)).map((t) => {
              const amt = t.type === 'debt_payment' ? (t.interestMinor ?? 0) + (t.feeMinor ?? 0) : t.splits?.length ? (t.splits.find((s) => s.categoryId === openCat?.categoryId)?.amountMinor ?? 0) : t.amountMinor;
              return <li key={t.id} className="flex items-center justify-between py-2.5 text-sm"><div className="min-w-0"><p className="truncate font-medium">{t.merchant || t.description || (t.type === 'debt_payment' ? 'Debt interest & fees' : 'Expense')}</p><p className="text-xs text-fg-muted">{formatDate(t.date, locale)}{t.splits?.length ? ' · split' : ''}</p></div><Money minor={amt} currency={t.currency} className="font-semibold" /></li>;
            })}
          </ul>
        )}
      </Dialog>
    </div>
  );
}

function Mini({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: string; tone?: 'up' | 'down' }) {
  return <div className="rounded-2xl bg-muted p-3"><p className="text-[11px] font-medium uppercase tracking-wide text-fg-muted">{label}</p><p className={cn('font-display text-lg font-bold tnum', tone === 'down' && 'text-rose')}>{value}</p>{sub && <p className="text-[11px] text-fg-muted">{sub}</p>}</div>;
}
