import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Plus, Trash2 } from 'lucide-react';
import { PageHeader, Tabs, Select, Input, Button, InlineAlert, Skeleton, ProgressBar } from '@/components/ui';
import { MultiLine, TrendArea } from '@/components/charts';
import { useFinance } from '@/features/finance/useFinance';
import { debtToInput } from '@/domain/debts';
import { formatMoney, toMajor, fromMajor } from '@/lib/money';
import { CALCS, calcById, money, runCompound, runSavings, runEmergency, runDebt, runFI, runInflation, runROI, parseDebts, type CalcId, type Inputs } from './defs';
import { NumberField, Outputs, Assumptions, ScenarioBar } from './shared';
import type { Finance } from '@/features/finance/useFinance';
import type { DebtInput } from '@/domain/debts';

function defaultsFor(id: CalcId, f: Finance): Inputs {
  const cur = f.currency;
  const lastSpend = f.prevTotals.spendingMinor > 0 ? toMajor(f.prevTotals.spendingMinor, cur) : f.curTotals.spendingMinor > 0 ? toMajor(f.curTotals.spendingMinor, cur) : 0;
  switch (id) {
    case 'compound': return { initial: 0, contribution: 500, contributionFrequency: 'monthly', annualReturnPct: 6, years: 10, compounding: 'monthly', inflationPct: 3, feePct: 0.5 };
    case 'savings': return { target: 10000, current: 0, months: 12, annualReturnPct: 0 };
    case 'emergency': return { essentialMonthly: f.essentialMonthly > 0 ? toMajor(f.essentialMonthly, cur) : 3000, months: f.profile?.emergencyMonths ?? 3, current: f.emergencyGoal ? toMajor(f.emergencyGoal.progress.fundedMinor, cur) : 0, monthlyContribution: 500 };
    case 'debt': {
      const debts = f.debtStates.filter((d) => d.balanceMinor > 0 && d.liability.currency === cur).map((d) => debtToInput(d.liability, d.balanceMinor));
      return { debtsJson: JSON.stringify(debts), extra: 0 };
    }
    case 'fi': return { annualSpending: lastSpend > 0 ? Math.round(lastSpend * 12) : 60000, currentInvested: f.portfolio.totalMinor > 0 ? toMajor(f.portfolio.totalMinor, cur) : 0, monthlyContribution: 1000, annualReturnPct: 6, withdrawalRatePct: 4, inflationPct: 2.5 };
    case 'inflation': return { amount: 1000, inflationPct: 3, years: 10 };
    case 'roi': return { invested: 10000, currentValue: 11500, fees: 100, income: 200, years: 2 };
  }
}

export default function CalculatorsPage() {
  const f = useFinance();
  const [tab, setTab] = useState<CalcId>('compound');
  const [state, setState] = useState<Partial<Record<CalcId, Inputs>>>({});
  const reduce = useReducedMotion();
  const calc = calcById(tab);
  const inputs = useMemo(() => state[tab] ?? defaultsFor(tab, f), [state, tab, f]);
  const set = (patch: Inputs) => setState((s) => ({ ...s, [tab]: { ...(s[tab] ?? defaultsFor(tab, f)), ...patch } }));
  const load = (i: Inputs) => setState((s) => ({ ...s, [tab]: { ...defaultsFor(tab, f), ...i } }));

  if (f.loading) return <div className="space-y-4"><Skeleton className="h-9 w-56" /><Skeleton className="h-10" /><Skeleton className="h-80" /></div>;

  const props = { inputs, set, currency: f.currency, f };
  return (
    <div>
      <PageHeader eyebrow="Grow" title="Calculators" subtitle="Interactive planning tools. Move the sliders; everything recalculates instantly." />
      <Tabs value={tab} onChange={setTab} tabs={CALCS.map((c) => ({ value: c.id, label: c.short }))} className="mb-4" />
      <motion.div key={tab} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }} className="space-y-5">
        <div><h2 className="font-display text-xl font-semibold">{calc.title}</h2><p className="text-sm text-fg-muted">{calc.blurb}</p></div>
        {tab === 'compound' && <Compound {...props} />}
        {tab === 'savings' && <Savings {...props} />}
        {tab === 'emergency' && <Emergency {...props} />}
        {tab === 'debt' && <Debt {...props} />}
        {tab === 'fi' && <FI {...props} />}
        {tab === 'inflation' && <Inflation {...props} />}
        {tab === 'roi' && <ROI {...props} />}
        <ScenarioBar calc={calc} inputs={inputs} onLoad={load} currency={f.currency} />
      </motion.div>
    </div>
  );
}

