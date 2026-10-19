import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { Plus, TrendingUp, CalendarClock, BookOpen, Info, ChevronRight, AlertCircle } from 'lucide-react';
import { Badge, Button, Card, CardHeader, Dialog, EmptyState, InlineAlert, Money, PageHeader, Skeleton, Stat } from '@/components/ui';
import { CategoryDonut, MultiLine, CHART } from '@/components/charts';
import { useFinance } from '@/features/finance/useFinance';
import { convertWithRates } from '@/domain/fx';
import { daysBetween, formatDate, fromISODate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/cn';
import { CATEGORY_COLORS, CATEGORY_LABELS, EXPLAINERS } from './content';
import { growthSeries, pct } from './helpers';
import { InvestmentForm } from './InvestmentForm';
import type { Investment } from '@/db/types';

export default function InvestmentsPage() {
  const f = useFinance();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [createOpen, setCreateOpen] = useState(params.get('new') === '1');
  const [openingFor, setOpeningFor] = useState<Investment | null>(null);
  const [showLearn, setShowLearn] = useState(false);
  useEffect(() => { if (params.get('new') === '1') { setCreateOpen(true); params.delete('new'); setParams(params, { replace: true }); } }, [params, setParams]);

  const cur = f.currency;
  const summary = useMemo(() => {
    let contributed = 0, cost = 0, unrealized = 0, realized = 0, income = 0;
    const unconverted = new Set<string>();
    const byCat = new Map<string, number>();
    for (const { investment, position } of f.positions) {
      const conv = (m: number) => convertWithRates(m, investment.currency, cur, f.rates);
      const c = conv(position.contributedMinor), cb = conv(position.costBasisMinor), u = conv(position.unrealizedGainMinor), r = conv(position.realizedGainMinor), i = conv(position.incomeMinor), v = conv(position.currentValueMinor);
      if (!c.converted) { unconverted.add(investment.currency); continue; }
      contributed += c.minor; cost += cb.minor; unrealized += u.minor; realized += r.minor; income += i.minor;
      byCat.set(investment.category, (byCat.get(investment.category) ?? 0) + v.minor);
    }
    const totalReturn = unrealized + realized + income;
    return { contributed, cost, unrealized, realized, income, totalReturn, simpleReturn: contributed > 0 ? totalReturn / contributed : null, unconverted: [...unconverted], byCat };
  }, [f.positions, f.rates, cur]);
  const growth = useMemo(() => growthSeries(f.investments, f.transactions, f.valuations, cur, f.rates, 12), [f.investments, f.transactions, f.valuations, cur, f.rates]);
  const maturing = useMemo(() => f.positions.filter((p) => p.investment.maturityDate).sort((a, b) => a.investment.maturityDate!.localeCompare(b.investment.maturityDate!)), [f.positions]);
  const donut = [...summary.byCat].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([c, v]) => ({ name: CATEGORY_LABELS[c as keyof typeof CATEGORY_LABELS], value: v, color: CATEGORY_COLORS[c as keyof typeof CATEGORY_COLORS] }));
  const donutTotal = donut.reduce((a, d) => a + d.value, 0);
  const item = (i: number) => ({ initial: reduce ? false : { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.04 * i, duration: 0.35 } });

  if (f.loading) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-9 w-56" /><div className="grid gap-3 sm:grid-cols-3"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div><Skeleton className="h-64" /></div>;

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Grow your money" title="Investments" subtitle="A record of what you own, with manual valuations. This is a tracker, not a brokerage." actions={<><Button variant="outline" onClick={() => setShowLearn(true)}><BookOpen className="h-4 w-4" />Learn</Button><Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" />Add investment</Button></>} />

      {f.positions.length === 0 ? (
        <EmptyState icon={<TrendingUp className="h-6 w-6" />} title="No investments recorded yet" body="Add what you already own — a fund, gold, a fixed deposit, a share of a business — then record purchases, income and manual valuations." action={<Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" />Add your first investment</Button>} />
      ) : (
        <>
          <motion.section {...item(0)} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Portfolio value" value={<Money minor={f.portfolio.totalMinor} currency={cur} animate />} sub={summary.unconverted.length ? `+ ${summary.unconverted.join(', ')} holdings without an exchange rate` : `${f.positions.length} holding${f.positions.length === 1 ? '' : 's'}`} />
            <Stat label="Total contributed" value={<Money minor={summary.contributed} currency={cur} />} sub="All purchases incl. fees" />
            <Stat label="Unrealized gain / loss" value={<Money minor={summary.unrealized} currency={cur} showSign />} tone={summary.unrealized > 0 ? 'up' : summary.unrealized < 0 ? 'down' : 'neutral'} sub="Value minus cost of what you still hold" />
            <Stat label="Total return" value={<Money minor={summary.totalReturn} currency={cur} showSign />} tone={summary.totalReturn > 0 ? 'up' : summary.totalReturn < 0 ? 'down' : 'neutral'} sub={`Realized ${formatMoney(summary.realized, cur, { showSign: true, locale: f.locale })} · Income ${formatMoney(summary.income, cur, { locale: f.locale })} · ${pct(summary.simpleReturn)} simple`} />
          </motion.section>

          {f.netWorth.investmentsAtCostBasisCount > 0 && <InlineAlert tone="info" title={`${f.netWorth.investmentsAtCostBasisCount} holding${f.netWorth.investmentsAtCostBasisCount === 1 ? ' is' : 's are'} shown at cost`}>No valuation has been entered yet, so the value equals what you paid. Add a valuation from a statement to see real gains or losses.</InlineAlert>}

          <div className="grid gap-4 lg:grid-cols-3">
            <motion.div {...item(1)} className="lg:col-span-2">
              <Card>
                <CardHeader title="Capital growth" subtitle="Contributed capital vs portfolio value, last 12 months" />
                {growth.points.some((p) => p.value > 0 || p.contributed > 0) ? <MultiLine data={growth.points as unknown as Record<string, unknown>[]} xKey="label" currency={cur} lines={[{ key: 'contributed', name: 'Contributed', color: CHART.muted, dashed: true }, { key: 'value', name: 'Value', color: CHART.income }]} /> : <p className="text-sm text-fg-muted">The chart fills in as purchases and valuations are recorded.</p>}
                {growth.unconverted.length > 0 && <p className="mt-2 text-xs text-fg-muted">Excluded (no exchange rate stored): {growth.unconverted.join(', ')}. Add rates in Settings.</p>}
              </Card>
            </motion.div>
            <motion.div {...item(2)}>
              <Card className="h-full">
                <CardHeader title="Allocation" subtitle="By asset category" />
                {donut.length ? (
                  <>
                    <CategoryDonut data={donut} currency={cur} height={170} inner={48} outer={72} />
                    <ul className="mt-2 space-y-1.5">{donut.map((d) => <li key={d.name} className="flex items-center justify-between text-xs"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />{d.name}</span><span className="tnum text-fg-muted">{donutTotal > 0 ? `${((d.value / donutTotal) * 100).toFixed(0)}%` : '—'}</span></li>)}</ul>
                    {donut.length === 1 && <p className="mt-3 flex items-start gap-1.5 text-xs text-fg-muted"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />Everything sits in one category. Diversification spreads risk; see Learn.</p>}
                  </>
                ) : <p className="text-sm text-fg-muted">Allocation appears once holdings have a value.</p>}
              </Card>
            </motion.div>
          </div>

          <motion.div {...item(3)}>
            <Card>
              <CardHeader title="Holdings" subtitle="Tap a holding for transactions, valuations and the journal" />
              <ul className="divide-y divide-border">
                {f.positions.map(({ investment, position }) => (
                  <li key={investment.id}>
                    <Link to={`/investments/${investment.id}`} className="flex items-center gap-3 rounded-xl px-1 py-3 transition-colors hover:bg-muted">
                      <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: CATEGORY_COLORS[investment.category] }} />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2"><span className="truncate text-sm font-medium">{investment.name}</span><Badge>{CATEGORY_LABELS[investment.category]}</Badge></span>
                        <span className="mt-0.5 block text-xs text-fg-muted">
                          Cost <Money minor={position.costBasisMinor} currency={investment.currency} compact /> · {position.valuationSource === 'manual' ? `valued ${formatDate(position.valuationDate!, f.locale)}` : 'at cost (no valuation yet)'} · {position.annualizedReturn != null ? `${pct(position.annualizedReturn)} a year (money-weighted)` : 'needs ≥30 days of history for an annualized return'}
                        </span>
                      </span>
                      <span className="text-right">
                        <Money minor={position.currentValueMinor} currency={investment.currency} className="block text-sm font-semibold" />
                        <span className={cn('text-xs tnum', position.unrealizedGainMinor > 0 ? 'text-emerald' : position.unrealizedGainMinor < 0 ? 'text-rose' : 'text-fg-muted')}>{formatMoney(position.unrealizedGainMinor, investment.currency, { showSign: true, compact: true, locale: f.locale })} · {pct(position.simpleReturn)}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </motion.div>

          {maturing.length > 0 && (
            <motion.div {...item(4)}>
              <Card>
                <CardHeader title="Maturity calendar" icon={<CalendarClock className="h-4.5 w-4.5" />} subtitle="Fixed-term holdings and when they pay out" />
                <ul className="space-y-2">
                  {maturing.map(({ investment, position }) => {
                    const days = daysBetween(fromISODate(investment.maturityDate!), new Date());
                    return (
                      <li key={investment.id} className="flex items-center justify-between gap-3 text-sm">
                        <Link to={`/investments/${investment.id}`} className="min-w-0"><p className="truncate font-medium">{investment.name}</p><p className="text-xs text-fg-muted">{formatDate(investment.maturityDate!, f.locale)} · {days < 0 ? `matured ${Math.abs(days)} days ago` : days === 0 ? 'matures today' : `${days} days left`}</p></Link>
                        <span className="text-right"><Money minor={position.currentValueMinor} currency={investment.currency} className="text-sm font-medium" />{days < 0 && <Badge tone="warning" className="ml-2">Matured</Badge>}</span>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </motion.div>
          )}
        </>
      )}

      <InlineAlert tone="info" title="About prices and valuations">
        <span className="flex items-start gap-1.5"><AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />Live market prices are not available in this version. Every value shown comes from a valuation you entered, with its source and date; holdings without one are shown at cost. Any future live pricing will use an explicitly configured, named data provider and display the timestamp.</span>
      </InlineAlert>

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="Add investment" description="Describe what you own. You will record the purchase next." size="lg">
        <InvestmentForm defaultCurrency={cur} onSaved={(inv, created) => { setCreateOpen(false); if (created) setOpeningFor(inv); }} onCancel={() => setCreateOpen(false)} />
      </Dialog>
      {openingFor && (
        <Dialog open onClose={() => { const id = openingFor.id; setOpeningFor(null); navigate(`/investments/${id}`); }} title="Record the opening position" description={`${openingFor.name} · how much did you put in?`} size="sm" sheetOnMobile={false}>
          <p className="text-sm text-fg-muted">Record the purchase so the position has a cost basis. If you already held it, leave the account empty and it will be recorded without moving cash.</p>
          <div className="mt-4 flex justify-end gap-2"><Button variant="outline" onClick={() => { const id = openingFor.id; setOpeningFor(null); navigate(`/investments/${id}`); }}>Later</Button><Button onClick={() => { const id = openingFor.id; setOpeningFor(null); navigate(`/investments/${id}?buy=1`); }}>Record purchase</Button></div>
        </Dialog>
      )}
      <LearnDialog open={showLearn} onClose={() => setShowLearn(false)} />
    </div>
  );
}

export function LearnDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Investing, in plain language" description="Four ideas that matter more than any stock tip" size="lg">
      <div className="grid gap-3 sm:grid-cols-2">
        {EXPLAINERS.map((e) => (
          <div key={e.key} className="rounded-2xl border border-border p-4">
            <p className="font-display font-semibold">{e.title}</p>
            <p className="mt-1 text-sm text-fg-muted">{e.body}</p>
            <p className="mt-2 rounded-xl bg-muted p-2.5 text-xs"><span className="font-semibold">Example: </span>{e.example}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-fg-muted">Examples are illustrative. Returns are never guaranteed, and nothing here is personalised investment advice.</p>
    </Dialog>
  );
}
