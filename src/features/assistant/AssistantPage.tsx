import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Sparkles, Send, ShieldCheck, ArrowRight, Trash2, CheckCircle2, Lightbulb } from 'lucide-react';
import { Button, Card, PageHeader, Skeleton, Badge } from '@/components/ui';
import { useFinance } from '@/features/finance/useFinance';
import { answerQuestion, type AssistantAnswer } from '@/domain/insights';
import { cn } from '@/lib/cn';

const SUGGESTIONS = [
  'Where did I spend the most money this month?',
  'How can I improve my savings consistency?',
  'How much can I allocate to my emergency fund?',
  'Which subscriptions are affecting my budget?',
  'How much have I invested this year?',
  'How is my net worth changing?',
  'Am I on track with my project budget?',
  'How much did I earn this month?',
  'How much do I owe?',
];
interface Turn { id: number; question: string; answer: AssistantAnswer; at: string }
const KEY = 'wc:assistant';

export default function AssistantPage() {
  const f = useFinance();
  const reduce = useReducedMotion();
  const [turns, setTurns] = useState<Turn[]>(() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Turn[]; } catch { return []; } });
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(turns.slice(-30))); } catch { /* ignore */ } }, [turns]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'end' }); }, [turns.length, reduce]);

  const ctx = useMemo(() => ({
    currency: f.currency, locale: f.locale, transactions: f.transactions, categories: f.categories, budgets: f.budgets, goals: f.goals, contributions: f.contributions,
    liabilities: f.liabilities, projects: f.projects, recurringRules: f.recurringRules,
    netWorthNow: f.hasAnyData ? f.netWorth.netWorthMinor : null, netWorthPrev: f.hasAnyData ? f.netWorthPrev.netWorthMinor : null, emergencyRoomMinor: f.curTotals.netMinor,
  }), [f]);

  const ask = (q: string) => {
    const question = q.trim();
    if (!question) return;
    const answer = answerQuestion(question, ctx);
    setTurns((t) => [...t, { id: Date.now(), question, answer, at: new Date().toISOString() }]);
    setInput('');
  };

  if (f.loading) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-8 w-64" /><Skeleton className="h-24" /><Skeleton className="h-64" /></div>;

  return (
    <div className="flex min-h-[70dvh] flex-col gap-4">
      <PageHeader title="Wealth Compass Assistant" subtitle="Ask about your money. Answers come from your own records, nothing else." eyebrow="Decision support" actions={turns.length > 0 ? <Button variant="ghost" size="sm" onClick={() => setTurns([])}><Trash2 className="h-4 w-4" />Clear</Button> : undefined} />
      <div className="flex items-start gap-3 rounded-2xl border border-emerald/30 bg-emerald-50 px-4 py-3 text-sm dark:bg-emerald/10" role="note">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald" />
        <p>Rules-based assistant. Answers use only the records on this device. No data leaves your device. An optional AI model can be enabled in a future version only with your explicit consent.</p>
      </div>

      <div className="flex-1 space-y-4">
        {turns.length === 0 && (
          <Card>
            <p className="flex items-center gap-2 font-display font-semibold"><Sparkles className="h-4.5 w-4.5 text-emerald" />Try one of these</p>
            <div className="mt-3 flex flex-wrap gap-2">{SUGGESTIONS.map((s) => <button key={s} type="button" onClick={() => ask(s)} className="rounded-full border border-border bg-elev px-3 py-1.5 text-left text-sm transition-colors hover:border-emerald/50 hover:bg-muted">{s}</button>)}</div>
          </Card>
        )}
        <AnimatePresence initial={false}>
          {turns.map((t) => (
            <motion.div key={t.id} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="space-y-2">
              <div className="flex justify-end"><p className="max-w-[85%] rounded-2xl rounded-br-md bg-navy px-4 py-2.5 text-sm text-white dark:bg-emerald">{t.question}</p></div>
              <Card className="max-w-[95%] rounded-bl-md">
                <p className="text-[15px] font-medium leading-snug">{t.answer.answer}</p>
                {t.answer.facts.length > 0 && (
                  <div className="mt-3">
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-fg-muted"><CheckCircle2 className="h-3.5 w-3.5 text-emerald" />Facts from your records</p>
                    <ul className="space-y-1 text-sm">{t.answer.facts.map((x, i) => <li key={i} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald" />{x}</li>)}</ul>
                  </div>
                )}
                {t.answer.suggestions.length > 0 && (
                  <div className="mt-3">
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-fg-muted"><Lightbulb className="h-3.5 w-3.5 text-amber" />Suggestions <Badge tone="info">not advice</Badge></p>
                    <ul className="space-y-1 text-sm text-fg-muted">{t.answer.suggestions.map((x, i) => <li key={i} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber" />{x}</li>)}</ul>
                  </div>
                )}
                {t.answer.href && <Link to={t.answer.href} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-emerald hover:underline">Open the relevant module<ArrowRight className="h-4 w-4" /></Link>}
              </Card>
            </motion.div>
          ))}
        </AnimatePresence>
        <div ref={endRef} />
      </div>

      <form onSubmit={(e) => { e.preventDefault(); ask(input); }} className="sticky bottom-20 z-10 flex gap-2 rounded-2xl glass p-2 shadow-float lg:bottom-4">
        <label htmlFor="assistant-q" className="sr-only">Your question</label>
        <input id="assistant-q" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about spending, savings, debts, net worth…" className={cn('h-11 flex-1 rounded-xl bg-transparent px-3 text-[15px] outline-none placeholder:text-fg-subtle')} autoComplete="off" />
        <Button type="submit" aria-label="Ask" disabled={!input.trim()}><Send className="h-4 w-4" /><span className="hidden sm:inline">Ask</span></Button>
      </form>
      {turns.length > 0 && <div className="flex flex-wrap gap-1.5">{SUGGESTIONS.slice(0, 5).map((s) => <button key={s} type="button" onClick={() => ask(s)} className="rounded-full border border-border px-2.5 py-1 text-xs text-fg-muted hover:text-fg">{s}</button>)}</div>}
    </div>
  );
}
