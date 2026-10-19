import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { Button, Dialog, Input, MoneyInput, ProgressBar, Select, InlineAlert, Money } from '@/components/ui';
import type { Budget, BudgetAllocation, BudgetMethod, BudgetPeriod, Category, Transaction } from '@/db/types';
import { saveBudget, stamp, upsert } from '@/db/repo';
import { suggestAllocations, validateAllocations, budgetPeriodRange } from '@/domain/budgets';
import { spendingByCategory, periodTotals } from '@/domain/ledger';
import { previousMonthRange, toISODate, addMonths, today } from '@/lib/dates';
import { toast } from '@/store/toast';
import { AllocationWorkspace } from './AllocationWorkspace';
import { METHODS, PERIODS, methodInfo } from './methods';
import { cn } from '@/lib/cn';

interface Props {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  transactions: Transaction[];
  currency: string;
  profileIncomeMinor?: number | null;
  debtInterestCategoryId?: string | null;
  existing?: Budget; // edit mode
  otherBudgets?: Budget[];
}

type Draft = Pick<Budget, 'name' | 'method' | 'period' | 'paydayDay' | 'currency' | 'incomeBasisMinor' | 'percentages' | 'allocations' | 'alertThreshold'>;

export function BudgetWizard({ open, onClose, categories, transactions, currency, profileIncomeMinor, debtInterestCategoryId, existing, otherBudgets = [] }: Props) {
  const reduce = useReducedMotion();
  const lastMonth = useMemo(() => { const r = previousMonthRange(new Date()); return periodTotals(transactions, r.start, r.end).incomeMinor; }, [transactions]);
  const basisSource = existing ? 'current plan' : profileIncomeMinor ? 'your profile' : lastMonth > 0 ? "last month's recorded income" : null;
  const [step, setStep] = useState(existing ? 3 : 0);
  const [dir, setDir] = useState(1);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => existing ? { name: existing.name, method: existing.method, period: existing.period, paydayDay: existing.paydayDay ?? 25, currency: existing.currency, incomeBasisMinor: existing.incomeBasisMinor, percentages: existing.percentages ?? { needs: 50, wants: 30, savings: 20 }, allocations: existing.allocations, alertThreshold: existing.alertThreshold } : {
    name: 'Monthly plan', method: 'fifty_thirty_twenty', period: 'monthly', paydayDay: 25, currency, incomeBasisMinor: profileIncomeMinor ?? lastMonth, percentages: { needs: 50, wants: 30, savings: 20 }, allocations: [], alertThreshold: 0.8,
  });
  const steps = ['Method', 'Period', 'Income', 'Allocate', 'Name & save'];
  const go = (n: number) => { setDir(n > step ? 1 : -1); setStep(n); };

  const recentWeights = useMemo(() => {
    const end = today();
    const start = toISODate(addMonths(new Date(), -3));
    return spendingByCategory(transactions, start, end, debtInterestCategoryId);
  }, [transactions, debtInterestCategoryId]);

  const seedAllocations = (method: BudgetMethod): BudgetAllocation[] => {
    if (method === 'fifty_thirty_twenty') return suggestAllocations(draft.incomeBasisMinor, categories, draft.percentages ?? undefined, recentWeights);
    if (method === 'custom') {
      const pick = ['food', 'transport'].map((k) => categories.find((c) => c.key === k)).filter((c): c is Category => !!c);
      return pick.map((c) => ({ categoryId: c.id, amountMinor: recentWeights.get(c.id) ? Math.round((recentWeights.get(c.id)! / 3)) : 0, rollover: false, group: 'needs' as const }));
    }
    // zero-based / envelope: start from recent average spend per category, user balances the rest
    return categories.filter((c) => c.kind === 'expense' && !c.archived && recentWeights.has(c.id) && c.key !== 'debt_interest').map((c) => ({ categoryId: c.id, amountMinor: Math.round(recentWeights.get(c.id)! / 3), rollover: false, group: c.essential ? 'needs' as const : 'wants' as const }));
  };

  const validation = validateAllocations(draft.method, draft.incomeBasisMinor, draft.allocations);
  const canSave = validation.ok && draft.allocations.length > 0 && draft.name.trim().length > 0 && draft.incomeBasisMinor > 0;

  const save = async () => {
    setBusy(true);
    try {
      if (existing) {
        await upsert('budgets', { ...existing, ...draft, paydayDay: draft.period === 'payday' ? draft.paydayDay : null });
        toast.success('Budget updated');
      } else {
        for (const b of otherBudgets.filter((b) => b.active)) await upsert('budgets', { ...b, active: false });
        const startDate = budgetPeriodRange(draft, new Date()).start;
        await saveBudget(stamp({ ...draft, paydayDay: draft.period === 'payday' ? draft.paydayDay : null, active: true, startDate }) as Budget);
        toast.celebrate('Budget created', 'Your money now has a plan.');
      }
      onClose();
    } catch (e) { toast.error('Could not save budget', e instanceof Error ? e.message : undefined); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onClose={onClose} title={existing ? 'Edit budget' : 'Create a budget'} description={`Step ${step + 1} of ${steps.length} · ${steps[step]}`} size="lg"
      footer={<>
        <Button variant="ghost" onClick={() => (step === 0 ? onClose() : go(step - 1))}><ArrowLeft className="h-4 w-4" />{step === 0 ? 'Cancel' : 'Back'}</Button>
        {step < steps.length - 1
          ? <Button onClick={() => { if (step === 2 && draft.allocations.length === 0) setDraft((d) => ({ ...d, allocations: seedAllocations(d.method) })); go(step + 1); }} disabled={(step === 2 && draft.incomeBasisMinor <= 0) || (step === 3 && !validation.ok)}>Next<ArrowRight className="h-4 w-4" /></Button>
          : <Button onClick={save} loading={busy} disabled={!canSave}><Check className="h-4 w-4" />{existing ? 'Save changes' : 'Save budget'}</Button>}
      </>}>
      <ProgressBar value={(step + 1) / steps.length} className="mb-4" label="Wizard progress" />
      <AnimatePresence mode="wait" custom={dir}>
        <motion.div key={step} initial={reduce ? false : { opacity: 0, x: 20 * dir }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -20 * dir }} transition={{ duration: 0.2 }}>
          {step === 0 && (
            <div className="space-y-2">
              {METHODS.map((m) => (
                <button key={m.value} type="button" aria-pressed={draft.method === m.value} onClick={() => setDraft((d) => ({ ...d, method: m.value, allocations: existing ? d.allocations : [] }))} className={cn('w-full rounded-2xl border p-4 text-left transition-all', draft.method === m.value ? 'border-emerald bg-emerald-50 dark:bg-emerald/15' : 'border-border hover:border-border-strong')}>
                  <p className="font-display font-semibold">{m.title}</p>
                  <p className="text-sm text-fg-muted">{m.short}</p>
                  {draft.method === m.value && <p className="mt-2 text-xs text-fg-muted">{m.how}</p>}
                </button>
              ))}
            </div>
          )}
          {step === 1 && (
            <div className="space-y-3">
              {PERIODS.map((p) => (
                <button key={p.value} type="button" aria-pressed={draft.period === p.value} onClick={() => setDraft((d) => ({ ...d, period: p.value as BudgetPeriod }))} className={cn('w-full rounded-2xl border p-4 text-left transition-all', draft.period === p.value ? 'border-emerald bg-emerald-50 dark:bg-emerald/15' : 'border-border hover:border-border-strong')}>
                  <p className="font-display font-semibold">{p.label}</p><p className="text-sm text-fg-muted">{p.help}</p>
                </button>
              ))}
              {draft.period === 'payday' && <Select label="Payday (day of month)" value={String(draft.paydayDay ?? 25)} onChange={(e) => setDraft((d) => ({ ...d, paydayDay: Number(e.target.value) }))}>{Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}</Select>}
            </div>
          )}
          {step === 2 && (
            <div className="space-y-4">
              <MoneyInput label={draft.period === 'weekly' ? 'Income per week' : 'Income per period'} currency={draft.currency} value={draft.incomeBasisMinor || null} onChange={(v) => setDraft((d) => ({ ...d, incomeBasisMinor: v ?? 0 }))} autoFocus help={basisSource ? `Prefilled from ${basisSource}. Change it if this period is different.` : 'Use the amount you actually expect to receive, after deductions.'} />
              {lastMonth > 0 && draft.incomeBasisMinor !== lastMonth && <button type="button" className="text-xs font-medium text-emerald hover:underline" onClick={() => setDraft((d) => ({ ...d, incomeBasisMinor: lastMonth }))}>Use last month's recorded income (<Money minor={lastMonth} currency={draft.currency} />)</button>}
              {draft.incomeBasisMinor <= 0 && <InlineAlert tone="info">Enter an income basis so allocations can be sized. If your income varies, use a cautious estimate — the lowest typical month.</InlineAlert>}
            </div>
          )}
          {step === 3 && (
            <div className="space-y-3">
              {!existing && <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-fg-muted"><span>{methodInfo(draft.method).title} · starting suggestion based on your last 3 months of spending</span><Button variant="link" size="sm" onClick={() => setDraft((d) => ({ ...d, allocations: seedAllocations(d.method) }))}>Reset suggestion</Button></div>}
              <AllocationWorkspace draft={draft} categories={categories} onChange={(allocations) => setDraft((d) => ({ ...d, allocations }))} onPercentagesChange={draft.method === 'fifty_thirty_twenty' ? (percentages) => setDraft((d) => ({ ...d, percentages })) : undefined} />
            </div>
          )}
          {step === 4 && (
            <div className="space-y-4">
              <Input label="Budget name" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} autoFocus />
              <Select label="Alert me when a category reaches" value={String(draft.alertThreshold)} onChange={(e) => setDraft((d) => ({ ...d, alertThreshold: Number(e.target.value) }))}>{[0.7, 0.75, 0.8, 0.85, 0.9, 0.95].map((t) => <option key={t} value={t}>{Math.round(t * 100)}% of its limit</option>)}</Select>
              <div className="rounded-2xl bg-muted p-4 text-sm">
                <p className="font-semibold">Summary</p>
                <ul className="mt-1 space-y-1 text-fg-muted">
                  <li>{methodInfo(draft.method).title} · {PERIODS.find((p) => p.value === draft.period)?.label}{draft.period === 'payday' ? ` (day ${draft.paydayDay})` : ''}</li>
                  <li>Income basis <Money minor={draft.incomeBasisMinor} currency={draft.currency} /> · allocated <Money minor={validation.totalMinor} currency={draft.currency} /> across {draft.allocations.length} categories</li>
                  <li>{validation.differenceMinor > 0 ? <>Unallocated <Money minor={validation.differenceMinor} currency={draft.currency} /> — available for savings, debt or investment</> : validation.differenceMinor === 0 ? 'Fully allocated' : <span className="text-rose">Over-allocated</span>}</li>
                </ul>
              </div>
              {!validation.ok && <InlineAlert tone="danger">{validation.message} Go back to fix the allocations.</InlineAlert>}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </Dialog>
  );
}
