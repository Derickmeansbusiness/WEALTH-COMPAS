import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Clock, GraduationCap, Sparkles, Circle } from 'lucide-react';
import { Badge, Button, Card, Input, PageHeader, ProgressBar, ProgressRing, Skeleton, Tabs, EmptyState } from '@/components/ui';
import { db } from '@/db/schema';
import { useProfile } from '@/db/hooks';
import { nowISO } from '@/lib/dates';
import { MODULES, PILLARS } from '@/academy/modules';
import { GLOSSARY } from '@/academy/glossary';
import type { LearningModule, Pillar } from '@/academy/types';
import { LessonWidget } from './widgets';
import { cn } from '@/lib/cn';
import { toast } from '@/store/toast';

type Tab = 'modules' | 'glossary';

export default function AcademyPage() {
  const profile = useProfile();
  const progress = useLiveQuery(() => db.learningProgress.toArray(), []);
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>('modules');
  const [pillar, setPillar] = useState<Pillar | 'all'>('all');
  const openId = params.get('module');
  const open = openId ? MODULES.find((m) => m.id === openId) ?? null : null;
  const currency = profile?.currency ?? 'AED';

  if (progress === undefined) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-8 w-56" /><Skeleton className="h-28" /><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-36" />)}</div></div>;

  const doneIds = new Set(progress.filter((p) => p.completedAt).map((p) => p.moduleId));
  const completed = MODULES.filter((m) => doneIds.has(m.id)).length;
  const quizzes = progress.filter((p) => p.quizTotal);
  const avgScore = quizzes.length ? Math.round((quizzes.reduce((a, p) => a + (p.quizScore ?? 0), 0) / quizzes.reduce((a, p) => a + (p.quizTotal ?? 0), 0)) * 100) : null;
  const visible = MODULES.filter((m) => pillar === 'all' || m.pillar === pillar);
  const nextModule = MODULES.find((m) => !doneIds.has(m.id));

  if (open) return <ModuleReader module={open} progress={progress.find((p) => p.moduleId === open.id)} currency={currency} onClose={() => { params.delete('module'); setParams(params, { replace: true }); }} onNavigate={(id) => { params.set('module', id); setParams(params); window.scrollTo({ top: 0 }); }} />;

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Wealth Academy" title="Learn money, one short lesson at a time" subtitle="Twelve plain-language modules with examples from everyday working life. Your progress stays on this device only." />

      <Card className="hero-gradient text-white">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <ProgressRing value={completed / MODULES.length} size={92} stroke={8} tone="#d9bc76" track="rgba(255,255,255,0.15)" label="Modules completed"><div className="text-center"><p className="font-display text-xl font-bold tnum">{completed}</p><p className="text-[10px] uppercase tracking-wider text-white/70">of {MODULES.length}</p></div></ProgressRing>
          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">Your progress</p>
            <p className="font-display mt-1 text-xl font-bold">{completed === 0 ? 'Start with Understanding Money' : completed === MODULES.length ? 'Academy complete. Well done.' : `${MODULES.length - completed} module${MODULES.length - completed === 1 ? '' : 's'} to go`}</p>
            <p className="mt-1 text-sm text-white/70">{avgScore == null ? 'Knowledge checks appear at the end of each module.' : `Average knowledge-check score: ${avgScore}%`}</p>
          </div>
          {nextModule && <Button variant="gold" onClick={() => { params.set('module', nextModule.id); setParams(params); }}>{completed === 0 ? 'Begin' : 'Continue'}<ArrowRight className="h-4 w-4" /></Button>}
        </div>
      </Card>

      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'modules', label: 'Modules', count: MODULES.length }, { value: 'glossary', label: 'Glossary', count: GLOSSARY.length }]} />

      {tab === 'modules' ? (
        <>
          <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="radiogroup" aria-label="Filter by pillar">
            <FilterChip active={pillar === 'all'} onClick={() => setPillar('all')}>All pillars</FilterChip>
            {PILLARS.map((p) => <FilterChip key={p.key} active={pillar === p.key} onClick={() => setPillar(p.key)} color={p.color}>{p.label}</FilterChip>)}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((m, i) => {
              const done = doneIds.has(m.id);
              const pr = progress.find((p) => p.moduleId === m.id);
              const color = PILLARS.find((p) => p.key === m.pillar)?.color;
              return (
                <motion.button key={m.id} type="button" onClick={() => { params.set('module', m.id); setParams(params); }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * i, duration: 0.3 }} className="card group flex flex-col p-4 text-left transition-all hover:border-emerald/40 hover:shadow-card active:scale-[0.99]">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide" style={{ background: `${color}1a`, color }}>{m.pillar}</span>
                    {done ? <CheckCircle2 className="h-5 w-5 text-emerald" aria-label="Completed" /> : <Circle className="h-5 w-5 text-border-strong" aria-hidden="true" />}
                  </div>
                  <p className="text-xs text-fg-muted">Module {m.order}</p>
                  <h3 className="font-display text-base font-semibold leading-tight">{m.title}</h3>
                  <p className="mt-1 line-clamp-3 flex-1 text-sm text-fg-muted">{m.summary}</p>
                  <div className="mt-3 flex items-center justify-between text-xs text-fg-muted"><span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{m.minutes} min</span>{pr?.quizTotal ? <span className="tnum">Quiz {pr.quizScore}/{pr.quizTotal}</span> : <span className="font-medium text-emerald opacity-0 transition-opacity group-hover:opacity-100">Open →</span>}</div>
                </motion.button>
              );
            })}
          </div>
        </>
      ) : <Glossary />}
    </div>
  );
}

