import { useMemo, useState } from 'react';
import { Repeat, Trash2, Sparkles } from 'lucide-react';
import { Card, CardHeader, EmptyState, Money, Badge, Button, Switch, ConfirmDialog } from '@/components/ui';
import type { Account, Category, RecurringRule, Transaction } from '@/db/types';
import { detectRecurring } from '@/domain/recurring';
import { monthlyEquivalent } from '@/domain/insights';
import { upsert, remove, saveRecurringRule, stamp } from '@/db/repo';
import { formatDate, fromISODate, toISODate, addPeriod } from '@/lib/dates';
import { toast } from '@/store/toast';

const FREQ: Record<RecurringRule['frequency'], string> = { daily: 'Daily', weekly: 'Weekly', biweekly: 'Every 2 weeks', monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly' };

export function RecurringTab({ rules, transactions, categories, accounts, currency, locale, kind = 'expense' }: { rules: RecurringRule[]; transactions: Transaction[]; categories: Category[]; accounts: Account[]; currency: string; locale: string; kind?: 'expense' | 'income' }) {
  const [toDelete, setToDelete] = useState<RecurringRule | null>(null);
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const list = rules.filter((r) => (kind === 'income' ? r.template.type === 'income' : r.template.type !== 'income')).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  const subs = list.filter((r) => r.active && r.isSubscription);
  const subsMonthly = subs.reduce((a, r) => a + monthlyEquivalent(r.template.amountMinor, r.frequency, r.interval), 0);
  const detected = useMemo(() => (kind === 'expense' ? detectRecurring(transactions).filter((d) => !rules.some((r) => (r.template.merchant ?? '').toLowerCase() === d.merchant.toLowerCase() && r.template.categoryId === d.categoryId)) : []), [transactions, rules, kind]);

  const createFromPattern = async (d: (typeof detected)[number]) => {
    const sample = transactions.find((t) => (t.merchant ?? '').toLowerCase() === d.merchant.toLowerCase() && t.categoryId === d.categoryId);
    const freq: RecurringRule['frequency'] = d.averageIntervalDays <= 9 ? 'weekly' : d.averageIntervalDays <= 18 ? 'biweekly' : 'monthly';
    const rule = stamp({
      name: d.merchant || catById.get(d.categoryId ?? '')?.name || 'Recurring expense',
      template: { type: 'expense' as const, amountMinor: d.amountMinor, currency: sample?.currency ?? currency, accountId: sample?.accountId ?? accounts[0]?.id ?? null, categoryId: d.categoryId, merchant: d.merchant || undefined, tags: [], status: 'cleared' as const },
      frequency: freq, interval: 1, nextDate: toISODate(addPeriod(fromISODate(d.lastDate), freq, 1)), endDate: null, lastGeneratedDate: d.lastDate, autoPost: false, active: true, isSubscription: /netflix|spotify|subscription|prime|storage|gym|osn|shahid|icloud/i.test(d.merchant),
    });
    await saveRecurringRule(rule);
    toast.success('Recurring rule created', `${rule.name} · ${FREQ[freq]}. Future entries are added as "expected" for you to confirm.`);
  };

  return (
    <div className="space-y-4">
      {kind === 'expense' && (
        <Card>
          <CardHeader title="Subscriptions" subtitle={`${subs.length} active`} icon={<Repeat className="h-4.5 w-4.5" />} />
          <p className="font-display text-2xl font-bold tnum"><Money minor={subsMonthly} currency={currency} /><span className="ml-1 text-sm font-normal text-fg-muted">per month</span></p>
          <p className="mt-1 text-xs text-fg-muted">Mark any recurring rule below as a subscription to include it here.</p>
        </Card>
      )}
      <Card>
        <CardHeader title={kind === 'income' ? 'Recurring income' : 'Recurring rules'} subtitle="Posted automatically on schedule" />
        {list.length ? (
          <ul className="divide-y divide-border">
            {list.map((r) => (
              <li key={r.id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">{r.name}{r.isSubscription && <Badge tone="info">subscription</Badge>}{!r.active && <Badge tone="neutral">paused</Badge>}{!r.autoPost && <Badge tone="warning">needs confirmation</Badge>}</p>
                    <p className="text-xs text-fg-muted">{FREQ[r.frequency]}{r.interval > 1 ? ` ×${r.interval}` : ''} · next {formatDate(r.nextDate, locale)} · {catById.get(r.template.categoryId ?? '')?.name ?? (r.template.type === 'transfer' ? 'Transfer' : '—')} · ≈ <Money minor={monthlyEquivalent(r.template.amountMinor, r.frequency, r.interval)} currency={r.template.currency} />/month</p>
                  </div>
                  <Money minor={r.template.amountMinor} currency={r.template.currency} className="shrink-0 text-sm font-semibold" />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-6">
                  <Switch label="Active" checked={r.active} onChange={(v) => upsert('recurringRules', { ...r, active: v })} />
                  {kind === 'expense' && <Switch label="Subscription" checked={r.isSubscription} onChange={(v) => upsert('recurringRules', { ...r, isSubscription: v })} />}
                  <Button variant="ghost" size="sm" className="text-rose" onClick={() => setToDelete(r)}><Trash2 className="h-4 w-4" />Delete</Button>
                </div>
              </li>
            ))}
          </ul>
        ) : <EmptyState title="No recurring rules yet" body={`When recording ${kind === 'income' ? 'income' : 'an expense'}, open "More options" and switch on "Repeat automatically".`} />}
      </Card>
      {kind === 'expense' && (
        <Card>
          <CardHeader title="Detected patterns" subtitle="Same merchant and category, similar amount, regular cadence" icon={<Sparkles className="h-4.5 w-4.5" />} />
          {detected.length ? (
            <ul className="divide-y divide-border">
              {detected.map((d) => (
                <li key={d.key} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0"><p className="truncate text-sm font-medium">{d.merchant || catById.get(d.categoryId ?? '')?.name || 'Unnamed'}</p><p className="text-xs text-fg-muted">{d.occurrences} times · about every {d.averageIntervalDays} days · last {formatDate(d.lastDate, locale)}</p></div>
                  <div className="flex shrink-0 items-center gap-2"><Money minor={d.amountMinor} currency={currency} className="text-sm font-semibold" /><Button size="sm" variant="outline" onClick={() => createFromPattern(d)}>Create rule</Button></div>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-fg-muted">No repeating patterns found yet. Patterns need at least three similar payments.</p>}
        </Card>
      )}
      <ConfirmDialog open={!!toDelete} onClose={() => setToDelete(null)} onConfirm={async () => { if (toDelete) { await remove('recurringRules', toDelete.id); toast.success('Rule deleted'); } }} title="Delete this recurring rule?" body="Past transactions are kept. No future entries will be created." />
    </div>
  );
}
