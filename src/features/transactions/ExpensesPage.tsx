import { useMemo, useState } from 'react';
import { Plus, Send } from 'lucide-react';
import { PageHeader, Button, Dialog, Tabs, Money, Skeleton } from '@/components/ui';
import { useFinance } from '@/features/finance/useFinance';
import { useUI } from '@/store/ui';
import { periodTotals } from '@/domain/ledger';
import { TransactionForm } from './TransactionForm';
import { MonthSelector, useMonthNav } from './shared';
import { TransactionsTab } from './expenses/TransactionsTab';
import { AnalyticsTab } from './expenses/AnalyticsTab';
import { RecurringTab } from './expenses/RecurringTab';
import { RemittancesTab } from './expenses/RemittancesTab';
import { ImportTab } from './expenses/ImportTab';

type Tab = 'transactions' | 'analytics' | 'recurring' | 'remittances' | 'import';

export default function ExpensesPage() {
  const nav = useMonthNav();
  const f = useFinance(nav.month);
  const { openQuickAdd } = useUI();
  const [tab, setTab] = useState<Tab>('transactions');
  const [remitOpen, setRemitOpen] = useState(false);
  const totals = useMemo(() => periodTotals(f.transactions, nav.range.start, nav.range.end), [f.transactions, nav.range]);
  const spendCount = useMemo(() => f.transactions.filter((t) => t.status === 'cleared' && t.date >= nav.range.start && t.date <= nav.range.end && (t.type === 'expense' || t.type === 'debt_payment')).length, [f.transactions, nav.range]);

  return (
    <div className="space-y-5">
      <PageHeader title="Expenses" subtitle="Know exactly where your money goes." actions={<><Button variant="outline" onClick={() => setRemitOpen(true)}><Send className="h-4 w-4" />Send money home</Button><Button onClick={() => openQuickAdd('expense')}><Plus className="h-4 w-4" />Record expense</Button></>} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <MonthSelector month={nav.month} onPrev={nav.prev} onNext={nav.next} onReset={nav.reset} isCurrent={nav.isCurrent} locale={f.locale} />
        {f.loading ? <Skeleton className="h-10 w-48" /> : (
          <div className="flex gap-6 text-sm">
            <div><p className="text-xs text-fg-muted">Spending</p><p className="font-display text-lg font-bold tnum"><Money minor={totals.spendingMinor} currency={f.currency} animate /></p></div>
            <div><p className="text-xs text-fg-muted">Records</p><p className="font-display text-lg font-bold tnum">{spendCount}</p></div>
            <div><p className="text-xs text-fg-muted">Invested</p><p className="font-display text-lg font-bold tnum"><Money minor={totals.investedMinor} currency={f.currency} /></p></div>
          </div>
        )}
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'transactions', label: 'Transactions' }, { value: 'analytics', label: 'Analytics' }, { value: 'recurring', label: 'Recurring' }, { value: 'remittances', label: 'Remittances' }, { value: 'import', label: 'Import' }]} />
      {tab === 'transactions' && <TransactionsTab transactions={f.transactions} categories={f.categories} accounts={f.accounts} range={nav.range} locale={f.locale} loading={f.loading} />}
      {tab === 'analytics' && <AnalyticsTab transactions={f.transactions} categories={f.categories} month={nav.month} range={nav.range} currency={f.currency} debtInterestCategoryId={f.debtInterestCat?.id} />}
      {tab === 'recurring' && <RecurringTab rules={f.recurringRules} transactions={f.transactions} categories={f.categories} accounts={f.accounts} currency={f.currency} locale={f.locale} />}
      {tab === 'remittances' && <RemittancesTab transactions={f.transactions} categories={f.categories} accounts={f.accounts} currency={f.currency} locale={f.locale} />}
      {tab === 'import' && <ImportTab accounts={f.accounts.filter((a) => !a.archived)} categories={f.categories} transactions={f.transactions} locale={f.locale} />}
      <Dialog open={remitOpen} onClose={() => setRemitOpen(false)} title="Send money home" description="Record a transfer to family or to your own account abroad."><TransactionForm mode="remittance" onSaved={() => setRemitOpen(false)} /></Dialog>
    </div>
  );
}
