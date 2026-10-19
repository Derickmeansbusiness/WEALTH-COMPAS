import { useMemo, useState } from 'react';
import { Send } from 'lucide-react';
import { Card, CardHeader, EmptyState, Money, Button, Dialog, InlineAlert, Badge } from '@/components/ui';
import type { Account, Category, Transaction } from '@/db/types';
import { formatDate, monthKey, formatMonth } from '@/lib/dates';
import { TransactionForm } from '../TransactionForm';
import { TransactionDetailDialog } from '../shared';

export function RemittancesTab({ transactions, categories, accounts, currency, locale }: { transactions: Transaction[]; categories: Category[]; accounts: Account[]; currency: string; locale: string }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Transaction | null>(null);
  const list = useMemo(() => transactions.filter((t) => t.remittance && !t.deletedAt).sort((a, b) => b.date.localeCompare(a.date)), [transactions]);
  const byRecipient = useMemo(() => {
    const m = new Map<string, { sent: number; fees: number; count: number; currency: string }>();
    for (const t of list) { const k = t.remittance!.recipient || '(unnamed)'; const e = m.get(k) ?? { sent: 0, fees: 0, count: 0, currency: t.currency }; e.sent += t.amountMinor - t.remittance!.feeMinor; e.fees += t.remittance!.feeMinor; e.count++; m.set(k, e); }
    return [...m].sort((a, b) => b[1].sent - a[1].sent);
  }, [list]);
  const byMonth = useMemo(() => {
    const m = new Map<string, { total: number; count: number }>();
    for (const t of list) { const k = monthKey(t.date); const e = m.get(k) ?? { total: 0, count: 0 }; e.total += t.amountMinor; e.count++; m.set(k, e); }
    return [...m].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12);
  }, [list]);
  const totalSent = list.reduce((a, t) => a + t.amountMinor - t.remittance!.feeMinor, 0);
  const totalFees = list.reduce((a, t) => a + t.remittance!.feeMinor, 0);

  return (
    <div className="space-y-4">
      <InlineAlert tone="info" title="How remittances are counted">Money sent to support family is recorded as spending (Family Support / Remittances). Money sent to your own account abroad is a transfer between your accounts, so it is not counted as spending and is never counted twice.</InlineAlert>
      <div className="flex justify-end"><Button onClick={() => setOpen(true)}><Send className="h-4 w-4" />Send money home</Button></div>
      {list.length === 0 ? <EmptyState icon={<Send className="h-5 w-5" />} title="No remittances yet" body="Record each transfer with the destination currency, the fee and who received it. You will see exactly what supporting family costs over time." /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card><p className="text-xs font-medium uppercase tracking-wide text-fg-muted">Total sent</p><p className="font-display text-xl font-bold tnum"><Money minor={totalSent} currency={currency} /></p></Card>
            <Card><p className="text-xs font-medium uppercase tracking-wide text-fg-muted">Total fees</p><p className="font-display text-xl font-bold tnum"><Money minor={totalFees} currency={currency} /></p><p className="text-xs text-fg-muted">{totalSent > 0 ? `${((totalFees / totalSent) * 100).toFixed(1)}% of amount sent` : ''}</p></Card>
            <Card><p className="text-xs font-medium uppercase tracking-wide text-fg-muted">Transfers</p><p className="font-display text-xl font-bold tnum">{list.length}</p><p className="text-xs text-fg-muted">{byRecipient.length} recipient{byRecipient.length === 1 ? '' : 's'}</p></Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="By recipient" />
              <ul className="divide-y divide-border">{byRecipient.map(([name, r]) => <li key={name} className="flex items-center justify-between py-2 text-sm"><span><span className="font-medium">{name}</span><span className="ml-2 text-xs text-fg-muted">{r.count}× · fees <Money minor={r.fees} currency={r.currency} /></span></span><Money minor={r.sent} currency={r.currency} className="font-semibold" /></li>)}</ul>
            </Card>
            <Card>
              <CardHeader title="By month" subtitle="Amount + fees" />
              <ul className="divide-y divide-border">{byMonth.map(([m, r]) => <li key={m} className="flex items-center justify-between py-2 text-sm"><span>{formatMonth(m, locale)}<span className="ml-2 text-xs text-fg-muted">{r.count}×</span></span><Money minor={r.total} currency={currency} className="font-semibold" /></li>)}</ul>
            </Card>
          </div>
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="border-b border-border text-left text-xs uppercase tracking-wide text-fg-muted"><th className="px-4 py-3">Date</th><th className="px-4 py-3">Recipient</th><th className="px-4 py-3 text-right">Sent</th><th className="px-4 py-3 text-right">Fee</th><th className="px-4 py-3 text-right">Received</th><th className="px-4 py-3 text-right">Rate</th><th className="px-4 py-3">Type</th></tr></thead>
              <tbody>
                {list.map((t) => { const r = t.remittance!; const sent = t.amountMinor - r.feeMinor; return (
                  <tr key={t.id} className="cursor-pointer border-b border-border last:border-0 hover:bg-muted" onClick={() => setSelected(t)}>
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatDate(t.date, locale)}</td>
                    <td className="px-4 py-2.5">{r.recipient}{r.country ? <span className="text-xs text-fg-muted"> · {r.country}</span> : ''}</td>
                    <td className="px-4 py-2.5 text-right"><Money minor={sent} currency={t.currency} /></td>
                    <td className="px-4 py-2.5 text-right"><Money minor={r.feeMinor} currency={t.currency} /></td>
                    <td className="px-4 py-2.5 text-right"><Money minor={r.destinationAmountMinor} currency={r.destinationCurrency} /></td>
                    <td className="px-4 py-2.5 text-right tnum text-xs text-fg-muted">{sent > 0 && r.destinationAmountMinor > 0 ? `1 ${t.currency} = ${(r.destinationAmountMinor / sent).toFixed(2)} ${r.destinationCurrency}` : '—'}</td>
                    <td className="px-4 py-2.5"><Badge tone={t.type === 'transfer' ? 'neutral' : 'warning'}>{t.type === 'transfer' ? 'own account' : 'spending'}</Badge></td>
                  </tr>); })}
              </tbody>
            </table>
          </Card>
        </>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title="Send money home" description="Record a transfer to family or to your own account abroad."><TransactionForm mode="remittance" onSaved={() => setOpen(false)} /></Dialog>
      <TransactionDetailDialog tx={selected} onClose={() => setSelected(null)} categories={categories} accounts={accounts} locale={locale} />
    </div>
  );
}
