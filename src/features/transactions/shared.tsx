import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Trash2, Paperclip, FileText } from 'lucide-react';
import { Button, Dialog, ConfirmDialog, Money, Badge, Icon } from '@/components/ui';
import { db } from '@/db/schema';
import { deleteTransaction } from '@/db/repo';
import type { Account, Category, Transaction } from '@/db/types';
import { addMonths, formatDate, monthRange, startOfMonth, toISODate } from '@/lib/dates';
import { toast } from '@/store/toast';
import { TransactionForm, type FormMode } from './TransactionForm';
import { cn } from '@/lib/cn';

/* ---------- Month navigation ---------- */
export function useMonthNav() {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const range = useMemo(() => monthRange(month), [month]);
  const isCurrent = toISODate(startOfMonth(new Date())) === toISODate(month);
  return { month, range, isCurrent, prev: () => setMonth((m) => addMonths(m, -1)), next: () => setMonth((m) => addMonths(m, 1)), reset: () => setMonth(startOfMonth(new Date())) };
}

export function MonthSelector({ month, onPrev, onNext, locale, isCurrent, onReset }: { month: Date; onPrev: () => void; onNext: () => void; locale: string; isCurrent: boolean; onReset: () => void }) {
  const label = new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { month: 'long', year: 'numeric' }).format(month);
  return (
    <div className="inline-flex items-center gap-1 rounded-xl bg-muted p-1" role="group" aria-label="Select month">
      <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Previous month" onClick={onPrev}><ChevronLeft className="h-4 w-4" /></Button>
      <button type="button" onClick={onReset} className="min-w-[140px] px-2 text-center text-sm font-semibold capitalize" title={isCurrent ? 'Current month' : 'Back to this month'}>{label}</button>
      <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Next month" onClick={onNext} disabled={isCurrent}><ChevronRight className="h-4 w-4" /></Button>
    </div>
  );
}

/* ---------- Transaction detail / edit ---------- */
export function formModeFor(tx: Transaction): FormMode | null {
  if (tx.type === 'income') return 'income';
  if (tx.type === 'transfer') return tx.remittance ? 'remittance' : 'transfer';
  if (tx.type === 'expense') return tx.remittance ? 'remittance' : 'expense';
  return null;
}

export function typeLabel(t: Transaction['type']): string {
  return { income: 'Income', expense: 'Expense', transfer: 'Transfer', investment_buy: 'Investment purchase', investment_sell: 'Investment sale', investment_income: 'Investment income', debt_payment: 'Debt payment', adjustment: 'Adjustment' }[t];
}

