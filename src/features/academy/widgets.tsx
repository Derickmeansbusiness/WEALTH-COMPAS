import { useMemo, useState } from 'react';
import { Slider, MoneyInput } from '@/components/ui';
import { formatMoney, fromMajor, toMajor, percentOf } from '@/lib/money';
import { compoundGrowth, emergencyFund } from '@/domain/calculators';
import type { WidgetSpec } from '@/academy/types';
import { cn } from '@/lib/cn';

function Out({ label, value, tone }: { label: string; value: string; tone?: 'up' | 'down' }) {
  return (
    <div className="rounded-xl bg-elev p-3">
      <p className="text-[11px] font-medium uppercase tracking-wide text-fg-muted">{label}</p>
      <p className={cn('font-display text-lg font-bold tnum', tone === 'up' && 'text-emerald', tone === 'down' && 'text-rose')}>{value}</p>
    </div>
  );
}

export function LessonWidget({ spec, currency }: { spec: WidgetSpec; currency: string }) {
  return (
    <section className="rounded-2xl border border-emerald/30 bg-emerald-50/60 p-4 dark:bg-emerald/10" aria-label={spec.title}>
      <p className="font-display font-semibold">{spec.title}</p>
      <p className="mb-4 mt-0.5 text-sm text-fg-muted">{spec.intro}</p>
      {spec.type === 'compound' && <CompoundWidget d={spec.defaults ?? {}} currency={currency} />}
      {spec.type === 'split' && <SplitWidget d={spec.defaults ?? {}} currency={currency} />}
      {spec.type === 'emergency' && <EmergencyWidget d={spec.defaults ?? {}} currency={currency} />}
      {spec.type === 'networth' && <NetWorthWidget d={spec.defaults ?? {}} currency={currency} />}
      {spec.type === 'cashflow' && <CashflowWidget d={spec.defaults ?? {}} currency={currency} />}
    </section>
  );
}

const fm = (major: number, c: string) => formatMoney(fromMajor(major, c), c, { maximumFractionDigits: 0 });

function CompoundWidget({ d, currency }: { d: Record<string, number>; currency: string }) {
  const [initial, setInitial] = useState(d.initial ?? 0);
  const [monthly, setMonthly] = useState(d.monthly ?? 100);
  const [rate, setRate] = useState(d.rate ?? 5);
  const [years, setYears] = useState(d.years ?? 10);
  const [fee, setFee] = useState(0);
  const r = useMemo(() => compoundGrowth({ initial, contribution: monthly, contributionFrequency: 'monthly', annualReturnPct: rate, years, compounding: 'monthly', feePct: fee }), [initial, monthly, rate, years, fee]);
  return (
    <div className="space-y-3">
      <Slider label="Starting amount" value={initial} min={0} max={50000} step={500} onChange={setInitial} format={(v) => fm(v, currency)} />
      <Slider label="Monthly contribution" value={monthly} min={0} max={3000} step={50} onChange={setMonthly} format={(v) => fm(v, currency)} />
      <Slider label="Assumed yearly return" value={rate} min={0} max={12} step={0.5} onChange={setRate} format={(v) => `${v}%`} />
      <Slider label="Years" value={years} min={1} max={40} step={1} onChange={setYears} />
      <Slider label="Annual fee" value={fee} min={0} max={3} step={0.25} onChange={setFee} format={(v) => `${v}%`} />
      <div className="grid grid-cols-3 gap-2">
        <Out label="You put in" value={fm(r.totalContributed, currency)} />
        <Out label="Projected balance" value={fm(r.endingBalance, currency)} tone="up" />
        <Out label="Growth" value={fm(r.growth, currency)} />
      </div>
      <p className="text-xs text-fg-muted">Hypothetical projection at a constant assumed rate. Real returns vary year to year and can be negative.</p>
    </div>
  );
}

function SplitWidget({ d, currency }: { d: Record<string, number>; currency: string }) {
  const [income, setIncome] = useState<number | null>(fromMajor(d.income ?? 3000, currency));
  const [needs, setNeeds] = useState(d.needs ?? 50);
  const [wants, setWants] = useState(d.wants ?? 30);
  const save = Math.max(0, 100 - needs - wants);
  const inc = income ?? 0;
  return (
    <div className="space-y-3">
      <MoneyInput label="Monthly income" currency={currency} value={income} onChange={setIncome} />
      <Slider label="Needs" value={needs} min={0} max={100} step={1} onChange={(v) => { setNeeds(v); if (v + wants > 100) setWants(100 - v); }} format={(v) => `${v}%`} />
      <Slider label="Wants" value={wants} min={0} max={100 - needs} step={1} onChange={setWants} format={(v) => `${v}%`} />
      <div className="grid grid-cols-3 gap-2">
        <Out label={`Needs ${needs}%`} value={formatMoney(percentOf(inc, needs), currency)} />
        <Out label={`Wants ${wants}%`} value={formatMoney(percentOf(inc, wants), currency)} />
        <Out label={`Save & debt ${save}%`} value={formatMoney(percentOf(inc, save), currency)} tone="up" />
      </div>
      <p className="text-xs text-fg-muted">On a modest income, needs may be 70% or more. That is reality, not failure. Keep the habit and adjust the percentages.</p>
    </div>
  );
}

