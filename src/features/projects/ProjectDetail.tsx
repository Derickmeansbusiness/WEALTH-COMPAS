import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Plus, Trash2, CheckCircle2, Circle, Link2, Paperclip, Download, Pencil, ArrowUpFromLine, ArrowDownToLine, Calculator } from 'lucide-react';
import { Button, Card, CardHeader, Dialog, ConfirmDialog, Input, Money, ProgressBar, ProgressRing, Badge, EmptyState, InlineAlert, Tabs, MoneyInput, Slider } from '@/components/ui';
import { MultiLine } from '@/components/charts';
import type { Finance } from '@/features/finance/useFinance';
import type { Project, ProjectMilestone, Transaction } from '@/db/types';
import { db } from '@/db/schema';
import { saveProject, upsert } from '@/db/repo';
import { newId } from '@/lib/id';
import { formatDate, today } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { TransactionRow } from '@/features/dashboard/Dashboard';
import { TransactionForm } from '@/features/transactions/TransactionForm';
import { projectStats, feasibility } from './projectMath';
import { PROJECT_CATEGORIES, PROJECT_STATUSES } from './ProjectForm';
import { toast } from '@/store/toast';
import { cn } from '@/lib/cn';

type Tab = 'overview' | 'milestones' | 'transactions' | 'feasibility' | 'files';

export function ProjectDetail({ project, finance, onEdit, onDelete }: { project: Project; finance: Finance; onEdit: () => void; onDelete: () => void }) {
  const [tab, setTab] = useState<Tab>('overview');
  const stats = useMemo(() => projectStats(project, finance.transactions), [project, finance.transactions]);
  const catById = useMemo(() => new Map(finance.categories.map((c) => [c.id, c])), [finance.categories]);
  const cur = project.currency;
  const reduce = useReducedMotion();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="neutral">{PROJECT_CATEGORIES.find((c) => c.value === project.category)?.label}</Badge>
        <Badge tone={project.status === 'active' ? 'success' : project.status === 'completed' ? 'gold' : project.status === 'paused' ? 'warning' : 'info'}>{PROJECT_STATUSES.find((s) => s.value === project.status)?.label}</Badge>
        <span className="text-xs text-fg-muted">{formatDate(project.startDate, finance.locale)}{project.targetDate ? ` → ${formatDate(project.targetDate, finance.locale)}` : ''}</span>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={onEdit}><Pencil className="h-4 w-4" />Edit</Button>
          <Button variant="ghost" size="sm" className="text-rose" onClick={onDelete}><Trash2 className="h-4 w-4" />Delete</Button>
        </div>
      </div>
      {project.description && <p className="text-sm text-fg-muted">{project.description}</p>}

      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'overview', label: 'Overview' }, { value: 'milestones', label: 'Milestones', count: project.milestones.length }, { value: 'transactions', label: 'Transactions', count: stats.linked.length }, { value: 'feasibility', label: 'Feasibility' }, { value: 'files', label: 'Files', count: project.attachmentIds.length }]} />

      {tab === 'overview' && (
        <motion.div initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[auto_1fr]">
            <div className="flex items-center justify-center rounded-2xl bg-muted p-4">
              <ProgressRing value={stats.fundingRatio} size={120} tone="#d9bc76" label="Funding progress">
                <div className="text-center"><p className="font-display text-xl font-bold tnum">{Math.round(stats.fundingRatio * 100)}%</p><p className="text-[10px] uppercase tracking-wider text-fg-muted">funded</p></div>
              </ProgressRing>
            </div>
            <div className="space-y-3">
              <div>
                <div className="mb-1 flex justify-between text-sm"><span className="font-medium">Planned vs actual spending</span><span className={cn('tnum', stats.spendRatio > 1 && 'text-rose')}>{Math.round(stats.spendRatio * 100)}%</span></div>
                <ProgressBar value={stats.spendRatio} tone={stats.spendRatio > 1 ? 'rose' : stats.spendRatio > 0.85 ? 'amber' : 'emerald'} label="Spending vs planned budget" />
                <p className="mt-1 text-xs text-fg-muted"><Money minor={stats.spentMinor} currency={cur} /> spent of <Money minor={project.plannedBudgetMinor} currency={cur} /></p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Mini label="Remaining funds" value={<Money minor={stats.remainingMinor} currency={cur} compact tone="auto" />} />
                <Mini label="Funding secured" value={<Money minor={project.fundingSecuredMinor} currency={cur} compact />} />
                <Mini label="Funding gap" value={<Money minor={stats.fundingGapMinor} currency={cur} compact />} sub={stats.fundingGapMinor === 0 ? 'Fully funded' : 'Still to find'} />
                <Mini label="Milestones" value={`${stats.milestonesDone}/${stats.milestonesTotal}`} sub={stats.daysLeft != null ? (stats.daysLeft >= 0 ? `${stats.daysLeft} days left` : `${-stats.daysLeft} days overdue`) : 'No target date'} />
              </div>
            </div>
          </div>
          {(project.expectedRevenueMinor || stats.revenueMinor > 0) ? (
            <Card className="bg-muted/40">
              <CardHeader title="Financial performance" subtitle="Revenue recorded against this project minus its spending" />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Mini label="Revenue so far" value={<Money minor={stats.revenueMinor} currency={cur} compact />} />
                <Mini label="Expected revenue" value={project.expectedRevenueMinor ? <Money minor={project.expectedRevenueMinor} currency={cur} compact /> : '—'} />
                <Mini label="Net result" value={<Money minor={stats.netMinor} currency={cur} compact showSign tone="auto" />} />
                <Mini label="Margin" value={stats.marginPct == null ? '—' : `${stats.marginPct.toFixed(0)}%`} sub={stats.marginPct == null ? 'Needs revenue' : 'net ÷ revenue'} />
              </div>
            </Card>
          ) : <p className="text-xs text-fg-muted">Add an expected revenue or record project income to see financial performance.</p>}
          {project.notes && <div className="rounded-2xl border border-border p-3 text-sm"><p className="mb-1 text-xs font-semibold uppercase tracking-wide text-fg-muted">Notes</p>{project.notes}</div>}
        </motion.div>
      )}

      {tab === 'milestones' && <Milestones project={project} locale={finance.locale} />}
      {tab === 'transactions' && <ProjectTransactions project={project} finance={finance} linked={stats.linked} catById={catById} />}
      {tab === 'feasibility' && <Feasibility project={project} stats={stats} />}
      {tab === 'files' && <ProjectFiles project={project} />}
    </div>
  );
}