function FilterChip({ active, onClick, children, color }: { active: boolean; onClick: () => void; children: React.ReactNode; color?: string }) {
  return (
    <button type="button" role="radio" aria-checked={active} onClick={onClick} className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors', active ? 'border-emerald bg-emerald-50 text-emerald dark:bg-emerald/15' : 'border-border bg-elev text-fg-muted hover:text-fg')}>
      {color && <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: color }} />}{children}
    </button>
  );
}

function Glossary() {
  const [q, setQ] = useState('');
  const items = useMemo(() => { const s = q.trim().toLowerCase(); return GLOSSARY.filter((g) => !s || g.term.toLowerCase().includes(s) || g.definition.toLowerCase().includes(s)).sort((a, b) => a.term.localeCompare(b.term)); }, [q]);
  return (
    <div className="space-y-4">
      <Input label="Search the glossary" placeholder="e.g. inflation, APR, net worth" value={q} onChange={(e) => setQ(e.target.value)} />
      {items.length === 0 ? <EmptyState icon={<BookOpen className="h-5 w-5" />} title="No matching term" body="Try a different word, or ask the assistant." /> : (
        <dl className="grid gap-2 sm:grid-cols-2">
          {items.map((g) => <div key={g.term} className="card p-4"><dt className="font-display font-semibold">{g.term}</dt><dd className="mt-1 text-sm text-fg-muted">{g.definition}</dd></div>)}
        </dl>
      )}
    </div>
  );
}