function EmergencyWidget({ d, currency }: { d: Record<string, number>; currency: string }) {
  const [essential, setEssential] = useState<number | null>(fromMajor(d.essential ?? 3000, currency));
  const [current, setCurrent] = useState<number | null>(fromMajor(d.current ?? 0, currency));
  const [months, setMonths] = useState(d.months ?? 3);
  const [contrib, setContrib] = useState(300);
  const e = emergencyFund(toMajor(essential ?? 0, currency), months, toMajor(current ?? 0, currency), contrib);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <MoneyInput label="Essential monthly costs" currency={currency} value={essential} onChange={setEssential} />
        <MoneyInput label="Already saved" currency={currency} value={current} onChange={setCurrent} />
      </div>
      <Slider label="Months of cover" value={months} min={1} max={12} step={1} onChange={setMonths} />
      <Slider label="Monthly contribution" value={contrib} min={0} max={3000} step={50} onChange={setContrib} format={(v) => fm(v, currency)} />
      <div className="grid grid-cols-3 gap-2">
        <Out label="Target" value={formatMoney(fromMajor(e.target, currency), currency)} />
        <Out label="Still needed" value={formatMoney(fromMajor(e.gap, currency), currency)} tone={e.gap > 0 ? 'down' : 'up'} />
        <Out label="Months to reach" value={e.gap <= 0 ? 'Done' : e.monthsToReach == null ? '—' : `${e.monthsToReach}`} />
      </div>
      <p className="text-xs text-fg-muted">You currently cover about {e.coverageMonths.toFixed(1)} month{e.coverageMonths === 1 ? '' : 's'} of essential costs.</p>
    </div>
  );
}

function NetWorthWidget({ d, currency }: { d: Record<string, number>; currency: string }) {
  const [cash, setCash] = useState<number | null>(fromMajor(d.cash ?? 0, currency));
  const [other, setOther] = useState<number | null>(fromMajor(d.other ?? 0, currency));
  const [debts, setDebts] = useState<number | null>(fromMajor(d.debts ?? 0, currency));
  const nw = (cash ?? 0) + (other ?? 0) - (debts ?? 0);
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <MoneyInput label="Cash & savings" currency={currency} value={cash} onChange={setCash} />
        <MoneyInput label="Other assets (realistic sale value)" currency={currency} value={other} onChange={setOther} />
        <MoneyInput label="All debts" currency={currency} value={debts} onChange={setDebts} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Out label="Total assets" value={formatMoney((cash ?? 0) + (other ?? 0), currency)} />
        <Out label="Net worth" value={formatMoney(nw, currency)} tone={nw >= 0 ? 'up' : 'down'} />
      </div>
      <p className="text-xs text-fg-muted">Net worth = assets − liabilities. A negative number early on is common; the direction over the next year is what matters.</p>
    </div>
  );
}

function CashflowWidget({ d, currency }: { d: Record<string, number>; currency: string }) {
  const [income, setIncome] = useState(d.income ?? 2000);
  const [spending, setSpending] = useState(d.spending ?? 1500);
  const left = income - spending;
  const rate = income > 0 ? (left / income) * 100 : 0;
  return (
    <div className="space-y-3">
      <Slider label="Monthly income" value={income} min={500} max={30000} step={100} onChange={setIncome} format={(v) => fm(v, currency)} />
      <Slider label="Monthly spending" value={spending} min={0} max={30000} step={50} onChange={setSpending} format={(v) => fm(v, currency)} />
      <div className="grid grid-cols-3 gap-2">
        <Out label="Left over" value={fm(left, currency)} tone={left >= 0 ? 'up' : 'down'} />
        <Out label="Savings rate" value={`${rate.toFixed(0)}%`} />
        <Out label="In a year" value={fm(left * 12, currency)} tone={left >= 0 ? 'up' : 'down'} />
      </div>
      <p className="text-xs text-fg-muted">{left < 0 ? 'Spending above income means the gap is being filled by savings or debt. That is the number to fix first.' : 'This gap is the money whose job you get to choose: safety net, goal, or investment.'}</p>
    </div>
  );
}
