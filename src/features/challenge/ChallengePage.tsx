import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, useReducedMotion } from 'motion/react';
import { Trophy, Lock, CheckCircle2, Circle, Sparkles, RotateCcw, Flame, ArrowRight, ShieldCheck, Clock } from 'lucide-react';
import { Button, Card, CardHeader, ConfirmDialog, PageHeader, ProgressBar, ProgressRing, Skeleton, Badge } from '@/components/ui';
import { db } from '@/db/schema';
import { useFinance } from '@/features/finance/useFinance';
import { nowISO, today, toISODate, fromISODate, addDays, daysBetween, formatDate } from '@/lib/dates';
import { toast } from '@/store/toast';
import { cn } from '@/lib/cn';
import { DAYS, WEEKS, MILESTONES, type ChallengeContext } from './days';

const START_KEY = 'challengeStartedAt';

export default function ChallengePage() {
  const finance = useFinance();
  const reduce = useReducedMotion();
  const done = useLiveQuery(() => db.challengeProgress.toArray(), []);
  const learning = useLiveQuery(() => db.learningProgress.toArray(), []);
  const startMeta = useLiveQuery(async () => (await db.syncMeta.get(START_KEY)) ?? null, []);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const lastCount = useRef<number | null>(null);

  const startDate = startMeta?.value ?? null;
  const todayISO = today();
  const dayIndex = startDate ? Math.min(30, Math.max(1, daysBetween(fromISODate(todayISO), fromISODate(startDate)) + 1)) : 1;
  const doneSet = useMemo(() => new Set((done ?? []).map((d) => d.day)), [done]);
  const ctx: ChallengeContext | null = useMemo(() => (startDate && learning ? { finance, learning, startDate, today: todayISO } : null), [finance, learning, startDate, todayISO]);
  const detected = useMemo(() => { const s = new Set<number>(); if (ctx) for (const d of DAYS) if (d.autoCheck?.(ctx)) s.add(d.day); return s; }, [ctx]);
  const completedCount = DAYS.filter((d) => doneSet.has(d.day) || detected.has(d.day)).length;
  const currentWeek = WEEKS[Math.min(3, Math.floor((dayIndex - 1) / 7))]!;

  // streak: consecutive completed days ending at the current day (or the day before)
  const streak = useMemo(() => {
    const isDone = (n: number) => doneSet.has(n) || detected.has(n);
    let d = isDone(dayIndex) ? dayIndex : dayIndex - 1;
    let s = 0;
    while (d >= 1 && isDone(d)) { s++; d--; }
    return s;
  }, [doneSet, detected, dayIndex]);

  useEffect(() => {
    if (!startDate || done === undefined) return;
    if (lastCount.current != null && completedCount > lastCount.current) {
      const m = MILESTONES.find((x) => lastCount.current! < x.days && completedCount >= x.days);
      if (m) toast.celebrate(m.title, m.message);
    }
    lastCount.current = completedCount;
  }, [completedCount, startDate, done]);

  if (done === undefined || learning === undefined || startMeta === undefined || finance.loading) {
    return <div className="space-y-4" aria-busy="true"><Skeleton className="h-8 w-64" /><Skeleton className="h-40" /><Skeleton className="h-64" /></div>;
  }

  const start = async () => { await db.syncMeta.put({ key: START_KEY, value: todayISO }); toast.success('Challenge started', 'Day 1: record today\'s spending.'); };
  const restart = async () => { await db.transaction('rw', [db.challengeProgress, db.syncMeta], async () => { await db.challengeProgress.clear(); await db.syncMeta.put({ key: START_KEY, value: todayISO }); }); lastCount.current = 0; };
  const toggle = async (day: number) => { if (doneSet.has(day)) await db.challengeProgress.delete(day); else await db.challengeProgress.put({ day, completedAt: nowISO() }); };

  if (!startDate) {
    return (
      <div className="space-y-5">
        <PageHeader eyebrow="STWM Conference 2026" title="30-Day Money Challenge" subtitle="Four weeks, one small action a day. Know → Control → Protect → Build." />
        <Card className="hero-gradient text-white">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/10"><Trophy className="h-8 w-8 text-gold" /></div>
            <div className="flex-1">
              <p className="font-display text-2xl font-bold">Thirty days to a clearer financial life</p>
              <p className="mt-1 text-sm text-white/75">Each day takes two to eight minutes. The app notices when your own records already show a task done. Nothing is shared and there is no leaderboard; progress stays private on this device.</p>
            </div>
            <Button variant="gold" size="lg" onClick={start}>Start today<ArrowRight className="h-4 w-4" /></Button>
          </div>
        </Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {WEEKS.map((w, i) => (
            <motion.div key={w.week} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }} className="card p-4">
              <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: w.color }}>Week {w.week} · {w.pillar}</p>
              <p className="font-display mt-1 font-semibold">{w.title}</p>
              <p className="mt-1 text-sm text-fg-muted">{w.theme}</p>
              <ul className="mt-3 space-y-1 text-xs text-fg-muted">{DAYS.filter((d) => d.week === w.week).slice(0, 3).map((d) => <li key={d.day}>Day {d.day}: {d.title}</li>)}<li>…</li></ul>
            </motion.div>
          ))}
        </div>
        <PrivacyNote />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={`Started ${formatDate(startDate, finance.locale)}`} title="30-Day Money Challenge" subtitle={`Day ${dayIndex} of 30 · ${currentWeek.title}`} actions={<Button variant="outline" size="sm" onClick={() => setConfirmRestart(true)}><RotateCcw className="h-4 w-4" />Restart</Button>} />

      <Card className="hero-gradient text-white">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <ProgressRing value={completedCount / 30} size={104} stroke={9} tone="#d9bc76" track="rgba(255,255,255,0.15)" label="Challenge progress"><div className="text-center"><p className="font-display text-2xl font-bold tnum">{completedCount}</p><p className="text-[10px] uppercase tracking-wider text-white/70">of 30</p></div></ProgressRing>
          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">Week {currentWeek.week} · {currentWeek.pillar}</p>
            <p className="font-display mt-1 text-xl font-bold">{currentWeek.title}</p>
            <p className="mt-1 text-sm text-white/75">{currentWeek.theme}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1"><Flame className="h-3.5 w-3.5 text-gold" />{streak}-day streak</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1"><Sparkles className="h-3.5 w-3.5 text-gold" />{detected.size} detected from your records</span>
              {MILESTONES.filter((m) => completedCount >= m.days).map((m) => <span key={m.days} className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-2.5 py-1 text-gold"><Trophy className="h-3.5 w-3.5" />{m.title}</span>)}
            </div>
          </div>
        </div>
        <div className="mt-4"><ProgressBar value={completedCount / 30} tone="gold" label="Days completed" /></div>
      </Card>

      {completedCount < 30 && (() => { const next = MILESTONES.find((m) => completedCount < m.days)!; return <p className="text-sm text-fg-muted">{next.days - completedCount} more day{next.days - completedCount === 1 ? '' : 's'} to "{next.title}".</p>; })()}

      {WEEKS.map((w) => (
        <Card key={w.week}>
          <CardHeader title={<span className="flex items-center gap-2"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: w.color }} />Week {w.week}: {w.title}</span>} subtitle={w.theme} action={<Badge tone={w.week === currentWeek.week ? 'success' : 'neutral'}>{DAYS.filter((d) => d.week === w.week && (doneSet.has(d.day) || detected.has(d.day))).length}/7</Badge>} />
          <ul className="space-y-2">
            {DAYS.filter((d) => d.week === w.week).map((d, i) => {
              const isDone = doneSet.has(d.day);
              const auto = detected.has(d.day);
              const complete = isDone || auto;
              const future = d.day > dayIndex;
              const isToday = d.day === dayIndex;
              return (
                <motion.li key={d.day} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.02 * i }} className={cn('flex items-start gap-3 rounded-2xl border p-3 transition-colors', complete ? 'border-emerald/40 bg-emerald-50/60 dark:bg-emerald/10' : isToday ? 'border-gold/60 bg-gold-100/50 dark:bg-gold/10' : 'border-border', future && !complete && 'opacity-70')}>
                  <button type="button" onClick={() => toggle(d.day)} aria-pressed={isDone} aria-label={`${isDone ? 'Unmark' : 'Mark'} day ${d.day} as done`} className="mt-0.5 shrink-0 rounded-full text-emerald focus-visible:outline-2">
                    {complete ? <CheckCircle2 className="h-6 w-6" /> : future ? <Lock className="h-6 w-6 text-fg-subtle" /> : <Circle className="h-6 w-6 text-border-strong" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="text-sm font-semibold">Day {d.day}: {d.title}</p>
                      {isToday && !complete && <Badge tone="gold">Today</Badge>}
                      {auto && <Badge tone="success">Detected from your records</Badge>}
                      {future && !complete && <span className="text-[11px] text-fg-muted">unlocks {formatDate(toISODate(addDays(fromISODate(startDate), d.day - 1)), finance.locale, { day: 'numeric', month: 'short' })}</span>}
                    </div>
                    <p className="mt-0.5 text-sm text-fg-muted">{d.description}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                      <span className="inline-flex items-center gap-1 text-fg-muted"><Clock className="h-3.5 w-3.5" />{d.minutes} min</span>
                      {d.action && <Link to={d.action.to} className="font-medium text-emerald hover:underline">{d.action.label} →</Link>}
                      {!auto && <button type="button" onClick={() => toggle(d.day)} className="font-medium text-fg-muted hover:text-fg">{isDone ? 'Undo' : 'Mark done'}</button>}
                    </div>
                  </div>
                </motion.li>
              );
            })}
          </ul>
        </Card>
      ))}

      <PrivacyNote />
      <ConfirmDialog open={confirmRestart} onClose={() => setConfirmRestart(false)} onConfirm={restart} title="Restart the challenge?" body="Your day-by-day progress is cleared and day 1 starts today. Your financial records are not affected." confirmLabel="Restart" />
    </div>
  );
}

function PrivacyNote() {
  return (
    <p className="flex items-start gap-2 text-xs text-fg-muted"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald" />No leaderboards, no sharing. Your progress and your numbers are private and stay on this device.</p>
  );
}