interface P { inputs: Inputs; set: (p: Inputs) => void; currency: string; f: Finance }
const n = (i: Inputs, k: string, d = 0) => (typeof i[k] === 'number' ? (i[k] as number) : Number(i[k] ?? d) || d);
const s = (i: Inputs, k: string, d: string) => (typeof i[k] === 'string' ? (i[k] as string) : d);

function Compound({ inputs, set, currency }: P) {
  const r = useMemo(() => runCompound(inputs), [inputs]);
  const fmt = (v: number) => money(v, currency);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <NumberField label="Starting amount" value={n(inputs, 'initial')} onChange={(v) => set({ initial: v })} min={0} max={500000} step={100} format={fmt} />
        <NumberField label="Regular contribution" value={n(inputs, 'contribution')} onChange={(v) => set({ contribution: v })} min={0} max={20000} step={50} format={fmt} />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Contribution every" value={s(inputs, 'contributionFrequency', 'monthly')} onChange={(e) => set({ contributionFrequency: e.target.value })}><option value="monthly">Month</option><option value="weekly">Week</option><option value="yearly">Year</option></Select>
          <Select label="Compounding" value={s(inputs, 'compounding', 'monthly')} onChange={(e) => set({ compounding: e.target.value })}><option value="monthly">Monthly</option><option value="annually">Annually</option><option value="daily">Daily</option></Select>
        </div>
        <NumberField label="Assumed annual return" value={n(inputs, 'annualReturnPct')} onChange={(v) => set({ annualReturnPct: v })} min={-10} max={20} step={0.5} suffix="%" help="An assumption, not a promise. Diversified long-term portfolios have historically varied widely year to year." />
        <NumberField label="Years" value={n(inputs, 'years', 10)} onChange={(v) => set({ years: Math.max(1, Math.round(v)) })} min={1} max={50} />
        <NumberField label="Inflation" value={n(inputs, 'inflationPct')} onChange={(v) => set({ inflationPct: v })} min={0} max={15} step={0.5} suffix="%" />
        <NumberField label="Annual fees" value={n(inputs, 'feePct')} onChange={(v) => set({ feePct: v })} min={0} max={5} step={0.1} suffix="%" help="Deducted from the return each year." />
      </div>
      <Outputs highlight={1} rows={[{ label: 'You contribute', value: fmt(r.totalContributed) }, { label: 'Projected balance', value: fmt(r.endingBalance), sub: 'hypothetical' }, { label: 'Growth', value: fmt(r.growth) }, { label: "In today's money", value: fmt(r.inflationAdjusted), sub: 'inflation-adjusted' }]} />
      <div className="card p-4">
        <MultiLine data={r.series.map((p) => ({ label: `Y${p.year}`, balance: fromMajor(p.balance, currency), contributed: fromMajor(p.contributed, currency), real: fromMajor(p.real, currency) }))} lines={[{ key: 'balance', name: 'Projected balance', color: '#087f63' }, { key: 'contributed', name: 'Contributed', color: '#64748b', dashed: true }, { key: 'real', name: "Today's money", color: '#d9bc76' }]} currency={currency} height={240} />
      </div>
      <Assumptions items={['Contributions are added at the end of each period; the return is applied net of the fee rate.', 'Inflation only affects the "today\'s money" line; the nominal balance is not reduced.', 'Taxes are not modelled.']} />
    </>
  );
}