export function TransactionDetailDialog({ tx, onClose, categories, accounts, locale }: { tx: Transaction | null; onClose: () => void; categories: Category[]; accounts: Account[]; locale: string }) {
  const [confirm, setConfirm] = useState(false);
  const mode = tx ? formModeFor(tx) : null;
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accName = (id?: string | null) => accounts.find((a) => a.id === id)?.name ?? '—';
  const remove = async () => {
    if (!tx) return;
    await deleteTransaction(tx.id);
    toast.success('Transaction deleted');
    onClose();
  };
  return (
    <>
      <Dialog open={!!tx} onClose={onClose} title={tx ? (mode ? `Edit ${typeLabel(tx.type).toLowerCase()}` : typeLabel(tx.type)) : ''} size="md">
        {tx && (
          <div className="space-y-4">
            {tx.splits && tx.splits.length > 0 && (
              <div className="rounded-xl border border-border p-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-fg-muted">Split across categories</p>
                <ul className="space-y-1 text-sm">{tx.splits.map((s, i) => <li key={i} className="flex justify-between"><span className="flex items-center gap-2"><Icon name={catById.get(s.categoryId)?.icon ?? 'CircleEllipsis'} className="h-3.5 w-3.5" style={{ color: catById.get(s.categoryId)?.color }} />{catById.get(s.categoryId)?.name ?? 'Unknown'}</span><Money minor={s.amountMinor} currency={tx.currency} /></li>)}</ul>
              </div>
            )}
            <AttachmentThumbs ids={tx.attachmentIds} />
            {mode ? (
              <TransactionForm mode={mode} initial={tx} onSaved={onClose} />
            ) : (
              <div className="space-y-3">
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-xs text-fg-muted">Amount</dt><dd className="font-semibold"><Money minor={tx.amountMinor} currency={tx.currency} /></dd></div>
                  <div><dt className="text-xs text-fg-muted">Date</dt><dd>{formatDate(tx.date, locale)}</dd></div>
                  <div><dt className="text-xs text-fg-muted">Account</dt><dd>{accName(tx.accountId)}</dd></div>
                  <div><dt className="text-xs text-fg-muted">Type</dt><dd>{typeLabel(tx.type)}</dd></div>
                  {tx.type === 'debt_payment' && <><div><dt className="text-xs text-fg-muted">Principal</dt><dd><Money minor={tx.principalMinor ?? 0} currency={tx.currency} /></dd></div><div><dt className="text-xs text-fg-muted">Interest + fees</dt><dd><Money minor={(tx.interestMinor ?? 0) + (tx.feeMinor ?? 0)} currency={tx.currency} /></dd></div></>}
                  {(tx.type === 'investment_buy' || tx.type === 'investment_sell') && <><div><dt className="text-xs text-fg-muted">Units</dt><dd className="tnum">{tx.quantity ?? '—'}</dd></div><div><dt className="text-xs text-fg-muted">Fees</dt><dd><Money minor={tx.feeMinor ?? 0} currency={tx.currency} /></dd></div></>}
                  {tx.merchant && <div className="col-span-2"><dt className="text-xs text-fg-muted">Note</dt><dd>{tx.merchant}</dd></div>}
                </dl>
                <p className="text-xs text-fg-muted">{tx.type === 'debt_payment' ? 'Debt payments are edited in the Debt Manager.' : tx.type === 'adjustment' ? 'Balance adjustments are managed under Assets & Liabilities.' : 'Investment records are edited in the Investments module.'}</p>
              </div>
            )}
            <div className="flex justify-start border-t border-border pt-3">
              <Button variant="ghost" className="text-rose" onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" />Delete</Button>
            </div>
          </div>
        )}
      </Dialog>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={remove} title="Delete this transaction?" body="Balances and reports update immediately. This cannot be undone." />
    </>
  );
}

export function AttachmentThumbs({ ids }: { ids: string[] }) {
  const [items, setItems] = useState<{ id: string; name: string; url: string; image: boolean }[]>([]);
  useEffect(() => {
    if (!ids.length) { setItems([]); return; }
    let urls: string[] = [];
    let cancelled = false;
    (async () => {
      const atts = await db.attachments.bulkGet(ids);
      const next = atts.filter((a): a is NonNullable<typeof a> => !!a).map((a) => ({ id: a.id, name: a.name, url: URL.createObjectURL(a.blob), image: a.mime.startsWith('image/') }));
      urls = next.map((n) => n.url);
      if (!cancelled) setItems(next); else urls.forEach((u) => URL.revokeObjectURL(u));
    })();
    return () => { cancelled = true; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [ids]);
  if (!items.length) return null;
  return (
    <div>
      <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-fg-muted"><Paperclip className="h-3.5 w-3.5" />Receipts</p>
      <div className="flex flex-wrap gap-2">
        {items.map((it) => (
          <a key={it.id} href={it.url} target="_blank" rel="noreferrer" className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted" title={it.name}>
            {it.image ? <img src={it.url} alt={it.name} className="h-full w-full object-cover" /> : <FileText className="h-6 w-6 text-fg-muted" />}
          </a>
        ))}
      </div>
    </div>
  );
}

export function DeltaBadge({ pct }: { pct: number | null }) {
  if (pct == null) return <Badge tone="neutral">no comparison</Badge>;
  return <Badge tone={pct > 0 ? 'danger' : pct < 0 ? 'success' : 'neutral'} className={cn('tnum')}>{pct > 0 ? '▲' : pct < 0 ? '▼' : '='} {Math.abs(pct).toFixed(0)}%</Badge>;
}

/** Group transactions by date (descending). */
export function groupByDate(txs: Transaction[]): { date: string; items: Transaction[] }[] {
  const map = new Map<string, Transaction[]>();
  for (const t of txs) { if (!map.has(t.date)) map.set(t.date, []); map.get(t.date)!.push(t); }
  return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([date, items]) => ({ date, items }));
}
