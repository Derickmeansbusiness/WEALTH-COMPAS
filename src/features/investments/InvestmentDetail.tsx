import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ArrowLeft, Plus, Minus, Coins, LineChart, Paperclip, Trash2, Pencil, Archive, ArchiveRestore, Info, BookOpen, Download } from 'lucide-react';
import { Badge, Button, Card, CardHeader, ConfirmDialog, Dialog, EmptyState, Money, PageHeader, Skeleton, Stat, Tabs } from '@/components/ui';
import { MultiLine, CHART } from '@/components/charts';
import { useFinance } from '@/features/finance/useFinance';
import { db } from '@/db/schema';
import { deleteTransaction, remove, saveInvestment } from '@/db/repo';
import { computePosition } from '@/domain/investments';
import type { Attachment, InvestmentValuation, Transaction } from '@/db/types';
import { formatDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { newId } from '@/lib/id';
import { toast } from '@/store/toast';
import { cn } from '@/lib/cn';
import { CATEGORY_COLORS, CATEGORY_LABELS, RISK_LABELS } from './content';
import { pct } from './helpers';
import { InvestmentForm } from './InvestmentForm';
import { TradeDialog, ValuationDialog, type TradeKind } from './TradeDialogs';

type Tab = 'activity' | 'valuations' | 'journal';

export default function InvestmentDetail() {
  const { id } = useParams();
  const f = useFinance();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const entry = f.positions.find((p) => p.investment.id === id) ?? (() => { const inv = f.investments.find((i) => i.id === id); return inv ? { investment: inv, position: null } : undefined; })();
  const [tab, setTab] = useState<Tab>('activity');
  const [trade, setTrade] = useState<{ kind: TradeKind; tx?: Transaction } | null>(null);
  const [valuation, setValuation] = useState<{ initial?: InvestmentValuation } | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteTx, setDeleteTx] = useState<Transaction | null>(null);
  const [deleteVal, setDeleteVal] = useState<InvestmentValuation | null>(null);
  useEffect(() => { if (params.get('buy') === '1') { setTrade({ kind: 'buy' }); params.delete('buy'); setParams(params, { replace: true }); } }, [params, setParams]);

  const txs = useMemo(() => f.transactions.filter((t) => t.investmentId === id).sort((a, b) => b.date.localeCompare(a.date)), [f.transactions, id]);
  const vals = useMemo(() => f.valuations.filter((v) => v.investmentId === id).sort((a, b) => b.date.localeCompare(a.date)), [f.valuations, id]);

  if (f.loading) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-9 w-64" /><div className="grid gap-3 sm:grid-cols-4"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div><Skeleton className="h-64" /></div>;
  if (!entry) return <EmptyState title="Investment not found" body="It may have been deleted." action={<Link to="/investments"><Button variant="outline"><ArrowLeft className="h-4 w-4" />Back to investments</Button></Link>} />;

  const { investment: inv } = entry;
  const pos = entry.position ?? computePosition(inv, f.transactions, f.valuations);
  const cur = inv.currency;
  const avgCost = pos.quantity > 0 ? pos.costBasisMinor / pos.quantity : null;
  const chartData = buildValueSeries(vals, txs);

  const deleteInvestment = async () => {
    await db.transaction('rw', [db.investments, db.transactions, db.investmentValuations, db.goalContributions, db.attachments, db.syncQueue, db.syncMeta], async () => {
      for (const t of txs) await deleteTransaction(t.id);
      for (const v of vals) await remove('investmentValuations', v.id);
      if (inv.attachmentIds.length) await db.attachments.bulkDelete(inv.attachmentIds);
      await remove('investments', inv.id);
    });
    toast.success('Investment deleted', inv.name);
    navigate('/investments');
  };

  return (
    <div className="space-y-5">
      <Link to="/investments" className="inline-flex items-center gap-1 text-sm font-medium text-fg-muted hover:text-fg"><ArrowLeft className="h-4 w-4" />Investments</Link>
      <PageHeader
        eyebrow={<span className="inline-flex items-center gap-2"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: CATEGORY_COLORS[inv.category] }} />{CATEGORY_LABELS[inv.category]}{inv.archived && <Badge tone="neutral">Archived</Badge>}</span>}
        title={inv.name}
        subtitle={<>Bought {formatDate(inv.purchaseDate, f.locale)}{inv.maturityDate ? ` · matures ${formatDate(inv.maturityDate, f.locale)}` : ''}{inv.journal.riskLevel ? ` · ${RISK_LABELS[inv.journal.riskLevel]} risk` : ''}{inv.expectedAnnualReturn != null ? ` · you assume ${inv.expectedAnnualReturn}% a year` : ''}</>}
        actions={<>
          <Button variant="outline" size="sm" onClick={() => setTrade({ kind: 'buy' })}><Plus className="h-4 w-4" />Buy</Button>
          <Button variant="outline" size="sm" onClick={() => setTrade({ kind: 'sell' })} disabled={pos.quantity <= 0}><Minus className="h-4 w-4" />Sell</Button>
          <Button variant="outline" size="sm" onClick={() => setTrade({ kind: 'income' })}><Coins className="h-4 w-4" />Income</Button>
          <Button size="sm" onClick={() => setValuation({})}><LineChart className="h-4 w-4" />Add valuation</Button>
        </>}
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Position summary">
        <Stat label="Current value" value={<Money minor={pos.currentValueMinor} currency={cur} animate />} sub={pos.valuationSource === 'manual' ? `Manual valuation · ${formatDate(pos.valuationDate!, f.locale)}` : 'At cost — no valuation yet'} />
        <Stat label="Cost basis (held)" value={<Money minor={pos.costBasisMinor} currency={cur} />} sub={pos.quantity > 0 ? `${trimQty(pos.quantity)} units${avgCost != null ? ` · avg ${formatMoney(Math.round(avgCost), cur, { locale: f.locale })}` : ''}` : 'Nothing held'} />
        <Stat label="Unrealized gain / loss" value={<Money minor={pos.unrealizedGainMinor} currency={cur} showSign />} tone={pos.unrealizedGainMinor > 0 ? 'up' : pos.unrealizedGainMinor < 0 ? 'down' : 'neutral'} sub={pct(pos.costBasisMinor > 0 ? pos.unrealizedGainMinor / pos.costBasisMinor : null)} />
        <Stat label="Total return" value={<Money minor={pos.totalReturnMinor} currency={cur} showSign />} tone={pos.totalReturnMinor > 0 ? 'up' : pos.totalReturnMinor < 0 ? 'down' : 'neutral'} sub={`${pct(pos.simpleReturn)} simple · ${pos.annualizedReturn != null ? `${pct(pos.annualizedReturn)} a year` : 'annualized n/a'}`} />
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Value over time" subtitle="Manual valuations against cost basis" />
          {chartData.length >= 2 ? <MultiLine data={chartData as unknown as Record<string, unknown>[]} xKey="label" currency={cur} lines={[{ key: 'cost', name: 'Cost basis', color: CHART.muted, dashed: true }, { key: 'value', name: 'Value', color: CHART.income }]} /> : <p className="text-sm text-fg-muted">Add at least two valuations (or a purchase and a valuation) to see the line.</p>}
        </Card>
        <Card>
          <CardHeader title="Breakdown" />
          <dl className="space-y-2 text-sm">
            <Row k="Contributed (all buys + fees)" v={<Money minor={pos.contributedMinor} currency={cur} />} />
            <Row k="Sale proceeds (net)" v={<Money minor={pos.proceedsMinor} currency={cur} />} />
            <Row k="Realized gain / loss" v={<Money minor={pos.realizedGainMinor} currency={cur} showSign tone="auto" />} />
            <Row k="Dividends / interest" v={<Money minor={pos.incomeMinor} currency={cur} />} />
            <Row k="Fees paid" v={<Money minor={pos.feesMinor} currency={cur} />} />
            <Row k="Return on contributed capital" v={<span className="tnum">{pct(pos.simpleReturn)}</span>} />
            <Row k="Money-weighted return (XIRR)" v={<span className="tnum">{pos.annualizedReturn != null ? `${pct(pos.annualizedReturn)} / yr` : '—'}</span>} />
          </dl>
          <p className="mt-3 flex items-start gap-1.5 text-xs text-fg-muted"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />{pos.annualizedReturn != null ? 'XIRR weights each contribution by how long it was invested. With few valuations it reflects your latest estimate more than market reality; it is not a forecast.' : 'An annualized return needs at least 30 days between the first purchase and the latest valuation, plus a value above zero.'}</p>
        </Card>
      </div>

      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'activity', label: 'Activity', count: txs.length }, { value: 'valuations', label: 'Valuations', count: vals.length }, { value: 'journal', label: 'Journal & documents' }]} />

      {tab === 'activity' && (
        <Card>
          <CardHeader title="Purchases, sales and income" subtitle="Average-cost method for realized gains" />
          {txs.length === 0 ? <EmptyState title="No activity yet" body="Record the purchase to give this holding a cost basis." action={<Button size="sm" onClick={() => setTrade({ kind: 'buy' })}><Plus className="h-4 w-4" />Record purchase</Button>} /> : (
            <ul className="divide-y divide-border">
              {txs.map((t) => {
                const kind: TradeKind = t.type === 'investment_buy' ? 'buy' : t.type === 'investment_sell' ? 'sell' : 'income';
                const acc = f.accounts.find((a) => a.id === t.accountId);
                return (
                  <li key={t.id} className="flex items-center gap-3 py-2.5">
                    <Badge tone={kind === 'buy' ? 'info' : kind === 'sell' ? 'warning' : 'success'} className="w-16 justify-center">{kind}</Badge>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{formatDate(t.date, f.locale)}{t.quantity ? ` · ${trimQty(t.quantity)} units` : ''}{(t.feeMinor ?? 0) > 0 ? ` · fee ${formatMoney(t.feeMinor!, cur, { locale: f.locale })}` : ''}</p>
                      <p className="truncate text-xs text-fg-muted">{acc ? `${kind === 'buy' ? 'Paid from' : 'Into'} ${acc.name}` : 'No cash movement recorded'}{t.description ? ` · ${t.description}` : ''}</p>
                    </div>
                    <Money minor={t.amountMinor} currency={cur} className={cn('text-sm font-semibold', kind === 'buy' ? '' : 'text-emerald')} />
                    <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Edit" onClick={() => setTrade({ kind, tx: t })}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Delete" onClick={() => setDeleteTx(t)}><Trash2 className="h-4 w-4" /></Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      {tab === 'valuations' && (
        <Card>
          <CardHeader title="Valuation history" subtitle="All valuations are manual. Source and date are kept with each one." action={<Button size="sm" onClick={() => setValuation({})}><Plus className="h-4 w-4" />Add</Button>} />
          {vals.length === 0 ? <EmptyState title="No valuations yet" body="The holding is shown at cost until you enter a value from a statement or quote." /> : (
            <ul className="divide-y divide-border">
              {vals.map((v, i) => {
                const prev = vals[i + 1];
                const delta = prev ? v.valueMinor - prev.valueMinor : null;
                return (
                  <li key={v.id} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1"><p className="text-sm font-medium">{formatDate(v.date, f.locale)}</p><p className="truncate text-xs text-fg-muted">{v.note || 'Manual valuation'}{delta != null ? ` · ${formatMoney(delta, cur, { showSign: true, locale: f.locale })} vs previous` : ''}</p></div>
                    <Money minor={v.valueMinor} currency={cur} className="text-sm font-semibold" />
                    <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Edit valuation" onClick={() => setValuation({ initial: v })}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Delete valuation" onClick={() => setDeleteVal(v)}><Trash2 className="h-4 w-4" /></Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      {tab === 'journal' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Investment journal" icon={<BookOpen className="h-4.5 w-4.5" />} action={<Button variant="outline" size="sm" onClick={() => setEditOpen(true)}><Pencil className="h-4 w-4" />Edit</Button>} />
            <dl className="space-y-3 text-sm">
              <JournalRow k="Why I invested" v={inv.journal.thesis} />
              <JournalRow k="Expected horizon" v={inv.journal.horizon} />
              <JournalRow k="Risk level" v={inv.journal.riskLevel ? RISK_LABELS[inv.journal.riskLevel] : undefined} />
              <JournalRow k="Next review" v={inv.journal.reviewDate ? formatDate(inv.journal.reviewDate, f.locale) : undefined} />
              <JournalRow k="Lessons learned" v={inv.journal.lessons} />
              <JournalRow k="Notes" v={inv.notes} />
            </dl>
          </Card>
          <Documents investmentId={inv.id} attachmentIds={inv.attachmentIds} onChange={async (ids) => { await saveInvestment({ ...inv, attachmentIds: ids }); }} />
          <Card className="lg:col-span-2">
            <CardHeader title="Manage" />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={async () => { await saveInvestment({ ...inv, archived: !inv.archived }); toast.info(inv.archived ? 'Investment restored' : 'Investment archived'); }}>{inv.archived ? <><ArchiveRestore className="h-4 w-4" />Restore</> : <><Archive className="h-4 w-4" />Archive</>}</Button>
              <Button variant="danger" onClick={() => setDeleteOpen(true)}><Trash2 className="h-4 w-4" />Delete investment</Button>
            </div>
            <p className="mt-2 text-xs text-fg-muted">Archiving hides the holding from the portfolio and net worth while keeping its history. Deleting removes its {txs.length} transaction{txs.length === 1 ? '' : 's'} and {vals.length} valuation{vals.length === 1 ? '' : 's'} permanently.</p>
          </Card>
        </div>
      )}

      {trade && <TradeDialog kind={trade.kind} open onClose={() => setTrade(null)} investment={inv} accounts={f.accounts} categories={f.categories} initial={trade.tx} heldQuantity={pos.quantity + (trade.tx?.type === 'investment_sell' ? (trade.tx.quantity ?? 0) : 0)} />}
      {valuation && <ValuationDialog open onClose={() => setValuation(null)} investment={inv} initial={valuation.initial} costBasisMinor={pos.costBasisMinor} />}
      <Dialog open={editOpen} onClose={() => setEditOpen(false)} title="Edit investment" size="lg"><InvestmentForm defaultCurrency={cur} initial={inv} onSaved={() => setEditOpen(false)} onCancel={() => setEditOpen(false)} /></Dialog>
      <ConfirmDialog open={deleteOpen} onClose={() => setDeleteOpen(false)} onConfirm={deleteInvestment} title={`Delete ${inv.name}?`} body="This removes the investment together with all of its purchases, sales, income records, valuations and documents. This cannot be undone." />
      <ConfirmDialog open={!!deleteTx} onClose={() => setDeleteTx(null)} onConfirm={async () => { if (deleteTx) { await deleteTransaction(deleteTx.id); toast.success('Record deleted'); } }} title="Delete this record?" body="The position, cost basis and any linked account balance will be recalculated." />
      <ConfirmDialog open={!!deleteVal} onClose={() => setDeleteVal(null)} onConfirm={async () => { if (deleteVal) { await remove('investmentValuations', deleteVal.id); toast.success('Valuation deleted'); } }} title="Delete this valuation?" body="The holding will use the previous valuation, or cost basis if none remains." />
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex items-center justify-between gap-3"><dt className="text-fg-muted">{k}</dt><dd className="font-medium">{v}</dd></div>;
}
function JournalRow({ k, v }: { k: string; v?: string }) {
  return <div><dt className="text-xs font-semibold uppercase tracking-wide text-fg-muted">{k}</dt><dd className={cn('mt-0.5 whitespace-pre-wrap', !v && 'text-fg-subtle')}>{v || 'Not written yet'}</dd></div>;
}
function trimQty(q: number) { return Number.isInteger(q) ? String(q) : q.toFixed(4).replace(/0+$/, '').replace(/\.$/, ''); }

/** Dated points: purchases/sales set the cost basis line; valuations set the value line. */
function buildValueSeries(vals: InvestmentValuation[], txs: Transaction[]): { label: string; cost: number; value: number }[] {
  const events = [...txs.filter((t) => t.type === 'investment_buy' || t.type === 'investment_sell').map((t) => ({ date: t.date, kind: 'tx' as const, tx: t })), ...vals.map((v) => ({ date: v.date, kind: 'val' as const, val: v }))].sort((a, b) => a.date.localeCompare(b.date));
  let qty = 0, cost = 0, value = 0;
  const out: { label: string; cost: number; value: number }[] = [];
  for (const e of events) {
    if (e.kind === 'tx') {
      const fee = e.tx.feeMinor ?? 0;
      if (e.tx.type === 'investment_buy') { qty += e.tx.quantity ?? 1; cost += e.tx.amountMinor + fee; if (value === 0 || out.length === 0) value = cost; else value += e.tx.amountMinor + fee; }
      else { const q = Math.min(e.tx.quantity ?? qty, qty); const basisSold = qty > 0 ? Math.round((cost / qty) * q) : 0; cost -= basisSold; qty -= q; value = Math.max(0, value - basisSold); if (qty <= 1e-9) { qty = 0; cost = 0; value = 0; } }
    } else value = e.val.valueMinor;
    const last = out[out.length - 1];
    if (last && last.label === e.date) { last.cost = Math.round(cost); last.value = Math.round(value); }
    else out.push({ label: e.date, cost: Math.round(cost), value: Math.round(value) });
  }
  return out;
}

function Documents({ investmentId, attachmentIds, onChange }: { investmentId: string; attachmentIds: string[]; onChange: (ids: string[]) => Promise<void> }) {
  const [items, setItems] = useState<(Attachment & { url: string })[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let urls: string[] = [];
    let cancelled = false;
    (async () => {
      const atts = (await db.attachments.bulkGet(attachmentIds)).filter((a): a is Attachment => !!a);
      if (cancelled) return;
      const withUrls = atts.map((a) => ({ ...a, url: URL.createObjectURL(a.blob) }));
      urls = withUrls.map((a) => a.url);
      setItems(withUrls);
    })();
    return () => { cancelled = true; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [attachmentIds, investmentId]);
  const addFiles = async (files: File[]) => {
    setError('');
    const ids = [...attachmentIds];
    for (const f of files) {
      if (f.size > 5 * 1024 * 1024) { setError('Files must be under 5 MB.'); continue; }
      if (!/^(image\/|application\/pdf)/.test(f.type)) { setError('Only images and PDF documents are accepted.'); continue; }
      const id = newId();
      await db.attachments.put({ id, name: f.name, mime: f.type, size: f.size, blob: f, createdAt: new Date().toISOString() });
      ids.push(id);
    }
    await onChange(ids);
  };
  const removeDoc = async (id: string) => { await db.attachments.delete(id); await onChange(attachmentIds.filter((x) => x !== id)); };
  return (
    <Card>
      <CardHeader title="Documents" icon={<Paperclip className="h-4.5 w-4.5" />} subtitle="Statements, certificates, receipts · stored on this device" />
      <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-border-strong px-3 py-2.5 text-sm text-fg-muted hover:bg-muted">
        <Plus className="h-4 w-4" />Add image or PDF (max 5 MB)
        <input type="file" accept="image/*,application/pdf" multiple className="sr-only" onChange={(e) => { void addFiles(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      </label>
      {error && <p className="mt-2 text-xs text-rose" role="alert">{error}</p>}
      {items.length > 0 && (
        <ul className="mt-3 space-y-2">
          {items.map((a) => (
            <li key={a.id} className="flex items-center gap-3 rounded-xl border border-border p-2">
              {a.mime.startsWith('image/') ? <img src={a.url} alt="" className="h-12 w-12 rounded-lg object-cover" /> : <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-muted text-xs font-semibold">PDF</span>}
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{a.name}</p><p className="text-xs text-fg-muted">{(a.size / 1024).toFixed(0)} KB · {formatDate(a.createdAt, 'en')}</p></div>
              <a href={a.url} download={a.name} target="_blank" rel="noreferrer" className="rounded-md p-2 text-fg-muted hover:bg-muted" aria-label={`Open ${a.name}`}><Download className="h-4 w-4" /></a>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Delete ${a.name}`} onClick={() => removeDoc(a.id)}><Trash2 className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
      )}
      {items.length === 0 && <p className="mt-2 text-xs text-fg-muted">No documents yet.</p>}
    </Card>
  );
}
