import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { Scale, Wallet, TrendingUp, Building2, CreditCard, Plus, Pencil, Archive, ArchiveRestore, Trash2, SlidersHorizontal, Info, Landmark, ArrowRight, Globe } from 'lucide-react';
import { Button, Card, CardHeader, Dialog, ConfirmDialog, EmptyState, InlineAlert, Money, PageHeader, Skeleton, Badge, Tabs, Input, Select, Textarea, MoneyInput, Switch } from '@/components/ui';
import { TrendArea } from '@/components/charts';
import { useFinance } from '@/features/finance/useFinance';
import { AccountForm } from '@/features/transactions/AccountForm';
import { upsert, remove, saveAsset, saveTransaction, saveRate, recordSnapshotIfDue, stamp } from '@/db/repo';
import type { Account, ManualAsset, AssetType, CurrencyRate } from '@/db/types';
import { CURRENCIES, formatMoney, currencyName } from '@/lib/money';
import { today, formatDate } from '@/lib/dates';
import { toast } from '@/store/toast';
import { cn } from '@/lib/cn';
import { percentChange } from '@/domain/ledger';

type Tab = 'overview' | 'accounts' | 'assets' | 'rates';
const ASSET_TYPES: { value: AssetType; label: string; liquid: boolean }[] = [
  { value: 'property', label: 'Property', liquid: false }, { value: 'vehicle', label: 'Vehicle', liquid: false }, { value: 'business', label: 'Business ownership', liquid: false },
  { value: 'jewellery', label: 'Jewellery & valuables', liquid: false }, { value: 'equipment', label: 'Equipment', liquid: false }, { value: 'other', label: 'Other', liquid: false },
];
const ACCOUNT_TYPE_LABEL: Record<Account['type'], string> = { bank: 'Bank', cash: 'Cash', savings: 'Savings', mobile_wallet: 'Mobile wallet', credit_card: 'Credit card', other: 'Other' };

