import { useMemo } from 'react';
import { Card, CardHeader, EmptyState, Money, Icon, InlineAlert } from '@/components/ui';
import { CategoryDonut, TrendArea } from '@/components/charts';
import type { Category, Transaction } from '@/db/types';
import { spendingByCategory, percentChange, monthlySeries, isCleared, spendingAmount } from '@/domain/ledger';
import { previousMonthRange, lastNMonths, inRange, fromISODate, daysBetween, toISODate } from '@/lib/dates';
import { DeltaBadge } from '../shared';

export function AnalyticsTab({ transactions, categories, month, range, currency, debtInterestCategoryId }: { transactions: Transaction[]; categories: Category[]; month: Date; range: { start: string; end: string }; currency: string; debtInterestCategoryId?: string | null }) {
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const prev = useMemo(() => previousMonthRange(month), [month]);
  const byCat = useMemo(() => spendingByCategory(transactions, range.start, range.end, debtInterestCategoryId), [transactions, range, debtInterestCategoryId]);
  const prevByCat = useMemo(() => spendingByCategory(transactions, prev.start, prev.end, debtInterestCategoryId), [transactions, prev, debtInterestCategoryId]);
  const total = [...byCat.values()].reduce((a, b) => a + b, 0);
  const prevTotal = [...prevByCat.values()].reduce((a, b) => a + b, 0);
  const ranked = [...byCat].sort((a, b) => b[1] - a[1]);
  const donut = ranked.slice(0, 8).map(([id, v]) => ({ name: catById.get(id)?.name ?? 'Uncategorised', value: v, color: catById.get(id)?.color ?? '#64748b' }));
  const series = useMemo(() => monthlySeries(transactions, lastNMonths(6, month)), [transactions, month]);

  const inMonth = useMemo(() => transactions.filter((t) => isCleared(t) && inRange(t.date, range.start, range.end) && spendingAmount(t) > 0), [transactions, range]);
  const merchants = useMemo(() => {
    const m = new Map<string, { total: number; count: number }>();
    for (const t of inMonth) { const k = (t.merchant ?? '').trim() || '(no merchant)'; const e = m.get(k) ?? { total: 0, count: 0 }; e.total += spendingAmount(t); e.count++; m.set(k, e); }
    return [...m].sort((a, b) => b[1].total - a[1].total).slice(0, 6);
  }, [inMonth]);
  const today = toISODate(new Date());
  const daysCounted = range.end <= today ? daysBetween(fromISODate(range.end), fromISODate(range.start)) + 1 : daysBetween(fromISODate(today), fromISODate(range.start)) + 1;
  const avgDaily = daysCounted > 0 ? Math.round(total / daysCounted) : 0;
  const weekday = useMemo(() => {
    const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const sums = new Array<number>(7).fill(0);
    for (const t of inMonth) sums[fromISODate(t.date).getDay()] = (sums[fromISODate(t.date).getDay()] ?? 0) + spendingAmount(t);
    const max = Math.max(...sums);
    if (max === 0) return null;
    const idx = sums.indexOf(max);
    return { name: names[idx] ?? '', amount: max, share: total > 0 ? max / total : 0 };
  }, [inMonth, total]);

  if (total === 0 && prevTotal === 0 && !series.some((p) => p.spendingMinor > 0)) return <EmptyState title="No spending to analyse yet" body="Analytics appear once expenses are recorded. Transfers and investment purchases are never counted as spending." />;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader title="By category" subtitle="Selected month" />
          {donut.length ? <CategoryDonut data={donut} currency={currency} height={200} /> : <p className="text-sm text-fg-muted">Nothing spent this month.</p>}
          <div className="mt-2 flex items-center justify-between text-sm"><span className="text-fg-muted">Total spending</span><span className="flex items-center gap-2"><Money minor={total} currency={currency} className="font-semibold" /><DeltaBadge pct={percentChange(total, prevTotal)} /></span></div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Category comparison" subtitle="This month vs last month" />
          {ranked.length ? (
            <ul className="divide-y divide-border">
              {ranked.map(([id, v]) => {
                const c = catById.get(id);
                const p = prevByCat.get(id) ?? 0;
                return (
                  <li key={id} className="flex items-center gap-3 py-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: `${c?.color ?? '#64748b'}1a`, color: c?.color ?? '#64748b' }}><Icon name={c?.icon ?? 'CircleEllipsis'} className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{c?.name ?? 'Uncategorised'}</p><p className="text-xs text-fg-muted">{total > 0 ? ((v / total) * 100).toFixed(0) : 0}% of spending · last month <Money minor={p} currency={currency} /></p></div>
                    <Money minor={v} currency={currency} className="text-sm font-semibold" />
                    <DeltaBadge pct={percentChange(v, p)} />
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-fg-muted">Nothing spent this month.</p>}
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Spending trend" subtitle="Last 6 months" />
          <TrendArea data={series.map((p) => ({ month: p.month, spending: p.spendingMinor }))} dataKey="spending" name="Spending" currency={currency} color="#c2410c" />
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Daily average" subtitle={`${daysCounted} day${daysCounted === 1 ? '' : 's'} counted`} />
            <p className="font-display text-2xl font-bold tnum"><Money minor={avgDaily} currency={currency} /></p>
          </Card>
          {weekday && weekday.share > 0.2 ? (
            <InlineAlert tone="info" title={`${weekday.name}s are your biggest spending day`}>{(weekday.share * 100).toFixed(0)}% of this month's spending (<Money minor={weekday.amount} currency={currency} />) happened on {weekday.name}s.</InlineAlert>
          ) : weekday ? <InlineAlert tone="info" title="Spending is spread evenly across the week">No single weekday dominates this month.</InlineAlert> : null}
        </div>
      </div>
      <Card>
        <CardHeader title="Top merchants" subtitle="Where the money went most often" />
        {merchants.length ? <ul className="divide-y divide-border">{merchants.map(([name, m]) => <li key={name} className="flex items-center justify-between py-2 text-sm"><span><span className="font-medium">{name}</span><span className="ml-2 text-xs text-fg-muted">{m.count}× · avg <Money minor={Math.round(m.total / m.count)} currency={currency} /></span></span><Money minor={m.total} currency={currency} className="font-semibold" /></li>)}</ul> : <p className="text-sm text-fg-muted">No merchants recorded this month.</p>}
      </Card>
    </div>
  );
}
