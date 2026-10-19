import { useMemo, useState } from 'react';
import { Search, Download, SlidersHorizontal } from 'lucide-react';
import { Button, Card, EmptyState, Input, Select, Money, Skeleton } from '@/components/ui';
import { TransactionRow } from '@/features/dashboard/Dashboard';
import type { Account, Category, Transaction } from '@/db/types';
import { formatDate, inRange } from '@/lib/dates';
import { toCSV, downloadText } from '@/lib/csv';
import { toMajor } from '@/lib/money';
import { useUI } from '@/store/ui';
import { groupByDate, TransactionDetailDialog, typeLabel } from '../shared';

type TypeFilter = 'all' | 'expense' | 'transfer' | 'debt_payment' | 'investment';

export function TransactionsTab({ transactions, categories, accounts, range, locale, loading, kind = 'expense' }: { transactions: Transaction[]; categories: Category[]; accounts: Account[]; range: { start: string; end: string }; locale: string; loading: boolean; kind?: 'expense' | 'income' }) {
  const { openQuickAdd } = useUI();
  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [type, setType] = useState<TypeFilter>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState<Transaction | null>(null);
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const filtered = useMemo(() => {
    const start = from || range.start, end = to || range.end;
    const needle = q.trim().toLowerCase();
    return transactions.filter((t) => {
      if (!inRange(t.date, start, end)) return false;
      if (kind === 'income') { if (t.type !== 'income' && t.type !== 'investment_income') return false; }
      else if (type === 'all') { if (t.type === 'income' || t.type === 'investment_income') return false; }
      else if (type === 'investment') { if (!t.type.startsWith('investment')) return false; }
      else if (t.type !== type) return false;
      if (categoryId && t.categoryId !== categoryId && !t.splits?.some((s) => s.categoryId === categoryId)) return false;
      if (accountId && t.accountId !== accountId && t.toAccountId !== accountId) return false;
      if (needle && !`${t.merchant ?? ''} ${t.description ?? ''} ${t.tags.join(' ')} ${catById.get(t.categoryId ?? '')?.name ?? ''}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [transactions, range, from, to, q, type, categoryId, accountId, catById, kind]);

  const groups = useMemo(() => groupByDate(filtered), [filtered]);
  const exportCsv = () => {
    const rows: (string | number)[][] = [['Date', 'Type', 'Amount', 'Currency', 'Account', 'To account', 'Category', 'Merchant', 'Description', 'Tags', 'Status']];
    for (const t of filtered) rows.push([t.date, typeLabel(t.type), toMajor(t.amountMinor, t.currency), t.currency, accById.get(t.accountId ?? '')?.name ?? '', accById.get(t.toAccountId ?? '')?.name ?? '', catById.get(t.categoryId ?? '')?.name ?? '', t.merchant ?? '', t.description ?? '', t.tags.join(' '), t.status]);
    downloadText(toCSV(rows), `wealth-compass-${kind}s-${range.start}-to-${range.end}.csv`, 'text/csv;charset=utf-8');
  };
  const cats = categories.filter((c) => c.kind === kind && !c.archived);

  if (loading) return <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1"><Search className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-fg-muted" aria-hidden="true" /><Input aria-label="Search transactions" placeholder="Search merchant, note or tag" value={q} onChange={(e) => setQ(e.target.value)} className="[&_input]:pl-10" /></div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters}><SlidersHorizontal className="h-4 w-4" />Filters</Button>
          <Button variant="outline" onClick={exportCsv} disabled={!filtered.length} aria-label="Export CSV"><Download className="h-4 w-4" />CSV</Button>
        </div>
      </div>
      {showFilters && (
        <Card className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Select label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}><option value="">All</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          <Select label="Account" value={accountId} onChange={(e) => setAccountId(e.target.value)}><option value="">All</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
          {kind === 'expense' && <Select label="Type" value={type} onChange={(e) => setType(e.target.value as TypeFilter)}><option value="all">All outflows</option><option value="expense">Expenses</option><option value="transfer">Transfers</option><option value="debt_payment">Debt payments</option><option value="investment">Investments</option></Select>}
          <Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Card>
      )}
      <p className="text-xs text-fg-muted">{filtered.length} record{filtered.length === 1 ? '' : 's'} · {from || to ? 'custom range' : 'selected month'}</p>
      {groups.length === 0 ? (
        <EmptyState title={q || categoryId || accountId ? 'Nothing matches these filters' : `No ${kind === 'income' ? 'income' : 'spending'} recorded for this period`} body={q ? 'Try a different word or clear the filters.' : 'Recording takes about ten seconds.'} action={!q && <Button size="sm" onClick={() => openQuickAdd(kind)}>{kind === 'income' ? 'Add income' : 'Record expense'}</Button>} />
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <Card key={g.date} className="p-2 sm:p-3">
              <div className="flex items-center justify-between px-2 pb-1 pt-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">{formatDate(g.date, locale, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
                <Money minor={g.items.reduce((a, t) => a + (t.type === 'expense' || t.type === 'income' || t.type === 'investment_income' ? t.amountMinor : 0), 0)} currency={g.items[0]?.currency ?? 'AED'} className="text-xs text-fg-muted" />
              </div>
              <ul className="divide-y divide-border">
                {g.items.map((tx) => <TransactionRow key={tx.id} tx={tx} catName={catById.get(tx.categoryId ?? '')?.name} icon={catById.get(tx.categoryId ?? '')?.icon} color={catById.get(tx.categoryId ?? '')?.color} accountName={accById.get(tx.accountId ?? '')?.name} locale={locale} onClick={() => setSelected(tx)} />)}
              </ul>
            </Card>
          ))}
        </div>
      )}
      <TransactionDetailDialog tx={selected} onClose={() => setSelected(null)} categories={categories} accounts={accounts} locale={locale} />
    </div>
  );
}