export default function NetWorthPage() {
  const f = useFinance();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>((params.get('tab') as Tab) || 'overview');
  const reduce = useReducedMotion();
  const cur = f.currency;
  const nw = f.netWorth;

  // Record a daily snapshot whenever the computed net worth changes (history is built from real visits, never fabricated).
  const lastRecorded = useRef<number | null>(null);
  useEffect(() => {
    if (f.loading || !f.hasAnyData) return;
    if (lastRecorded.current === nw.netWorthMinor) return;
    lastRecorded.current = nw.netWorthMinor;
    void recordSnapshotIfDue({ currency: cur, cashMinor: nw.cashMinor, investmentsMinor: nw.investmentsMinor, otherAssetsMinor: nw.otherAssetsMinor, liabilitiesMinor: nw.liabilitiesMinor, netWorthMinor: nw.netWorthMinor, unconvertedCount: nw.unconverted.length });
  }, [f.loading, f.hasAnyData, nw, cur]);

  const trend = useMemo(() => {
    const byMonth = new Map<string, number>();
    for (const s of f.snapshots) if (s.currency === cur) byMonth.set(s.date.slice(0, 7), s.netWorthMinor);
    return [...byMonth].sort((a, b) => a[0].localeCompare(b[0])).map(([month, netWorthMinor]) => ({ month, netWorthMinor }));
  }, [f.snapshots, cur]);
  const change = percentChange(nw.netWorthMinor, f.netWorthPrev.netWorthMinor);
  const fade = (i: number) => ({ initial: reduce ? false : { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.04 * i, duration: 0.4, ease: [0.16, 1, 0.3, 1] as const } });

  if (f.loading) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-8 w-56" /><Skeleton className="h-44 rounded-3xl" /><div className="grid gap-3 sm:grid-cols-4"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div></div>;

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Know your money" title="Assets & Liabilities" subtitle="Your personal balance sheet. Net worth = total assets − total liabilities." />

      <motion.section {...fade(0)} className="hero-gradient relative overflow-hidden rounded-3xl p-5 text-white shadow-float sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-emerald/30 blur-3xl" />
        <div className="relative">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">Net worth</p>
          <p className="font-display mt-1 text-4xl font-bold tracking-tight sm:text-5xl"><Money minor={nw.netWorthMinor} currency={cur} animate /></p>
          <p className="mt-1 text-sm text-white/70">
            {formatMoney(nw.totalAssetsMinor, cur, { locale: f.locale })} assets − {formatMoney(nw.liabilitiesMinor, cur, { locale: f.locale })} liabilities
            {change != null && <span className={cn('ml-2 font-medium', change >= 0 ? 'text-emerald-100' : 'text-[#fdba9b]')}>{change >= 0 ? '▲' : '▼'} {Math.abs(change).toFixed(1)}% vs last month</span>}
            {change == null && f.netWorthPrev.netWorthMinor === 0 && <span className="ml-2 text-white/50">· no comparison yet</span>}
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <HeroStat icon={Wallet} label="Cash & accounts" value={<Money minor={nw.accountsMinor} currency={cur} compact />} />
            <HeroStat icon={TrendingUp} label="Investments" value={<Money minor={nw.investmentsMinor} currency={cur} compact />} />
            <HeroStat icon={Building2} label="Other assets" value={<Money minor={nw.otherAssetsMinor} currency={cur} compact />} />
            <HeroStat icon={CreditCard} label="Liabilities" value={<Money minor={nw.liabilitiesMinor} currency={cur} compact />} tone="down" />
          </div>
        </div>
      </motion.section>

      <Tabs value={tab} onChange={(v) => { setTab(v); setParams(v === 'overview' ? {} : { tab: v }, { replace: true }); }} tabs={[{ value: 'overview', label: 'Overview' }, { value: 'accounts', label: 'Accounts', count: f.accounts.filter((a) => !a.archived).length }, { value: 'assets', label: 'Other assets', count: f.assets.length }, { value: 'rates', label: 'Exchange rates', count: f.rates.length }]} />

      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <motion.div {...fade(1)} className="lg:col-span-2 space-y-4">
            <Card>
              <CardHeader title="Net worth over time" subtitle="Built from snapshots taken when you open this page" icon={<Scale className="h-4.5 w-4.5" />} />
              {trend.length >= 2 ? <TrendArea data={trend} dataKey="netWorthMinor" currency={cur} name="Net worth" color="#087f63" /> : (
                <div className="flex items-start gap-3 rounded-2xl bg-muted p-4 text-sm"><Info className="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" /><p className="text-fg-muted">{trend.length === 1 ? 'First snapshot recorded today. ' : ''}The trend chart grows as you use the app: a new point is stored each day your net worth changes. Nothing is estimated backwards.</p></div>
              )}
            </Card>
            <Card>
              <CardHeader title="Liquid vs illiquid" subtitle="What you could actually spend this week versus what you own on paper" />
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-border p-4"><p className="text-xs font-medium uppercase tracking-wide text-fg-muted">Liquid assets</p><p className="font-display text-xl font-bold tnum"><Money minor={nw.liquidAssetsMinor} currency={cur} /></p><p className="mt-1 text-xs text-fg-muted">Cash, bank balances and assets marked liquid.</p></div>
                <div className="rounded-2xl border border-border p-4"><p className="text-xs font-medium uppercase tracking-wide text-fg-muted">Illiquid assets</p><p className="font-display text-xl font-bold tnum"><Money minor={nw.illiquidAssetsMinor} currency={cur} /></p><p className="mt-1 text-xs text-fg-muted">Investments, property, vehicles and similar. These are estimates, not available cash.</p></div>
              </div>
              {nw.investmentsAtCostBasisCount > 0 && <p className="mt-3 text-xs text-fg-muted">{nw.investmentsAtCostBasisCount} investment{nw.investmentsAtCostBasisCount > 1 ? 's are' : ' is'} counted at cost because no valuation has been recorded yet. <Link to="/investments" className="font-medium text-emerald">Add a valuation</Link>.</p>}
            </Card>
            {nw.unconverted.length > 0 && (
              <InlineAlert tone="warning" title="Some amounts are not included" action={<Button size="sm" variant="outline" onClick={() => setTab('rates')}><Globe className="h-4 w-4" />Add exchange rate</Button>}>
                No exchange rate to {cur} is stored for: {nw.unconverted.map((u) => `${formatMoney(u.minor, u.currency)} (${u.kind})`).join(', ')}. Wealth Compass never guesses a rate; add one to include these.
              </InlineAlert>
            )}
          </motion.div>
          <motion.div {...fade(2)} className="space-y-4">
            <Card>
              <CardHeader title="Liabilities" icon={<CreditCard className="h-4.5 w-4.5" />} action={<Link to="/debts" className="text-xs font-medium text-emerald">Debt Manager</Link>} />
              {f.debtStates.length ? (
                <ul className="space-y-2">{f.debtStates.map((d) => <li key={d.liability.id} className="flex items-center justify-between text-sm"><span className="truncate">{d.liability.name}</span><Money minor={d.balanceMinor} currency={d.liability.currency} className="font-medium" /></li>)}</ul>
              ) : <p className="text-sm text-fg-muted">No debts recorded.</p>}
              {nw.creditBalancesMinor > 0 && <p className="mt-2 text-xs text-fg-muted">Includes <Money minor={nw.creditBalancesMinor} currency={cur} /> of negative account balances (e.g. credit cards).</p>}
              <Link to="/debts" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-emerald">Plan repayment<ArrowRight className="h-4 w-4" /></Link>
            </Card>
            <Card>
              <CardHeader title="Investments" icon={<TrendingUp className="h-4.5 w-4.5" />} action={<Link to="/investments" className="text-xs font-medium text-emerald">Open</Link>} />
              {f.positions.length ? <ul className="space-y-2">{f.positions.slice(0, 4).map((p) => <li key={p.investment.id} className="flex items-center justify-between text-sm"><span className="truncate">{p.investment.name}</span><Money minor={p.position.currentValueMinor} currency={p.investment.currency} className="font-medium" /></li>)}</ul> : <p className="text-sm text-fg-muted">Investments are tracked in their own module and counted here once.</p>}
            </Card>
            <Card>
              <CardHeader title="How double counting is avoided" icon={<Info className="h-4.5 w-4.5" />} />
              <ul className="list-disc space-y-1 pl-4 text-xs text-fg-muted">
                <li>Account balances come from your ledger. Savings goals are earmarks inside those accounts, not extra assets.</li>
                <li>Investments are valued once, in the Investments module. Do not re-enter them as "other assets".</li>
                <li>Debt principal you repay lowers the liability; interest is recorded as spending.</li>
              </ul>
            </Card>
          </motion.div>
        </div>
      )}
      {tab === 'accounts' && <AccountsSection f={f} />}
      {tab === 'assets' && <AssetsSection f={f} />}
      {tab === 'rates' && <RatesSection f={f} />}
    </div>
  );
}

