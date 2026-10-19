import { useEffect, useMemo, useState } from 'react';
import { useLocation, Link } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { FileText, Printer, Download, FileSpreadsheet, HeartPulse, Sparkles, Info, Lightbulb, AlertTriangle, PartyPopper, ChevronRight } from 'lucide-react';
import { Button, Card, CardHeader, PageHeader, Select, Input, Skeleton, EmptyState, ProgressRing, ProgressBar, Badge, InlineAlert } from '@/components/ui';
import { IncomeExpenseChart, CategoryDonut, TrendArea, MultiLine } from '@/components/charts';
import { useFinance } from '@/features/finance/useFinance';
import { healthLabel } from '@/domain/health';
import { cn } from '@/lib/cn';
import { toast } from '@/store/toast';
import { REPORTS, buildReport, type ReportId, type ReportModel } from './reportData';
import { PERIOD_OPTIONS, resolvePeriod, type PeriodKey } from './periods';
import { exportCSV, exportPDF } from './exporters';
import { formatDate } from '@/lib/dates';

export default function ReportsPage() {
  const f = useFinance();
  const location = useLocation();
  const reduce = useReducedMotion();
  const [reportId, setReportId] = useState<ReportId>('statement');
  const [periodKey, setPeriodKey] = useState<PeriodKey>('this_month');
  const [custom, setCustom] = useState({ start: '', end: '' });
  const [busy, setBusy] = useState<'pdf' | 'csv' | null>(null);

  useEffect(() => {
    if (location.hash === '#health' || location.hash === '#insights') {
      const el = document.getElementById(location.hash.slice(1));
      if (el) setTimeout(() => el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }), 80);
    }
  }, [location.hash, reduce, f.loading]);
  useEffect(() => { if (reportId === 'annual' && periodKey === 'this_month') setPeriodKey('last_12'); }, [reportId, periodKey]);

  const period = useMemo(() => resolvePeriod(periodKey, f.locale, custom.start && custom.end ? custom : undefined), [periodKey, custom, f.locale]);
  const report = useMemo(() => (f.loading ? null : buildReport(f, reportId, period)), [f, reportId, period]);

  if (f.loading) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-8 w-56" /><div className="grid gap-3 sm:grid-cols-3"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div><Skeleton className="h-80" /></div>;

  const doExport = async (kind: 'pdf' | 'csv') => {
    if (!report) return;
    setBusy(kind);
    try {
      if (kind === 'csv') exportCSV(report, period.start); else await exportPDF(report, period.start);
      toast.success(kind === 'pdf' ? 'PDF exported' : 'CSV exported', report.title);
    } catch (e) { toast.error('Export failed', e instanceof Error ? e.message : undefined); } finally { setBusy(null); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Reports & Insights" subtitle="Professional statements computed from your own records. Export, print, or share a PDF." eyebrow="Know your money" actions={<div className="flex gap-2 no-print"><Button variant="outline" size="sm" onClick={() => window.print()}><Printer className="h-4 w-4" />Print</Button><Button variant="outline" size="sm" loading={busy === 'csv'} onClick={() => doExport('csv')}><FileSpreadsheet className="h-4 w-4" />CSV</Button><Button size="sm" loading={busy === 'pdf'} onClick={() => doExport('pdf')}><Download className="h-4 w-4" />Export PDF</Button></div>} />

      {/* Picker */}
      <div className="no-print scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0 lg:grid-cols-4">
        {REPORTS.map((r) => (
          <button key={r.id} type="button" onClick={() => setReportId(r.id)} aria-pressed={reportId === r.id} className={cn('min-w-[200px] rounded-2xl border p-3 text-left transition-all active:scale-[0.98] sm:min-w-0', reportId === r.id ? 'border-emerald bg-emerald-50 shadow-sm dark:bg-emerald/15' : 'border-border bg-elev hover:border-border-strong')}>
            <p className="flex items-center gap-2 text-sm font-semibold"><FileText className={cn('h-4 w-4', reportId === r.id ? 'text-emerald' : 'text-fg-muted')} />{r.title}</p>
            <p className="mt-0.5 text-xs text-fg-muted">{r.blurb}</p>
          </button>
        ))}
      </div>

      <div className="no-print flex flex-wrap items-end gap-3">
        <Select label="Period" value={periodKey} onChange={(e) => setPeriodKey(e.target.value as PeriodKey)} className="w-48">{PERIOD_OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</Select>
        {periodKey === 'custom' && (<><Input label="From" type="date" value={custom.start} onChange={(e) => setCustom({ ...custom, start: e.target.value })} className="w-44" /><Input label="To" type="date" value={custom.end} onChange={(e) => setCustom({ ...custom, end: e.target.value })} className="w-44" /></>)}
        <p className="pb-3 text-sm text-fg-muted">Showing <strong className="text-fg">{period.label}</strong> · compared with {formatDate(period.prevStart, f.locale)} – {formatDate(period.prevEnd, f.locale)}</p>
      </div>

      {report && <ReportView key={report.id + period.start + period.end} report={report} />}

      <HealthSection f={f} />
      <InsightsSection f={f} />
    </div>
  );
}

function ReportView({ report: r }: { report: ReportModel }) {
  const reduce = useReducedMotion();
  const empty = r.tables.every((t) => t.rows.length === 0) && r.kpis.every((k) => /^(0|AED|USD|[A-Z]{3})\s?0(\.0+)?$/.test(k.value) || k.value === '0');
  return (
    <motion.article initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="space-y-4 print:space-y-3">
      <header className="hidden print:block"><h1 className="font-display text-2xl font-bold">{r.title}</h1><p className="text-sm">Wealth Compass · {r.periodLabel} · {r.currency} · generated {new Date(r.generatedAt).toLocaleString()}</p></header>
      <h2 className="font-display text-xl font-bold print:hidden">{r.title} <span className="text-base font-normal text-fg-muted">· {r.periodLabel}</span></h2>
      {empty && <EmptyState title="No records in this period" body="Pick a different period, or record some transactions first. Nothing here is estimated." />}
      {r.kpis.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {r.kpis.map((k) => (
            <div key={k.label} className="card p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-fg-muted">{k.label}</p>
              <p className={cn('mt-1 font-display text-lg font-bold tracking-tight tnum sm:text-xl', k.tone === 'up' && 'text-emerald', k.tone === 'down' && 'text-rose')}>{k.value}</p>
              {k.sub && <p className="mt-0.5 text-xs text-fg-muted">{k.sub}</p>}
            </div>
          ))}
        </div>
      )}
      {r.highlights.length > 0 && (
        <Card>
          <CardHeader title="Highlights" subtitle="Drawn from your records for this period" icon={<Sparkles className="h-4.5 w-4.5" />} />
          <ul className="space-y-1.5 text-sm">{r.highlights.map((h, i) => <li key={i} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald" />{h}</li>)}</ul>
        </Card>
      )}
      {r.charts.length > 0 && (
        <div className={cn('grid gap-4', r.charts.length > 1 && 'lg:grid-cols-2')}>
          {r.charts.map((c, i) => (
            <Card key={i}>
              <CardHeader title={c.title} />
              {c.data.length === 0 ? <p className="text-sm text-fg-muted">No data for this chart in the selected period.</p>
                : c.kind === 'bars' ? <IncomeExpenseChart data={c.data as { month: string; incomeMinor: number; spendingMinor: number }[]} currency={r.currency} />
                : c.kind === 'donut' ? <CategoryDonut data={c.data as { name: string; value: number; color: string }[]} currency={r.currency} />
                : c.kind === 'trend' ? <TrendArea data={c.data} dataKey={c.dataKey ?? 'value'} currency={r.currency} color={c.color} name={c.title} />
                : <MultiLine data={c.data} lines={c.lines ?? []} currency={r.currency} />}
            </Card>
          ))}
        </div>
      )}
      {r.tables.map((t, i) => (
        <Card key={i} className="overflow-hidden p-0 sm:p-0">
          <div className="px-4 pt-4 sm:px-5"><h3 className="font-display text-base font-semibold">{t.title}</h3></div>
          {t.rows.length === 0 ? <p className="px-4 py-4 text-sm text-fg-muted sm:px-5">No records.</p> : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead><tr className="border-y border-border bg-muted/60 text-left text-xs uppercase tracking-wide text-fg-muted">{t.columns.map((c, j) => <th key={j} className={cn('px-4 py-2 font-semibold sm:px-5', t.align?.[j] === 'right' && 'text-right')}>{c}</th>)}</tr></thead>
                <tbody>{t.rows.map((row, ri) => <tr key={ri} className={cn('border-b border-border last:border-0', String(row[0]).startsWith('TOTAL') || String(row[0]).startsWith('NET') ? 'font-semibold' : '')}>{row.map((cell, j) => <td key={j} className={cn('px-4 py-2 sm:px-5', t.align?.[j] === 'right' && 'text-right tnum')}>{cell}</td>)}</tr>)}</tbody>
              </table>
            </div>
          )}
        </Card>
      ))}
      <div className="space-y-1 text-xs text-fg-muted">{r.notes.map((n, i) => <p key={i} className="flex gap-2"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />{n}</p>)}</div>
    </motion.article>
  );
}

const RULES = [
  ['Spending vs income', 25, '≤60% of income → 25 · ≤75% → 21 · ≤90% → 15 · ≤100% → 8 · above → 0'],
  ['Savings consistency', 20, 'Months with a goal contribution or investment purchase in the last 6, scaled to 20'],
  ['Emergency fund cover', 20, '≥6 months of essential costs → 20 · ≥3 → 15 · ≥1 → 9 · some → 4 · none → 0'],
  ['Debt burden', 15, 'Minimum payments as share of income: 0% → 15 · ≤10% → 13 · ≤20% → 10 · ≤35% → 5 · above → 0'],
  ['Planning habits', 10, 'Active budget 5 · ≥8 transactions this month 3 (≥3 → 1) · tracks investments 2'],
  ['Progress toward goals', 10, 'Share of active goals on pace for their target date'],
] as const;

function HealthSection({ f }: { f: ReturnType<typeof useFinance> }) {
  const h = f.health;
  return (
    <section id="health" className="scroll-mt-20 space-y-4">
      <h2 className="font-display flex items-center gap-2 text-xl font-bold"><HeartPulse className="h-5 w-5 text-emerald" />Financial Health</h2>
      {!h.available ? (
        <InlineAlert tone="info" title="Not enough information yet">{h.reason}</InlineAlert>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <Card className="flex flex-col items-center text-center">
            <ProgressRing value={h.score / 100} size={150} stroke={12} tone={h.score >= 60 ? '#087f63' : h.score >= 40 ? '#b7791f' : '#c2410c'} label="Financial health score"><div><p className="font-display text-4xl font-bold tnum">{h.score}</p><p className="text-xs uppercase tracking-wider text-fg-muted">out of 100</p></div></ProgressRing>
            <p className="mt-3 font-display text-lg font-semibold">{healthLabel(h.score)}</p>
            <p className="mt-1 text-xs text-fg-muted">A measure of habits and cover, not of your worth as a person. Income level alone never changes it.</p>
          </Card>
          <Card>
            <CardHeader title="Where the points come from" subtitle="Each dimension is computed from your records with the rules below" />
            <ul className="space-y-4">
              {h.dimensions.map((d) => (
                <li key={d.key}>
                  <div className="mb-1 flex items-center justify-between text-sm"><span className="font-medium">{d.label}</span><span className="tnum text-fg-muted">{d.score} / {d.max}</span></div>
                  <ProgressBar value={d.score / d.max} tone={d.score / d.max >= 0.7 ? 'emerald' : d.score / d.max >= 0.4 ? 'amber' : 'rose'} label={d.label} />
                  <p className="mt-1 text-xs text-fg-muted">{d.explanation}</p>
                  {d.action && <p className="mt-1 flex items-start gap-1.5 text-xs text-emerald"><Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0" />{d.action}</p>}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
      <Card>
        <CardHeader title="Scoring rules" subtitle="Transparent and fixed; the score only changes when your records do" />
        <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-sm"><thead><tr className="border-b border-border text-left text-xs uppercase tracking-wide text-fg-muted"><th className="py-2 pr-3">Dimension</th><th className="py-2 pr-3">Max</th><th className="py-2">Rule</th></tr></thead><tbody>{RULES.map(([n, m, rule]) => <tr key={n} className="border-b border-border last:border-0"><td className="py-2 pr-3 font-medium">{n}</td><td className="py-2 pr-3 tnum">{m}</td><td className="py-2 text-fg-muted">{rule}</td></tr>)}</tbody></table></div>
        <p className="mt-3 text-xs text-fg-muted">The score needs at least one month with both income and spending recorded. Essential costs are the 3-month average of categories marked essential in Settings.</p>
      </Card>
    </section>
  );
}

function InsightsSection({ f }: { f: ReturnType<typeof useFinance> }) {
  const groups: { kind: string; label: string; icon: typeof Info; tone: 'neutral' | 'info' | 'danger' | 'gold' }[] = [
    { kind: 'warning', label: 'Needs attention', icon: AlertTriangle, tone: 'danger' },
    { kind: 'suggestion', label: 'Suggestions', icon: Lightbulb, tone: 'info' },
    { kind: 'fact', label: 'Facts', icon: Info, tone: 'neutral' },
    { kind: 'celebration', label: 'Wins', icon: PartyPopper, tone: 'gold' },
  ];
  return (
    <section id="insights" className="scroll-mt-20 space-y-4">
      <h2 className="font-display flex items-center gap-2 text-xl font-bold"><Sparkles className="h-5 w-5 text-emerald" />Insights</h2>
      <p className="text-sm text-fg-muted">Every line is derived from the records on this device. Facts describe what happened; suggestions are ideas, not advice.</p>
      {f.insights.length === 0 && <EmptyState title="No insights yet" body="Record a few transactions and come back." />}
      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((g) => {
          const items = f.insights.filter((i) => i.kind === g.kind);
          if (!items.length) return null;
          return (
            <Card key={g.kind}>
              <CardHeader title={g.label} icon={<g.icon className="h-4.5 w-4.5" />} action={<Badge tone={g.tone}>{items.length}</Badge>} />
              <ul className="space-y-2">{items.map((i) => <li key={i.id}><Link to={i.href ?? '/'} className="flex items-start justify-between gap-3 rounded-xl border border-border p-3 hover:bg-muted"><span><span className="block text-sm font-medium">{i.title}</span><span className="block text-xs text-fg-muted">{i.body}</span></span><ChevronRight className="mt-1 h-4 w-4 shrink-0 text-fg-subtle" /></Link></li>)}</ul>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