function ModuleReader({ module: m, progress, currency, onClose, onNavigate }: { module: LearningModule; progress?: { quizScore?: number | null; quizTotal?: number | null; completedAt?: string | null }; currency: string; onClose: () => void; onNavigate: (id: string) => void }) {
  const reduce = useReducedMotion();
  const [answers, setAnswers] = useState<(number | null)[]>(m.quiz.map(() => null));
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => { setAnswers(m.quiz.map(() => null)); setSubmitted(false); }, [m.id]);
  const prev = MODULES.find((x) => x.order === m.order - 1);
  const next = MODULES.find((x) => x.order === m.order + 1);
  const color = PILLARS.find((p) => p.key === m.pillar)?.color;
  const score = answers.filter((a, i) => a === m.quiz[i]!.correct).length;
  const allAnswered = answers.every((a) => a !== null);

  const submit = async () => {
    setSubmitted(true);
    await db.learningProgress.put({ moduleId: m.id, completedAt: nowISO(), quizScore: score, quizTotal: m.quiz.length, updatedAt: nowISO() });
    if (score === m.quiz.length) toast.celebrate('Full marks', `${m.title} completed.`);
    else toast.success('Module completed', `${score} of ${m.quiz.length} correct. Explanations are shown below.`);
  };

  return (
    <motion.article initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={onClose}><ArrowLeft className="h-4 w-4" />All modules</Button>
        <span className="text-xs text-fg-muted">Module {m.order} of {MODULES.length}</span>
      </div>
      <header>
        <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide" style={{ background: `${color}1a`, color }}>{m.pillar}</span>
        <h1 className="font-display mt-2 text-3xl font-bold tracking-tight">{m.title}</h1>
        <p className="mt-2 text-base text-fg-muted">{m.summary}</p>
        <p className="mt-2 flex items-center gap-3 text-xs text-fg-muted"><span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{m.minutes} min read</span>{progress?.completedAt && <span className="inline-flex items-center gap-1 text-emerald"><CheckCircle2 className="h-3.5 w-3.5" />Completed{progress.quizTotal ? ` · quiz ${progress.quizScore}/${progress.quizTotal}` : ''}</span>}</p>
      </header>

      {m.sections.map((s) => (
        <section key={s.heading} className="card p-5">
          <h2 className="font-display text-lg font-semibold">{s.heading}</h2>
          <div className="mt-2 space-y-3 text-[15px] leading-relaxed text-fg">{s.paragraphs.map((p, i) => <p key={i}>{p}</p>)}</div>
        </section>
      ))}

      <LessonWidget spec={m.widget} currency={currency} />

      <section className="card p-5" aria-labelledby="quiz-h">
        <h2 id="quiz-h" className="font-display flex items-center gap-2 text-lg font-semibold"><GraduationCap className="h-5 w-5 text-emerald" />Knowledge check</h2>
        <p className="mt-0.5 text-sm text-fg-muted">Three quick questions. Your score is saved on this device only.</p>
        <ol className="mt-4 space-y-5">
          {m.quiz.map((q, qi) => (
            <li key={qi}>
              <p className="font-medium">{qi + 1}. {q.question}</p>
              <div className="mt-2 space-y-1.5" role="radiogroup" aria-label={q.question}>
                {q.options.map((o, oi) => {
                  const chosen = answers[qi] === oi;
                  const correct = submitted && oi === q.correct;
                  const wrong = submitted && chosen && oi !== q.correct;
                  return (
                    <button key={oi} type="button" role="radio" aria-checked={chosen} disabled={submitted} onClick={() => setAnswers(answers.map((a, i) => (i === qi ? oi : a)))} className={cn('flex w-full items-start gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors', correct ? 'border-emerald bg-emerald-50 dark:bg-emerald/15' : wrong ? 'border-rose bg-rose-soft/60 dark:bg-rose/10' : chosen ? 'border-emerald/60 bg-muted' : 'border-border hover:bg-muted')}>
                      <span className={cn('mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border', chosen || correct ? 'border-emerald' : 'border-border-strong')}>{(chosen || correct) && <span className={cn('h-2 w-2 rounded-full', wrong ? 'bg-rose' : 'bg-emerald')} />}</span>{o}
                    </button>
                  );
                })}
              </div>
              <AnimatePresence>{submitted && <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-2 text-sm text-fg-muted"><strong className={answers[qi] === q.correct ? 'text-emerald' : 'text-rose'}>{answers[qi] === q.correct ? 'Correct. ' : 'Not quite. '}</strong>{q.explanation}</motion.p>}</AnimatePresence>
            </li>
          ))}
        </ol>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          {submitted ? <p className="font-display text-base font-semibold">Score: {score} / {m.quiz.length}</p> : <p className="text-xs text-fg-muted">{allAnswered ? 'Ready to check.' : 'Answer all three to submit.'}</p>}
          {submitted ? <Button variant="outline" size="sm" onClick={() => { setAnswers(m.quiz.map(() => null)); setSubmitted(false); }}>Try again</Button> : <Button onClick={submit} disabled={!allAnswered}>Check answers</Button>}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="font-display flex items-center gap-2 text-lg font-semibold"><Sparkles className="h-5 w-5 text-gold-600" />Apply it in the app</h2>
        <div className="mt-3 flex flex-wrap gap-2">{m.apply.map((a) => <Link key={a.to} to={a.to}><Button variant="outline" size="sm">{a.label}<ArrowRight className="h-3.5 w-3.5" /></Button></Link>)}</div>
      </section>

      <nav className="flex items-center justify-between gap-3 border-t border-border pt-4" aria-label="Module navigation">
        {prev ? <Button variant="ghost" onClick={() => onNavigate(prev.id)}><ArrowLeft className="h-4 w-4" /><span className="truncate">{prev.title}</span></Button> : <span />}
        {next ? <Button variant="primary" onClick={() => onNavigate(next.id)}><span className="truncate">{next.title}</span><ArrowRight className="h-4 w-4" /></Button> : <Link to="/challenge"><Button variant="gold">Start the 30-Day Challenge</Button></Link>}
      </nav>
      <div className="h-1"><ProgressBar value={m.order / MODULES.length} label="Academy position" className="h-1" /></div>
      <Badge tone="neutral" className="sr-only">{m.pillar}</Badge>
    </motion.article>
  );
}