function Savings({ inputs, set, currency }: P) {
  const r = useMemo(() => runSavings(inputs), [inputs]);
  const fmt = (v: number) => money(v, currency);
  const months = Math.max(1, n(inputs, 'months', 12));
  const series = useMemo(() => { const rate = n(inputs, 'annualReturnPct') / 100 / 12; let bal = n(inputs, 'current'); const out = [{ label: 'M0', balance: fromMajor(bal, currency) }]; for (let m = 1; m <= months; m++) { bal = bal * (1 + rate) + r.monthly; if (m % Math.max(1, Math.round(months / 12)) === 0 || m === months) out.push({ label: `M${m}`, balance: fromMajor(bal, currency) }); } return out; }, [inputs, r.monthly, months, currency]);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <NumberField label="Target amount" value={n(inputs, 'target')} onChange={(v) => set({ target: v })} min={0} max={1000000} step={100} format={fmt} />
        <NumberField label="Already saved" value={n(inputs, 'current')} onChange={(v) => set({ current: v })} min={0} max={1000000} step={100} format={fmt} />
        <NumberField label="Months to reach it" value={months} onChange={(v) => set({ months: Math.max(1, Math.round(v)) })} min={1} max={240} />
        <NumberField label="Return on savings" value={n(inputs, 'annualReturnPct')} onChange={(v) => set({ annualReturnPct: v })} min={0} max={15} step={0.25} suffix="%" help="Use 0 for a plain savings account with no interest." />
      </div>
      <Outputs highlight={0} rows={[{ label: 'Save each month', value: fmt(r.monthly) }, { label: 'Total contributed', value: fmt(r.totalContributed) }, { label: 'Interest earned', value: fmt(r.interestEarned) }, { label: 'Target date', value: `${months} months` }]} />
      <div className="card p-4"><TrendArea data={series} dataKey="balance" xKey="label" name="Balance" currency={currency} height={200} /></div>
      <Assumptions items={['Contributions are made monthly at the end of each month.', 'Interest, if any, compounds monthly at the stated annual rate.']} />
    </>
  );
}

function Emergency({ inputs, set, currency, f }: P) {
  const r = useMemo(() => runEmergency(inputs), [inputs]);
  const fmt = (v: number) => money(v, currency);
  const essentials = f.categories.filter((c) => c.essential && c.kind === 'expense' && c.key !== 'debt_interest').map((c) => c.name).join(', ');
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <NumberField label="Essential monthly costs" value={n(inputs, 'essentialMonthly')} onChange={(v) => set({ essentialMonthly: v })} min={0} max={100000} step={50} format={fmt} help={f.essentialMonthly > 0 ? `Prefilled from your last 3 months of essential spending (${essentials}).` : 'Rent, food, transport, utilities, healthcare, family support, insurance.'} />
        <NumberField label="Months of cover" value={n(inputs, 'months', 3)} onChange={(v) => set({ months: Math.max(1, Math.round(v)) })} min={1} max={12} help="Three months is a common first target; six if your income is irregular." />
        <NumberField label="Already set aside" value={n(inputs, 'current')} onChange={(v) => set({ current: v })} min={0} max={500000} step={100} format={fmt} help={f.emergencyGoal ? 'Prefilled from your Emergency fund goal.' : undefined} />
        <NumberField label="Monthly contribution" value={n(inputs, 'monthlyContribution')} onChange={(v) => set({ monthlyContribution: v })} min={0} max={20000} step={50} format={fmt} />
      </div>
      <Outputs highlight={0} rows={[{ label: 'Target fund', value: fmt(r.target) }, { label: 'Still to save', value: fmt(r.gap) }, { label: 'Months to reach', value: r.monthsToReach == null ? '—' : String(r.monthsToReach), sub: r.monthsToReach == null ? 'set a contribution' : undefined }, { label: 'Current cover', value: `${r.coverageMonths.toFixed(1)} mo` }]} />
      <div className="card p-4"><div className="mb-1 flex justify-between text-sm"><span>Progress toward {n(inputs, 'months', 3)} months</span><span className="tnum">{Math.min(100, Math.round((r.target > 0 ? n(inputs, 'current') / r.target : 0) * 100))}%</span></div><ProgressBar value={r.target > 0 ? n(inputs, 'current') / r.target : 0} label="Emergency fund progress" /></div>
      <InlineAlert tone="info" title="In plain language">{r.target > 0 ? `If your income stopped today, ${fmt(r.target)} would cover your essentials for ${n(inputs, 'months', 3)} months. ${r.gap > 0 ? `You are ${fmt(r.gap)} away${r.monthsToReach ? `, about ${r.monthsToReach} months at ${fmt(n(inputs, 'monthlyContribution'))} a month` : ''}.` : 'You have reached this target.'}` : 'Enter your essential monthly costs to size the fund.'}</InlineAlert>
      <Assumptions items={['Only essential costs are counted; discretionary spending can be cut in an emergency.', 'Keep this money somewhere you can reach within days, not in investments that can fall in value.']} />
    </>
  );
}