function Mini({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="rounded-xl border border-border p-2.5">
      <p className="text-[11px] font-medium uppercase tracking-wide text-fg-muted">{label}</p>
      <p className="font-display text-base font-bold tnum">{value}</p>
      {sub && <p className="text-[11px] text-fg-muted">{sub}</p>}
    </div>
  );
}

function Milestones({ project, locale }: { project: Project; locale: string }) {
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const save = (milestones: ProjectMilestone[]) => saveProject({ ...project, milestones });
  const add = async () => {
    if (!title.trim()) return;
    await save([...project.milestones, { id: newId(), title: title.trim(), dueDate: due || null, done: false }]);
    setTitle(''); setDue('');
  };
  const toggle = async (m: ProjectMilestone) => {
    const next = project.milestones.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x));
    await save(next);
    if (!m.done && next.every((x) => x.done)) toast.celebrate('All milestones complete', project.name);
  };
  return (
    <div className="space-y-3">
      <form className="flex flex-col gap-2 sm:flex-row sm:items-end" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <Input label="New milestone" placeholder="e.g. Register trade licence" value={title} onChange={(e) => setTitle(e.target.value)} className="flex-1" />
        <Input label="Due" hint="optional" type="date" value={due} onChange={(e) => setDue(e.target.value)} className="sm:w-44" />
        <Button type="submit" disabled={!title.trim()}><Plus className="h-4 w-4" />Add</Button>
      </form>
      {project.milestones.length === 0 ? <EmptyState title="No milestones yet" body="Break the project into steps you can tick off." /> : (
        <ul className="divide-y divide-border rounded-2xl border border-border">
          {project.milestones.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
              <button type="button" onClick={() => toggle(m)} aria-pressed={m.done} aria-label={m.done ? 'Mark not done' : 'Mark done'} className={cn('shrink-0', m.done ? 'text-emerald' : 'text-fg-subtle')}>{m.done ? <CheckCircle2 className="h-5 w-5" /> : <Circle className="h-5 w-5" />}</button>
              <div className="min-w-0 flex-1">
                <p className={cn('text-sm font-medium', m.done && 'line-through text-fg-muted')}>{m.title}</p>
                {m.dueDate && <p className={cn('text-xs text-fg-muted', !m.done && m.dueDate < today() && 'text-rose')}>Due {formatDate(m.dueDate, locale)}{!m.done && m.dueDate < today() ? ' · overdue' : ''}</p>}
              </div>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Delete milestone" onClick={() => save(project.milestones.filter((x) => x.id !== m.id))}><Trash2 className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ProjectTransactions({ project, finance, linked, catById }: { project: Project; finance: Finance; linked: Transaction[]; catById: Map<string, { name: string; icon: string; color: string }> }) {
  const [form, setForm] = useState<'expense' | 'income' | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [q, setQ] = useState('');
  const candidates = useMemo(() => finance.transactions.filter((t) => !t.projectId && (t.type === 'expense' || t.type === 'income') && (!q || `${t.merchant ?? ''} ${t.description ?? ''} ${catById.get(t.categoryId ?? '')?.name ?? ''}`.toLowerCase().includes(q.toLowerCase()))).slice(0, 40), [finance.transactions, q, catById]);
  const link = async (t: Transaction) => { await upsert('transactions', { ...t, projectId: project.id }); toast.success('Transaction linked', 'It now counts toward this project without being recorded twice.'); };
  const unlink = async (t: Transaction) => { await upsert('transactions', { ...t, projectId: null }); };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => setForm('expense')}><ArrowUpFromLine className="h-4 w-4" />Record project expense</Button>
        <Button size="sm" variant="secondary" onClick={() => setForm('income')}><ArrowDownToLine className="h-4 w-4" />Record project income</Button>
        <Button size="sm" variant="outline" onClick={() => setLinkOpen(true)}><Link2 className="h-4 w-4" />Link existing transaction</Button>
      </div>
      <InlineAlert tone="info">Linked transactions are your normal records tagged with this project. They are counted once: here and in your expenses, never twice in totals.</InlineAlert>
      {linked.length === 0 ? <EmptyState title="No transactions linked" body="Record project spending here or link something you already entered." /> : (
        <ul className="divide-y divide-border">
          {linked.sort((a, b) => b.date.localeCompare(a.date)).map((t) => (
            <div key={t.id} className="flex items-center gap-1">
              <ul className="min-w-0 flex-1"><TransactionRow tx={t} catName={catById.get(t.categoryId ?? '')?.name} icon={catById.get(t.categoryId ?? '')?.icon} color={catById.get(t.categoryId ?? '')?.color} accountName={finance.accounts.find((a) => a.id === t.accountId)?.name} locale={finance.locale} /></ul>
              <Button variant="ghost" size="sm" className="shrink-0 text-xs" onClick={() => unlink(t)}>Unlink</Button>
            </div>
          ))}
        </ul>
      )}
      <Dialog open={form !== null} onClose={() => setForm(null)} title={form === 'income' ? `Income for ${project.name}` : `Expense for ${project.name}`}>
        {form && <TransactionForm mode={form} presetProjectId={project.id} onSaved={() => setForm(null)} onCancel={() => setForm(null)} />}
      </Dialog>
      <Dialog open={linkOpen} onClose={() => setLinkOpen(false)} title="Link an existing transaction" description="Only unlinked income and expenses are shown.">
        <Input label="Search" placeholder="Merchant, description or category" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        <ul className="mt-3 divide-y divide-border">
          {candidates.length === 0 && <li className="py-6 text-center text-sm text-fg-muted">Nothing matches.</li>}
          {candidates.map((t) => (
            <li key={t.id} className="flex items-center gap-2 py-2">
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{t.merchant || t.description || catById.get(t.categoryId ?? '')?.name || t.type}</p><p className="text-xs text-fg-muted">{formatDate(t.date, finance.locale)} · {catById.get(t.categoryId ?? '')?.name ?? t.type}</p></div>
              <Money minor={t.amountMinor} currency={t.currency} className="text-sm" />
              <Button size="sm" variant="outline" onClick={() => link(t)}>Link</Button>
            </li>
          ))}
        </ul>
      </Dialog>
    </div>
  );
}

function Feasibility({ project, stats }: { project: Project; stats: ReturnType<typeof projectStats> }) {
  const cur = project.currency;
  const [setup, setSetup] = useState<number | null>(project.plannedBudgetMinor);
  const [monthlyCost, setMonthlyCost] = useState<number | null>(0);
  const [monthlyRevenue, setMonthlyRevenue] = useState<number | null>(project.expectedRevenueMinor ?? 0);
  const [months, setMonths] = useState(12);
  const [growth, setGrowth] = useState(0);
  const result = useMemo(() => feasibility({ setupCostMinor: setup ?? 0, monthlyCostMinor: monthlyCost ?? 0, monthlyRevenueMinor: monthlyRevenue ?? 0, months, growthPctPerMonth: growth }), [setup, monthlyCost, monthlyRevenue, months, growth]);
  return (
    <div className="space-y-4">
      <InlineAlert tone="info" title="A simple estimate, not a forecast">This projects a cumulative cash position from your own assumptions. Real projects have delays, price changes and surprises. Use it to test whether the idea is plausible, then revisit as real numbers come in.</InlineAlert>
      <div className="grid gap-3 sm:grid-cols-3">
        <MoneyInput label="One-time setup cost" currency={cur} value={setup} onChange={setSetup} help="Defaults to the planned budget." />
        <MoneyInput label="Monthly running cost" currency={cur} value={monthlyCost} onChange={setMonthlyCost} />
        <MoneyInput label="Expected monthly revenue" currency={cur} value={monthlyRevenue} onChange={setMonthlyRevenue} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Months to evaluate" value={months} min={3} max={60} step={1} onChange={setMonths} format={(v) => `${v} months`} />
        <Slider label="Revenue growth per month" value={growth} min={0} max={15} step={0.5} onChange={setGrowth} format={(v) => `${v}%`} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Mini label="Break-even" value={result.breakEvenMonth == null ? 'Not within horizon' : result.breakEvenMonth === 0 ? 'Immediately' : `Month ${result.breakEvenMonth}`} />
        <Mini label={`Result after ${months} months`} value={<Money minor={result.totalProfitMinor} currency={cur} compact showSign tone="auto" />} />
        <Mini label="Total revenue" value={<Money minor={result.totalRevenueMinor} currency={cur} compact />} />
        <Mini label="Total cost" value={<Money minor={result.totalCostMinor} currency={cur} compact />} sub="setup + running" />
      </div>
      <MultiLine data={result.series.map((p) => ({ label: p.label, cumulative: p.cumulativeMinor, revenue: p.revenueMinor }))} lines={[{ key: 'cumulative', name: 'Cumulative cash position', color: '#087f63' }, { key: 'revenue', name: 'Monthly revenue', color: '#d9bc76', dashed: true }]} currency={cur} height={220} />
      <div className="rounded-2xl border border-border p-3 text-xs text-fg-muted">
        <p className="mb-1 font-semibold text-fg">Assumptions used</p>
        <ul className="list-disc space-y-0.5 pl-4">
          <li>Setup cost {formatMoney(setup ?? 0, cur)} is paid at the start (month 0).</li>
          <li>Running cost {formatMoney(monthlyCost ?? 0, cur)} is the same every month; revenue starts at {formatMoney(monthlyRevenue ?? 0, cur)} and grows {growth}% per month.</li>
          <li>Taxes, financing costs, inflation and seasonality are not modelled.</li>
          <li>Actual spending recorded so far: {formatMoney(stats.spentMinor, cur)}; actual revenue: {formatMoney(stats.revenueMinor, cur)}.</li>
        </ul>
      </div>
    </div>
  );
}

function ProjectFiles({ project }: { project: Project }) {
  const [files, setFiles] = useState<{ id: string; name: string; mime: string; size: number; url: string }[]>([]);
  const [confirm, setConfirm] = useState<string | null>(null);
  useEffect(() => {
    let urls: string[] = [];
    (async () => {
      const atts = await db.attachments.bulkGet(project.attachmentIds);
      const list = atts.filter((a): a is NonNullable<typeof a> => !!a).map((a) => { const url = URL.createObjectURL(a.blob); urls.push(url); return { id: a.id, name: a.name, mime: a.mime, size: a.size, url }; });
      setFiles(list);
    })();
    return () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };
  }, [project.attachmentIds]);
  const add = async (list: FileList | null) => {
    if (!list) return;
    const ids = [...project.attachmentIds];
    for (const f of Array.from(list)) {
      if (f.size > 5 * 1024 * 1024) { toast.error('File too large', `${f.name} is over 5 MB.`); continue; }
      if (!/^(image\/|application\/pdf)/.test(f.type)) { toast.error('Unsupported file', 'Only images and PDFs are accepted.'); continue; }
      const id = newId();
      await db.attachments.put({ id, name: f.name, mime: f.type, size: f.size, blob: f, createdAt: new Date().toISOString() });
      ids.push(id);
    }
    await saveProject({ ...project, attachmentIds: ids });
  };
  const remove = async (id: string) => { await db.attachments.delete(id); await saveProject({ ...project, attachmentIds: project.attachmentIds.filter((x) => x !== id) }); };
  return (
    <div className="space-y-3">
      <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-border-strong px-3 py-3 text-sm text-fg-muted hover:bg-muted">
        <Paperclip className="h-4 w-4" />Add quotes, receipts, plans (images or PDF, max 5 MB each)
        <input type="file" accept="image/*,application/pdf" multiple className="sr-only" onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
      </label>
      {files.length === 0 ? <EmptyState title="No files yet" body="Attachments stay on this device with your other records." /> : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 rounded-xl border border-border p-2">
              {f.mime.startsWith('image/') ? <img src={f.url} alt={f.name} className="h-12 w-12 rounded-lg object-cover" /> : <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-muted text-xs font-semibold">PDF</div>}
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{f.name}</p><p className="text-xs text-fg-muted">{(f.size / 1024).toFixed(0)} KB</p></div>
              <a href={f.url} download={f.name} className="rounded-md p-2 text-fg-muted hover:bg-muted" aria-label={`Download ${f.name}`}><Download className="h-4 w-4" /></a>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Delete ${f.name}`} onClick={() => setConfirm(f.id)}><Trash2 className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} onConfirm={async () => { if (confirm) await remove(confirm); }} title="Delete this file?" />
    </div>
  );
}

export { Calculator };
