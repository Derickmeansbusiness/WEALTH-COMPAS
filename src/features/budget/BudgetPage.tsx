import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Plus, Settings2, Trash2, Pencil, CheckCircle2, Power, BookOpen } from 'lucide-react';
import { PageHeader, Button, Card, CardHeader, Skeleton, EmptyState, Tabs, Dialog, ConfirmDialog, Input, Select, Badge, Money, InlineAlert } from '@/components/ui';
import { useFinance } from '@/features/finance/useFinance';
import { useT } from '@/i18n';
import { upsert, remove } from '@/db/repo';
import type { Budget, BudgetPeriod } from '@/db/types';
import { toast } from '@/store/toast';
import { BudgetWizard } from './BudgetWizard';
import { BudgetOverview } from './BudgetOverview';
import { BudgetHistory } from './BudgetHistory';
import { METHODS, PERIODS, methodInfo } from './methods';

type Tab = 'overview' | 'history' | 'settings';

export default function BudgetPage() {
  const f = useFinance();
  const { t, locale } = useT();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>('overview');
  const [wizard, setWizard] = useState(false);
  const [editing, setEditing] = useState<Budget | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Budget | null>(null);
  const [howOpen, setHowOpen] = useState(false);
  const [settingsDraft, setSettingsDraft] = useState<{ name: string; alertThreshold: number; period: BudgetPeriod; paydayDay: number } | null>(null);
  const active = f.activeBudget;
  const others = useMemo(() => f.budgets.filter((b) => !b.active), [f.budgets]);

  useEffect(() => { if (params.get('new') === '1') { setWizard(true); params.delete('new'); setParams(params, { replace: true }); } }, [params, setParams]);
  useEffect(() => { if (active) setSettingsDraft({ name: active.name, alertThreshold: active.alertThreshold, period: active.period, paydayDay: active.paydayDay ?? 25 }); }, [active]);

  if (f.loading) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-9 w-56" /><Skeleton className="h-44" /><Skeleton className="h-72" /></div>;

  const activate = async (b: Budget) => {
    for (const x of f.budgets.filter((x) => x.active)) await upsert('budgets', { ...x, active: false });
    await upsert('budgets', { ...b, active: true });
    toast.success(`${b.name} is now active`);
  };
  const deactivate = async (b: Budget) => { await upsert('budgets', { ...b, active: false }); toast.info('Budget deactivated', 'It is kept in the list below; you can activate it again.'); };
  const saveSettings = async () => {
    if (!active || !settingsDraft) return;
    await upsert('budgets', { ...active, name: settingsDraft.name.trim() || active.name, alertThreshold: settingsDraft.alertThreshold, period: settingsDraft.period, paydayDay: settingsDraft.period === 'payday' ? settingsDraft.paydayDay : null });
    toast.success('Budget settings saved');
  };

  return (
    <div>
      <PageHeader eyebrow="Control your money" title={t('nav.budget')} subtitle={active ? `${active.name} · ${methodInfo(active.method).title}` : 'Tell your money where to go before the month starts.'}
        actions={<><Button variant="outline" size="sm" onClick={() => setHowOpen(true)}><BookOpen className="h-4 w-4" />How budgets work</Button><Button size="sm" onClick={() => setWizard(true)}><Plus className="h-4 w-4" />{active ? 'New budget' : t('qa.createBudget')}</Button></>} />

      {!active ? (
        <div className="space-y-4">
          <Card className="hero-gradient text-white">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">Three minutes to a plan</p>
            <h2 className="font-display mt-1 text-2xl font-bold">A budget is a decision made in advance.</h2>
            <p className="mt-2 max-w-xl text-sm text-white/75">Pick a method, confirm your income, drag a few sliders. Wealth Compass then tracks every recorded expense against the plan and tells you how the period is going — without judging you.</p>
            <div className="mt-4 flex flex-wrap gap-2"><Button variant="gold" onClick={() => setWizard(true)}><Plus className="h-4 w-4" />Create my budget</Button></div>
          </Card>
          <div className="grid gap-3 sm:grid-cols-2">
            {METHODS.map((m) => <Card key={m.value}><p className="font-display font-semibold">{m.title}</p><p className="mt-1 text-sm text-fg-muted">{m.short}</p><p className="mt-2 text-xs text-fg-muted">{m.how}</p></Card>)}
          </div>
          {others.length > 0 && <InactiveList budgets={others} currency={f.currency} onActivate={activate} onDelete={setConfirmDelete} />}
        </div>
      ) : (
        <div className="space-y-4">
          <Tabs value={tab} onChange={setTab} tabs={[{ value: 'overview', label: 'This period' }, { value: 'history', label: 'History' }, { value: 'settings', label: 'Settings', count: others.length || undefined }]} />
          {tab === 'overview' && <BudgetOverview budget={active} transactions={f.transactions} categories={f.categories} locale={locale} debtInterestCategoryId={f.debtInterestCat?.id} />}
          {tab === 'history' && <BudgetHistory budget={active} transactions={f.transactions} locale={locale} debtInterestCategoryId={f.debtInterestCat?.id} />}
          {tab === 'settings' && settingsDraft && (
            <div className="space-y-4">
              <Card>
                <CardHeader title="Allocations" subtitle={`${active.allocations.length} categories · income basis ${f.currency}`} action={<Button size="sm" variant="outline" onClick={() => setEditing(active)}><Pencil className="h-4 w-4" />Edit allocations</Button>} />
                <ul className="grid gap-1 text-sm sm:grid-cols-2">{active.allocations.map((a) => <li key={a.categoryId} className="flex justify-between gap-2 rounded-xl px-2 py-1.5 odd:bg-muted/60"><span className="truncate">{f.categories.find((c) => c.id === a.categoryId)?.name}{a.rollover && <Badge tone="info" className="ml-1.5">rollover</Badge>}</span><Money minor={a.amountMinor} currency={active.currency} /></li>)}</ul>
              </Card>
              <Card>
                <CardHeader title="Plan settings" icon={<Settings2 className="h-4.5 w-4.5" />} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input label="Name" value={settingsDraft.name} onChange={(e) => setSettingsDraft({ ...settingsDraft, name: e.target.value })} />
                  <Select label="Alert threshold" value={String(settingsDraft.alertThreshold)} onChange={(e) => setSettingsDraft({ ...settingsDraft, alertThreshold: Number(e.target.value) })}>{[0.7, 0.75, 0.8, 0.85, 0.9, 0.95].map((x) => <option key={x} value={x}>{Math.round(x * 100)}% of a category limit</option>)}</Select>
                  <Select label="Period" value={settingsDraft.period} onChange={(e) => setSettingsDraft({ ...settingsDraft, period: e.target.value as BudgetPeriod })} help="Changing the period keeps your category amounts; re-check they fit the new length.">{PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
                  {settingsDraft.period === 'payday' && <Select label="Payday (day of month)" value={String(settingsDraft.paydayDay)} onChange={(e) => setSettingsDraft({ ...settingsDraft, paydayDay: Number(e.target.value) })}>{Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}</Select>}
                </div>
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <Button variant="outline" onClick={() => deactivate(active)}><Power className="h-4 w-4" />Deactivate</Button>
                  <Button variant="danger" onClick={() => setConfirmDelete(active)}><Trash2 className="h-4 w-4" />Delete</Button>
                  <Button onClick={saveSettings}>Save settings</Button>
                </div>
              </Card>
              <Card>
                <CardHeader title="How this method works" subtitle={methodInfo(active.method).title} />
                <p className="text-sm text-fg-muted">{methodInfo(active.method).how}</p>
              </Card>
              {others.length > 0 && <InactiveList budgets={others} currency={f.currency} onActivate={activate} onDelete={setConfirmDelete} onEdit={setEditing} />}
            </div>
          )}
        </div>
      )}

      {wizard && <BudgetWizard open={wizard} onClose={() => setWizard(false)} categories={f.categories} transactions={f.transactions} currency={f.currency} profileIncomeMinor={f.profile?.monthlyIncomeMinor} debtInterestCategoryId={f.debtInterestCat?.id} otherBudgets={f.budgets} />}
      {editing && <BudgetWizard open={!!editing} onClose={() => setEditing(null)} categories={f.categories} transactions={f.transactions} currency={f.currency} profileIncomeMinor={f.profile?.monthlyIncomeMinor} debtInterestCategoryId={f.debtInterestCat?.id} existing={editing} otherBudgets={f.budgets} />}
      <ConfirmDialog open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title={`Delete “${confirmDelete?.name}”?`} body="The budget plan is removed. Your transactions are not affected." onConfirm={async () => { if (confirmDelete) { await remove('budgets', confirmDelete.id); toast.success('Budget deleted'); } }} />
      <Dialog open={howOpen} onClose={() => setHowOpen(false)} title="How budgets work" size="lg">
        <div className="space-y-4 text-sm">
          <p className="text-fg-muted">A budget compares what you planned for each category with what you actually recorded. Only consumption spending counts: transfers between your accounts, investment purchases and debt principal are not expenses, but interest and fees are.</p>
          {METHODS.map((m) => <div key={m.value}><p className="font-display font-semibold">{m.title}</p><p className="text-fg-muted">{m.how}</p></div>)}
          <InlineAlert tone="info" title="If essentials exceed income">Some months the arithmetic simply does not work, especially with rent and family obligations. That is a cost-of-living gap, not a character flaw. The budget still helps: it shows the exact size of the gap so you can plan income or negotiate costs with real numbers.</InlineAlert>
        </div>
      </Dialog>
    </div>
  );
}

function InactiveList({ budgets, currency, onActivate, onDelete, onEdit }: { budgets: Budget[]; currency: string; onActivate: (b: Budget) => void; onDelete: (b: Budget) => void; onEdit?: (b: Budget) => void }) {
  return (
    <Card>
      <CardHeader title="Other budgets" subtitle="Only one budget is active at a time" />
      {budgets.length === 0 ? <EmptyState title="No other budgets" /> : (
        <ul className="divide-y divide-border">
          {budgets.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <div><p className="font-medium">{b.name}</p><p className="text-xs text-fg-muted">{methodInfo(b.method).title} · {PERIODS.find((p) => p.value === b.period)?.label} · basis <Money minor={b.incomeBasisMinor} currency={b.currency || currency} compact /></p></div>
              <div className="flex gap-1">
                {onEdit && <Button size="sm" variant="ghost" onClick={() => onEdit(b)} aria-label={`Edit ${b.name}`}><Pencil className="h-4 w-4" /></Button>}
                <Button size="sm" variant="outline" onClick={() => onActivate(b)}><CheckCircle2 className="h-4 w-4" />Activate</Button>
                <Button size="sm" variant="ghost" onClick={() => onDelete(b)} aria-label={`Delete ${b.name}`}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
