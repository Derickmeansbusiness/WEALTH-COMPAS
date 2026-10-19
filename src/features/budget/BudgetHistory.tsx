import { useMemo } from 'react';
import { Card, CardHeader, Money, Badge, EmptyState } from '@/components/ui';
import { MultiLine, CHART } from '@/components/charts';
import type { Budget, Transaction } from '@/db/types';
import { computeUtilization, budgetPeriodRange, previousPeriodRange } from '@/domain/budgets';
import { fromISODate, formatDate, addDays } from '@/lib/dates';
import { cn } from '@/lib/cn';

export function BudgetHistory({ budget, transactions, locale, debtInterestCategoryId }: { budget: Budget; transactions: Transaction[]; locale: string; debtInterestCategoryId?: string | null }) {
  const rows = useMemo(() => {
    const out: { label: string; start: string; end: string; allocated: number; spent: number; ratio: number; over: number }[] = [];
    let range = budgetPeriodRange(budget, new Date());
    for (let i = 0; i < 6; i++) {
      if (range.end < budget.startDate) break;
      const u = computeUtilization(budget, transactions, addDays(fromISODate(range.start), 1), debtInterestCategoryId);
      out.unshift({ label: formatDate(range.start, locale, { day: 'numeric', month: 'short' }), start: range.start, end: range.end, allocated: u.totalAllocatedMinor, spent: u.totalSpentMinor + u.unbudgetedSpendingMinor, ratio: u.ratio, over: u.categories.filter((c) => c.status === 'over').length });
      range = previousPeriodRange(budget, range);
    }
    return out;
  }, [budget, transactions, locale, debtInterestCategoryId]);
  const cur = budget.currency;
  const onPlan = rows.filter((r) => r.spent <= r.allocated).length;

  if (rows.length === 0) return <EmptyState title="No history yet" body="Performance history builds up as periods complete." />;
  return (
    <Card>
      <CardHeader title="Budget performance" subtitle={`Last ${rows.length} period${rows.length === 1 ? '' : 's'} · within plan ${onPlan} of ${rows.length}`} />
      <MultiLine data={rows} xKey="label" currency={cur} height={200} lines={[{ key: 'allocated', name: 'Planned', color: CHART.income, dashed: true }, { key: 'spent', name: 'Spent (incl. unbudgeted)', color: CHART.expense }]} />
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs uppercase tracking-wide text-fg-muted"><th className="py-2 pr-2 font-medium">Period</th><th className="py-2 pr-2 text-right font-medium">Planned</th><th className="py-2 pr-2 text-right font-medium">Spent</th><th className="py-2 pr-2 text-right font-medium">Used</th><th className="py-2 text-right font-medium">Over</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.start} className="border-t border-border">
                <td className="py-2 pr-2">{formatDate(r.start, locale, { day: 'numeric', month: 'short' })} – {formatDate(r.end, locale, { day: 'numeric', month: 'short' })}</td>
                <td className="py-2 pr-2 text-right tnum"><Money minor={r.allocated} currency={cur} compact /></td>
                <td className={cn('py-2 pr-2 text-right tnum', r.spent > r.allocated && 'text-rose')}><Money minor={r.spent} currency={cur} compact /></td>
                <td className="py-2 pr-2 text-right tnum">{r.allocated > 0 ? `${Math.round((r.spent / r.allocated) * 100)}%` : '—'}</td>
                <td className="py-2 text-right">{r.over > 0 ? <Badge tone="danger">{r.over}</Badge> : <Badge tone="success">0</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