function HeroStat({ icon: I, label, value, tone }: { icon: typeof Wallet; label: string; value: React.ReactNode; tone?: 'down' }) {
  return <div className="rounded-2xl border border-white/10 bg-white/5 p-3"><p className="flex items-center gap-1.5 truncate text-[11px] font-medium text-white/60"><I className="h-3.5 w-3.5" />{label}</p><p className={cn('font-display text-lg font-bold tnum', tone === 'down' && 'text-[#fdba9b]')}>{value}</p></div>;
}

type F = ReturnType<typeof useFinance>;

function AccountsSection({ f }: { f: F }) {
  const [editing, setEditing] = useState<Account | null>(null);
  const [adding, setAdding] = useState(false);
  const [adjusting, setAdjusting] = useState<Account | null>(null);
  const [deleting, setDeleting] = useState<Account | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const refCount = (id: string) => f.transactions.filter((t) => t.accountId === id || t.toAccountId === id).length;
  const list = f.accounts.filter((a) => showArchived || !a.archived);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-fg-muted">Balances are calculated from your opening balance plus every transaction. Nothing is typed in by hand after that.</p>
        <div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setShowArchived(!showArchived)}>{showArchived ? 'Hide archived' : 'Show archived'}</Button><Button size="sm" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add account</Button></div>
      </div>
      {list.length === 0 ? <EmptyState icon={<Landmark className="h-6 w-6" />} title="No accounts yet" body="Add your bank account, cash wallet or mobile wallet to start tracking balances." action={<Button onClick={() => setAdding(true)}>Add account</Button>} /> : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map((a) => {
            const bal = f.balances.get(a.id) ?? a.openingBalanceMinor;
            return (
              <li key={a.id} className={cn('card p-4', a.archived && 'opacity-60')}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-display font-semibold">{a.name}</p>
                    <p className="mt-0.5 flex flex-wrap gap-1.5 text-xs text-fg-muted"><Badge>{ACCOUNT_TYPE_LABEL[a.type]}</Badge><Badge>{a.currency}</Badge>{!a.includeInNetWorth && <Badge tone="warning">Excluded from net worth</Badge>}{a.archived && <Badge tone="neutral">Archived</Badge>}{!a.isLiquid && <Badge tone="info">Not liquid</Badge>}</p>
                  </div>
                  <p className={cn('font-display text-lg font-bold tnum', bal < 0 && 'text-rose')}><Money minor={bal} currency={a.currency} /></p>
                </div>
                <p className="mt-2 text-xs text-fg-muted">Opened {formatDate(a.openingDate, f.locale)} with {formatMoney(a.openingBalanceMinor, a.currency)} · {refCount(a.id)} transactions</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Button variant="outline" size="sm" onClick={() => setEditing(a)}><Pencil className="h-3.5 w-3.5" />Edit</Button>
                  <Button variant="outline" size="sm" onClick={() => setAdjusting(a)}><SlidersHorizontal className="h-3.5 w-3.5" />Adjust balance</Button>
                  <Button variant="ghost" size="sm" onClick={async () => { await upsert('accounts', { ...a, archived: !a.archived }); toast.success(a.archived ? 'Account restored' : 'Account archived'); }}>{a.archived ? <><ArchiveRestore className="h-3.5 w-3.5" />Restore</> : <><Archive className="h-3.5 w-3.5" />Archive</>}</Button>
                  <Button variant="ghost" size="sm" className="text-rose" onClick={() => setDeleting(a)}><Trash2 className="h-3.5 w-3.5" />Delete</Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Dialog open={adding} onClose={() => setAdding(false)} title="Add account"><AccountForm defaultCurrency={f.currency} onSaved={() => setAdding(false)} onCancel={() => setAdding(false)} /></Dialog>
      <Dialog open={!!editing} onClose={() => setEditing(null)} title="Edit account">{editing && <AccountForm defaultCurrency={f.currency} initial={editing} onSaved={() => setEditing(null)} onCancel={() => setEditing(null)} />}</Dialog>
      {adjusting && <AdjustBalanceDialog account={adjusting} current={f.balances.get(adjusting.id) ?? adjusting.openingBalanceMinor} onClose={() => setAdjusting(null)} />}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title={deleting ? `Delete ${deleting.name}?` : ''} confirmLabel={deleting && refCount(deleting.id) > 0 ? 'Archive instead' : 'Delete'} danger={!!deleting && refCount(deleting.id) === 0}
        body={deleting && refCount(deleting.id) > 0 ? `${refCount(deleting.id)} transactions reference this account, so it cannot be deleted without breaking your history. Archiving hides it while keeping records intact.` : 'This account has no transactions and will be removed.'}
        onConfirm={async () => { if (!deleting) return; if (refCount(deleting.id) > 0) { await upsert('accounts', { ...deleting, archived: true }); toast.success('Account archived'); } else { await remove('accounts', deleting.id); toast.success('Account deleted'); } }} />
    </div>
  );
}

function AdjustBalanceDialog({ account, current, onClose }: { account: Account; current: number; onClose: () => void }) {
  const [target, setTarget] = useState<number | null>(current);
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const delta = (target ?? current) - current;
  return (
    <Dialog open onClose={onClose} title="Adjust balance" description={`${account.name} currently shows ${formatMoney(current, account.currency)}.`} size="sm" sheetOnMobile={false}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={delta === 0 || target == null} loading={busy} onClick={async () => { setBusy(true); try { await saveTransaction({ type: 'adjustment', amountMinor: delta, currency: account.currency, accountId: account.id, date, description: 'Balance correction', categoryId: null }); toast.success('Balance corrected', `${delta > 0 ? '+' : ''}${formatMoney(delta, account.currency)}`); onClose(); } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not save'); } finally { setBusy(false); } }}>Record correction</Button></>}>
      <div className="space-y-3">
        <MoneyInput label="Actual balance today" currency={account.currency} value={target} onChange={setTarget} allowNegative autoFocus />
        <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <p className="text-xs text-fg-muted">A correction of <strong className="tnum">{delta > 0 ? '+' : ''}{formatMoney(delta, account.currency)}</strong> will be recorded as an adjustment, not as income or spending. Use this when you find a forgotten transaction you cannot reconstruct.</p>
      </div>
    </Dialog>
  );
}

function AssetsSection({ f }: { f: F }) {
  const [editing, setEditing] = useState<ManualAsset | null | 'new'>(null);
  const [updating, setUpdating] = useState<ManualAsset | null>(null);
  const [deleting, setDeleting] = useState<ManualAsset | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-fg-muted">Property, vehicles, business ownership and other valuables. Do not add cash accounts or investments here; they are counted elsewhere.</p>
        <Button size="sm" onClick={() => setEditing('new')}><Plus className="h-4 w-4" />Add asset</Button>
      </div>
      {f.assets.length === 0 ? <EmptyState icon={<Building2 className="h-6 w-6" />} title="No other assets" body="Add things you own that are not cash or investments, e.g. a car, land, or a share of a family business." action={<Button onClick={() => setEditing('new')}>Add asset</Button>} /> : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {f.assets.map((a) => (
            <li key={a.id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><p className="truncate font-display font-semibold">{a.name}</p><p className="mt-0.5 flex flex-wrap gap-1.5"><Badge>{ASSET_TYPES.find((t) => t.value === a.type)?.label ?? a.type}</Badge><Badge tone={a.isLiquid ? 'success' : 'info'}>{a.isLiquid ? 'Liquid' : 'Illiquid'}</Badge></p></div>
                <div className="text-right"><p className="font-display text-lg font-bold tnum"><Money minor={a.valueMinor} currency={a.currency} /></p><p className="text-[11px] text-fg-muted">valued {formatDate(a.valuationDate, f.locale)}</p></div>
              </div>
              {a.history.length >= 2 && <div className="mt-2 -mx-2"><TrendArea data={a.history.map((h) => ({ month: h.date, valueMinor: h.valueMinor }))} dataKey="valueMinor" currency={a.currency} height={80} name="Value" /></div>}
              {a.notes && <p className="mt-2 text-xs text-fg-muted">{a.notes}</p>}
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Button variant="outline" size="sm" onClick={() => setUpdating(a)}><TrendingUp className="h-3.5 w-3.5" />Update value</Button>
                <Button variant="outline" size="sm" onClick={() => setEditing(a)}><Pencil className="h-3.5 w-3.5" />Edit</Button>
                <Button variant="ghost" size="sm" className="text-rose" onClick={() => setDeleting(a)}><Trash2 className="h-3.5 w-3.5" />Delete</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && <AssetDialog initial={editing === 'new' ? undefined : editing} defaultCurrency={f.currency} onClose={() => setEditing(null)} />}
      {updating && <UpdateValueDialog asset={updating} onClose={() => setUpdating(null)} locale={f.locale} />}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title={deleting ? `Delete ${deleting.name}?` : ''} onConfirm={async () => { if (deleting) { await remove('assets', deleting.id); toast.success('Asset removed'); } }} />
    </div>
  );
}

function AssetDialog({ initial, defaultCurrency, onClose }: { initial?: ManualAsset; defaultCurrency: string; onClose: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [type, setType] = useState<AssetType>(initial?.type ?? 'property');
  const [currency, setCurrency] = useState(initial?.currency ?? defaultCurrency);
  const [value, setValue] = useState<number | null>(initial?.valueMinor ?? null);
  const [liquid, setLiquid] = useState(initial?.isLiquid ?? false);
  const [date, setDate] = useState(initial?.valuationDate ?? today());
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!name.trim()) { setErr('Give the asset a name.'); return; }
    if (value == null || value < 0) { setErr('Enter a value of zero or more.'); return; }
    setBusy(true);
    try {
      if (initial) {
        const history = initial.valueMinor === value && initial.valuationDate === date ? initial.history : [...initial.history.filter((h) => h.date !== date), { date, valueMinor: value }].sort((a, b) => a.date.localeCompare(b.date));
        await saveAsset({ ...initial, name: name.trim(), type, currency, valueMinor: value, isLiquid: liquid, valuationDate: date, notes: notes || undefined, history });
      } else {
        await saveAsset(stamp({ name: name.trim(), type, currency, valueMinor: value, isLiquid: liquid, valuationDate: date, notes: notes || undefined, history: [{ date, valueMinor: value }] }) as ManualAsset);
      }
      toast.success(initial ? 'Asset updated' : 'Asset added'); onClose();
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not save'); } finally { setBusy(false); }
  };
  return (
    <Dialog open onClose={onClose} title={initial ? 'Edit asset' : 'Add asset'} footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>{initial ? 'Save' : 'Add asset'}</Button></>}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Input label="Name" placeholder="e.g. Family land in Kumasi, Toyota Corolla" value={name} onChange={(e) => setName(e.target.value)} error={err} autoFocus />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Type" value={type} onChange={(e) => setType(e.target.value as AssetType)}>{ASSET_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</Select>
          <Select label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}</Select>
        </div>
        <MoneyInput label="Estimated value" currency={currency} value={value} onChange={setValue} help="Use a realistic resale value, not the price you paid." />
        <Input label="Valuation date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <Switch checked={liquid} onChange={setLiquid} label="Can be turned into cash within days" description="Most property and vehicles are not liquid." />
        <Textarea label="Notes" hint="optional" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </form>
    </Dialog>
  );
}

function UpdateValueDialog({ asset, onClose, locale }: { asset: ManualAsset; onClose: () => void; locale: string }) {
  const [value, setValue] = useState<number | null>(asset.valueMinor);
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open onClose={onClose} title={`Update value: ${asset.name}`} size="sm" sheetOnMobile={false} footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={value == null} onClick={async () => { setBusy(true); const history = [...asset.history.filter((h) => h.date !== date), { date, valueMinor: value! }].sort((a, b) => a.date.localeCompare(b.date)); const latest = history[history.length - 1]!; await saveAsset({ ...asset, history, valueMinor: latest.valueMinor, valuationDate: latest.date }); setBusy(false); toast.success('Value updated'); onClose(); }}>Save</Button></>}>
      <div className="space-y-3">
        <MoneyInput label="New estimated value" currency={asset.currency} value={value} onChange={setValue} autoFocus />
        <Input label="As of" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <div><p className="mb-1 text-xs font-medium text-fg-muted">History</p><ul className="max-h-32 space-y-1 overflow-y-auto text-xs">{[...asset.history].reverse().map((h) => <li key={h.date} className="flex justify-between"><span>{formatDate(h.date, locale)}</span><Money minor={h.valueMinor} currency={asset.currency} /></li>)}</ul></div>
      </div>
    </Dialog>
  );
}

function RatesSection({ f }: { f: F }) {
  const [editing, setEditing] = useState<CurrencyRate | null | 'new'>(null);
  const [deleting, setDeleting] = useState<CurrencyRate | null>(null);
  const sorted = [...f.rates].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className="space-y-4">
      <InlineAlert tone="info" title="Manual rates only">Wealth Compass does not fetch exchange rates. Enter the rate from your bank or transfer receipt; the most recent rate on or before a transaction date is used for reports in {f.currency}. Original amounts are always kept.</InlineAlert>
      <div className="flex justify-end"><Button size="sm" onClick={() => setEditing('new')}><Plus className="h-4 w-4" />Add rate</Button></div>
      {sorted.length === 0 ? <EmptyState icon={<Globe className="h-6 w-6" />} title="No exchange rates stored" body={`Add a rate such as 1 USD = 3.6725 ${f.currency} to consolidate foreign-currency accounts and investments.`} action={<Button onClick={() => setEditing('new')}>Add rate</Button>} /> : (
        <ul className="card divide-y divide-border p-0">
          {sorted.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div><p className="text-sm font-medium tnum">1 {r.base} = {r.rate} {r.quote}</p><p className="text-xs text-fg-muted">{currencyName(r.base)} → {currencyName(r.quote)} · {formatDate(r.date, f.locale)} · manual</p></div>
              <div className="flex gap-1"><Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Edit rate" onClick={() => setEditing(r)}><Pencil className="h-4 w-4" /></Button><Button variant="ghost" size="icon" className="h-9 w-9 text-rose" aria-label="Delete rate" onClick={() => setDeleting(r)}><Trash2 className="h-4 w-4" /></Button></div>
            </li>
          ))}
        </ul>
      )}
      {editing && <RateDialog initial={editing === 'new' ? undefined : editing} reporting={f.currency} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete this rate?" body="Amounts that relied on it will show as unconverted until another rate is stored." onConfirm={async () => { if (deleting) await remove('currencyRates', deleting.id); }} />
    </div>
  );
}

function RateDialog({ initial, reporting, onClose }: { initial?: CurrencyRate; reporting: string; onClose: () => void }) {
  const [base, setBase] = useState(initial?.base ?? 'USD');
  const [quote, setQuote] = useState(initial?.quote ?? reporting);
  const [rate, setRate] = useState(initial ? String(initial.rate) : '');
  const [date, setDate] = useState(initial?.date ?? today());
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const r = Number(rate.replace(',', '.'));
    if (!Number.isFinite(r) || r <= 0) { setErr('Enter a rate greater than zero.'); return; }
    if (base === quote) { setErr('Choose two different currencies.'); return; }
    setBusy(true);
    try { await saveRate(initial ? { ...initial, base, quote, rate: r, date } : (stamp({ base, quote, rate: r, date, source: 'manual' as const }) as CurrencyRate)); toast.success('Rate saved'); onClose(); } catch (e) { setErr(e instanceof Error ? e.message : 'Could not save'); } finally { setBusy(false); }
  };
  return (
    <Dialog open onClose={onClose} title={initial ? 'Edit rate' : 'Add exchange rate'} size="sm" sheetOnMobile={false} footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>Save</Button></>}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="grid grid-cols-2 gap-3">
          <Select label="1 unit of" value={base} onChange={(e) => setBase(e.target.value)}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}</Select>
          <Select label="equals (in)" value={quote} onChange={(e) => setQuote(e.target.value)}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}</Select>
        </div>
        <Input label={`Rate (1 ${base} = ? ${quote})`} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} error={err} placeholder="e.g. 3.6725" autoFocus />
        <Input label="Rate date" type="date" value={date} onChange={(e) => setDate(e.target.value)} help="Historical rates are kept; a newer rate never overwrites an older one." />
      </form>
    </Dialog>
  );
}