function Debt({ inputs, set, currency, f }: P) {
  const debts = useMemo(() => parseDebts(inputs), [inputs]);
  const r = useMemo(() => runDebt(inputs, currency), [inputs, currency]);
  const fmtMinor = (v: number) => formatMoney(v, currency, { maximumFractionDigits: 0 });
  const update = (list: DebtInput[]) => set({ debtsJson: JSON.stringify(list) });
  const edit = (idx: number, patch: Partial<DebtInput>) => update(debts.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  const minimums = debts.reduce((a, d) => a + d.minimumMonthlyMinor, 0);
  const maxExtra = Math.max(1000, toMajor(minimums * 3, currency));
  const chart = useMemo(() => { const len = Math.max(r.snowball.schedule.length, r.avalanche.schedule.length, r.minimumOnly.schedule.length); const total = (sched: typeof r.snowball.schedule, m: number) => { const row = sched[m]; return row ? Object.values(row.balances).reduce((a, b) => a + b, 0) : 0; }; const start = debts.reduce((a, d) => a + d.balanceMinor, 0); const out = [{ label: 'M0', snowball: start, avalanche: start, minimum: start }]; const step = Math.max(1, Math.round(len / 36)); for (let m = 0; m < len; m += step) out.push({ label: `M${m + 1}`, snowball: total(r.snowball.schedule, m), avalanche: total(r.avalanche.schedule, m), minimum: total(r.minimumOnly.schedule, m) }); return out; }, [r, debts]);
  const interestSaved = (res: typeof r.snowball) => r.minimumOnly.feasible && res.feasible ? r.minimumOnly.totalInterestMinor - res.totalInterestMinor : null;
  const prefilled = f.debtStates.filter((d) => d.balanceMinor > 0).length;
  return (
    <>
      <div className="card p-4">
        <div className="mb-3 flex items-center justify-between"><p className="font-semibold">Your debts</p><Button size="sm" variant="outline" onClick={() => update([...debts, { id: String(Date.now()), name: `Debt ${debts.length + 1}`, balanceMinor: 0, annualRate: 0, minimumMonthlyMinor: 0 }])}><Plus className="h-4 w-4" />Add</Button></div>
        {prefilled > 0 && <p className="mb-3 text-xs text-fg-muted">Prefilled from your Debt Manager ({prefilled} open). Edits here are only for this simulation.</p>}
        {debts.length === 0 ? <p className="text-sm text-fg-muted">Add one or more debts to simulate repayment.</p> : (
          <div className="space-y-2">
            {debts.map((d, i) => (
              <div key={d.id} className="grid grid-cols-2 gap-2 rounded-xl border border-border p-2 sm:grid-cols-[1.4fr_1fr_0.8fr_1fr_auto] sm:items-end">
                <Input label={i === 0 ? 'Name' : undefined} value={d.name} onChange={(e) => edit(i, { name: e.target.value })} />
                <Input label={i === 0 ? 'Balance' : undefined} type="number" inputMode="decimal" value={toMajor(d.balanceMinor, currency)} onChange={(e) => edit(i, { balanceMinor: fromMajor(Number(e.target.value) || 0, currency) })} prefix={currency} />
                <Input label={i === 0 ? 'APR' : undefined} type="number" inputMode="decimal" step="0.1" value={d.annualRate} onChange={(e) => edit(i, { annualRate: Number(e.target.value) || 0 })} suffix="%" />
                <Input label={i === 0 ? 'Min / month' : undefined} type="number" inputMode="decimal" value={toMajor(d.minimumMonthlyMinor, currency)} onChange={(e) => edit(i, { minimumMonthlyMinor: fromMajor(Number(e.target.value) || 0, currency) })} prefix={currency} />
                <Button variant="ghost" size="icon" className="h-9 w-9 justify-self-end" aria-label={`Remove ${d.name}`} onClick={() => update(debts.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
          </div>
        )}
      </div>
      <NumberField label="Extra payment each month" value={n(inputs, 'extra')} onChange={(v) => set({ extra: v })} min={0} max={Math.round(maxExtra)} step={10} format={(v) => money(v, currency)} help={`Minimum payments total ${fmtMinor(minimums)} a month. The extra goes to the priority debt.`} />
      {debts.length > 0 && (
        <>
          {!r.avalanche.feasible && <InlineAlert tone="warning" title="This plan does not work yet">{r.avalanche.message}</InlineAlert>}
          <div className="grid gap-3 sm:grid-cols-2">
            {([['Snowball', r.snowball, 'Smallest balance first. Quick wins keep you motivated.'], ['Avalanche', r.avalanche, 'Highest interest rate first. Mathematically the cheapest.']] as const).map(([name, res, desc]) => (
              <div key={name} className="card p-4">
                <p className="font-display text-base font-semibold">{name}</p><p className="mb-3 text-xs text-fg-muted">{desc}</p>
                <Outputs rows={[{ label: 'Debt-free in', value: res.feasible ? `${res.months} mo` : '—' }, { label: 'Total interest', value: fmtMinor(res.totalInterestMinor) }, { label: 'Interest saved', value: interestSaved(res) == null ? '—' : fmtMinor(Math.max(0, interestSaved(res)!)), sub: 'vs minimums only' }, { label: 'Total paid', value: fmtMinor(res.totalPaidMinor) }]} />
                {res.payoffOrder.length > 0 && <ol className="mt-3 space-y-1 text-xs text-fg-muted">{res.payoffOrder.map((p, i) => <li key={p.id}>{i + 1}. {p.name} cleared in month {p.month}</li>)}</ol>}
              </div>
            ))}
          </div>
          <div className="card p-4"><p className="mb-2 text-sm font-medium">Total balance over time</p><MultiLine data={chart} lines={[{ key: 'minimum', name: 'Minimums only', color: '#64748b', dashed: true }, { key: 'snowball', name: 'Snowball', color: '#d9bc76' }, { key: 'avalanche', name: 'Avalanche', color: '#087f63' }]} currency={currency} height={220} /></div>
        </>
      )}
      <Assumptions items={['Interest accrues monthly at APR ÷ 12 on the remaining balance; fees and penalties are not modelled.', 'Minimum payments stay fixed; freed-up minimums roll into the next priority debt.', 'Make sure the total payment leaves room for essential living costs before committing.']} />
    </>
  );
}

function FI({ inputs, set, currency, f }: P) {
  const r = useMemo(() => runFI(inputs), [inputs]);
  const fmt = (v: number) => money(v, currency);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <NumberField label="Desired annual spending (future)" value={n(inputs, 'annualSpending')} onChange={(v) => set({ annualSpending: v })} min={0} max={2000000} step={1000} format={fmt} help={f.prevTotals.spendingMinor > 0 ? 'Prefilled as 12 × last month\'s spending.' : 'What a year of life costs you, in today\'s money.'} />
        <NumberField label="Already invested" value={n(inputs, 'currentInvested')} onChange={(v) => set({ currentInvested: v })} min={0} max={5000000} step={1000} format={fmt} />
        <NumberField label="Monthly contribution" value={n(inputs, 'monthlyContribution')} onChange={(v) => set({ monthlyContribution: v })} min={0} max={50000} step={100} format={fmt} />
        <NumberField label="Assumed annual return" value={n(inputs, 'annualReturnPct', 6)} onChange={(v) => set({ annualReturnPct: v })} min={0} max={15} step={0.5} suffix="%" />
        <NumberField label="Withdrawal rate" value={n(inputs, 'withdrawalRatePct', 4)} onChange={(v) => set({ withdrawalRatePct: v })} min={2} max={8} step={0.25} suffix="%" help="Share of wealth you would draw each year. Lower is safer: 4% implies 25× spending, 3% implies 33×." />
        <NumberField label="Inflation" value={n(inputs, 'inflationPct')} onChange={(v) => set({ inflationPct: v })} min={0} max={10} step={0.5} suffix="%" />
      </div>
      <Outputs highlight={0} rows={[{ label: 'Target wealth', value: fmt(r.target), sub: `${(100 / Math.max(0.5, n(inputs, 'withdrawalRatePct', 4))).toFixed(0)}× annual spending` }, { label: 'Years to reach', value: r.reachable ? r.years.toFixed(1) : '> 80' }, { label: 'Monthly contribution', value: fmt(n(inputs, 'monthlyContribution')) }, { label: 'Real return used', value: `${(((1 + n(inputs, 'annualReturnPct', 6) / 100) / (1 + n(inputs, 'inflationPct') / 100) - 1) * 100).toFixed(1)}%` }]} />
      <div className="card p-4"><MultiLine data={r.series.map((p) => ({ label: `Y${p.year}`, balance: fromMajor(p.balance, currency), target: fromMajor(r.target, currency) }))} lines={[{ key: 'balance', name: 'Invested wealth', color: '#087f63' }, { key: 'target', name: 'Target', color: '#d9bc76', dashed: true }]} currency={currency} height={220} /></div>
      <Assumptions items={['The "25× rule" (4% withdrawal) is a simplification, not a guarantee of lifelong income. Try several withdrawal rates and returns.', 'Growth is computed with a real (inflation-adjusted) return so the target stays in today\'s money.', 'Pensions, end-of-service benefits, healthcare and taxes are not included; add them to your own thinking.']} />
    </>
  );
}

function Inflation({ inputs, set, currency }: P) {
  const r = useMemo(() => runInflation(inputs), [inputs]);
  const fmt = (v: number) => money(v, currency);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <NumberField label="Amount today" value={n(inputs, 'amount')} onChange={(v) => set({ amount: v })} min={0} max={1000000} step={100} format={fmt} />
        <NumberField label="Inflation per year" value={n(inputs, 'inflationPct', 3)} onChange={(v) => set({ inflationPct: v })} min={0} max={30} step={0.5} suffix="%" help="Varies by country and year; check your national statistics office." />
        <NumberField label="Years" value={n(inputs, 'years', 10)} onChange={(v) => set({ years: Math.max(1, Math.round(v)) })} min={1} max={50} />
      </div>
      <Outputs highlight={1} rows={[{ label: 'Same basket will cost', value: fmt(r.futureCost) }, { label: 'Your money will buy', value: fmt(r.purchasingPower), sub: 'in today\'s terms' }, { label: 'Purchasing power lost', value: `${((1 - r.purchasingPower / Math.max(1e-9, n(inputs, 'amount'))) * 100).toFixed(0)}%` }, { label: 'Years', value: String(n(inputs, 'years', 10)) }]} />
      <div className="card p-4"><MultiLine data={r.series.map((p) => ({ label: `Y${p.year}`, power: fromMajor(p.purchasingPower, currency), cost: fromMajor(p.costOfSame, currency) }))} lines={[{ key: 'power', name: 'Purchasing power', color: '#c2410c' }, { key: 'cost', name: 'Cost of the same basket', color: '#087f63' }]} currency={currency} height={220} /></div>
      <Assumptions items={['Inflation is applied at a constant rate every year.', 'This is why cash kept under the mattress loses value and why savings should at least aim to match inflation.']} />
    </>
  );
}

function ROI({ inputs, set, currency }: P) {
  const r = useMemo(() => runROI(inputs), [inputs]);
  const fmt = (v: number) => money(v, currency);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <NumberField label="Amount invested" value={n(inputs, 'invested')} onChange={(v) => set({ invested: v })} min={0} max={5000000} step={100} format={fmt} />
        <NumberField label="Current value" value={n(inputs, 'currentValue')} onChange={(v) => set({ currentValue: v })} min={0} max={5000000} step={100} format={fmt} />
        <NumberField label="Fees paid" value={n(inputs, 'fees')} onChange={(v) => set({ fees: v })} min={0} max={100000} step={10} format={fmt} help="Purchase, management and exit fees. They are a cost and reduce your return." />
        <NumberField label="Income received" value={n(inputs, 'income')} onChange={(v) => set({ income: v })} min={0} max={500000} step={10} format={fmt} help="Dividends, rent or interest already paid to you." />
        <NumberField label="Years held" value={n(inputs, 'years')} onChange={(v) => set({ years: v })} min={0} max={40} step={0.5} help="Optional. Needed for the annualised figure." />
      </div>
      <Outputs highlight={1} rows={[{ label: 'Total cost', value: fmt(r.totalCost), sub: 'invested + fees' }, { label: 'Net gain', value: fmt(r.netGain) }, { label: 'Return on investment', value: `${(r.roi * 100).toFixed(1)}%` }, { label: 'Annualised', value: r.annualized == null ? '—' : `${(r.annualized * 100).toFixed(1)}%`, sub: r.annualized == null ? 'enter years held' : 'compound annual' }]} />
      <Assumptions items={['ROI = (current value + income − invested − fees) ÷ invested.', 'The annualised figure assumes one lump-sum investment at the start; for staggered purchases use the money-weighted return shown in the Investments module.']} />
    </>
  );
}
