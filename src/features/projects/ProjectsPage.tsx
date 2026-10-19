import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { Plus, FolderKanban, CalendarDays, Flag } from 'lucide-react';
import { PageHeader, Button, Dialog, ConfirmDialog, EmptyState, Skeleton, Money, ProgressBar, Badge, SegmentedControl } from '@/components/ui';
import { useFinance } from '@/features/finance/useFinance';
import { db } from '@/db/schema';
import { remove, upsert } from '@/db/repo';
import type { Project } from '@/db/types';
import { formatDate } from '@/lib/dates';
import { cn } from '@/lib/cn';
import { toast } from '@/store/toast';
import { ProjectForm, PROJECT_CATEGORIES, PROJECT_STATUSES } from './ProjectForm';
import { ProjectDetail } from './ProjectDetail';
import { projectStats } from './projectMath';

type Filter = 'all' | 'active' | 'planning' | 'done';

export default function ProjectsPage() {
  const f = useFinance();
  const [params, setParams] = useSearchParams();
  const [createOpen, setCreateOpen] = useState(params.get('new') === '1');
  const [editing, setEditing] = useState<Project | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Project | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const reduce = useReducedMotion();

  useEffect(() => { if (params.get('new') === '1') { setCreateOpen(true); params.delete('new'); setParams(params, { replace: true }); } }, [params, setParams]);

  const projects = useMemo(() => f.projects.filter((p) => filter === 'all' ? true : filter === 'done' ? p.status === 'completed' : p.status === filter).sort((a, b) => (a.status === 'completed' ? 1 : 0) - (b.status === 'completed' ? 1 : 0) || a.name.localeCompare(b.name)), [f.projects, filter]);
  const selected = f.projects.find((p) => p.id === selectedId) ?? null;
  const totals = useMemo(() => {
    const active = f.projects.filter((p) => p.status !== 'completed');
    return active.reduce((acc, p) => { const s = projectStats(p, f.transactions); if (p.currency === f.currency) { acc.planned += p.plannedBudgetMinor; acc.spent += s.spentMinor; acc.gap += s.fundingGapMinor; } else acc.otherCurrency++; return acc; }, { planned: 0, spent: 0, gap: 0, otherCurrency: 0 });
  }, [f.projects, f.transactions, f.currency]);

  const doDelete = async (p: Project) => {
    await db.transaction('rw', [db.transactions, db.projects, db.syncQueue, db.syncMeta, db.attachments], async () => {
      const linked = await db.transactions.where('projectId').equals(p.id).toArray();
      for (const t of linked) await upsert('transactions', { ...t, projectId: null });
      await db.attachments.bulkDelete(p.attachmentIds);
      await remove('projects', p.id);
    });
    setSelectedId(null);
    toast.success('Project deleted', 'Its transactions were kept and unlinked.');
  };

  if (f.loading) return <div className="space-y-4"><Skeleton className="h-9 w-48" /><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-52" />)}</div></div>;

  return (
    <div>
      <PageHeader eyebrow="Build" title="Projects" subtitle="Plan and fund the things that move your life forward: a business, a home, a qualification." actions={<Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" />New project</Button>} />

      {f.projects.length > 0 && (
        <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
          <Summary label="Planned (active)" value={<Money minor={totals.planned} currency={f.currency} compact />} />
          <Summary label="Spent so far" value={<Money minor={totals.spent} currency={f.currency} compact />} />
          <Summary label="Funding gap" value={<Money minor={totals.gap} currency={f.currency} compact />} sub={totals.otherCurrency ? `${totals.otherCurrency} in other currencies not included` : undefined} />
        </div>
      )}

      {f.projects.length > 0 && <div className="mb-4"><SegmentedControl label="Filter projects" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'active', label: 'Active' }, { value: 'planning', label: 'Planning' }, { value: 'done', label: 'Completed' }]} /></div>}

      {projects.length === 0 ? (
        <EmptyState icon={<FolderKanban className="h-6 w-6" />} title={f.projects.length ? 'No projects in this view' : 'Start your first project'} body={f.projects.length ? 'Change the filter above.' : 'Give it a budget, track what you actually spend, and see the funding gap close.'} action={!f.projects.length ? <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" />Create project</Button> : undefined} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p, i) => {
            const s = projectStats(p, f.transactions);
            return (
              <motion.button key={p.id} type="button" onClick={() => setSelectedId(p.id)} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * i, duration: 0.35 }} className="card p-4 text-left transition-shadow hover:shadow-float active:scale-[0.99]">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="min-w-0"><p className="truncate font-display text-base font-semibold">{p.name}</p><p className="text-xs text-fg-muted">{PROJECT_CATEGORIES.find((c) => c.value === p.category)?.label}</p></div>
                  <Badge tone={p.status === 'active' ? 'success' : p.status === 'completed' ? 'gold' : p.status === 'paused' ? 'warning' : 'info'}>{PROJECT_STATUSES.find((x) => x.value === p.status)?.label}</Badge>
                </div>
                <p className="font-display text-xl font-bold tnum"><Money minor={s.spentMinor} currency={p.currency} compact /> <span className="text-sm font-medium text-fg-muted">of <Money minor={p.plannedBudgetMinor} currency={p.currency} compact /></span></p>
                <ProgressBar value={s.spendRatio} tone={s.spendRatio > 1 ? 'rose' : s.spendRatio > 0.85 ? 'amber' : 'emerald'} className="mt-2" label="Spending vs planned" />
                <div className="mt-3 flex items-center justify-between text-xs text-fg-muted"><span>Funding</span><span className="tnum">{Math.round(s.fundingRatio * 100)}% secured</span></div>
                <ProgressBar value={s.fundingRatio} tone="gold" className="mt-1 h-1.5" label="Funding secured" />
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div><p className="text-fg-muted">Remaining</p><p className={cn('font-semibold tnum', s.remainingMinor < 0 && 'text-rose')}><Money minor={s.remainingMinor} currency={p.currency} compact /></p></div>
                  <div><p className="text-fg-muted">Funding gap</p><p className="font-semibold tnum"><Money minor={s.fundingGapMinor} currency={p.currency} compact /></p></div>
                  {s.revenueMinor > 0 && <div><p className="text-fg-muted">Revenue</p><p className="font-semibold tnum text-emerald"><Money minor={s.revenueMinor} currency={p.currency} compact /></p></div>}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-fg-muted">
                  <span className="inline-flex items-center gap-1"><Flag className="h-3 w-3" />{s.milestonesDone}/{s.milestonesTotal} milestones</span>
                  {p.targetDate && <span className={cn('inline-flex items-center gap-1', s.daysLeft != null && s.daysLeft < 0 && p.status !== 'completed' && 'text-rose')}><CalendarDays className="h-3 w-3" />{formatDate(p.targetDate, f.locale)}{s.daysLeft != null ? ` · ${s.daysLeft >= 0 ? `${s.daysLeft}d left` : `${-s.daysLeft}d overdue`}` : ''}</span>}
                </div>
              </motion.button>
            );
          })}
        </div>
      )}

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="New project" description="A project is any plan with a budget: a business, a house, a course, a move.">
        <ProjectForm defaultCurrency={f.currency} onSaved={(p) => { setCreateOpen(false); setSelectedId(p.id); }} onCancel={() => setCreateOpen(false)} />
      </Dialog>
      <Dialog open={!!editing} onClose={() => setEditing(null)} title="Edit project">
        {editing && <ProjectForm initial={editing} defaultCurrency={f.currency} onSaved={() => setEditing(null)} onCancel={() => setEditing(null)} />}
      </Dialog>
      <Dialog open={!!selected && !editing} onClose={() => setSelectedId(null)} title={selected?.name} size="xl">
        {selected && <ProjectDetail project={selected} finance={f} onEdit={() => setEditing(selected)} onDelete={() => setDeleting(selected)} />}
      </Dialog>
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={async () => { if (deleting) await doDelete(deleting); }} title={`Delete "${deleting?.name}"?`} body="Transactions linked to this project are kept and simply unlinked. Milestones and attached files are removed." />
    </div>
  );
}

function Summary({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return <div className="card p-3"><p className="text-[11px] font-medium uppercase tracking-wide text-fg-muted">{label}</p><p className="font-display text-lg font-bold tnum">{value}</p>{sub && <p className="text-[11px] text-fg-muted">{sub}</p>}</div>;
}
