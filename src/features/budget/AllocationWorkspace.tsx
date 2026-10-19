import { useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Plus, Trash2, Info } from 'lucide-react';
import { Button, Icon, MoneyInput, ProgressBar, Select, InlineAlert, Switch, Checkbox, Badge, Money } from '@/components/ui';
import type { Budget, BudgetAllocation, BudgetGroup, Category } from '@/db/types';
import { validateAllocations, groupTotals } from '@/domain/budgets';
import { percentOf, toMajor, fromMajor } from '@/lib/money';
import { methodInfo } from './methods';
import { cn } from '@/lib/cn';

export interface WorkspaceProps {
  draft: Pick<Budget, 'method' | 'incomeBasisMinor' | 'percentages' | 'allocations' | 'currency'>;
  categories: Category[];
  onChange: (allocations: BudgetAllocation[]) => void;
  onPercentagesChange?: (p: { needs: number; wants: number; savings: number }) => void;
}

/** Interactive allocation editor: live totals, sliders, rollover, groups, add/remove categories. */
export function AllocationWorkspace({ draft, categories, onChange, onPercentagesChange }: WorkspaceProps) {
  const { method, incomeBasisMinor, currency } = draft;
  const info = methodInfo(method);
  const reduce = useReducedMotion();
  const [adding, setAdding] = useState(false);
  const [addId, setAddId] = useState('');
  const pct = draft.percentages ?? { needs: 50, wants: 30, savings: 20 };
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const validation = validateAllocations(method, incomeBasisMinor, draft.allocations);
  const groups = groupTotals(draft.allocations);
  const allocated = validation.totalMinor;
  const remaining = incomeBasisMinor - allocated;
  const essentialTotal = draft.allocations.filter((a) => catById.get(a.categoryId)?.essential).reduce((s, a) => s + a.amountMinor, 0);
  const available = categories.filter((c) => c.kind === 'expense' && !c.archived && !draft.allocations.some((a) => a.categoryId === c.id));
  const sliderMax = Math.max(incomeBasisMinor, allocated, 1);

  const update = (categoryId: string, patch: Partial<BudgetAllocation>) => onChange(draft.allocations.map((a) => (a.categoryId === categoryId ? { ...a, ...patch } : a)));
  const removeAlloc = (categoryId: string) => onChange(draft.allocations.filter((a) => a.categoryId !== categoryId));
  const addAlloc = () => {
    const c = catById.get(addId);
    if (!c) return;
    onChange([...draft.allocations, { categoryId: c.id, amountMinor: 0, rollover: false, group: c.essential ? 'needs' : 'wants' }]);
    setAddId(''); setAdding(false);
  };

  const step = fromMajor(method === 'envelope' ? 10 : 10, currency);

  return (
    <div className="space-y-4">
      {/* Live totals */}
      <div className="sticky top-0 z-10 -mx-1 rounded-2xl glass p-3 sm:p-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div><p className="text-[11px] font-medium uppercase tracking-wide text-fg-muted">Income basis</p><p className="font-display text-base font-bold tnum sm:text-lg"><Money minor={incomeBasisMinor} currency={currency} compact /></p></div>
          <div><p className="text-[11px] font-medium uppercase tracking-wide text-fg-muted">Allocated</p><p className="font-display text-base font-bold tnum sm:text-lg"><Money minor={allocated} currency={currency} compact animate /></p><p className="text-[11px] text-fg-muted">{incomeBasisMinor > 0 ? Math.round((allocated / incomeBasisMinor) * 100) : 0}% of income</p></div>
          <div><p className="text-[11px] font-medium uppercase tracking-wide text-fg-muted">{remaining < 0 ? 'Over by' : info.mustBalance ? 'Left to allocate' : 'Unallocated'}</p><p className={cn('font-display text-base font-bold tnum sm:text-lg', remaining < 0 ? 'text-rose' : info.mustBalance && remaining > 0 ? 'text-amber' : 'text-emerald')}><Money minor={Math.abs(remaining)} currency={currency} compact animate /></p></div>
        </div>
        <ProgressBar value={incomeBasisMinor > 0 ? allocated / incomeBasisMinor : 0} tone={remaining < 0 ? 'rose' : 'emerald'} className="mt-3" label="Share of income allocated" />
        {!validation.ok && <p className="mt-2 text-xs font-medium text-rose" role="alert">{validation.message}</p>}
        {validation.ok && info.mustBalance && <p className="mt-2 text-xs font-medium text-emerald">Balanced. Every unit of income has a job.</p>}
      </div>

      {/* Group bars (50/30/20) */}
      {method === 'fifty_thirty_twenty' && (
        <div className="rounded-2xl border border-border p-3 sm:p-4">
          <p className="mb-3 text-sm font-semibold">Your split</p>
          <div className="space-y-3">
            {(['needs', 'wants', 'savings'] as const).map((g) => {
              const target = percentOf(incomeBasisMinor, pct[g]);
              const actual = g === 'savings' ? Math.max(0, remaining) : groups[g];
              const ratio = target > 0 ? actual / target : 0;
              return (
                <div key={g}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 capitalize font-medium">{g === 'savings' ? 'Savings & debt' : g}<Badge tone={g === 'needs' ? 'info' : g === 'wants' ? 'warning' : 'success'}>{pct[g]}%</Badge></span>
                    <span className="tnum text-fg-muted"><Money minor={actual} currency={currency} compact /> of <Money minor={target} currency={currency} compact /></span>
                  </div>
                  <ProgressBar value={ratio} tone={g === 'savings' ? (ratio >= 1 ? 'emerald' : 'amber') : ratio > 1 ? 'rose' : g === 'needs' ? 'navy' : 'gold'} className="h-1.5" label={`${g} share`} />
                  {onPercentagesChange && (
                    <input type="range" min={0} max={100} value={pct[g]} aria-label={`${g} percentage`} onChange={(e) => { const v = Number(e.target.value); const others = (['needs', 'wants', 'savings'] as const).filter((x) => x !== g); const rest = 100 - v; const sum = pct[others[0]!] + pct[others[1]!]; const a = sum > 0 ? Math.round((pct[others[0]!] / sum) * rest) : Math.round(rest / 2); onPercentagesChange({ ...pct, [g]: v, [others[0]!]: a, [others[1]!]: rest - a }); }} className="mt-1 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-muted accent-emerald" />
                  )}
                </div>
              );
            })}
          </div>
          <p className="mt-3 flex items-start gap-2 text-xs text-fg-muted"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />The savings & debt slice is whatever you leave unallocated here. Put it to work in Savings & Goals or the Debt Manager; it is not a spending category.</p>
        </div>
      )}

      {essentialTotal > incomeBasisMinor && incomeBasisMinor > 0 && (
        <InlineAlert tone="warning" title="Essentials cost more than this income basis">
          Housing, food, transport, utilities, health and family support alone add up to <Money minor={essentialTotal} currency={currency} />. That is not a discipline problem — it is a gap between income and the cost of living. Options: check whether any fixed cost can be renegotiated or shared, record every income source (including irregular ones), and keep the plan anyway so you can see the gap clearly each period.
        </InlineAlert>
      )}

      {/* Category rows */}
      <ul className="space-y-2">
        <AnimatePresence initial={false}>
          {draft.allocations.map((a) => {
            const c = catById.get(a.categoryId);
            if (!c) return null;
            const share = incomeBasisMinor > 0 ? (a.amountMinor / incomeBasisMinor) * 100 : 0;
            return (
              <motion.li key={a.categoryId} layout initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, height: 0 }} transition={{ duration: 0.2 }} className="rounded-2xl border border-border bg-elev p-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: `${c.color}1a`, color: c.color }}><Icon name={c.icon} className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{c.name}</p>
                    <p className="text-xs text-fg-muted tnum">{share.toFixed(0)}% of income{c.essential ? ' · essential' : ''}</p>
                  </div>
                  <MoneyInput currency={currency} value={a.amountMinor || null} onChange={(v) => update(a.categoryId, { amountMinor: v ?? 0 })} className="w-36" id={`alloc-${a.categoryId}`} />
                  <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={`Remove ${c.name}`} onClick={() => removeAlloc(a.categoryId)}><Trash2 className="h-4 w-4" /></Button>
                </div>
                <input type="range" min={0} max={sliderMax} step={step} value={Math.min(a.amountMinor, sliderMax)} aria-label={`${c.name} allocation`} onChange={(e) => update(a.categoryId, { amountMinor: Number(e.target.value) })} className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full accent-emerald" style={{ background: `linear-gradient(to right, ${c.color} ${(Math.min(a.amountMinor, sliderMax) / sliderMax) * 100}%, var(--bg-muted) ${(Math.min(a.amountMinor, sliderMax) / sliderMax) * 100}%)` }} />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs"><span className="text-fg-muted">Group</span>
                    <select value={a.group ?? ''} onChange={(e) => update(a.categoryId, { group: (e.target.value || undefined) as BudgetGroup | undefined })} className="h-8 rounded-lg border border-border bg-elev px-2 text-xs" aria-label={`${c.name} group`}>
                      <option value="">—</option><option value="needs">Needs</option><option value="wants">Wants</option><option value="savings">Savings</option>
                    </select>
                  </label>
                  <Checkbox checked={a.rollover} onChange={(v) => update(a.categoryId, { rollover: v })} label={<span className="text-xs">Roll over unspent amount</span>} />
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>

      {available.length > 0 && (
        adding ? (
          <div className="flex items-end gap-2">
            <Select label="Add category" value={addId} onChange={(e) => setAddId(e.target.value)} className="flex-1"><option value="">Choose…</option>{available.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
            <Button onClick={addAlloc} disabled={!addId}>Add</Button>
            <Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
          </div>
        ) : (
          <Button variant="outline" size="sm" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add a category</Button>
        )
      )}
      {draft.allocations.length === 0 && <p className="text-sm text-fg-muted">No categories yet. Add one to start. A good first budget covers just food and transport.</p>}
      <p className="text-xs text-fg-muted">Tip: amounts are in {currency}. Slider steps of {toMajor(step, currency)}; type an exact figure in the box.</p>
      <ToggleHelp />
    </div>
  );
}

function ToggleHelp() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Switch checked={open} onChange={setOpen} label="What does roll over mean?" />
      {open && <p className="text-xs text-fg-muted">If you allocate 1,000 to food and spend 900, next period food starts with 1,100 available. Overspending rolls over too, so a 1,100 month leaves 900 next time. Good for categories that vary (groceries, health); turn it off for fixed costs like rent.</p>}
    </div>
  );
}
